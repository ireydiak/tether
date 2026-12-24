// Command tether runs a team's AWS application on a developer's machine.
package main

import (
	"errors"
	"fmt"
	"os"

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
	address, err := floci.Start()
	if err != nil {
		return err
	}
	fmt.Println("Floci is ready at", address)
	return nil
}
