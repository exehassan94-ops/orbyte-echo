# Local database and storage

The Compose stack binds exclusively to loopback. Run pnpm env:init once. It copies defaults when .env is absent and appends missing secrets without replacing configured values. Protect the file. Changing a password without rotating the existing volume credentials will prevent connections.

The PostgreSQL initialization script creates orbyte_echo and orbyte_echo_test with independent markers under echo_bootstrap. Keeping these outside public permits Prisma to deploy to an empty application schema. Both targets are checked before migration. Unmarked volumes are refused. Never bypass this by inserting markers into an unknown database.

The initial migration installs vector and creates workspaces and job_effects. The seed command creates two synthetic workspaces only in orbyte_echo_test. A foreign key binds each sample result to its workspace. The composite workspace and job key prevents replayed deliveries from producing duplicate results. Only the fake provider drafts a response. No messages are sent.

The local owner role is limited to this disposable stack. Use the restricted identity login for account and membership traffic. Use the separate worker login only for synthetic job effects. Do not connect customer data.

Stop local containers with docker compose down. Leave volumes intact. After a migration fault preserve the data, inspect Prisma migration history and use a reviewed forward repair. The integration suite rehearses pg_dump and pg_restore into a separate disposable database and checks restored row counts.

## Identity storage (M01.1)

Run `pnpm db:migrate` to apply the additive identity migration on both marked databases. The migration runner needs role creation rights on the isolated cluster. A single cluster-wide `echo_identity` role has no login. Select it inside each identity transaction with `SET LOCAL ROLE echo_identity`. It may read identity rows, register an email and password hash, update verification, password and the last accepted MFA step, and issue or delete token digests. It cannot grant privileges or edit MFA secrets. The API uses a separate NOINHERIT login, `echo_identity_login`. Run `pnpm env:init` to generate a distinct 48-character lowercase hexadecimal `ORBYTE_ECHO_IDENTITY_PASSWORD`. After both local targets migrate successfully, `pnpm db:migrate` provisions this cluster-wide password via an owner-only invoker function. To rotate, stop the API, replace only this value with a new random 24-byte hex secret in the ignored environment file, rerun migration, then restart the API. Never grant the login additional roles. Use independent clusters and credentials outside disposable local development.

Each account uses one normalized email across workspaces. Account verification conveys no workspace privileges. Only token digests are persisted for verification, reset and sessions. Enforce expiry when consuming tokens, even before cleanup. SQL constraints enforce token kinds and require a secret for privileged users.

### Local privileged provisioning

Use synthetic users only. A trusted operator must verify the account owner separately. Provision a unique random TOTP seed of at least 20 bytes through a protected channel and confirm a valid code before promotion. As a database administrator, in one transaction lock that verified account by ID for update, bind the raw seed as a bytea parameter, set `privileged` true and `last_step` to the confirmed step, then delete all of the account's token rows before committing. Revoke tokens again on factor replacement and demotion. Never include seeds in logs, shell history, fixtures or tickets. Seeds are readable in local database storage and backups. Require managed encryption and audited provisioning before enabling real accounts.

### Recovery

Roll the API back first, disable identity traffic and retain the additive tables and cluster role. For failed upgrades inspect Prisma history and apply a reviewed forward repair. Restore backups into a separate isolated database and validate row counts and privileges before switching. Provision the restricted role before restoring grants on a separate cluster. Revoke recovered sessions and recovery tokens before reopening access.

## Workspaces and membership (M01.2)

Migration `202612210003_workspaces` preserves existing workspace IDs and job effects. Existing workspaces initially have a one-member limit and Asia/Kolkata timezone. The migration grants no memberships to the synthetic workspaces. New workspaces require an owner membership in the same transaction as creation. The positive limit counts the owner. Serialize capacity decisions with a transaction advisory lock and recheck membership and limits after acquiring it.

One membership per user and workspace carries one of owner, administrator, manager, sales, analyst or billing. A partial unique index permits at most one owner. The API must prevent removing the last owner. Invitations exclude owner and store only a token digest, expiry instant, target role, normalized recipient address and inviter membership reference. Replacing an invitation invalidates its earlier digest. Removing an inviter cascades to their invitations in that workspace. Recheck expiry and recipient while consuming an invitation in the membership transaction.

