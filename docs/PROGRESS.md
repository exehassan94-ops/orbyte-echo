# Orbyte Echo progress

## Current checkpoint

M00 approved including the M00.2 shell. M00.1–M00.3 passed locally. M00.4 passed hosted verification. M01 approved. M01.1 verified on draft PR #2. M01.2 verified on [draft PR #3](https://github.com/exehassan94-ops/orbyte-echo/pull/3). M01.3 verified on [draft PR #4](https://github.com/exehassan94-ops/orbyte-echo/pull/4). M01 complete on the review branch. M02.1 verified on [draft PR #5](https://github.com/exehassan94-ops/orbyte-echo/pull/5). M02.2 reviewed on [draft PR #6](https://github.com/exehassan94-ops/orbyte-echo/pull/6). M02.3 on [draft PR #7](https://github.com/exehassan94-ops/orbyte-echo/pull/7). M03.1 verified on [draft PR #8](https://github.com/exehassan94-ops/orbyte-echo/pull/8). M03.2 verified on [draft PR #9](https://github.com/exehassan94-ops/orbyte-echo/pull/9). M03.3 verified in Razorpay Test Mode. M04.1 verified on [draft PR #11](https://github.com/exehassan94-ops/orbyte-echo/pull/11). M04 complete on [draft PR #13](https://github.com/exehassan94-ops/orbyte-echo/pull/13). M05 complete on [draft PR #16](https://github.com/exehassan94-ops/orbyte-echo/pull/16). M06.1 simulation verified on [draft PR #17](https://github.com/exehassan94-ops/orbyte-echo/pull/17). M06.2 verified on [draft PR #18](https://github.com/exehassan94-ops/orbyte-echo/pull/18). M06.3 verified on [draft PR #19](https://github.com/exehassan94-ops/orbyte-echo/pull/19). M07.1 verified on [draft PR #20](https://github.com/exehassan94-ops/orbyte-echo/pull/20). M07.2 verified on [draft PR #21](https://github.com/exehassan94-ops/orbyte-echo/pull/21). M07.3 verified locally on a draft PR (hosted verification pending). M05.2 verified on [draft PR #15](https://github.com/exehassan94-ops/orbyte-echo/pull/15). M05.1 verified on [draft PR #14](https://github.com/exehassan94-ops/orbyte-echo/pull/14). See the verification record below. [Specification](../README.md) · [Instructions](../AGENTS.md) · [Architecture](ARCHITECTURE.md) · [Testing](TESTING.md) · [Decisions](DECISIONS.md)

Status key — [ ] Pending, [~] In progress, [x] Completed and verified, [!] Blocked, [F] Failed testing.

