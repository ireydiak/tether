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

// The S3 address, and the AWS region and account the emulator stands in for.
const (
	S3Endpoint = "http://s3." + Hostname + ":" + Port
	Region     = "us-east-1"
	Account    = "000000000000"
)