### Row policies

After authenticating, select `echo_identity` transaction-locally. Use parameterized `set_config` calls with the local flag true. Supply canonical `echo.user_id` and `echo.email` from the verified session. With no selected workspace, reads can discover only that user's memberships, their joined workspaces and invitations matching their address. Discovery grants no writes. Set `echo.workspace_id` only from verified membership, a newly generated workspace ID or a validated invitation. An active scope also requires membership for roster and workspace reads under M01.3. The server remains responsible for role checks. Never accept arbitrary context values from requests. A missing or cleared context confers no access.

### Upgrade and recovery

Run `pnpm db:migrate` on marked targets. Verify workspace counts, defaults, owner uniqueness, invitation foreign keys and scope reset on a reused connection. The SQL migration owns check constraints, the partial owner index and policies beyond the Prisma models. Preserve these in future migrations. On rollback stop workspace writes and roll back the API. Retain existing rows and policies for a reviewed forward repair. Restore backups into an isolated cluster with the identity roles present and invalidate restored invitations before use.

## Membership enforcement and job isolation (M01.3)

Apply `202612210004_isolation` and the matching API together during a write pause. Run `pnpm env:init` to generate `ORBYTE_ECHO_WORKER_PASSWORD`, a distinct 24-byte random secret encoded in lowercase hex. Run `pnpm db:migrate` after both targets have been marked. The CLI checks the two role pairs and binds both passwords in one statement after both deployments. Keep migration credentials and API credentials out of worker processes.

The identity role cannot write memberships directly on creation or admission. Its workspace insert triggers owner assignment. The scoped invitation acceptance function locks the workspace, validates the recipient, inviter authority, privilege, expiry and capacity, and consumes the invitation alongside membership creation. Only a verified session may supply the actor settings. The database trusts the API to bind that identity and checks current membership independently of workspace selection. Privileged functions have a pinned search path and no public execution grants. The owner of those functions must retain access to underlying rows for nonrecursive policy checks.

Use `echo_worker_login` with `SET LOCAL ROLE echo_worker` in a transaction. Bind `echo.workspace_id` from the authorized job as a lowercase UUID. This role can read and insert only matching job effects. The identity role has no access to job effects. Test retrieval and replay with two tenants and reject mismatched inserts and writes outside a transaction scope.

On migration failure leave writes disabled, preserve the tables and deploy a reviewed forward repair. Do not run the earlier owner insertion code against the new trigger. Recreate both restricted role pairs before restoring grants into an isolated recovery cluster.

Changing privileged status, the MFA secret or verification state automatically deletes outstanding credentials via a transaction trigger. Rerun pnpm env:init before pnpm db:migrate and restart the API after upgrading.

## M02.3 dashboard

Run pnpm db:migrate before restarting the updated API. Migration 202612220001_dashboard adds workspace_profiles, workspace_notifications and notification_state under row-level security. The identity role uses the existing transaction-local workspace and actor. Only privileged owners and administrators can change profiles. Profile updates compare the submitted version and generate a fresh UUID. Activity events contain generic text only. Member read and clear positions advance monotonically and cascade away on removal. The API returns at most 50 uncleared messages per read. This is a display bound, not a retention policy. To roll back application code, leave the additive tables in place. Removing them requires a separate reviewed migration and backup.

## M03.1 monthly plan versions

Apply 202612220002_checkout via pnpm db:migrate before starting the updated API. The migration seeds immutable Basic and Premium version 1. Configure future limits with a new higher version and update the corresponding offers and comparison tests. Prices are integer paise. The runtime cannot write plan records. A successful fake checkout is one immutable row referencing the selected plan version. The end is one calendar month after the start in UTC. Workspace and request UUID form the replay key. The transaction advisory lock serializes checkout and seat decisions. A trigger rejects overlapping periods.

