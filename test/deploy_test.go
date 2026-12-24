package test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/lambda"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

func eventually(t *testing.T, check func() (string, error)) string {
	t.Helper()
	deadline := time.Now().Add(time.Minute)
	for {
		value, err := check()
		if err == nil && value != "" {
			return value
		}
		if time.Now().After(deadline) {
			t.Fatalf("nothing after a minute: %v", err)
		}
		time.Sleep(time.Second)
	}
}

func running(t *testing.T) []string {
	t.Helper()
	return dockerList(t, "ps", "-q")
}

func TestStartDeploysTheAppAndServesARestRequest(t *testing.T) {
	ownTether(t)
	earlier := running(t)

	got := tether(t, standIn(t), nil, "start")
	if got.status != 0 {
		t.Fatal(got.stderr)
	}
	outputs := map[string]string{}
	for _, match := range regexp.MustCompile(`(?m)^SomeCdkApp\.(\w+) = (.+)$`).FindAllStringSubmatch(got.stdout, -1) {
		outputs[match[1]] = match[2]
	}
	for _, name := range []string{"RestApiUrl", "TableName", "BucketName", "MigrateFunctionName"} {
		if outputs[name] == "" {
			t.Fatalf("%s was not printed:\n%s", name, got.stdout)
		}
	}

	shell := tetherShell(t, nil)
	ctx := context.Background()
	config := aws.Config{
		Region:       shell["AWS_REGION"],
		BaseEndpoint: aws.String(shell["AWS_ENDPOINT_URL"]),
		Credentials: credentials.NewStaticCredentialsProvider(
			shell["AWS_ACCESS_KEY_ID"], shell["AWS_SECRET_ACCESS_KEY"], ""),
	}

	migration, err := lambda.NewFromConfig(config).Invoke(ctx, &lambda.InvokeInput{
		FunctionName: aws.String(outputs["MigrateFunctionName"]),
	})
	if err != nil {
		t.Fatal(err)
	}
	if migration.FunctionError != nil {
		t.Fatalf("migration failed: %s", migration.Payload)
	}

	restAPI, err := url.Parse(outputs["RestApiUrl"])
	if err != nil {
		t.Fatal(err)
	}
	apiID, _, _ := strings.Cut(restAPI.Hostname(), ".")
	response, err := http.Post("http://"+apiID+".execute-api.localhost.floci.io:4566/prod/items",
		"application/json", strings.NewReader(`{"text":"from the test"}`))
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusAccepted {
		t.Fatalf("%d %s", response.StatusCode, body)
	}
	var accepted struct{ ID string }
	if err := json.Unmarshal(body, &accepted); err != nil {
		t.Fatal(err)
	}

	database := dynamodb.NewFromConfig(config)
	stored := eventually(t, func() (string, error) {
		item, err := database.GetItem(ctx, &dynamodb.GetItemInput{
			TableName: aws.String(outputs["TableName"]),
			Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: "item#" + accepted.ID}},
		})
		if err != nil {
			return "", err
		}
		value, _ := item.Item["body"].(*types.AttributeValueMemberS)
		if value == nil {
			return "", nil
		}
		return value.Value, nil
	})
	if stored != "hello from the test" {
		t.Errorf("DynamoDB holds %q", stored)
	}

	buckets := s3.NewFromConfig(config, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(shell["AWS_ENDPOINT_URL_S3"])
	})
	object := eventually(t, func() (string, error) {
		output, err := buckets.GetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(outputs["BucketName"]),
			Key:    aws.String("items/" + accepted.ID + ".txt"),
		})
		if err != nil {
			return "", err
		}
		defer output.Body.Close()
		content, err := io.ReadAll(output.Body)
		return string(content), err
	})
	if object != "hello from the test" {
		t.Errorf("S3 holds %q", object)
	}

	// Every port published by Floci and by what it launched is on this machine only.
	launched := slices.DeleteFunc(running(t), func(id string) bool { return slices.Contains(earlier, id) })
	if len(launched) < 2 {
		t.Fatalf("expected Floci and what it launched, got %v", launched)
	}
	var containers []struct {
		Name            string
		NetworkSettings struct {
			Ports map[string][]struct{ HostIp string }
		}
	}
	if err := json.Unmarshal([]byte(docker(t, append([]string{"inspect"}, launched...)...)), &containers); err != nil {
		t.Fatal(err)
	}
	for _, container := range containers {
		for port, bindings := range container.NetworkSettings.Ports {
			for _, binding := range bindings {
				if binding.HostIp != "127.0.0.1" {
					t.Errorf("%s publishes %s on %q", container.Name, port, binding.HostIp)
				}
			}
		}
	}
}
