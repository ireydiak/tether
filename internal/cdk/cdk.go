// Package cdk runs the CDK CLI of the app being developed.
package cdk

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/ireydiak/tether/internal/childenv"
	"github.com/ireydiak/tether/internal/emulator"
)

// Outputs are stack outputs, by stack name and then output name.
type Outputs map[string]map[string]string

// run runs the app's own CDK CLI. Its progress and errors go to stderr, leaving stdout to Tether.
func run(args ...string) error {
	command := exec.Command("npx", append([]string{"--no", "--", "cdk"}, args...)...)
	command.Env = childenv.Environ(os.Environ())
	command.Stdin, command.Stdout, command.Stderr = os.Stdin, os.Stderr, os.Stderr
	err := command.Run()
	if errors.As(err, new(*exec.ExitError)) {
		return fmt.Errorf("cdk %s failed, see its output above: %w", args[0], err)
	}
	if err != nil {
		return fmt.Errorf("Could not run CDK: %w", err)
	}
	return nil
}

// Deploy bootstraps and deploys every stack of the CDK app in the current directory into the
// emulator.
func Deploy() (Outputs, error) {
	directory, err := os.MkdirTemp("", "tether-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(directory)
	outputsFile := filepath.Join(directory, "outputs.json")

	if err := run("bootstrap", "aws://"+emulator.Account+"/"+emulator.Region); err != nil {
		return nil, err
	}
	if err := run("deploy", "--all", "--require-approval", "never", "--outputs-file", outputsFile); err != nil {
		return nil, err
	}
	content, err := os.ReadFile(outputsFile)
	if err != nil {
		return nil, fmt.Errorf("Could not read the stack outputs: %w", err)
	}
	var outputs Outputs
	if err := json.Unmarshal(content, &outputs); err != nil {
		return nil, fmt.Errorf("Could not read the stack outputs: %w", err)
	}
	return outputs, nil
}
