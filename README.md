# Tether (working name)

Runs a team's AWS application on a developer's machine. See [GLOSSARY.md](GLOSSARY.md) for the
terms and [docs/design-decisions.md](docs/design-decisions.md) for where it is heading. Only the
first part of Local Mode exists so far.

Needs Docker, and Go 1.26 or later to build.

```sh
go install ./cmd/tether

cd path/to/your-cdk-app      # with its own dependencies installed, including aws-cdk
tether start                 # start Floci, bootstrap, deploy, print the stack outputs
eval "$(tether env)"         # point this shell's AWS CLI and SDKs at the emulator
```

`tether start` reuses the Floci it started. There is no stop command yet, and removing the
`tether` container leaves behind what Floci launched. To remove the containers too:

```sh
docker ps -aq --filter network=tether | xargs docker rm --force --volumes
```

Database volumes and networks Floci created remain; find them with
`docker volume ls --filter label=floci=true` and `docker network ls --filter label=floci=true`.

`TETHER_HEALTH_TIMEOUT_SECONDS` sets how long to wait for Floci to become healthy (default 90).

## Tests

`go test -count=1 -timeout 30m ./test` builds Tether and runs it against real Docker and the stand-in CDK app
in `test/testdata/stand-in` (Node and npm needed). The tests refuse to run while a `tether`
container exists, and remove what they create. Do not run another Floci at the same time: the
cleanup removes every Floci volume and network created during a test.
