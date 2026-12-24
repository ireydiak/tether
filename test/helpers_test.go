// Package test drives the built tether binary, the way a developer does.
package test

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

var binary string

func TestMain(m *testing.M) {
	directory, err := os.MkdirTemp("", "tether-test-")
	if err != nil {
		panic(err)
	}
	binary = filepath.Join(directory, "tether")
	build := exec.Command("go", "build", "-o", binary, "../cmd/tether")
	build.Stdout, build.Stderr = os.Stdout, os.Stderr
	if err := build.Run(); err != nil {
		panic(err)
	}
	code := m.Run()
	os.RemoveAll(directory)
	os.Exit(code)
}

type result struct {
	status         int
	stdout, stderr string
}

// tether runs the binary in dir with the given variables added to this process's environment.
func tether(t *testing.T, dir string, env []string, args ...string) result {
	t.Helper()
	var stdout, stderr bytes.Buffer
	command := exec.Command(binary, args...)
	command.Dir = dir
	command.Env = append(os.Environ(), env...)
	command.Stdout, command.Stderr = &stdout, &stderr
	err := command.Run()
	var exit *exec.ExitError
	if err != nil && !errors.As(err, &exit) {
		t.Fatal(err)
	}
	return result{command.ProcessState.ExitCode(), stdout.String(), stderr.String()}
}

func docker(t *testing.T, args ...string) string {
	t.Helper()
	output, err := exec.Command("docker", args...).Output()
	if errors.As(err, new(*exec.ExitError)) {
		t.Fatalf("docker %v: %s", args, err.(*exec.ExitError).Stderr)
	} else if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(string(output))
}

func dockerList(t *testing.T, args ...string) []string {
	t.Helper()
	return strings.Fields(docker(t, args...))
}

func containerExists(t *testing.T) bool {
	t.Helper()
	return docker(t, "ps", "-aq", "--filter", "name=^tether$") != ""
}

// ownTether hands the test the "tether" container. It refuses to take over a developer's, and
// when the test ends removes Floci and every container, volume and network running it created.
func ownTether(t *testing.T) {
	t.Helper()
	if containerExists(t) {
		t.Fatal(`A "tether" container already exists. Remove it before running the tests.`)
	}
	floci := []string{"-q", "--filter", "label=floci=true"}
	volumes := dockerList(t, append([]string{"volume", "ls"}, floci...)...)
	networks := dockerList(t, append([]string{"network", "ls"}, floci...)...)

	t.Cleanup(func() {
		containers := dockerList(t, "ps", "-aq", "--filter", "network=tether")
		containers = append(containers, dockerList(t, "ps", "-aq", "--filter", "name=^tether$")...)
		slices.Sort(containers)
		if containers = slices.Compact(containers); len(containers) > 0 {
			docker(t, append([]string{"rm", "-f", "-v"}, containers...)...)
		}
		if docker(t, "network", "ls", "-q", "--filter", "name=^tether$") != "" {
			docker(t, "network", "rm", "tether")
		}
		for _, network := range dockerList(t, append([]string{"network", "ls"}, floci...)...) {
			if !slices.Contains(networks, network) {
				docker(t, "network", "rm", network)
			}
		}
		for _, volume := range dockerList(t, append([]string{"volume", "ls"}, floci...)...) {
			if !slices.Contains(volumes, volume) {
				docker(t, "volume", "rm", volume)
			}
		}
	})
}

// standIn is the stand-in CDK app, with its dependencies installed.
func standIn(t *testing.T) string {
	t.Helper()
	directory := filepath.Join("testdata", "stand-in")
	if _, err := os.Stat(filepath.Join(directory, "node_modules")); err != nil {
		install(t, directory)
	}
	return directory
}

func install(t *testing.T, directory string) {
	t.Helper()
	command := exec.Command("npm", "ci", "--no-audit", "--no-fund")
	command.Dir = directory
	if output, err := command.CombinedOutput(); err != nil {
		t.Fatalf("npm ci in %s: %s", directory, output)
	}
}