Only a privileged owner can insert or read scoped receipts. Member access uses active_limits without exposing request identifiers. Invitation acceptance rechecks the same period under the existing definer function. An expired or missing subscription permits only the existing owner seat. Preserve existing rows on downgrade. The old member_limit column remains for compatibility and cannot override plan enforcement. Roll back the application only with simulated checkout disabled and stop new invitations until restoring compatible capacity checks. Do not delete billing history.

## M03.2 migration 202612220003_lifecycle

Run pnpm db:migrate before restarting the local API. The transaction backfills invoices and monthly_grants for each existing simulated checkout and installs the issuance trigger for new months. Workspace-scoped keys make issuance unique. Read billing_terms and current_terms through owner row policies. The restricted membership functions use current_terms for grace and refund decisions. Original grants remain immutable, including after refund. Only paid, unexpired and unrefunded terms can carry unexpired minutes. Never sum historical grants as a balance.

The API login calls apply_billing_event only after signature verification. The workspace role can instead call cancel_renewal after an owner check. Event and term changes share a workspace transaction lock. Each accepted event UUID binds to its original invoice and action. Separate delivery IDs may record the same action without repeating its effect. Preserve all three append-only tables. If rollback is necessary, disable intake and checkout, suspend billing-dependent operations and restore compatible reads before resuming. Older binaries ignore refund state.

## M03.3 sandbox reservation

Migration 202612220004_sandbox creates sandbox_orders under owner row policies. The partial unique index restricts pending orders to one per workspace. Both internal reference and provider link ID are globally unique. A reservation commits before network I/O. On return the API reacquires the workspace lock and revalidates the session and owner. Terminal updates are final. Verification writes the paid month using the reference as request ID in the existing simulated checkout table. The same transaction issues its invoice and grant. No production ledger entries exist.

Disabling the flag preserves pending orders and prevents simulated checkout from replacing them. Re-enable with the same test account to reconcile. Preserve history during rollback. Do not deploy an older checkout writer over unresolved orders.

## M04.1 migration 202612220005_wallet

Run pnpm db:migrate with compatible API binaries. Each monthly grant creates a credit bucket in its existing transaction. Existing grants are backfilled once. A composite foreign key pins each included bucket to its workspace and invoice. The balance view hides unused expired or refunded units and retains outstanding holds and actual consumption. Purchased credits have no expiry. Expiring credits are allocated by nearest expiry then creation time and UUID. Releasing a hold never extends the source expiry.

Rate versions, buckets, operations and allocation rows are append-only. The workspace transaction lock serializes financial writes against subscription changes. Each operation stores actor, payload, result and timestamp. A partial unique index permits one terminal operation per hold. Each entry changes held, consumed or adjusted units. Available units equal opening credits plus adjustments less held and consumed while eligible. Preserve unresolved holds on timeouts and across restarts. To roll back, suspend wallet writers and retain all history. Reconcile before resuming. Never reset balances or delete old entries.

## M04.2 migration 202612220006_controls

Apply pnpm db:migrate with wallet writers stopped. Wallet controls use one workspace key, an optimistic version and a threshold latch. An immutable pack invoice creates one purchased bucket in its own transaction. The invoice and bucket share a UUID within the workspace. The account lock serializes purchases and reservations with subscription and limit changes. The voice_spend view sums settled paise in the current India calendar month plus all still-open reservations. Replays are excluded.

Run pnpm reconcile for a single repeatable local sweep using the existing restricted worker login. Each workspace uses its own transaction and lock. The worker checks purchased units against invoices and ledger consumption against pinned costs. It flags unresolved provider responses and holds at least one hour old. Confirmed terminal actions close unconfirmed reviews on the next run. Discrepancies remain for investigation. A sweep never charges, grants, releases or redials. One workspace failure rolls back separately and causes a nonzero exit after processing the rest. Retry the command after fixing the cause.

To roll back, stop top-ups and holds first. Older writers cannot enforce limits. Keep invoices, reviews and ledger data intact.

## M04.3 · Usage statement

