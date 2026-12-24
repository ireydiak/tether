# Agreed design decisions

Agreed with the owner on 2026-12-24, before any spec was written. Terms are in `../GLOSSARY.md`, reasons for the larger choices in `adr/`, emulator behaviour in `milestone-1-findings.md`.

## Scope

- A Go CLI for one team, opinionated, possibly open source later.
- Infrastructure is read from the team's AWS CDK app (TypeScript). Configuration is YAML.
- Services: API Gateway (REST and WebSocket), Lambda, SQS, DynamoDB, S3, PostgreSQL behind RDS Proxy, Parameter Store, CloudFront, WAF. No streams, S3 event notifications, Lambda@Edge or CloudFront Functions in use.

## Order

- Local Mode is built first. The code leaves room for Live Mode without implementing it.
- PostgreSQL, RDS Proxy and database migrations come in a later round. What is written about them below still holds, but the first round does not include it.

## Commands

- `start`: Local Mode. Keeps local data between restarts, runs the database migration command named in the spec, updates running Lambdas when TypeScript is saved. `--seed <profile>` seeds as it starts.
- `start --profile <name>`: Live Mode. `--write` grants Write Access.
- `seed <profile>`: copies data and parameters into a running local environment. No row limit and no masking.
- `reset`: wipes local data.
- `test`: a new empty environment separate from `start`'s, migrated, runs the test command from the spec (real resources instead of mocks), then torn down. Refuses `--profile`.
- `run <workflow>`: runs a named list of commands from the YAML, typically TypeScript scripts, with endpoints, credentials and resource names as environment variables. Works with `--profile` under the same rules.

## Local Mode

- Parameters, including SecureString values, are seeded from a Cloud Profile or set by hand. Using production's third-party keys locally is accepted.
- Known Gaps are documented and printed at `start`: WAF is not enforced; CloudFront does not cache.

## Live Mode

- Compute and queues are local; Data Stores are real. Parameters and secrets are read from the Cloud Profile.
- Read-only by default. `--write` allows create and update, and DynamoDB batch writes even when they contain deletes. No other deletes, and no infrastructure changes.
- Only deployed resources are used. A missing one stops the run with its name. Nothing is created in AWS.
- Login is IAM Identity Center with shared profile names. Each account gets one role for developers to assume, narrowed by a session policy.
- PostgreSQL goes through RDS Proxy over Tailscale (assumed running; fail clearly if unreachable), using a read-only or a write database user.
- Triggers fired by writes are the developer's responsibility.
