# Local database and storage

The Compose stack binds exclusively to loopback. Run pnpm env:init once. It copies defaults when .env is absent and appends missing secrets without replacing configured values. Protect the file. Changing a password without rotating the existing volume credentials will prevent connections.

The PostgreSQL initialization script creates orbyte_echo and orbyte_echo_test with independent markers under echo_bootstrap. Keeping these outside public permits Prisma to deploy to an empty application schema. Both targets are checked before migration. Unmarked volumes are refused. Never bypass this by inserting markers into an unknown database.

The initial migration installs vector and creates workspaces and job_effects. The seed command creates two synthetic workspaces only in orbyte_echo_test. A foreign key binds each sample result to its workspace. The composite workspace and job key prevents replayed deliveries from producing duplicate results. Only the fake provider drafts a response. No messages are sent.

The local owner role is limited to this disposable stack. Membership, row policies and restricted customer runtime roles remain M01 work. Do not connect customer data.

Stop local containers with docker compose down. Leave volumes intact. After a migration fault preserve the data, inspect Prisma migration history and use a reviewed forward repair. The integration suite rehearses pg_dump and pg_restore into a separate disposable database and checks restored row counts.
