package test

import (
	"encoding/json"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"testing"
)

const image = "floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687"

// appDirectory is where `tether start` is run from.
func appDirectory(t *testing.T) string {
	return t.TempDir()
}

func failsWith(t *testing.T, got result, message string) {
	t.Helper()
	if got.status == 0 || !strings.Contains(got.stderr, message) {
		t.Fatalf("status %d, want a failure mentioning %q:\n%s", got.status, message, got.stderr)
	}
}

func TestStartSaysWhenDockerIsNotRunning(t *testing.T) {
	got := tether(t, appDirectory(t), []string{"DOCKER_HOST=unix:///nonexistent/docker.sock"}, "start")
	failsWith(t, got, "Docker is not running")
	failsWith(t, got, "nonexistent/docker.sock")
}

func TestStartSaysWhenDockerIsNotInstalled(t *testing.T) {
	got := tether(t, appDirectory(t), []string{"PATH=/nonexistent"}, "start")
	failsWith(t, got, "Docker is not installed")
}

func TestStartSaysWhenFlociNeverBecomesHealthy(t *testing.T) {
	ownTether(t)
	got := tether(t, appDirectory(t), []string{"TETHER_HEALTH_TIMEOUT_SECONDS=0"}, "start")
	failsWith(t, got, "Floci did not become healthy")
	if containerExists(t) {
		t.Error("the container was left behind")
	}
}

func TestStartWillNotReuseAContainerItDidNotConfigure(t *testing.T) {
	ownTether(t)
	docker(t, "run", "--detach", "--name", "tether", "--publish", "4566:4566", image)
	failsWith(t, tether(t, appDirectory(t), nil, "start"), "was not started by this version of Tether")
}

func TestStart(t *testing.T) {
	ownTether(t)
	got := tether(t, appDirectory(t), nil, "start")
	if got.status != 0 {
		t.Fatal(got.stderr)
	}
	if !strings.Contains(got.stdout, "http://localhost.floci.io:4566") {
		t.Errorf("no local address in:\n%s", got.stdout)
	}
	health, err := http.Get("http://127.0.0.1:4566/_floci/health")
	if err != nil || health.StatusCode != http.StatusOK {
		t.Fatalf("Floci is not healthy: %v %v", health, err)
	}

	var containers []struct {
		Config struct {
			Image string
			Env   []string
		}
		HostConfig struct {
			PortBindings map[string][]struct{ HostIp string }
		}
	}
	if err := json.Unmarshal([]byte(docker(t, "inspect", "tether")), &containers); err != nil {
		t.Fatal(err)
	}
	container := containers[0]
	if !regexp.MustCompile(`^floci/floci@sha256:[0-9a-f]{64}$`).MatchString(container.Config.Image) {
		t.Errorf("image is not pinned by digest: %s", container.Config.Image)
	}
	if len(container.HostConfig.PortBindings) == 0 {
		t.Error("no port is published")
	}
	for port, bindings := range container.HostConfig.PortBindings {
		for _, binding := range bindings {
			if binding.HostIp != "127.0.0.1" {
				t.Errorf("%s is published on %q", port, binding.HostIp)
			}
		}
	}
	for _, setting := range []string{
		"FLOCI_SERVICES_RDS_ENDPOINTS_IN_VPC=true",
		"FLOCI_TLS_ENABLED=true",
		"FLOCI_DNS_SPOOF_AWS_ENDPOINTS=true",
		"FLOCI_HOSTNAME=localhost.floci.io",
		"FLOCI_SERVICES_CLOUDFORMATION_ALLOW_STUB_UNSUPPORTED_RESOURCE_TYPES=false",
	} {
		if !slices.Contains(container.Config.Env, setting) {
			t.Errorf("missing %s", setting)
		}
	}
}