- [x] Initial inspection. The only input was a single Markdown specification, 33,577 bytes. No applicable AGENTS.md, Git metadata, source, configurations, lockfile, CI, existing dependencies or tests. Git status and rev-parse exited 128 outside a repository. No tracked baseline or uncommitted diff can be inferred.
- [x] Read the complete design and roadmap. Use README.md as canonical and keep the double-extension copy synchronized. No product behavior has been verified.
- [x] Owner approved M00. Git origin matches exehassan94-ops/orbyte-echo.
- [x] Docker Engine 29.10.2 and Compose 5.8.1 reached the local WSL 2 stack.
- [x] Main requires Orbyte Echo verification with strict status checks including administrators. [Draft PR](https://github.com/exehassan94-ops/orbyte-echo/pull/1) remains unmerged.
- [x] [Intentional rejection](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50785046844) at 6f3e2a0 failed test:unit with exit 1. Removed only the temporary assertion.

Detected Git 2.56.1.windows.2, Node v26.15.0, npm 11.21.3 and pnpm 11.25.0. M00.1 uses isolated Node 24.24.0 and pnpm 11.25.0. Turbo and Playwright belong in the project when needed. PostgreSQL with pgvector, Redis and private storage should run through Compose. No provider credentials are needed for M00.

## M00 approved scope

Each row is a separate implementation with review, documentation and all then-available checks before proceeding.

| Item | Deliverable | First failure and acceptance |
|---|---|---|
| [x] 1 | Establish Git baseline if needed, pnpm workspace, Turbo, strict TypeScript, formatting, tool pins, lockfile, ignore rules, safe .env.example, config validation and basic CI | Prove an invalid configuration fails. Reject shared database targets and live CI settings. Verify valid fake defaults and reproducible frozen install. Report before expanding. |
| [x] 2 | Minimal accessible web shell, API, /health/live and /health/ready, OpenAPI client and browser smoke test | First observe missing probe or failed connection. Check response contracts, client consistency, browser success and failure states against production builds. |
| [x] 3 | Compose PostgreSQL with pgvector, Redis, private object storage, migrations, two fictional workspaces, fake adapters and sample queued job | Reject unsafe seed targets. Prove migration and seed repeatability, storage access, Redis outage and recovery, and one effect on replay. |
| [x] 4 | Implemented-suite manifest, ordered root verification, artifact capture and required branch checks | Prove missing, empty, focused, skipped and failing checks are rejected. Run the clean-checkout demonstration in the testing plan and capture CI failure and recovery. |

Proposed staffing when needed — tooling engineer owns workspace and CI, API engineer owns probes and contract, frontend engineer consumes the agreed client, infrastructure engineer owns disposable dependencies, independent QA reviews negative controls and recovery. Lead coordinates one item at a time and verifies integrated evidence.

## Roadmap inventory

M00 verified through M00.4 on the review branch. Each milestone needs separate approval.

- [x] M00 · Reproducible foundation
- [x] M01 · Identity and tenant isolation
- [x] M02 · Website and customer dashboard
- [x] M03 · Subscriptions and payments
- [x] M04 · Wallet and cost controls
- [x] M05 · CRM and contact permissions
- [x] M06 · Discovery and business research (synthetic sources)
- [~] M07 · Assistant builder and grounded responses
- [~] M08 · Browser voice playground
- [ ] M09 · Telephony and campaign execution
- [ ] M10 · Appointments and follow-ups
- [ ] M11 · Commercial release
- [ ] M12 · Advanced automation and channels
- [ ] M13 · Developer and agency platform

## Frontend planning

- [x] Recorded the [frontend design](FRONTEND_DESIGN.md) and [animation plan](ANIMATION_GUIDE.md). Reviewed public homepage HTML and CSS only. At M00 all frontend steps were pending. The shell uses shared tokens and an SVG illustration. See M02 for current public routes.
- [x] Owner approved the smoke shell. Reviewed the rendered Orbyte Server reference in isolated Edge before implementation.

## Verification record

### M01.1 — Identity API

- [x] Registration, password-bound verification, sign-in, privileged TOTP, session replacement, rotation, logout and password recovery. Initial HTTP test failed with 404, missing identity module confirmed. Token-only verification regression failed before password binding.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50790905640) passed all ten gates. 50 unit, 3 integration, 17 contract, 9 browser and 8 critical tests passed. Identity service coverage 100% lines and 96.23% branches. API contract suite coverage 97.67% lines and 92.52% branches. Local migrations and restricted-login denial verified. [Draft PR #2](https://github.com/exehassan94-ops/orbyte-echo/pull/2) stacks on the unmerged foundation. Simulated delivery and operator-provisioned MFA only.

### M01.2 — Workspaces and roles

- [x] M01.2 workspaces, memberships, roles and invitations. Initial HTTP check returned 404 instead of 401. Independent review identified administrator invitation revocation that could report success without deleting the invite. Regression included.
- [x] Initial CI caught OpenAPI name-schema drift. [Corrected run](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50793466131) passed all gates at 953a36e with 50 unit, 4 integration, 20 contract, 9 browser and 8 critical tests. Service integration coverage 100% lines and 97.48% branches. Applied additive local migrations and confirmed the restricted login reads no unscoped tenant rows in either target.
### M01.3 — Tenant isolation

- [x] HTTP membership and role checks, PostgreSQL policies, worker login, private member export, search and server-managed Socket.IO subscriptions. Initial failures included missing HTTP route and unscoped worker writes. Independent review reproduced a surviving session after MFA changes. Applied a revocation trigger and confirmed the same local rollback probe now passes.
- [x] [CI at 38ef072](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50800853919) passed after correcting the export expectation for an already changed role. All ten gates passed. 51 unit, 4 integration, 24 contract, 9 browser and 11 critical checks including repeated live regressions. Service integration coverage 99.54% lines, 95.68% branches. API coverage 96.07% lines, 92.42% branches. GitGuardian passed. Both local targets migrated.
- [x] Demo in [testing](TESTING.md#m01-acceptance-demo) covers live delivery and disconnect, revoked HTTP access, tenant denials, worker scope, expired links, storage and one-connection pool reuse.
- [x] M01 API checkpoint. Simulated delivery, operator provisioning, single-process events and local storage remain development limitations.


### M00.4 — PASS on GitHub Actions

- [x] Clean checkout at da3e16f. [Recovery run](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50786058608) passed all ten gates after the deliberate failure and a correction for grouped Turbo logs. Strict main protection verified via GitHub API and required PR check. Merge remains pending.
- [x] 48 unit, 2 integration, 11 contract, 9 browser and 8 critical tests passed. No skipped or failed cases. Real Redis outage and recovery, job replay, private storage and isolated test seed exercised. No additional language services registered.
- [x] Seven workspace type checks and builds passed. Tooling coverage 96.11% lines and 96.20% branches. Verified verification-1 and builds-1 uploads. Artifacts expire after seven days. Only redacted event timelines may leave a failed browser job.
- Review remains scoped to the foundation. Authentication, tenant access rules and billing are future milestones. No paid providers or customer data involved.

### M00.3 — PASS locally

- 57 tests passed, 0 failed and 0 skipped in final independent suites. All seven production builds succeeded uncached. The final 21-task regression rechecked types, units and contracts and reused those seven builds.
- The first browser runner also discovered Node integration files, which collided with occupied development ports despite successful browser assertions. Restricted Playwright discovery to spec files. Verified nine listed cases and nine passes against the Compose-backed API, including eight viewport widths, keyboard and failure recovery. The real integration suite passed separately using fresh disposable volumes.
- Development Compose services remain healthy. Test web and API listeners were released for manual startup. Run pnpm start with pinned tools from the project root. No new commit or deployment.

- Preserved the working tree on chore/m00-1-foundation at base 23eb4bf. Repaired stale generated dependency links after the directory rename. WSL 2 and the local Docker engine respond. Compose config, frozen install, peer compatibility, configuration, formatting, lint, strict type checks and Prisma schema validation passed.
- Pinned RustFS 1.1.0 by digest after MinIO returned 404. All three services became healthy. The first real migration failed P3005 because the safety marker occupied public. Moved markers into echo_bootstrap and added a regression. Verified the generated secret file is ignored and repeated initialization preserves values.
- Database and worker specialists supplied the packages. Lead review identified unsafe remote sample targets. The new safety test failed before restricting worker URLs to local Redis and the test database. Independent review found no additional blockers. Documentation review identified missing CI browser seeding, now added.
- pnpm test:unit passed 35, test:contract passed 11, test:integration passed 2, including real fresh migrations and repeat seeding, pgvector, foreign keys, private storage and denial of anonymous retrieval, Redis interruption (503 ready, 200 live), recovery, concurrent duplicate work with one result per workspace, separate backup restore and disposable volume cleanup. Earlier Vitest worker timeout resolved under reduced concurrency. Measured package coverage minimums 97.12% lines and 94.73% branches. Local logs under .local-tools/hb-*.log.
- Development Compose project migrated separately. Test database seeded. No external providers, cloud accounts or customer data used. Hosted CI and protected branch verification remain pending.

### M00.2 — PASS locally

- Final integrated run on Node 24.24.0 and pnpm 11.25.0 with CI=true. pnpm config:check, format:check, lint, typecheck, test:unit, test:contract, build and test:e2e exited 0. Four production builds ran uncached before the browser measurement fix and were reused after the test-only correction. Confirmed pnpm start through the web readiness proxy and stopped both processes.
- 36 passed, 0 failed, 0 skipped. Configuration 17, components 3, HTTP and client contracts 7, Playwright 9. Measured lines 100% per suite. Branches 100% configuration and contracts client, 94.73% web, 90.48% API. Source maps exclude compiler helpers.
- Chromium tested 320, 375, 768, 1024, 1366, 1440, 1920 and 2560px with WebGL disabled. Screenshots under test-results. Keyboard retry, layout stability, offline recovery, console and palette checks passed. Reduced motion at 375px. Axe found no serious or critical issues at 375 and 1440px. Readiness currently reflects API initialization only.

- Base 23eb4bf with uncommitted M00.1 foundation preserved. API and contract specialists owned apps/api and packages/contracts. Lead implemented apps/web, root scripts, Playwright, CI, dependencies and docs. Windows, Node 24.24.0, pnpm 11.25.0, fake mode, no schema changes. See [API](API.md).
- First request to port 4000 failed with ECONNREFUSED. Agent tests initially lacked compiled API and generated client. An intentionally modified generated fixture failed comparison. The initial API branch result included generated decorator helpers. Enabled source maps, added bounded readiness and regression cases for stalled and throwing checks. Fixed missing globals and layout-shift types. Vitest uses thread workers after sandbox fork startup timed out.
- Mobile shift measurement recorded 0.328 during Chromium full-page capture. Preserved first failure locally in .local-tools/375-first-failure.zip. Reproduced with repeated instrumented runs. Measure after two frames at the actual viewport before the screenshot resizes it. The same 0.1 limit passed 10 consecutive 375px runs.
- Frozen offline install and peer checks exited 0. No real providers or external infrastructure used. Hosted Actions unverified.

### M00.1 — PASS locally

- Base 23eb4bf, branch chore/m00-1-foundation. Root toolchain, shared configs, lockfile, ignore rules, .env.example, packages/config and .github/workflows/foundation.yml. No migration or provider access.
- Initial node --test failed on missing validator. Setting the test URL to the development database made the CLI exit 1 as intended. Removed the temporary override and observed exit 0. Independent review reproduced a Windows mixed-case bypass. Regression initially failed (16 passed, 1 failed). Reject noncanonical prefixed keys. Replaced unsupported ESLint and resolved peer mismatch.
- Windows, Node 24.24.0, pnpm 11.25.0, fake mode. Fresh temporary source copy with reused package store passed pnpm install --frozen-lockfile. Workspace and fresh copy passed pnpm peers check, config:check, format:check, lint, typecheck, test:unit and build (exit 0). 17 passed, 0 failed, 0 skipped. Both source files reached 100% line and branch coverage. Build emits configuration JS and declarations only.
- Hosted Actions unverified. No app, database, integration or browser suite yet. Aggregate verification and branch enforcement belong to M00.4.

### Earlier documentation checks

- [x] Orbyte Echo identity and communication update. Repository and package naming target is orbyte-echo. PowerShell verified nine documents, 40 links, 11 prefixed settings, palette, pricing, roadmap and absence of obsolete names. Git diff whitespace check passed. Application checks unavailable. Pre-M00 remains unchanged.

- [x] Owner pricing revision — Basic ₹399/month and Premium ₹599/month only. Usage packs remain separate. Initial obsolete-plan check failed as expected. PowerShell validation passed (exit 0) across seven documents, both README hashes, pricing, allowances, 26 links, 14 milestones and 10 gates.

- [x] Governance checkpoint PASS. PowerShell Get-FileHash and Get-Content with path, formatting and consistency assertions exited 0. Six canonical documents checked, 20 links and anchors resolved, original SHA-256 matched, all 14 milestone names pending and all 10 planned gate commands in README order. No failed or skipped documentation checks. The script manifest comparison awaits M00.

Documentation only. Initial presence check rejected the missing governance files as expected. No package manifest or repository checker exists. No application test, coverage, production build, migration or deployment evidence exists. This historical checkpoint predates M00.1.

### PR #1 Redis review

GitGuardian incident 43833206 identified a Compose variable expression on line 21 of 7b35ef8. No password literal was stored there. Redis now requires the generated 48-character lowercase hex value and consumes configuration through standard input. The original regression check failed on the command-line argument. Three infrastructure checks passed after correction. An isolated Docker run returned NOAUTH without credentials and PONG with credentials.

The first hosted verification passed after the Redis change. GitGuardian continued to report the historical variable expression. Classified only incident 43833206 as a false positive in GitGuardian after verifying its original location. No scanner exclusions or branch rule changes were needed.

### M02.1 — Public website

- [x] Responsive navigation, motion controls, public product story, simulated demo, pricing, FAQ, documentation, support, policies and synthetic account access. Health checks moved to /status. Production build passed locally. The first hosted run found chapter name mismatches and a duplicate footer locator. Updated the accessible names and scoped status checks to the visible landmark. Local browser checks reproduced a selector issue with a decorative arrow and verified the accessible button instead. Independent review led to POST-only forms disabled until hydration and local session cleanup on sign-out failure or expiry.
- [x] [Hosted pnpm verify](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50820031575) passed at 61332c9. All ten gates passed including lint, types, builds, 71 unit, 4 integration, 24 contract, 18 browser and 11 critical checks. Web coverage reached 99.46% lines and 94.70% branches. Reviewed all eight widths from 320 to 2560 px plus desktop and mobile chapters, demo and FAQ. GitGuardian passed. No live calls, real email delivery or billing.
- [x] Documentation readability. Direct navigation previously showed zero side margins at 320px. Route-specific CSS now centers a capped reading column with separate heading and paragraph spacing. Chromium layout checks with the new stylesheet passed at 320, 375, 768 and 1440px. The PR gate repeats these measurements on the compiled page.
- [x] Homepage hydration regression. Reproduced inconsistent signal SVG geometry by varying sine by one machine epsilon. Fixed coordinate serialization at two decimals. All five public unit tests passed and Chromium hydrated the live homepage with the same perturbation, no console errors and a working motion control.

### M02.2 — Customer workspace

- [x] Onboarding, workspace switching, tab-local business profiles and notifications, team settings and empty dashboard. [First hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/50999536008) passed all ten gates including 94 unit, 4 integration, 24 contract, 21 browser and 11 critical checks. Web coverage was 99.05% lines and 93.02% branches. Reviewed 375px and 1440px dashboard captures. Local API ready and nested workspace access without credentials denied.
- [x] After review, revoked access clears team controls. Ambiguous joins require selection. Verified regression failures for stale and secondary deep links, then all 15 dashboard and access unit tests passed including cancellation of a delayed workspace switch. The first deep-link browser run incorrectly checked a tab-local draft after reloading. The corrected scenario separately verifies retention during a switch, deletion on reload and restoration of the secondary workspace after authentication. Local Chromium verified registration, local token verification, sign-in, mobile onboarding, non-owner rejection and sign-out against the development API. See PR checks for final integrated evidence.

### M02.3 — Persistent dashboard

- [x] Versioned business profiles, workspace notification history and member-specific read and clear positions. Reads recover on reconnect or explicit retry. Demo data is marked as local preview. Authentication remains in memory.
- [x] [Initial hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51004322427) passed the ten gates including 102 unit, 4 integration, 25 contract, 21 browser and 11 critical checks. Web coverage reached 98.85% lines and 92.88% branches. Local migration applied. Review reproduced stale fields after a version change. The editor now refreshes clean fields and preserves the original version of unsaved edits. See PR #7 for the final regression run.

### M03.1 · Versioned plans and simulated checkout

- [x] Immutable monthly plans, simulated owner checkout, replay protection, feature checks and seat enforcement. The receipt uses the purchased plan version for seat capacity. Other resource quotas remain policy checks until their respective features exist.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51035979740) passed all ten gates after suite registration and formatting corrections. 107 unit, 4 integration, 26 contract, 21 browser and 12 critical tests passed. Web coverage reached 98.92% lines and 92.10% branches. GitGuardian passed. Local migration applied, API ready (200), anonymous subscription request denied (401).

### M03.2 · Signed simulated billing

- [x] Renewal, failure, grace, cancellation, refund, immutable invoice and allowance records. Independent review caught a cancellation gap before the failure event. Added a due-state regression. [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51041581716) passed after fixing a test name collision and expanding signature coverage. 109 unit, 4 integration, 28 contract, 21 browser and 12 critical tests passed. Integration coverage reached 99.70% lines and 95.63% branches. GitGuardian passed. Local migration applied, API ready, unsigned callbacks and anonymous invoice reads denied.

### M03.3 · Razorpay sandbox

- [x] Test-only hosted links, owner verification, pending return and replay protection on [draft PR #10](https://github.com/exehassan94-ops/orbyte-echo/pull/10).
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51070967746) passed after correcting subscription response narrowing and fixture initialization. 112 unit, 4 integration, 29 contract, 22 browser and 12 critical tests passed. Provider fixture coverage reached 100% lines and branches. Integration reached 99.74% lines and 95.44% branches. GitGuardian passed. Review added test-link identity binding, definitive rejection handling and simulated event isolation.
- [x] Razorpay Test Mode verified with the [sandbox checklist](TESTING.md#m033-sandbox-checklist). A temporary local service used a synthetic owner in separate workspaces and real test-mode links. The initial read returned 429 and succeeded after backoff. Browser mock bank successes for Basic (₹399) and Premium (₹599) were verified by authenticated server lookup. The Basic browser was closed before confirming the return and verification recovered by reference. Premium returned to the pending page. Each replay left one invoice and one grant (10 and 25 minutes respectively). The Premium API gate denied Basic and accepted Premium. An unpaid and then cancelled third test link granted no access or invoice. No outstanding test orders. The sandbox flag remains off outside the supervised process. No live payments or automatic mandates.

### M04.1 · Wallet ledger

- [x] Versioned local voice tariff, three credit sources, locked reservations, settlement, releases and append-only corrections. No live dispatch or public credit creation.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51080146670) passed 112 unit, 4 integration, 29 contract, 22 browser and 13 critical tests. The 61-second fixture left 8 available and 2 consumed after crash and replay. Exactly 10 of 20 competing holds succeeded. Review added explicit failure rollback, stale promotion and adjustment bounds checks. See PR #11 for final verification.

### M04.2 · Wallet controls

- [x] [Draft PR #12](https://github.com/exehassan94-ops/orbyte-echo/pull/12) adds owner limits, inbox alerts, simulated top-ups, invoices and a reconciliation worker. Test-only defaults are recorded in DECISIONS.md. No live payments.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51100473007) passed 116 unit, 4 integration, 30 contract, 22 browser and 13 critical tests. Integration coverage reached 99.53% lines and 93.67% branches. GitGuardian passed. Review added monthly cap and worker recovery tests. Fixed test formatting, invalid fixture typing and invoice confirmation matching.

### M04.3 · Usage statement

- [x] Owner approved. Initial route returned 404 and the wallet had no statement. Added scoped history and a mobile wallet view. Independent review added refund, non-owner and pagination checks. History scans remain a scaling consideration.
- [x] [Verification at ec4b4a6](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51105029077) passed 117 unit, 4 integration, 31 contract, 22 browser and 13 critical tests. Integration coverage reached 99.55% lines and 93.77% branches. Statement UI coverage reached 100% lines and 88.37% branches locally. Lint, types, production builds and GitGuardian passed. Reviewed mobile keyboard interaction and screenshot.

### M05.1 · CRM

- [x] Initial API returned 404 and the dashboard lacked CRM. Added CSV preview, deduplication, company matching, lead ownership, stages and timeline. Prisma validation, 12 focused HTTP/client tests and 14 dashboard tests passed.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51111058720) passed 120 unit, 4 integration, 32 contract, 22 browser and 13 critical tests, lint, types, production builds and GitGuardian. Integration coverage reached 99.60% lines and 94.88% branches. CRM component coverage reached 100% lines and 89.39% branches locally. Reviewed 320 and 1280 pixel screenshots.
- Review caught invalid CSV fields reaching PostgreSQL and assignments surviving role demotion. Fixed both and the test that accidentally sent a body on GET. Restored 1,002 synthetic leads. [Follow-up verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51112605492) passed all 191 tests including keyboard focus into the editor. CRM component coverage reached 100% lines and 89.70% branches. GitGuardian reported a GitHub service error on that revision. Local migration and rolled-back database smoke checks passed. No outreach enabled.

### M05.2 · Contact permissions

- [x] Initial HTTP 404, missing policy module and missing CRM control reproduced. Added evidence, withdrawals, suppression and permission preview. Focused API, contract, critical and dashboard checks passed.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51116589709) passed 121 unit, 4 integration, 33 contract, 22 browser and 14 critical tests, lint, types, builds and GitGuardian. Integration coverage reached 99.50% lines and 94.99% branches. Permission UI coverage reached 100% locally. Independent review added year-zero rejection and stop requests after plan loss. Reviewed desktop and mobile layouts, then improved calendar icon contrast. Local migrations and a rolled-back consent lifecycle passed. Expanded browser testing caught a malformed HTML pattern for evidence references. Replaced the escaped hyphen with an explicit alternative and covered invalid and valid input.

