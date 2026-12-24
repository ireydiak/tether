// Package emulator says where the emulator is reached.
package emulator

const (
	// Hostname resolves to 127.0.0.1 and matches Floci's certificate.
	Hostname = "localhost.floci.io"
	Port     = "4566"
	// Loopback is the only address the emulator's ports are published on.
	Loopback = "127.0.0.1"
	Endpoint = "http://" + Hostname + ":" + Port
)
