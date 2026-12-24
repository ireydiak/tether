// Package floci runs the Floci emulator in Docker.
package floci

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/ireydiak/tether/internal/emulator"
)

const (
	image = "floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687"
	name  = "tether"
	// label marks a container with what it was started with, so that only a matching one is reused.
	label = "tether.config"

	removeHint = "Remove it with: docker rm --force --volumes " + name
)

// runOptions carries the settings the app needs; see docs/milestone-1-findings.md.
var runOptions = []string{
	"--network", name,
	"--publish", emulator.Loopback + ":" + emulator.Port + ":" + emulator.Port,
	"--volume", "/var/run/docker.sock:/var/run/docker.sock",
	"--env", "FLOCI_DOCKER_NETWORK=" + name,
	"--env", "FLOCI_HOSTNAME=" + emulator.Hostname,
	"--env", "FLOCI_SERVICES_CLOUDFORMATION_ALLOW_STUB_UNSUPPORTED_RESOURCE_TYPES=false",
	"--env", "FLOCI_SERVICES_RDS_ENDPOINTS_IN_VPC=true",
	"--env", "FLOCI_TLS_ENABLED=true",
	"--env", "FLOCI_DNS_SPOOF_AWS_ENDPOINTS=true",
}

var configHash = fmt.Sprintf("%x", sha256.Sum256([]byte(image+"\n"+strings.Join(runOptions, "\n"))))

// docker returns the trimmed stdout of a docker command. A failure carries docker's stderr.
func docker(args ...string) (string, error) {
	var stdout, stderr bytes.Buffer
	command := exec.Command("docker", args...)
	command.Stdout, command.Stderr = &stdout, &stderr
	if err := command.Run(); err != nil {
		if message := strings.TrimSpace(stderr.String()); message != "" {
			err = errors.New(message)
		}
		return "", err
	}
	return strings.TrimSpace(stdout.String()), nil
}

func checkDocker() error {
	_, err := docker("info")
	switch {
	case errors.Is(err, exec.ErrNotFound):
		return errors.New("Docker is not installed, or `docker` is not on your PATH.")
	case err != nil:
		return fmt.Errorf("Docker is not running. Start Docker and try again.\n%w", err)
	}
	return nil
}

type state int

const (
	absent state = iota
	stopped
	running
)

// inspect returns the state of the container and the config hash it was started with. It is only
// called once Docker is known to work, so a failure means there is no such container.
func inspect() (state, string) {
	format := fmt.Sprintf(`{{.State.Running}} {{index .Config.Labels %q}}`, label)
	output, err := docker("container", "inspect", "--format", format, name)
	if err != nil {
		return absent, ""
	}
	isRunning, startedWith, _ := strings.Cut(output, " ")
	if isRunning == "true" {
		return running, startedWith
	}
	return stopped, startedWith
}

func remove() {
	// Best effort: this only cleans up after a failure that is already being reported.
	_, _ = docker("rm", "--force", "--volumes", name)
}

func create() error {
	if _, err := docker("network", "inspect", name); err != nil {
		if _, err := docker("network", "create", name); err != nil {
			return fmt.Errorf("Could not start Floci: %w", err)
		}
	}
	args := append([]string{"run", "--detach", "--name", name, "--label", label + "=" + configHash}, runOptions...)
	if _, err := docker(append(args, image)...); err != nil {
		// `docker run` leaves the container behind when, for example, the port is taken.
		remove()
		return fmt.Errorf("Could not start Floci: %w", err)
	}
	return nil
}

func healthy() bool {
	client := http.Client{Timeout: 2 * time.Second}
	response, err := client.Get("http://" + emulator.Loopback + ":" + emulator.Port + "/_floci/health")
	if err != nil {
		return false
	}
	response.Body.Close()
	return response.StatusCode == http.StatusOK
}

func healthTimeout() (time.Duration, error) {
	value := os.Getenv("TETHER_HEALTH_TIMEOUT_SECONDS")
	if value == "" {
		return 90 * time.Second, nil
	}
	seconds, err := strconv.Atoi(value)
	if err != nil {
		return 0, fmt.Errorf("TETHER_HEALTH_TIMEOUT_SECONDS is not a number of seconds: %q", value)
	}
	return time.Duration(seconds) * time.Second, nil
}

func waitUntilHealthy(timeout time.Duration) bool {
	for deadline := time.Now().Add(timeout); time.Now().Before(deadline); time.Sleep(500 * time.Millisecond) {
		if current, _ := inspect(); current != running {
			return false
		}
		if healthy() {
			return true
		}
	}
	return false
}

// Start starts Floci, or reuses the one Tether already started, and returns its address once it
// is healthy.
func Start() (string, error) {
	timeout, err := healthTimeout()
	if err != nil {
		return "", err
	}
	if err := checkDocker(); err != nil {
		return "", err
	}

	current, startedWith := inspect()
	switch {
	case current == absent:
		if err := create(); err != nil {
			return "", err
		}
	case startedWith != configHash:
		return "", fmt.Errorf("The %q container was not started by this version of Tether. %s", name, removeHint)
	case current == stopped:
		return "", fmt.Errorf("A stopped %q container exists. %s", name, removeHint)
	}

	if !waitUntilHealthy(timeout) {
		// Not the docker helper: Floci logs to both stdout and stderr.
		logs, _ := exec.Command("docker", "logs", "--tail", "50", name).CombinedOutput()
		if current == absent {
			remove()
		}
		return "", fmt.Errorf("Floci did not become healthy. Its last log lines:\n%s", logs)
	}
	return emulator.Endpoint, nil
}
