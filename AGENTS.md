# Orbyte Echo contributor instructions

Orbyte Echo is the AI Sales Automation Platform from ORBYTE Developer Infrastructure. The parent company is ORBYTE. Use **ORBYTE ECHO** for the wordmark and **Find. Call. Close.** as the tagline.

Use `orbyte-echo` for the repository and package, `orbyteEcho` for the internal identifier and `ORBYTE_ECHO_` for application environment variables. Preserve external contracts and tool-specific variable names.

Required footer attribution — A product of ORBYTE Developer Infrastructure.

Build a multi-tenant subscription sales assistant for Indian businesses. Prioritize consent, evidence, tenant privacy and predictable spend throughout prospect research, conversations, bookings and reconciliation.

## Start every session

1. Read this file, applicable nested instructions and relevant sections of the [README](README.md), [progress](docs/PROGRESS.md), [decisions](docs/DECISIONS.md) and relevant architecture and testing sections. README.md is canonical. Keep orbyte-echo-README.md.md synchronized with README.md.
2. Inspect the tree, Git status and diff, manifests, dependencies, tests and evidence. Report missing pieces. Preserve user changes. Roadmap text alone proves no capability.
3. Resume the last verified checkpoint. Explicit owner instructions govern scope. M00 requires explicit approval before any bootstrap. “Next” or “continue” resumes authorized work only. Never skip items or cross a milestone boundary without explicit approval.

## Delivery and collaboration

- Follow README Build workflow and Implementation roadmap in order. Define one behavior, dependencies, affected files and acceptance criteria. Prove a test fails for the expected reason, implement, run focused and full checks, review, correct, retest, document and report. Bootstrap checks must reject a deliberate defect before its temporary fixture is removed.
- When using specialists, require them to read these instructions and relevant files. Agree contracts and separate write ownership first. Require changed paths and test evidence. No independent scope or milestone changes. Use independent review for critical implementations. The lead inspects diffs, resolves conflicts and reruns integrated checks.
- Once Git exists, use focused branches and reviewable diffs. Inspect staged files and exclude secrets, generated build output and unrelated edits. Preserve history. Never reset user work, force push or publish without authority.
- Keep docs and these rules aligned with approved decisions. Record API and database behavior when introduced, migrations, rollback, known issues and changelog as relevant. Maintain docs/PROGRESS.md after each change with README evidence, blockers and next action. Use [ ], [~], [x], [!] and [F] as defined there.
- End milestones with a working demo, limitations and a specific approval request.

## Communication

- Keep routine updates under 15 words and routine completion reports under 100 words. Prefer brief bullets. Report meaningful progress, decisions, verification, blockers and next steps. Omit introductions, obvious operations, repetition and file-by-file narration.
- Give more detail only when technically necessary. Share full code only on request. Keep detailed evidence in project records. These rules supersede prior verbose report formats without reducing testing, security, review or documentation.
- Read relevant sections when sufficient. Avoid repeated reads and redundant tool calls. Use subagents only when they provide meaningful benefits.

## Implementation conventions

- Follow [architecture](docs/ARCHITECTURE.md) and README Repository layout. Keep apps/web and apps/admin separate from apps/api, apps/workers and apps/voice-gateway. Share contracts, database, domain, providers and UI through packages. Keep tests, infra and CI distinct.
- Prefer strict TypeScript, small modules, explicit errors and validated boundaries. Use kebab-case filenames, PascalCase React components and types, camelCase functions and values, snake_case database identifiers and UPPER_SNAKE_CASE environment names. Respect framework filenames. Explain business constants through versioned configuration.
- Pin Node LTS, pnpm and tool versions, commit lockfiles, use frozen installs and Turborepo. Justify major dependencies and costs. Follow README language evidence and service CI rules before adding a runtime.
- Before frontend changes read [frontend design](docs/FRONTEND_DESIGN.md) and [animation guide](docs/ANIMATION_GUIDE.md). Require explicit frontend approval and follow F01–F17 within approved milestones. Use Next.js and React with shared accessible components. Only Charcoal Black #101211, Bright White #FFFFFF and Electric Lime #B6F500 and opacity variants are permitted. Define --color-charcoal, --color-white and --color-lime in :root. Apply them to all surfaces including charts and shaders. Provide responsive keyboard navigation, focus, reduced motion, text statuses, loading skeletons, empty, error, disconnected, restricted and quota states. Label demos. Verify interactions in a browser. No dead controls or fabricated metrics.
- Keep NestJS/Fastify modular. Document versioned REST under /api/v1 with OpenAPI and generated clients. Validate inputs at runtime, rate-limit, centralize safe errors and structured redacted logging. Use authenticated sessions, server-side roles, scoped events, audit and recoverable jobs.
- Require reviewed Prisma migrations, transactional writes and scoped constraints. Test PostgreSQL row policies with a restricted role and transaction-local context. Derive workspace from verified membership. Scope storage, vectors, cache, jobs, sockets and exports. Never perform destructive operations on customer data without explicit permission.
- Follow README Plans and usage and Reliable call and payment workflow. Offer only Basic (₹399/month) and Premium (₹599/month). Keep usage top-ups separate. Server checks entitlements and tariffs. Reserve atomically, verify original webhook bytes, deduplicate events and operations, settle once and reconcile uncertain effects before retries. Preserve immutable history.
- Use replaceable adapters, synthetic contacts, deterministic fakes and English, Hindi and Hinglish evaluations. Treat retrieved content as untrusted. Validate tool requests against authorization, consent, suppression, price, quota and spend immediately before action. Stop on opt-out. Escalate uncertainty. Keep recording off by default.

## Secrets and verification

- Maintain safe .env.example and Git ignore rules when configuration begins. Separate local, test and production targets. Never overwrite local secrets, commit them or log personal data. Force fake mode and live flags off in CI. Use payment sandboxes only when approved. No live calls, external messages, paid usage, purchases or deployment without explicit authorization.
- Request credentials only for an approved integration. Explain the service, purpose, exact variable names and secure local file or secret store. Never request values in chat. Continue independent fake-mode work.
- Follow [testing](docs/TESTING.md) and every applicable README Test gate. Require at least 90% changed executable lines, 85% changed branches, all critical decisions, clean lint, types and production builds. Run every existing gate after every implementation until pnpm verify is available, then run it in full.
- Preserve first failures and traces. Reproduce, fix the root cause, add regression coverage and repeat focused and full verification. Never weaken assertions, disguise missing suites, accept flakes or substitute mocks for required integrations. Mark unavailable required checks BLOCKED. Continue independent approved work only. Done requires passing evidence, review and updated documentation.
