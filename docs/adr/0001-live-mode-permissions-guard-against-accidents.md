# Live Mode permissions guard against accidents, not against intent

Developers may hold administrator access, so in Live Mode the tool narrows their own credentials to temporary ones carrying a restricting policy built into the tool: read-only by default, writes on opt-in, deletes and infrastructure changes never, except deletes inside a DynamoDB batch write, which are accepted so that batch writes stay usable. This is deliberately not a security boundary: a developer can change the code or use their own credentials directly, and we accept that.

## Considered Options

- Filtering calls inside the tool only: the application's own code calls AWS directly and would bypass it.
- A locked-down role that developers cannot get around: stronger, but needs account-level administration that accident prevention does not justify.

## Consequences

- IAM cannot limit SQL. PostgreSQL is reached through RDS Proxy, and read-only is enforced by the database user's own grants: one read-only user and one that can insert and update but not delete. The session policy only decides which of the two a session may connect as.
