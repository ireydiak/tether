# Tether (working name)

Runs a team's AWS application on a developer's machine. See [GLOSSARY.md](GLOSSARY.md) for the terms.

Needs Docker and Node 22.18 or later.

```sh
npm install && npm run build && npm link

cd path/to/your-cdk-app      # with its own dependencies installed, including aws-cdk
tether up                    # start Floci, bootstrap, deploy, print the stack outputs
eval "$(tether env)"         # point this shell's AWS CLI and SDKs at the emulator
```

`tether up` reuses a running Floci. To remove it: `docker rm --force --volumes tether`.

`TETHER_HEALTH_TIMEOUT_SECONDS` sets how long to wait for Floci to become healthy (default 90).

## Tests

`npm test` runs Tether against real Docker and the stand-in app in `test/fixtures/stand-in`.
It refuses to run while a `tether` container exists, and removes what it creates.
To run one file: `npm run build && node --test test/env.test.ts`.