The read-only statement groups ledger splits by original operation under workspace row policies. It removes only available units at refund or expiry and ignores later releases into closed buckets. Replay and review records do not move credit. No migration or backfill required.

## M05.1 · CRM

Migration 202612220007_crm adds companies, leads (contact and current deal) and append-only lead_events with scoped keys and row policies. Email and phone are independently unique within a workspace. Updates rotate versions and journal stage and owner. Removing or restricting a member detaches assignments. Roll back the app first and preserve these tables for recovery.

## M05.2 · Contact permissions

Migration 202612220008_permissions adds consents, withdrawals and suppressions. Workspace composite keys prevent foreign lead or consent references. The restricted role may insert and read scoped rows only. Row policies require an authorized actor and bind new evidence to active CRM recipients. Lead identifiers persist across duplicate imports. Restore all three tables with leads. Preserve stop records and keep delivery disabled on rollback.

## M05.3 · Contact policy

Migration 202612220009_policy adds workspace call_start and call_end plus append-only policy_decisions with scoped foreign keys and row policies. The API serializes review changes under the workspace lock. Sequence numbers determine the latest review. Audit pages combine original grants, withdrawals and suppressions with logged previews and review transitions. Roll back the application first, retaining decisions and keeping outreach disabled.

## M06.1 · Discovery

Migration 202612230001_discovery adds discovery_runs with a workspace and request primary key, actor, immutable filters, capped observations, source snapshots and an ordered history index. The identity role can read and insert under workspace, privilege and active-plan policies. Inserts additionally match the session actor. The workspace transaction lock serializes duplicate requests. The database checks raw source count against used and budget. On rollback restore the prior application and retain the additive table for replay. No migration deletes CRM or permission records.

## M06.2 · Website evidence

Migration 202612230002_website adds website_evidence under workspace row policies. Its key follows the exact discovery business name, city and sector within a workspace. The workspace lock serializes capture and removal. Removal clears the entire JSON payload, retaining the business key, actor IDs and timestamps to prevent recapture across searches. The runtime role cannot restore the payload or delete the marker. Directory observations and other workspaces remain intact. Existing backups are separate and may predate removal. Roll back the application while retaining the additive table and removal markers.

## M06.3 · Recommendations and pitch previews

Migration 202612230003_recommendations links one current recommendation to each website report by workspace, business, city and sector. Restricted-role access requires visible, active evidence. The workspace lock, unique key and version check reject racing writers. Saves record the editor and timestamp. A trigger purges the recommendation before the website removal marker is written. Retain the additive migration during application rollback to preserve deletion behavior.

## M07.1 · Assistant publishing

Migration 202612230004_assistants adds assistant_limit() and assistant_versions. Workspace, assistant UUID and revision identify a publication. The version UUID is unique per workspace and assistant. The API holds the workspace lock while comparing versions and counting distinct published assistants. Current terms and management rights gate row access. The identity role can only read and append, with the current actor recorded. JSONB stores the approved snapshot. Roll back the application first and retain data. Restore a tested backup in isolation if schema recovery is required.

## M07.2 · Published knowledge search

Migration 202612230005_passages backfills only current publications. A restricted trigger atomically replaces the assistant’s passage rows on publish. Row policies, a workspace-scoped composite foreign key and a read-only runtime grant isolate indexed text. Each passage UUID remains stable for that publication. The GIN index covers normalized terms. Historical profiles keep their approved text under the M07.1 retention decision. Roll back clients first and retain the projection for forward recovery. Rebuild from current heads in isolation if required.

## M07.3 · Command planner

Migration 202612240001_planner adds assistant_plans and assistant_plan_approvals. A plan references one assistant publication, the actor, the registered tool, the amount, the integer paise cost, the pinned tariff version, the outcome and its reasons. Table checks tie each state to its tool, cost and reasons. Approvals have one row per plan and the same workspace and plan key. Row policies scope both tables to the workspace, require the recorded actor and limit chargeable plans and approvals to the owner. Update and delete triggers make both tables append-only. The identity role can only read and insert. Roll back the application first and retain data. Restore a tested backup in isolation if schema recovery is required.
