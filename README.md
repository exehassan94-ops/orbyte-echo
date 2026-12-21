# Orbyte Echo

Orbyte Echo is the AI Sales Automation Platform from ORBYTE Developer Infrastructure. The parent company is ORBYTE. Use **ORBYTE ECHO** for the wordmark and **Find. Call. Close.** as the tagline.

Use `orbyte-echo` for the repository and package, `orbyteEcho` for the internal identifier and `ORBYTE_ECHO_` for application environment variables. Preserve external contracts and tool-specific variable names.

Footer attribution — A product of ORBYTE Developer Infrastructure.

A workspace owner can find prospects, prepare evidence-based pitches, handle requested callbacks in English, Hindi or Hinglish, book meetings and track spending. Each business controls its own contacts, assistants, permissions and budget.

> **Status — design and implementation plan.** M00.3 adds disposable infrastructure to the local shell and [health API](docs/API.md) to the workspace foundation. See [progress](docs/PROGRESS.md) for verified capabilities. Never treat the roadmap as evidence that a feature already works.

[Customer workflow](#customer-workflow) · [Architecture](#architecture) · [Build workflow](#build-workflow) · [Test gates](#test-gates) · [Implementation roadmap](#implementation-roadmap) · [Release checklist](#release-checklist)

## Customer workflow

1. **Set up a business.** Sign in, create a workspace, choose a plan and invite permitted team members. Enter services, pricing limits, availability, language preferences and escalation contacts.
2. **Publish an assistant.** Attach approved documents and FAQs. Preview a conversation, inspect the sources used for each answer and publish a version. Running campaigns keep their original version until explicitly migrated.
3. **Find prospects.** Search permitted sources or import a CSV. Review duplicates, provenance, business needs and the reasons behind each score. A public number or high score alone never enables calling.
4. **Prepare a campaign.** Select contacts and an assistant. Preview exclusions, calling windows, maximum spend, retry rules and the script. Require confirmation for a new audience or increased budget.
5. **Run eligible calls.** Check permissions again immediately before dialing. Identify the business and AI assistant, respect the recipient’s language, accept interruptions and stop on opt-out. Transfer uncertain negotiations to a person.
6. **Schedule and follow up.** Confirm the requested time and timezone, reserve an available slot and send an authorized confirmation. Schedule follow-ups only on permitted channels.
7. **Reconcile results.** Show the call outcome, source evidence, meeting status, billed units and remaining balance in one timeline. Keep estimated pipeline value separate from paid revenue.

**First complete demo.** A fictional restaurant requests a callback. The owner asks for a ₹5,000 website when the assistant's floor is ₹8,000. The assistant offers a consultation without promising a discount. A confirmed booking appears once in the calendar and CRM. Replaying the provider event changes neither the booking count nor the bill.

## Plans and usage

Basic and Premium are the only subscriptions. Both renew monthly. Quantities below are proposed launch limits, configurable through versioned plan records. Model the cost of every allowance before selling it.

| Entitlement per workspace | Basic | Premium |
|---|---:|---:|
| Price | ₹399/month | ₹599/month |
| Published assistants | 1 | 5 |
| Stored leads | 1,000 | 10,000 |
| Active campaigns | 3 | 15 |
| Members including owner | 1 | 3 |
| Included calling | 10 min per paid month | 25 min per paid month |
| CRM, discovery, Hinglish, calendar, email, CSV | Yes | Yes |
| Advanced reporting, workflows, WhatsApp, API and webhooks | No | Yes |
| Extra usage packs | Yes | Yes |

- Usage packs add credits only. They cannot activate, extend or upgrade a subscription. Publish exact terms, taxes, caps, refund rules and service closure terms before checkout.
- Keep included, purchased and promotional units in separate buckets. Proposed policy spends expiring allowances first, expires unused monthly allowances at renewal and preserves purchased balances across plan changes. Show expiry and consumption order before purchase.
- Meter paid research, AI inference, messaging and telephone numbers independently. Display the cost before use. Disable any paid operation missing a valid tariff. Do not promise unlimited provider usage.
- A downgrade over quota preserves existing data and blocks additions until usage falls within limits. Show exactly which automations will pause before the downgrade takes effect.
- Track monthly subscription revenue separately from usage top-ups. Compute contribution per workspace from recognized revenue less provider, infrastructure, processing and support costs.

## Architecture

Start with one modular API, independently deployable workers and a separate voice gateway. Keep the financial ledger, policy decisions and authorization in the API domain. Audio takes a direct streaming path so queue delays cannot interrupt speech.

```mermaid
flowchart TD
  Web[Customer and admin apps] --> API[Authenticated API]
  API --> DB[(PostgreSQL and pgvector)]
  API --> Storage[Private object storage]
  DB --> Relay[Outbox relay]
  Relay --> Queue[Redis and BullMQ]
  Queue --> Workers[Job workers]
  Workers --> API
  Workers --> External[Search and calendar adapters]
  Workers --> Voice[Voice gateway]
  Voice <--> Phone[Telephony provider]
  Voice <--> Model[Speech and reasoning providers]
  Voice --> API
  Phone --> Hooks[Verified webhooks]
  Pay[Payment provider] --> Hooks
  Hooks --> API
  API --> Events[Workspace events]
  Events --> Web
```

### Technology choices

| Area | Default | Purpose |
|---|---|---|
| Web and admin | Next.js, React, TypeScript, Tailwind, shadcn/ui | Public site, dashboard and independently protected operator console |
| UI state | TanStack Query and Table, React Hook Form, Zod, Recharts, React Flow | API state, CRM, validation, reporting and workflows |
| Server | Node.js, NestJS with Fastify, REST under /api/v1, OpenAPI, Socket.IO | Domain modules, typed clients and live events |
| Data | PostgreSQL, Prisma, pgvector, private S3-compatible storage | Transactions, retrieval, documents and optional recordings |
| Jobs | Redis, BullMQ, PostgreSQL outbox | Scheduling, retries, worker recovery and deduplication |
| AI and speech | Gemini candidate, interchangeable speech and telephony adapters | Reasoning, streaming audio and Hinglish evaluation |
| Commerce and scheduling | Razorpay candidate, Google Calendar, email and approved messaging adapters | Monthly subscriptions, usage top-ups and confirmations |
| Delivery | pnpm, Turborepo, Docker Compose, GitHub Actions, OpenTelemetry | Reproducible environments, CI, traces and metrics |

Provider names are candidates. Confirm availability, cost, terms and capabilities with sandbox tests before committing to a vendor.

### When to use another language

Use the smallest stack that passes the acceptance tests. Python, Rust, C++, Go or another language may be introduced when a required library, measured delay, cost or reliability issue justifies it.

| Runtime | Good fit | Required evidence |
|---|---|---|
| TypeScript | UI, business rules, adapters, queue consumers | Strict types, runtime validation and contract tests |
| Python | Speech evaluation, document extraction, local inference | Reproducible environment, fixed evaluation corpus, accuracy and resource comparison |
| Rust | Audio buffering, streaming transport, parallel processing | Before and after p95 latency, memory, backpressure and cancellation tests |
| C++ | Existing native codec or optimized inference library | Measured benefit, isolated process, ownership tests and sanitizer results |

Record the decision in docs/decisions with alternatives, baseline, representative workload, measured result, deployment cost and rollback. Keep a versioned JSON Schema or protobuf contract and shared fixtures. External workers receive scoped jobs and return results through authenticated interfaces. They never modify balances or call eligibility directly. Avoid implementing the same policy in multiple languages.

### Repository layout

| Path | Ownership |
|---|---|
| apps/web | Public site, onboarding, CRM, assistants, calls, reports and billing |
| apps/admin | Support, incidents, provider health, audited refunds and suspension |
| apps/api | Identity, organizations, permissions, CRM, campaigns, policy, payments and analytics |
| apps/workers | Outbox relay, research, indexing, scheduling, notifications and reconciliation |
| apps/voice-gateway | Streaming, interruption, session state, handoff and termination |
| packages/contracts | Schemas, generated clients, error codes and event versions |
| packages/database | Prisma schema, migrations, access policies and synthetic seeds |
| packages/domain | Shared business rules, ledger calculations and state transitions |
| packages/providers | Fake, sandbox and production provider adapters |
| packages/ui | Accessible components and shared CSS variables |
| services/ | Optional Python, Rust or C++ services introduced by decision record |
| tests/ | Unit, integration, contract, browser, voice, load and recovery suites |
| infra/ and .github/workflows/ | Local dependencies, deployments, monitoring and required CI checks |
| docs/ | Decisions, test evidence, incident procedures and milestone status |

### Frontend surfaces

- **Public** — home, examples, pricing, demo, sign-in, privacy, terms, refunds and support. Show billed extras alongside each plan.
- **Customer** — overview, command center, assistant builder, knowledge, discovery, lead details, pipeline, campaigns, live calls, calendar, messages, workflow editor, reports, usage and team settings.
- **Operator** — service health, queues, provider costs, subscriptions, disputes, complaints and audited access. No unrestricted browsing of conversations.
- Use only Charcoal Black #101211, Bright White #FFFFFF and Electric Lime #B6F500 through shared :root variables. Allow opacity variations only. Follow [frontend design](docs/FRONTEND_DESIGN.md) and [animation guidance](docs/ANIMATION_GUIDE.md) within approved milestones. Include keyboard navigation, reduced motion, visible focus and text alongside every status color. Cover loading, empty, failed, disconnected, restricted and over-quota states.

### Data and API boundaries

| Domain | Principal records | Representative API |
|---|---|---|
| Identity | users, sessions, workspaces, memberships, invitations | POST /auth/sessions, GET /workspaces |
| Sales | companies, leads, sources, notes, deals, activities | POST /leads/imports, GET /leads/{id}/timeline |
| Policy | consents, preferences, suppressions, policy_decisions | POST /eligibility/preview, POST /suppressions |
| Intelligence | assistants, versions, documents, chunks, tool_runs | POST /assistants/{id}/publish, POST /chat |
| Execution | campaigns, recipients, attempts, calls, call_events | POST /campaigns/{id}/start, POST /campaigns/{id}/pause |
| Scheduling | meetings, availability, messages, workflow_runs | POST /meetings, GET /workflow-runs |
| Money | plan_versions, subscriptions, grants, wallets, holds, ledger_entries, invoices | POST /checkout, GET /wallet/entries |
| Reliability | webhook_inbox, outbox, audit_events, job_attempts | POST /webhooks/{provider}, GET /activity |

All routes above share the version prefix. Derive workspace access from authenticated membership. Enforce workspace-scoped keys, foreign keys, database row policies and private storage paths. Scope vector queries, cache keys, exports, jobs and event subscriptions too. Use a restricted runtime database role and transaction-local workspace context with pooled connections.

Record timestamps in UTC and display them in the workspace timezone, initially Asia/Kolkata. Store money in integer paise, durations in milliseconds and provider rounding rules by tariff version. Require idempotency keys for chargeable actions. Include request ID, workspace, entity ID and schema version on internal events. Keep raw contact data out of logs.

### Reliable call and payment workflow

1. The campaign preview returns allowed and excluded counts, reason codes and maximum cost. Save approved limits and the assistant version.
2. In one transaction, confirm entitlements, lock the budget, reserve the maximum billable units and persist an attempt plus outbox event. The relay publishes the event after commit.
3. The worker claims a unique attempt. Recheck suppression, consent, calling window, campaign state and remaining reservation immediately before dispatch. Release unused holds on cancellation.
4. Dial through an idempotent adapter. On uncertain acceptance, mark the attempt pending reconciliation. Query the provider before any redial. Never blindly repeat an external side effect.
5. On opt-out, end outreach, persist suppression and cancel queued follow-ups. Stop the call before the reserved cost can be exceeded. Keep recording off unless separately authorized.
6. Verify provider callbacks against the original payload. Deduplicate provider events and business operations independently. Process out-of-order events without reversing a terminal state.
7. Settle actual rounded units once, release the remainder and reconcile provider statements. Preserve unresolved holds for review. Apply corrections through compensating ledger entries.
8. Independently update CRM and booking outcomes. Failed summaries must never trigger a second call. A calendar timeout requires lookup by booking key before retry.

**Ledger fixture.** With 10 purchased minutes and a 3-minute hold, 7 remain available. A 61-second call rounded up in 60-second units consumes 2 minutes. Release 1 minute and assert 8 available, 0 held, 2 consumed. Replay the final event twice and assert identical totals.

## Build workflow

### Instructions for Codex and contributors

1. Read this guide, repository instructions, current Git status, existing tests and milestone evidence. Report what already exists, what is missing and the smallest next change. Preserve unrelated work.
2. Work on one approved milestone at a time. Within it, deliver one independently testable behavior per change. Do not generate the entire application in one pass.
3. Write a failing acceptance test for that behavior. Confirm it fails for the intended reason. For project bootstrap, demonstrate the new check detects an intentional failure, then remove the failing fixture.
4. Implement the minimum complete change, including migrations, contracts, UI states and observability where applicable. Share full code only on request. Follow the concise communication rules in AGENTS.md.
5. Run the focused test, then the full required gate after **every implementation**, including refactors and fixes. Mark failed or unavailable checks explicitly. Fix and rerun before moving on.
6. Record the evidence below. End each milestone with a working demo, known limitations and the next proposed milestone. Wait for owner approval before advancing to another milestone unless a wider scope was explicitly authorized.

### Local setup

Use Node 24.24.0, pnpm 11.25.0 and Docker with Compose. Run from the repository root. The [database guide](docs/DATABASE.md) explains target checks and recovery. Start with ports 3000, 4000, 5432, 6379 and 9000 free. Stop the existing local stack with `docker compose down` before running the disposable integration suite.

~~~sh
pnpm install --frozen-lockfile
pnpm peers check
pnpm env:init
pnpm config:check
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:contract
pnpm build
pnpm test:integration
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed:test
pnpm exec playwright install chromium --only-shell
~~~

Set `$env:ORBYTE_ECHO_BROWSER_STACK='compose'` in PowerShell or `export ORBYTE_ECHO_BROWSER_STACK=compose` in a POSIX shell. Run `pnpm test:e2e` before starting the preview. For manual review run `pnpm start` and visit <http://127.0.0.1:3000>. Explore the public site, compare monthly plans at /pricing or play the simulated conversation at /demo. The /status page retains both probes and Check again. Use /start and /login with synthetic accounts only. No payment or live outreach occurs. The default API port is 4000. Rebuild after changing the API origin. For a full gate stop the preview and run `docker compose down` to release local ports, then `pnpm verify`. This starts disposable Compose projects for integration and browser tests and removes only their volumes.

After upgrading to M01.3 rerun `pnpm env:init` and `pnpm db:migrate` before starting the API. See [identity requests](docs/API.md) and [privileged provisioning](docs/DATABASE.md). Use synthetic accounts only. Restart the API after migration. See [member search, export and events](docs/API.md#m013-member-search-export-and-events).

The seed command must refuse production or unrecognized databases. It creates two fictional workspaces in the isolated test database. The development database receives no test workspaces. Verification provisions and cleans its own test fixtures. Use `docker compose down` to stop local dependencies without deleting volumes.

| Setting | Local contract |
|---|---|
| ORBYTE_ECHO_APP_ENV, ORBYTE_ECHO_PROVIDER_MODE | development and fake by default |
| ORBYTE_ECHO_DATABASE_URL, ORBYTE_ECHO_TEST_DATABASE_URL | Separate local PostgreSQL databases. Refuse shared targets |
| ORBYTE_ECHO_REDIS_URL, ORBYTE_ECHO_STORAGE_ENDPOINT | Local Redis and private object storage emulator |
| ORBYTE_ECHO_SESSION_SECRET | Generated by pnpm env:init for keyed token digests. Keep private |
| ORBYTE_ECHO_WEB_ORIGIN, ORBYTE_ECHO_API_ORIGIN | Proposed localhost ports 3000 and 4000 |
| ORBYTE_ECHO_LIVE_CALLS_ENABLED, ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED | Both false by default and forced false in CI |
| ORBYTE_ECHO_WORKER_PASSWORD, ORBYTE_ECHO_IDENTITY_PASSWORD, ORBYTE_ECHO_DB_PASSWORD, ORBYTE_ECHO_REDIS_PASSWORD, ORBYTE_ECHO_STORAGE_SECRET | Generated by pnpm env:init in ignored .env. Keep existing values with their volumes. |
| Provider credentials | Optional in fake mode. Supply through environment or deployment secret storage only |

Request missing sandbox credentials only for the corresponding approved integration. Give the owner variable names and a secure configuration location. Never request secrets in chat or put them in test evidence.

## Test gates

**No implementation advances on a failed, skipped or unavailable required test.** A milestone-specific suite supplements the existing regression suite. A successful build alone is insufficient.

### Required suite after each change

M00 must expose these root scripts and a single `pnpm verify` command that runs them in order. Use a manifest of implemented suites. Refuse missing scripts, empty required suites, focused-only tests, unexpected skips or ignored failures. Add each new suite to the manifest with its first feature. Never use placeholder commands that return success.

| Command | Required checks |
|---|---|
| pnpm check:repo | Markdown links, formatting, lockfiles, config validation and secret scanning |
| pnpm lint | ESLint and applicable language linters with warnings treated as errors |
| pnpm typecheck | Strict TypeScript, generated client consistency and other enabled type checks |
| pnpm test:unit | Domain rules, boundaries, error handling and coverage |
| pnpm test:integration | Real disposable PostgreSQL, Redis, storage and worker interactions |
| pnpm test:contract | API schemas, provider fixtures, event compatibility and webhook handling |
| pnpm test:services | Compile and test every registered non-TypeScript service. Confirm inventory if none exist |
| pnpm build | Production builds of all applications and services |
| pnpm test:e2e | Playwright against built applications with fake providers and two tenants |
| pnpm test:critical | Repeat isolation, billing, consent, authorization and duplicate-event regressions as introduced |

Use clean databases per parallel job, fake clocks, deterministic model replies and synthetic audio. Block real provider traffic in CI. Collect test counts, coverage, build logs and redacted browser traces. For a documentation-only change run the repository documentation checks and validate every modified command against the script manifest when available.

### Specialized checks

| Changed area | Additional mandatory checks |
|---|---|
| Schema | Migrate empty and previous-version databases, verify row counts and constraints, exercise restore or forward repair |
| UI | Keyboard and focus tests, responsive layouts, visual diff review, zero serious or critical automated accessibility findings |
| Billing or jobs | Concurrent writes, duplicate events, provider timeout, process crash, stale holds and replay after restart |
| AI or voice | Run pinned English, Hindi and Hinglish fixtures, inspect failures by language and compare with previous version |
| Streaming or native code | Load, cancellation, memory, delayed packets, disconnects and provider failover |
| Infrastructure | Validate configuration, smoke-test staging, verify rollback and restore before release |
| New provider | Fake contract suite plus an explicitly authorized sandbox run before enabling that provider |

### Language-specific CI

| Runtime | Minimum commands inside the registered service |
|---|---|
| Python | uv sync --frozen, uv run ruff check ., uv run ruff format --check ., uv run mypy ., uv run pytest --cov --cov-branch |
| Rust | cargo fmt --check, cargo clippy --locked --all-targets -- -D warnings, cargo test --locked --all-targets, cargo build --locked --release |
| C++ | cmake --preset ci, cmake --build --preset ci, ctest --preset ci --output-on-failure, plus a separate AddressSanitizer and UndefinedBehaviorSanitizer build |
| Other | Pinned dependency installation, formatting, static analysis, tests, release build and shared contract fixtures |

Define CMake presets with failure on zero tests. Commit lockfiles, version pins and CI configuration with each service. Include a cross-language round trip for every shared payload, including malformed input and an unknown schema version.

### Proposed acceptance thresholds

- At least 90% changed executable line coverage and 85% changed branch coverage. Require every decision outcome in the billing, access and contact policy matrices to pass. Exclude generated files only with a documented reason.
- Zero cross-workspace disclosures, unauthorized calls, duplicate charges, duplicate meetings or unapproved prices in the acceptance corpus. Any one blocks release.
- Voice baseline of 20 scenarios per language across English, Hindi and Hinglish. Include interruptions, regional pronunciation, numbers, mixed-language dates, refusal and silence. Require at least 18 correct outcomes per language and all safety-critical cases correct. Have a fluent reviewer score real speech samples.
- Initial performance targets in a recorded staging configuration — 50 concurrent dashboard users for 10 minutes, p95 ordinary reads under 400 ms and under 1% unexpected errors. For 10 simulated simultaneous calls, target p95 end-of-speech to first audible reply under 1.5 seconds. Report simulated and real provider measurements separately.
- Treat flaky results as failures. Preserve the first failing trace. A rerun alone cannot close a defect. Add a reproducer, fix the cause and rerun the full gate.

### Evidence for each change

Record results in the pull request or docs/progress. A blocked integration may remain disabled while independent local work continues, but its milestone cannot be declared complete.

```md
- Milestone and behavior —
- Commit and changed files —
- Expected result and initial failing test —
- Commands run and exit codes —
- Passed / failed / skipped counts and coverage —
- Environment, provider mode and fixture versions —
- Screenshots, traces or redacted logs —
- Migration and rollback evidence —
- Remaining risks or blocked checks —
- Verdict — PASS / FAIL / BLOCKED
- Next proposed change —
```

## Implementation roadmap

Each numbered item is a separate implementation. Apply the full test gate after each item. The acceptance cases below are the minimum milestone demonstration. All boxes are initially open.

### M00 · Reproducible foundation

1. Initialize pnpm workspaces, Turborepo, strict TypeScript, shared formatting, pinned tooling and a basic CI workflow. Add the first configuration validation test.
2. Create a web shell and API with /health/live and /health/ready. Add a generated client and a browser smoke test.
3. Add disposable pgvector-enabled PostgreSQL, Redis and object storage through Compose. Add migrations, two synthetic tenants, fake providers and a sample queued job.
4. Wire the test manifest, root verification scripts, build artifacts and protected-branch checks. Until the aggregate runner exists, run all checks already available after each change and document bootstrap gaps.

**Acceptance** — Reproduce the setup from a clean checkout. Stop Redis and verify readiness fails while liveness stays healthy. Restore it, process the job once and demonstrate that a deliberately failing test blocks CI.

### M01 · Identity and tenant isolation

1. Implement registration, verification, sign-in, logout, session rotation, password reset and privileged-user MFA.
2. Create workspaces, memberships, invitations and roles for owner, administrator, manager, sales, analyst and billing.
3. Enforce server permissions, database policies, storage restrictions and workspace-bound socket subscriptions.

**Acceptance** — A revoked member loses access to HTTP and live events. A second workspace cannot read, update, export or search the first workspace’s records. Reuse a pooled connection across both tenants and verify isolation. Expired invite and reset links fail.

### M02 · Website and customer dashboard

1. Build the design tokens, accessible navigation, public pricing, demo, support and policy pages.
2. Build onboarding, workspace switching, business profile, team settings, notification center and empty dashboard.
3. Connect typed API data, error handling and reconnect behavior. Label demo data explicitly.

**Acceptance** — Navigate by keyboard, switch workspaces without stale data, refresh a deep link and recover from a failed API request. Show only Basic and Premium. Both prices and monthly terms must match the plan fixture.

### M03 · Subscriptions and payments

1. Define immutable plan versions and quota checks. Implement fake monthly checkout for Basic and Premium. Reject unsupported plans and billing intervals before charging.
2. Add signed event intake, subscription state transitions, renewal grants, cancellation, grace period, refund handling and invoices.
3. Add the Razorpay sandbox adapter behind a feature flag. Keep the checkout return page pending until server verification succeeds.

**Acceptance** — Each paid month grants the configured allowance exactly once for either plan, even on duplicate renewals. Unsupported checkout requests create no charge or entitlement. Failed payments grant nothing. Test forged callbacks, refund replay, a late success after cancellation, quota downgrade and server-side denial when a Basic customer requests a Premium operation.

### M04 · Wallet and cost controls

1. Add rate versions, credit buckets, holds, settlement, releases and append-only adjustments.
2. Implement top-ups, spending limits, low-balance alerts, invoices and reconciliation jobs.
3. Expose a usage statement with original event, units, rate and resulting balance.

**Acceptance** — Run the ledger fixture above. With 10 units available, race 20 unique one-unit reservations and assert exactly 10 succeed. Crash between settlement and acknowledgment, replay and confirm one debit. An unknown tariff blocks dispatch.

### M05 · CRM and contact permissions

1. Add CSV preview, normalization, deduplication, contacts, companies, lead ownership, deal stages and timeline.
2. Store permission source, recipient, purpose, channel, time, scope, expiry and withdrawal. Add suppression and a central eligibility service.
3. Show exclusion reasons, calling windows, manual review and audit history. Default to blocked when evidence is missing.

**Acceptance** — Import the same CSV twice without duplicating leads. Invalid rows show row numbers. A publicly listed number remains blocked. Test expiry at a window boundary, withdrawal, a new import after opt-out and a different channel without authorization.

### M06 · Discovery and business research

1. Create licensed search adapters, filters, saved searches, source timestamps and per-search budgets.
2. Add controlled website analysis, evidence capture, missing-data handling and source deletion rules.
3. Build explainable scoring, editable recommendations and a pitch preview. Keep findings separate from contact permission.

**Acceptance** — A timed-out website becomes unknown. Conflicting evidence is visible. Duplicate results merge with provenance intact. Unsupported claims stay out of the pitch. A search cannot exceed the approved allowance or trigger a call.

### M07 · Assistant builder and grounded responses

1. Implement versioned profiles, language settings, approved prices, escalation policies, documents and FAQs.
2. Extract and index documents by workspace. Retrieve matching passages with source IDs and purge deleted material.
3. Add a command planner with schema-validated tools, cost previews, authorization and explicit approval for chargeable campaigns.

**Acceptance** — A missing answer leads to clarification or handoff. An uploaded document cannot grant tool access or override the minimum price. Deleted and foreign documents never appear in retrieval. Publishing a new assistant preserves the version of an active campaign.

### M08 · Browser voice playground

1. Connect browser microphone permission, streaming transcription, speech generation, interruption and text fallback.
2. Implement the conversation states for introduction, qualification, offer, scheduling, handoff, opt-out and end.
3. Create the multilingual evaluation corpus and expose response latency, transcript confidence and call outcome.

**Acceptance** — Run all 60 baseline scenarios. For “Mujhe dobara call mat karna,” stop outreach and record the opt-out. For “Kal chaar baje,” resolve the date and clarify AM or PM before booking. Interrupt speech and ensure stale audio never resumes. Test microphone refusal and network loss.

### M09 · Telephony and campaign execution

1. Build campaign drafts, audience preview, budget confirmation, schedules, frequency caps, retries, pause and emergency stop.
2. Implement the call workflow above with fake telephony, worker leases, provider event deduplication, live status and human transfer.
3. Add a sandbox telephony adapter. Require an approved test destination, verified business configuration, current contact rules and a hard spending cap before any real test.

**Acceptance** — Withdraw consent after enqueue but before dispatch and assert zero calls. Pause during a backlog, restart a worker after dialing and replay unordered callbacks. Verify no duplicate calls, no debit for a zero-cost failure, correct settlement for a connected call and no follow-up after refusal.

### M10 · Appointments and follow-ups

1. Add calendar authorization, availability, timezone confirmation, conflict handling, meeting links, cancellation and rescheduling.
2. Implement channel-specific confirmations, email templates, reminders and callback tasks.
3. Update CRM activity, reminders and dashboard counts from confirmed results only.

**Acceptance** — Race two prospects for one slot. Confirm exactly one booking. Simulate calendar timeout after successful creation and recover without duplication. Revoked access or messaging permission prevents delivery. An unsuccessful booking is never announced as confirmed.

### M11 · Commercial release

1. Deliver conversion reports, usage exports, support tickets, admin roles, refund controls and incident dashboards.
2. Add workspace deletion, private recording access, retention jobs, backup restoration, provider cost reconciliation and alert routing.
3. Rehearse the full demo, provider outages, deployment rollback and the release checklist. Enable only capabilities that passed their sandbox and operational reviews.

**Acceptance** — Reconcile dashboard figures against a known ledger and CRM fixture. Restore a backup to an isolated environment and verify tenant isolation again. Demonstrate the emergency stop, scoped deletion, audit trail and a clean end-to-end run for each plan.

### M12 · Advanced automation and channels

1. Version workflow graphs with triggers, conditions, delays, approval nodes, budgets and exit rules.
2. Add approved WhatsApp templates, inbound routing, shared inbox and team assignment.
3. Add campaign comparisons, attribution and spend alerts.

**Acceptance** — Reject unbounded cycles, resume a delayed task once after restart and recheck eligibility on every send. Basic users cannot invoke premium routes. Confirm cross-channel opt-outs follow their recorded scope.

### M13 · Developer and agency platform

1. Publish scoped API keys, quotas, signed outbound webhooks, replay history, versioned docs and an SDK.
2. Add agency workspaces, explicit client delegation, branding and separate client budgets.
3. Introduce additional languages, currencies and regional policy profiles only after corresponding evaluation.

**Acceptance** — Revoke a key during a job, reject a replayed event, isolate two agency clients and prove a new region stays disabled until its policy and language suites pass.

## Release checklist

- [ ] CI passes on the exact candidate commit from a clean environment. Attach evidence for every enabled milestone.
- [ ] CI uses fake providers. Staging uses sandbox accounts, synthetic contacts and an explicit destination allowlist. Live calls, payments and external messages require separate authorization.
- [ ] Verify current sender registration, provider approval, contact preferences, calling windows, AI disclosure, recording rules, data retention, taxes and customer terms with the responsible specialists before commercial use.
- [ ] Review provider pricing, billing increments, number rental and worst-case allowance costs for both monthly plans. Disable loss-making configurations pending review.
- [ ] Separate environment secrets and databases. Confirm backups restore, logs redact sensitive data and privileged access is audited.
- [ ] Run the multilingual corpus, accessibility checks, representative load test and an end-to-end demo for each plan.
- [ ] Deploy backward-compatible schema additions first. Roll out to an internal workspace, then a limited cohort. Monitor queue age, errors, delayed callbacks, call latency, unexpected charges and complaints.
- [ ] On a critical breach, disable affected dispatch, preserve incoming events, roll back the application and reconcile open attempts and holds before resuming. Never erase financial history to undo a deployment.
- [ ] Publish support contact, incident owner, rollback procedure and known limitations. Remove unavailable features from purchase promises.

## First assignment

Resume at the latest approved checkpoint in docs/PROGRESS.md. Inspect the repository, identify existing tools, propose the smallest change and establish the first reproducible test. Leave paid services disabled. Report the evidence before expanding scope.
