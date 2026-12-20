# Orbyte Echo progress

## Current checkpoint

Pre-M00 governance review. No application implementation authorized. Resume only after explicit owner approval of M00. [Specification](../README.md) · [Instructions](../AGENTS.md) · [Architecture](ARCHITECTURE.md) · [Testing](TESTING.md) · [Decisions](DECISIONS.md)

Status key — [ ] Pending, [~] In progress, [x] Completed and verified, [!] Blocked, [F] Failed testing.

- [x] Initial inspection. The only input was a single Markdown specification, 33,577 bytes. No applicable AGENTS.md, Git metadata, source, configurations, lockfile, CI, existing dependencies or tests. Git status and rev-parse exited 128 outside a repository. No tracked baseline or uncommitted diff can be inferred.
- [x] Read the complete design and roadmap. Use README.md as canonical and keep the double-extension copy synchronized. No product behavior has been verified.
- [ ] M00 authorization. First implementation will be configuration validation and reproducible workspace tooling.
- [!] Docker and Compose for item 3 and clean setup were unavailable on PATH. Verify installation, engine and Compose before integration.
- [!] Local main tracks origin/main. Hosted CI and branch protection remain unverified.

Detected Git 2.56.1.windows.2, Node v26.15.0, npm 11.21.3 and pnpm 11.25.0. No project pins. Turbo and Playwright belong in the project when needed. PostgreSQL with pgvector, Redis and private storage should run through Compose. No provider credentials are needed for M00.

## M00 scope awaiting approval

Each row is a separate implementation with review, documentation and all then-available checks before proceeding.

| Item | Deliverable | First failure and acceptance |
|---|---|---|
| [ ] 1 | Establish Git baseline if needed, pnpm workspace, Turbo, strict TypeScript, formatting, tool pins, lockfile, ignore rules, safe .env.example, config validation and basic CI | Prove an invalid configuration fails. Reject shared database targets and live CI settings. Verify valid fake defaults and reproducible frozen install. Report before expanding. |
| [ ] 2 | Minimal accessible web shell, API, /health/live and /health/ready, OpenAPI client and browser smoke test | First observe missing probe or failed connection. Check response contracts, client consistency, browser success and failure states against production builds. |
| [ ] 3 | Compose PostgreSQL with pgvector, Redis, private object storage, migrations, two fictional workspaces, fake adapters and sample queued job | Reject unsafe seed targets. Prove migration and seed repeatability, storage access, Redis outage and recovery, and one effect on replay. |
| [ ] 4 | Implemented-suite manifest, ordered root verification, artifact capture and required branch checks | Prove missing, empty, focused, skipped and failing checks are rejected. Run the clean-checkout demonstration in the testing plan and capture CI failure and recovery. |

Proposed staffing when needed — tooling engineer owns workspace and CI, API engineer owns probes and contract, frontend engineer consumes the agreed client, infrastructure engineer owns disposable dependencies, independent QA reviews negative controls and recovery. Lead coordinates one item at a time and verifies integrated evidence.

## Roadmap inventory

All numbered implementations in the README remain pending. Each milestone needs separate approval.

- [ ] M00 · Reproducible foundation
- [ ] M01 · Identity and tenant isolation
- [ ] M02 · Website and customer dashboard
- [ ] M03 · Subscriptions and payments
- [ ] M04 · Wallet and cost controls
- [ ] M05 · CRM and contact permissions
- [ ] M06 · Discovery and business research
- [ ] M07 · Assistant builder and grounded responses
- [ ] M08 · Browser voice playground
- [ ] M09 · Telephony and campaign execution
- [ ] M10 · Appointments and follow-ups
- [ ] M11 · Commercial release
- [ ] M12 · Advanced automation and channels
- [ ] M13 · Developer and agency platform

## Frontend planning

- [x] Recorded the [frontend design](FRONTEND_DESIGN.md) and [animation plan](ANIMATION_GUIDE.md). Reviewed public homepage HTML and CSS only. F01 through F17 are pending. No UI or dependencies installed.
- [ ] Obtain explicit approval before UI implementation. Inspect the rendered reference before coding.

## Verification record

- [x] Orbyte Echo identity and communication update. Repository and package naming target is orbyte-echo. PowerShell verified nine documents, 40 links, 11 prefixed settings, palette, pricing, roadmap and absence of obsolete names. Git diff whitespace check passed. Application checks unavailable. Pre-M00 remains unchanged.

- [x] Owner pricing revision — Basic ₹399/month and Premium ₹599/month only. Usage packs remain separate. Initial obsolete-plan check failed as expected. PowerShell validation passed (exit 0) across seven documents, both README hashes, pricing, allowances, 26 links, 14 milestones and 10 gates.

- [x] Governance checkpoint PASS. PowerShell Get-FileHash and Get-Content with path, formatting and consistency assertions exited 0. Six canonical documents checked, 20 links and anchors resolved, original SHA-256 matched, all 14 milestone names pending and all 10 planned gate commands in README order. No failed or skipped documentation checks. The script manifest comparison awaits M00.

Documentation only. Initial presence check rejected the missing governance files as expected. No package manifest or repository checker exists. No application test, coverage, production build, migration or deployment evidence exists. The next decision is approval to start M00 item 1.
