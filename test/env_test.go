package test

import (
	"os"
	"os/exec"
	"strings"
	"testing"
)

// realShell is a developer shell pointed firmly at real AWS.
var realShell = []string{
	"AWS_PROFILE=production",
	"AWS_DEFAULT_PROFILE=production",
	"AWS_ACCESS_KEY_ID=AKIAREALKEY",
	"AWS_SECRET_ACCESS_KEY=real-secret",
	"AWS_SESSION_TOKEN=real-token",
	"AWS_CONFIG_FILE=/home/dev/.aws/config",
	"AWS_SHARED_CREDENTIALS_FILE=/home/dev/.aws/credentials",
	"AWS_REGION=eu-west-3",
	"AWS_ENDPOINT_URL_DYNAMODB=https://dynamodb.eu-west-3.amazonaws.com",
	"AWS_ROLE_ARN=arn:aws:iam::123456789012:role/admin",
	"AWS_WEB_IDENTITY_TOKEN_FILE=/home/dev/token",
	"CDK_DEFAULT_ACCOUNT=123456789012",
	"CDK_DEFAULT_REGION=eu-west-3",
}

// shellAfterEval evaluates shell commands, starting from base, and returns the resulting variables.
func shellAfterEval(t *testing.T, script string, base []string) map[string]string {
	t.Helper()
	command := exec.Command("sh", "-c", script+"\nenv")
	command.Env = base
	output, err := command.Output()
	if err != nil {
		t.Fatal(err)
	}
	variables := map[string]string{}
	for _, line := range strings.Split(string(output), "\n") {
		if name, value, found := strings.Cut(line, "="); found {
			variables[name] = value
		}
	}
	return variables
}

// tetherShell is the environment of a shell after `eval "$(tether env)"`.
func tetherShell(t *testing.T, base []string) map[string]string {
	t.Helper()
	got := tether(t, t.TempDir(), base, "env")
	if got.status != 0 {
		t.Fatal(got.stderr)
	}
	return shellAfterEval(t, got.stdout, append([]string{"PATH=" + os.Getenv("PATH")}, base...))
}

func TestEnvDropsTheShellsProfileAndCredentials(t *testing.T) {
	shell := tetherShell(t, realShell)
	for name, value := range shell {
		for _, secret := range []string{"production", "AKIAREALKEY", "real-secret", "real-token", "123456789012", "eu-west-3"} {
			if strings.Contains(value, secret) {
				t.Errorf("%s came through in %s", secret, name)
			}
		}
	}
	for _, name := range []string{
		"AWS_PROFILE", "AWS_DEFAULT_PROFILE", "AWS_SESSION_TOKEN", "AWS_ROLE_ARN",
		"AWS_WEB_IDENTITY_TOKEN_FILE", "AWS_ENDPOINT_URL_DYNAMODB",
	} {
		if value, found := shell[name]; found {
			t.Errorf("%s is still set to %q", name, value)
		}
	}
}

func TestEnvPointsAtTheEmulator(t *testing.T) {
	shell := tetherShell(t, realShell)
	for name, want := range map[string]string{
		"AWS_CONFIG_FILE":             "/dev/null",
		"AWS_SHARED_CREDENTIALS_FILE": "/dev/null",
		"AWS_ACCESS_KEY_ID":           "test",
		"AWS_SECRET_ACCESS_KEY":       "test",
		"AWS_REGION":                  "us-east-1",
		"AWS_DEFAULT_REGION":          "us-east-1",
		"AWS_ENDPOINT_URL":            "http://localhost.floci.io:4566",
		"AWS_ENDPOINT_URL_S3":         "http://s3.localhost.floci.io:4566",
		"AWS_EC2_METADATA_DISABLED":   "true",
		"CDK_DEFAULT_ACCOUNT":         "000000000000",
		"CDK_DEFAULT_REGION":          "us-east-1",
	} {
		if shell[name] != want {
			t.Errorf("%s = %q, want %q", name, shell[name], want)
		}
	}
}

func TestEnvKeepsAProxyAwayFromTheEmulator(t *testing.T) {
	shell := tetherShell(t, []string{"HTTPS_PROXY=http://proxy.example:3128", "NO_PROXY=internal.example"})
	want := "internal.example,localhost,127.0.0.1,.localhost.floci.io"
	if shell["NO_PROXY"] != want || shell["no_proxy"] != want {
		t.Errorf("NO_PROXY = %q, no_proxy = %q, want %q", shell["NO_PROXY"], shell["no_proxy"], want)
	}
}
