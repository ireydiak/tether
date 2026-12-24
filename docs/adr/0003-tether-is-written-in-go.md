# Tether is written in Go

Tether ships to a team on Macs as a single binary and must stay simple to read, so it is written in Go, even though the applications it runs and their Workflow scripts are TypeScript.

## Considered Options

- Bash, or Go with Bash: credential handling, AWS APIs and process cleanup get hard to read in Bash. Bash utilities may be added later.
- TypeScript, like the applications: not chosen; it needs a Node runtime and install step to distribute. It was once assumed by mistake because this decision had not been written down.
