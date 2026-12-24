// Command tether runs a team's AWS application on a developer's machine.
package main

import (
	"errors"
	"fmt"
	"maps"
	"os"
	"slices"

	"github.com/ireydiak/tether/internal/cdk"
	"github.com/ireydiak/tether/internal/childenv"
	"github.com/ireydiak/tether/internal/floci"
)

const usage = "Usage: tether <start|env>"

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) != 1 {
		return errors.New(usage)
	}
	switch args[0] {
	case "start":
		return start()
	case "env":
		fmt.Print(childenv.Shell(os.Environ()))
		return nil
	default:
		return errors.New(usage)
	}
}

func start() error {
	// The CDK CLI reads cdk.json from the current directory only.
	if _, err := os.Stat("cdk.json"); err != nil {
		return errors.New("This is not a CDK app: there is no cdk.json in the current directory.")
	}
	address, err := floci.Start()
	if err != nil {
		return err
	}
	fmt.Println("Floci is ready at", address)

	outputs, err := cdk.Deploy()
	if err != nil {
		return err
	}
	for _, stack := range slices.Sorted(maps.Keys(outputs)) {
		for _, key := range slices.Sorted(maps.Keys(outputs[stack])) {
			fmt.Printf("%s.%s = %s\n", stack, key, outputs[stack][key])
		}
	}
	return nil
}