### M05.3 · Contact policy

- [x] Reproduced missing routes, policy module and review UI. Added exclusion reasons, simulated calling window, review holds and audit history. Focused API, critical, contract and UI suites passed. No delivery enabled.
- [x] [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51135532240) passed 122 unit, 4 integration, 34 contract, 22 browser and 15 critical tests. Integration coverage reached 99.67% lines and 95.13% branches. Review panel coverage reached 100% lines and 96.87% branches locally. Lint, types, builds, migration, restore and GitGuardian passed. Independent review prompted deterministic review ordering and rejection of 24:00. Fixed an ambiguous browser selector and inspected desktop and mobile screenshots. Verified the local preview, denial of unauthorized history requests and a rolled-back policy lifecycle.
- [x] M06.1 simulation verified. See the current verification record below.

### Pre-M06 stack synchronization

- [x] PR #2 targets main. PRs #3–16 each include and target their predecessor. All 15 heads passed hosted verification and GitGuardian through [8eb3270](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51280967986). Main remains at 954bd09.
- [x] Redis authentication checks propagated from main. [PR #8 recovery verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51280972889) passed after replacing the stopped test container while retaining its volume.
- [x] Billing waits for workspace data and displays stored UTC instants in the workspace timezone. Deploy the updated dashboard client before the API because older clients reject extra fields. Local regression suites passed 14 checkout, 17 dashboard and 15 contract tests.
- [x] PRs #2–16 merged sequentially. All 15 main checks passed through 18ba5fa.

### M06.1 · Discovery

- [x] Two synthetic sources, capped filters, saved snapshots, timestamped provenance and a dashboard view. Initial tests reproduced missing adapter, client, route, table and UI. Independent review found a conflict retry loop. Reproduced and corrected it. Provider coverage reached 100% lines and branches. Six local UI tests passed with 100% lines and 90% branches. Local migration and all seven production build tasks passed. Verified real owner sign-in, two-source search, saved results and responsive layout at 375 and 1280 pixels. Registered both new suites after the repository check rejected missing entries. Corrected the Playwright select lookup to use accessible combobox names after a timeout. The focused browser test passed with keyboard and accessibility checks. [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51313010785) and GitGuardian passed. All gates passed including lint, types, unit tests, 4 integrations, 35 contracts, migration and restore, production builds, 22 browser tests and 15 critical tests. Discovery API coverage reached 100% lines and branches. Integration totals reached 99.68% lines and 95.10% branches. No external licensing or paid use enabled.
- [x] M06.2 verified below.

### M06.2 · Website evidence

- [x] Added controlled synthetic page analysis, evidence capture and workspace-scoped evidence removal. Reproduced missing provider, route, contract, table and UI. Independent review exposed a quote mismatch and a missing cross-search regression. Added both checks. Nine focused UI tests passed with 100% website component lines and 92.85% branches. Corrected a formatting failure and reran [full verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51316697053). GitGuardian, lint, types, unit tests, 4 integrations, 36 contracts, migrations, restore, builds, 22 browser tests and 15 critical tests passed. Provider and API website modules reached 100% lines and branches. Verified all five synthetic reports using the local owner account and inspected conflicts at 375 and 1280 pixels. No live websites accessed.
- [x] M06.3 verified below.

### M06.3 · Recommendations and pitch previews

- [x] Implemented an evidence score, editable workspace recommendations and a restricted preview. Confirmed missing route, client, schema and UI failures before implementation. Independent review prompted a regression test for overlapping saves and removal. Fixed the race and clarified the timeout explanation. Seventeen API and client tests and twelve Discovery component tests passed. Pitch coverage reached 100% lines and 90.9% branches. Local migration and seven production builds passed. Verified scores for conflicting, timed-out and supported cases using the synthetic owner. Saved and reloaded a draft, inspected 375 and 1280 pixel layouts and passed the Playwright dashboard flow. CI exposed a premature focus assertion in the CRM test. It now waits for the same focus target after the React effect. Three local tests timed out during an unusually long parallel run. All 29 passed serially at the original thresholds. [Full hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51390341841) passed, including 86 web tests, 4 integrations, 37 contracts, 22 browser tests, 15 critical tests, migration and restore, lint, types and builds. GitGuardian passed. Integration coverage reached 99.70% lines and 95.49% branches.
- [x] M06 demo uses synthetic directories and website snapshots. Open Discovery, search with six units, analyze Cedar, Lake and Grove and compare the score explanations. Change pitch focus, save and reopen. Evidence strength grants no contact permission. No live research or delivery.

### M07.1 · Assistant publishing

- [x] Assistant builder, API and append-only profiles implemented. The missing client method and editor failed first. All 15 workspace contract tests and six editor tests passed. Editor coverage reached 100% lines and 92.22% branches after adding upload and interruption tests. Independent review identified a UUID case mismatch. Normalized comparison and covered uppercase edits in the concurrency test. The first hosted run flagged formatting in the browser fixture. Fixed and rechecked. [Full verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51396979772) and GitGuardian passed, including lint, types, seven builds, migration and restore, four integrations, 38 contracts, 22 browser tests and 15 critical tests. Assistant service and profile validator each reached 100% lines and branches. Integration coverage reached 99.71% lines and 95.67% branches.
- [x] Local migration and seven builds passed. The first owner request preceded preview startup. After readiness, synthetic owner login and assistant listing returned HTTP 200. Verified the editor at 375 and 1280 pixels and canceled without publishing. To try it, open Assistants, choose New assistant and enter a service, language, price and minimum. Add approved plain text or FAQs. Publish and edit to compare versions. Text only, one service per profile. No live actions.

### M07.2 · Published knowledge search

- [x] Added tenant-scoped indexing, attributed keyword search and removal on republish. Contract and UI tests first failed on missing retrieval. Independent review exposed a partial-word match at character 600. Reproduced in PostgreSQL and verified zero false hits after trimming split words. All 16 workspace contracts and nine assistant UI tests passed after adding revocation and cancellation coverage. Search UI reached 100% lines and 96.15% branches. [Hosted verification](https://github.com/exehassan94-ops/orbyte-echo/actions/runs/51402311594) and GitGuardian passed. Four integrations, 39 contracts, 22 browser tests, 15 critical checks, lint, types, migration upgrade and restore passed. The assistant service reached 100% lines and branches. Integration coverage reached 99.71% lines and 95.72% branches.
- [x] Local migration, seven production builds and dashboard Playwright passed. Inspected keyword results at 375 and 1280 pixels. In Assistants, publish approved text and use Find passages to inspect source IDs. Republishing removes superseded passages from search. Historical profiles retain their original text. Matching is lexical and restricted to current publications.
### M07.3 · Command planner

- [x] Added a deterministic planner with two registered tools, owner-only chargeable campaign preparation, cost preview, expiry and explicit owner approval. The missing client methods and the plans route failed first (404). Independent reviews found no authorization defect. They found a missing tariff-change test, contract negatives rejecting for the wrong reason, thin admin and foreign-plan coverage and unsafe test cleanup. All were fixed and approval conditions were also added to the database policy. Local results: repo checks, lint, types, contract (planner validators 100% lines), four integrations (99.73% lines, 95.86% branches), seven builds, 22 browser tests and 15 critical checks passed. Hosted verification is pending.
- [!] Web unit tests timed out at the 5 second default on this machine (3 in the full run, 5 standalone) in files this change did not touch. All 95 passed with a 60 second timeout. Confirm on hosted CI before treating this stage as green.
- [x] No dashboard screen. The API accepts plans and approvals only, and nothing executes, reserves or charges. Frontend work needs separate approval.
- [ ] M08 browser voice playground requires approval. M09 must reserve funds and recheck consent, price, quota and spend before any dispatch.

### M08.1 · Voice playground input and output

- [x] Added the Voice playground to Assistants. Component tests failed first on the missing component. Ten tests passed with 100% lines and 95.71% branches for the component. Chromium with a fake capture device verified permission, the labelled transcript, keyboard stop, send and interrupt, then a forced refusal with text fallback. Inspected 375 and 1280 pixels with no overflow or serious accessibility violations. Only brand colors are used. A demo transcriber stands in for a provider. No audio is stored or sent.

### M08.2 · Conversation states

- [x] Added a deterministic conversation engine and wired it into the Voice playground. Engine and component tests failed first on the missing modules. Engine tests reached 97.3% lines and 95.8% branches and the component 100% lines. An independent review found a booking on a negative reply, wrong night hours, stale minutes, past times, a dead end after a below-floor price, price parsing from phone numbers and missed opt-out phrases. Each got a failing test first and was fixed. The browser run caught a list semantics defect (live-region roles on lists), fixed and rerun. Chromium verified the introduction, price quote, "Kal chaar baje" asking AM or PM before booking, and "Mujhe dobara call mat karna" closing the call with the opt-out recorded. Booking is a demo and persistence of the opt-out waits for M09.

### M08.3 · Evaluation corpus and call metrics

- [x] Added a 60-scenario English, Hindi and Hinglish baseline (20 behaviours) with a runner and a Run baseline scenarios control, plus a call summary with outcome, reply time and a labelled scripted transcript confidence. Corpus tests failed first on the missing module. All 60 pass, including opt-out ("Mujhe dobara call mat karna") and "Kal chaar baje" asking AM or PM, then booking Sat, 26 Dec 2026, 4:00 PM only after yes. Runner tests prove deliberate defects (outcome, stage, reply, events, wrong day or hour) fail. An independent review found loose assertions, an unlabelled latency, a per-row confidence without a demo label, and a baseline that survived New conversation. All were fixed. Refusal, lost device, stale audio after interruption and network loss keep their M08.1 component tests.
- [!] Reply time is browser engine and lookup time, not speech or telephone latency. Confidence is a scripted demo value. Both need real adapters in M09. The corpus uses a fixed synthetic profile and clock.
- [~] M08 complete for review. Awaiting explicit approval before M09.
