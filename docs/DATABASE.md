# Local database and storage

The Compose stack binds exclusively to loopback. Run pnpm env:init once. It copies defaults when .env is absent and appends missing secrets without replacing configured values. Protect the file. Changing a password without rotating the existing volume credentials will prevent connections.

The PostgreSQL initialization script creates orbyte_echo and orbyte_echo_test with independent markers under echo_bootstrap. Keeping these outside public permits Prisma to deploy to an empty application schema. Both targets are checked before migration. Unmarked volumes are refused. Never bypass this by inserting markers into an unknown database.

The initial migration installs vector and creates workspaces and job_effects. The seed command creates two synthetic workspaces only in orbyte_echo_test. A foreign key binds each sample result to its workspace. The composite workspace and job key prevents replayed deliveries from producing duplicate results. Only the fake provider drafts a response. No messages are sent.

The local owner role is limited to this disposable stack. Membership, row policies and restricted customer runtime roles remain M01 work. Do not connect customer data.

Stop local containers with docker compose down. Leave volumes intact. After a migration fault preserve the data, inspect Prisma migration history and use a reviewed forward repair. The integration suite rehearses pg_dump and pg_restore into a separate disposable database and checks restored row counts.

## Identity storage (M01.1)

Run `pnpm db:migrate` to apply the additive identity migration on both marked databases. The migration runner needs role creation rights on the isolated cluster. A single cluster-wide `echo_identity` role has no login. Select it inside each identity transaction with `SET LOCAL ROLE echo_identity`. It may read identity rows, register an email and password hash, update verification, password and the last accepted MFA step, and issue or delete token digests. It cannot grant privileges or edit MFA secrets. The API uses a separate NOINHERIT login, `echo_identity_login`. Run `pnpm env:init` to generate a distinct 48-character lowercase hexadecimal `ORBYTE_ECHO_IDENTITY_PASSWORD`. After both local targets migrate successfully, `pnpm db:migrate` provisions this cluster-wide password via an owner-only invoker function. To rotate, stop the API, replace only this value with a new random 24-byte hex secret in the ignored environment file, rerun migration, then restart the API. Never grant the login additional roles. Use independent clusters and credentials outside disposable local development.

Each account uses one normalized email across workspaces. Account verification conveys no workspace privileges. Only token digests are persisted for verification, reset and sessions. Enforce expiry when consuming tokens, even before cleanup. SQL constraints enforce token kinds and require a secret for privileged users.

### Local privileged provisioning

Use synthetic users only. A trusted operator must verify the account owner separately. Provision a unique random TOTP seed of at least 20 bytes through a protected channel and confirm a valid code before promotion. As a database administrator, in one transaction lock that verified account by ID for update, bind the raw seed as a bytea parameter, set `privileged` true and `last_step` to the confirmed step, then delete all of the account's token rows before committing. Revoke tokens again on factor replacement and demotion. Never include seeds in logs, shell history, fixtures or tickets. Seeds are readable in local database storage and backups. Require managed encryption and audited provisioning before enabling real accounts.

### Recovery

Roll the API back first, disable identity traffic and retain the additive tables and cluster role. For failed upgrades inspect Prisma history and apply a reviewed forward repair. Restore backups into a separate isolated database and validate row counts and privileges before switching. Provision the restricted role before restoring grants on a separate cluster. Revoke recovered sessions and recovery tokens before reopening access.
