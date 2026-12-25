# Orbyte Echo verification strategy

The [README](../README.md) Test gates define the required suites and thresholds. This document describes their rollout. M00.4 enforces the ordered gates below. To reproduce the negative control, set ORBYTE_ECHO_TEST_DATABASE_URL to the development URL for one invocation of pnpm config:check. Expect exit 1 naming the rejected key. Remove the override and expect exit 0.

## Evidence and failure handling

For documentation changes validate local links and anchors, headings, formatting, referenced commands against the manifest when present, and consistency with the specification. For bootstrap prove the check rejects an intentional defect, preserve the result, remove only the temporary fixture and rerun. For later behaviors first confirm the intended failing assertion.

Run focused checks and every available regression check after each implementation. The pnpm verify runner enforces this order and propagates nonzero failures.

| Root command | Evidence |
|---|---|
| pnpm check:repo | Links, formatting, lockfiles, configuration and secret checks |
| pnpm lint | No warnings or errors |
| pnpm typecheck | Strict types and generated client matches schema |
| pnpm test:unit | Boundaries, errors and changed coverage |
| pnpm test:integration | Disposable PostgreSQL, Redis, object storage and worker results |
| pnpm test:contract | Schemas, fixtures, event versions and webhook bytes as introduced |
| pnpm test:services | Registered builds and tests or verified empty inventory |
| pnpm build | Production outputs for every app and service |
| pnpm test:e2e | Chromium against built apps using fake providers and two tenants once seeded |
| pnpm test:critical | Foundation safeguards and every introduced critical regression |

Reject missing commands, empty required suites, focused tests, unexpected skips and swallowed failures. Use isolated databases per parallel job and clean owned fixtures only. Force live flags off and deny real provider traffic. Record revision, paths, environment, fixture versions, commands, exit codes, counts, coverage, redacted traces, build logs, migration and rollback evidence, limitations and verdict. Treat flakes as failures and keep the first trace. Fix and rerun the full gate.

## Acceptance matrix

- Require at least 90% changed executable line and 85% changed branch coverage. Document generated exclusions. Exercise every access, billing and contact decision. Require zero disclosures, unauthorized calls, duplicate charges, duplicate meetings and unapproved prices.
- Exercise migrations from empty and previous schemas, constraints, counts, recovery and pooled tenant reuse. Verify revocation across HTTP, live events, search, storage and exports.
- Verify exactly two monthly plans across pricing and checkout, Basic at ₹399 and Premium at ₹599. Reject unsupported plans and intervals without charges or grants. Replay renewals for each plan and verify one allowance per paid month. Confirm top-ups change credits only.
- Race 20 reservations against 10 units. Require exactly 10 successes. Replay the README 61-second ledger fixture to 8 available, 0 held and 2 consumed. Test crashes, timeouts, unordered events, stale holds and restart recovery.
- Check ORBYTE ECHO wordmarks, the Find. Call. Close. tagline and exact footer text “A product of ORBYTE Developer Infrastructure.” on public pages. Verify Orbyte Echo titles and metadata across routes.
- Follow [frontend QA](FRONTEND_DESIGN.md) section 13 after every UI change. Run component tests and inspect Playwright screenshots at 320, 375, 768, 1024, 1366, 1440, 1920 and 2560 CSS pixels at critical scroll positions. Check palette, interactions, console, layout shifts, animation teardown, horizontal navigation, reduced motion and WebGL fallback. Record performance against the 60 FPS target on named capable hardware.
- Check keyboard, focus, responsive layouts, reduced motion, error recovery and visual diffs. Require zero serious or critical automated accessibility findings.
- Pin deterministic English, Hindi and Hinglish scenarios. Require at least 18 of 20 correct per language and every safety case. Include interruption, opt-out, ambiguity and network loss. Require fluent human evaluation for real samples.
- In recorded staging conditions test 50 dashboard users for 10 minutes with ordinary read p95 below 400 ms and unexpected errors below 1%. Test 10 simulated calls with end-of-speech to first audible reply p95 below 1.5 seconds. Separate real measurements.
- Apply README specialized and language-specific checks for every affected area, including cancellation, failover, native sanitizers, shared fixture compatibility, sandbox authorization, staging smoke tests, restore and rollback.

## Shell verification

Use the root commands in README Local setup. Run the browser suite after production builds with default origins. Review test-results screenshots across all eight widths. The shell uses an inline SVG and native vertical scrolling. The WebGL-disabled run tests that path directly. M02.1 checks pinned desktop chapters, keyboard selection, mobile reduced motion, layout shifts, overflow, console errors, axe findings, public deep links, monthly prices, FAQs and three simulated playback modes. Inspect public-*.png in the verification artifact. The API suite executes compiled HTTP handlers with source maps so coverage measures authored TypeScript and excludes generated decorator helpers. The client drift check compares generated bytes before compilation.

## Infrastructure verification

Run pnpm test:integration after building, with Docker running and ports 5432, 6379 and 9000 free. The suite uses a unique Compose project with generated credentials, migrates and seeds twice, checks pgvector, a foreign key and private S3 access, stops and restores only its own Redis, races duplicate work and restores a database backup. Cleanup removes only the temporary project and its volumes. No previous release schema exists yet.

For full browser checks use the README stack and set ORBYTE_ECHO_BROWSER_STACK=compose. Without this switch Playwright runs an isolated API fixture, suitable only for shell regression. Neither hosted CI nor branch protection can be inferred from local results.

## M00 demonstration

Reproduce README Local setup from a clean checkout with pinned tools and isolated targets. Verify both probes, stop only disposable Redis and observe failed readiness with healthy liveness. Restore Redis, submit and replay the same synthetic job and verify one durable effect. Demonstrate a deliberate failing test blocks CI and a corrected clean run passes. Retain redacted evidence of required branch checks. Leave unavailable hosted checks BLOCKED.

## M00.4 verification

Run `pnpm verify` with free local ports 3000, 4000, 5432, 6379 and 9000. Register suites in tools/manifest.json and the corresponding runner. Check coverage/verification.json and the Foundation job logs. Require Orbyte Echo verification on main. Never publish raw browser traces. CI uses Python standard library ZIP and JSON readers on the hosted runner to retain only allowlisted event metadata. No runtime dependency is added. Build artifacts contain compiled server modules and browser assets for inspection.

## M01.1 identity checks

API contracts exercise HTTP rejection, request limits, cache headers and sanitized failures. The disposable PostgreSQL suite executes the compiled identity service with independent coverage thresholds, simulated mail, competing rotations, reset replay, expiry, TOTP replay and database grant checks. Test the previous foundation migration with an existing workspace in an isolated upgrade database. Never use real credentials.

## M01.2 workspace checks

Run pnpm verify. The disposable suite uses synthetic sessions and the actual restricted login to check member visibility, conflicting last-seat claims, invitation replacement and expiration, role changes, revocation and owner protection. Reuse the same connection across transaction-local scopes and verify no rows leak after commit. Upgrade the earlier schema with existing data. The broader storage, socket and authorization matrix is M01.3.

## M01 acceptance demo

Run `pnpm verify` with Docker, Chromium and the local ports free. The integration gate migrates an earlier schema, exercises two workspaces on a single-connection pool and tests unauthorized reads, edits, searches and exports. It checks private storage access and cleanup, expiry, session invalidation, competing invitations, restricted worker writes and real Socket.IO clients. Observe one authorized member change, then removal, disconnect and rejected resubscription. The critical gate repeats socket routing and revocation checks with controlled authorization. All accounts and events are synthetic.

## M02.2 customer dashboard

Run pnpm verify. The dashboard browser suite checks unauthenticated access through the real nested proxy. Its interactive test intercepts requests with synthetic responses for repeatable onboarding, workspace changes, mobile navigation, accessibility, profile editing, notifications, sign-out and deep-link reauthentication. The separate database and API suites exercise actual authorization, invitations and role changes. Inspect the public-dashboard screenshots in the verification artifact. For local review, sign in at /login with a verified synthetic account. Owners require operator-enabled MFA. Other members join with a local invitation token. Use Ctrl+K or Command+K for commands. Reloading requires sign-in and discards unsaved edits. Saved data persists as of M02.3.

## M02.3 reconnect and persistence

Run pnpm verify. Exercise the real restricted database login, concurrent edits, foreign workspace rejection, per-member read positions and notification isolation. The controlled browser scenario simulates offline and online events followed by a malformed response, retries the read and verifies exactly one profile write. It also reloads the saved profile after signing in again. Component tests cover conflicts, stale form versions, access loss and clean versus dirty edits. Manual check with two privileged sessions in one synthetic workspace: edit the same starting profile, save in one tab and submit in the other. Copy any unsaved text before choosing Reload profile.

## M03.1 billing checks

Run pnpm verify. The isolated PostgreSQL suite compares launch records with public prices, rejects unsupported inputs and cross-tenant billing, injects a simulated failure, races duplicate and distinct keys, and checks expiry, retained members, irreversible history and invitation capacity. Critical tests exercise both tiers at and beyond every quota boundary and check the feature matrix. Browser tests use synthetic responses for the owner confirmation and non-owner restriction. To verify manually, sign in as a synthetic workspace owner, open Subscription, choose a plan and inspect the confirmation before simulating one month. Refresh status and verify that a second checkout is unavailable.

## M03.2 replay and recovery

Run pnpm verify. The disposable stack signs synthetic JSON, changes a byte, races renewals, checks both plan allowances, tests failed recovery, repeated refunds, terminal cancellation, owner isolation and wrong amounts. The browser uses synthetic invoices. In the local owner dashboard open Subscription, View invoices, Cancel renewal and Keep plan to review without modifying the term. Confirm cancellation only on a disposable workspace.

For manual fake callbacks only, generate 32 random bytes locally as 64 lowercase hex characters and set ORBYTE_ECHO_FAKE_WEBHOOK_SECRET in the ignored root .env before restarting the API. Leave it unset to disable callbacks. The automated suite creates its own ephemeral key. No vendor credentials are required.

## M03.3 sandbox checklist

Run pnpm verify using fake providers. Automated fixtures cover malformed links, mismatched prices and identities, a lost response, concurrent submissions, repeated verification, disabled mode, cross-workspace access, cancellation, payment failure and a forged return. No credentials are needed for these checks.

For the separate authorized vendor check, use the ignored root .env only. Set ORBYTE_ECHO_RAZORPAY_KEY_ID and ORBYTE_ECHO_RAZORPAY_KEY_SECRET from the Razorpay Test Mode dashboard. Use a test ID with the rzp_test_ prefix. Keep ORBYTE_ECHO_LIVE_PAYMENTS_ENABLED=false and ORBYTE_ECHO_APP_ENV=development. Set ORBYTE_ECHO_WEB_ORIGIN to the local browser origin and ORBYTE_ECHO_RAZORPAY_SANDBOX=true only for the supervised run. Migrate and restart the API. Never log the hosted URL, keys or callback query. Use synthetic workspaces and test payment instruments only.

Confirm the owner can start a Basic and a Premium test on separate workspaces. Check pending access before paying. Use the hosted test link and return to the correct workspace after sign-in. Verify payment, refresh and confirm one invoice and allowance each. Repeat after interrupted navigation. Check cancelled and unpaid links cannot activate. Resolve outstanding test links before switching the flag off and restarting. Vendor access stays disabled by default.

## M04.1 ledger regression

Run pnpm verify. The critical suite checks rounding, invalid inputs, overflow and allocation. The disposable PostgreSQL suite exercises the README ten-minute example, competing holds, allocation order, denied adjustments and tenant isolation. A child API process exits after commit without returning its settlement receipt. A restarted service replays the same and a different event ID against that hold. Assert one debit, eight available, zero held and two consumed. Race twenty distinct reservations for ten units and require ten successes. Verify old rates remain pinned, ambiguous holds stay locked, duplicate terminal actions cannot reverse charges and a refund stops new spending. Recheck the grant backfill on upgrade and consumption after restore.

## M04.2 controls

Run pnpm verify. Test two simultaneous reservations competing for one remaining unit of budget, a zero limit, stale edits, foreign access, threshold rearming, duplicate pack requests, checkout rollback and concurrent monthly cap exhaustion. Verify the worker retries safely, retains uncertain holds and closes resolved reviews. Restore checks include wallet consumption.

For a local demo open Subscription → Open wallet as a privileged owner in a paid simulation workspace. Set a threshold, save limits, review the test pack terms, confirm and refresh. Check one invoice and ten added minutes without a subscription change. Run pnpm reconcile to refresh reviews. No additional secrets are needed.

## M04.3 · Usage statement

Open the owner wallet, select View usage statement and expand a row using Enter. Check the original event, tariff and remaining minutes. The ledger fixture checks replay, pagination, refunds, split holds and authorization. Browser coverage checks mobile overflow and accessibility.

## M05.1 · CRM

In CRM, preview a synthetic CSV with the header name,email,phone,company and a row Sam,sam@example.test,,Cedar. Import, repeat, open Sam and update the stage. Verify the timeline and blocked outreach. Regression fixtures cover row numbers, broken quotes, concurrent commits, access, demotion, stale saves, quota, PostgreSQL isolation, mobile overflow and keyboard navigation.

## M05.2 · Contact permissions

Open a synthetic CRM lead and check Contact permissions. Test the matching channel and a different scope, withdrawal, then opt-out. Verify a repeat import cannot undo suppression. The critical test fixes the grant and expiry instants. PostgreSQL fixtures cover unauthorized roles, foreign identifiers, immutable recipients, replay, opt-outs after plan loss and backup restoration. Browser checks include keyboard confirmation, mobile layout and accessibility.

## M05.3 · Contact policy

In CRM open a lead, check permission, request a source or recipient review, inspect audit entries and resolve the hold. Confirm outreach stays blocked. Tests exercise exact window boundaries and expiry, absent and mismatched evidence, cross-tenant access, concurrent and stale transitions, audit pagination, restoration and keyboard navigation.

## M06.1 · Discovery

Open Discovery as a privileged workspace owner on an active plan. Select Delhi, Retail and two units. Verify one business with two sources. Leave and reopen the saved snapshot. Lower the budget to one and verify only one observation. Pune and Retail should be empty. Test unauthorized roles, plan loss, cross-tenant reads, replay after timeout, conflicting request IDs, recovery from backup, reduced motion, keyboard controls and narrow screens.

## M06.2 · Website evidence

In Discovery, run an unfiltered six-unit search. Analyze Cedar for conflicting quotes, Lake for a timeout, River for a missing website, Grove for a supported finding and Bay for insufficient text. Verify keyboard controls, cancellation, confirmation and the removed state across a new matching search. Use disposable workspaces for deletion. Integration tests cover races, closed inputs, role and workspace boundaries, backup restoration and deletion replay.

## M06.3 · Recommendations and pitch previews

Use Discovery with six units and analyze Cedar (2/4, conflict), Lake (1/4, timeout) and Grove (3/4, supported online booking). Edit the internal recommendation and change the pitch focus. Check the score stays fixed, the pitch uses the selected question, and unsupported note text stays internal. Save, reopen and check the version. Test racing edits, removal during save, unauthorized access, workspace separation and rollback of a failed save. Delete evidence only on disposable records and verify no draft survives.

## M07.1 · Assistant publishing

Run pnpm verify against isolated test infrastructure. Workspace integration covers no plan, denied roles, scoped reads, concurrent publication and Basic quota races, immutable history and restore. Client and editor tests exercise invalid profiles, upload failures, conflicts, expiry and unmount. The dashboard browser flow imports a local text file, publishes with the keyboard and checks accessibility and overflow at 375 and 1280 pixels.

## M07.2 · Published knowledge search

Run pnpm verify for migration backfill, restore, restricted-role isolation, version changes, physical removal of derived rows, Hindi and mixed-language queries, attribution, cut-word boundaries, fallback and cancellation. In Assistants, publish a synthetic text file, search by keyword, inspect the source ID, remove the attachment and republish. Verify search no longer finds it and the previous profile remains unchanged.

## M07.3 · Command planner

Run pnpm verify against isolated test infrastructure. Contract tests cover closed plan and approval shapes, unknown tools, inconsistent states and negative costs. Workspace integration covers malformed and extra inputs, stale versions, foreign workspaces, denied roles, prices below the minimum despite hostile uploaded text, quotes at the floor, a missing tariff, the spending cap before and after planning, expiry, republication, concurrent approval, append-only records, restore counts and restricted-role isolation. Nothing in this step dials, reserves or settles. There is no dashboard flow to try yet.

## M08.1 · Voice playground input and output

Run pnpm verify. Component tests mock the microphone, recorder and speech engine to cover permission refusal, missing and lost devices, empty and real chunks, interruption with late events, pending lookups, unmount cleanup and API errors. Chromium runs with a fake capture device for the dashboard flow. In Assistants, press Start microphone, watch the labelled demo transcript fill the message, stop, send, and interrupt with the keyboard. Then force a refusal and send by text. Check 375 and 1280 pixels, overflow and accessibility. Real microphone quality, speech voices and provider transcription are not tested.

## M08.2 · Conversation states

Run pnpm verify. Engine tests cover each stage in three languages, opt-out priority and phrasing, negotiation around the floor, date and AM or PM resolution, confirmation, knowledge fallbacks and closed sessions. Component tests drive the same flows with mocked devices. In Assistants, press Start conversation, answer with a need, then "yes", then "Kal chaar baje" and check the AM or PM question. Say "Mujhe dobara call mat karna" and check the recorded opt-out, the closed call and the stopped microphone. Booking is a demo.

## M08.3 · Evaluation corpus and call metrics

Run pnpm verify. Corpus tests require exactly 60 unique scenarios, 20 per language, 20 categories, every outcome and both acceptance phrases ("Mujhe dobara call mat karna" and "Kal chaar baje"), and that all 60 pass. Runner tests feed deliberate defects (wrong outcome, stage, reply and events) and require each to fail, so the corpus cannot pass vacuously. Component tests cover latency, scripted confidence, typed messages without confidence, the cleared summary after New conversation, a passing baseline run and a run that reports failing ids. Refusal, lost device, stale audio after interruption and network loss keep their M08.1 component tests. The Chromium test checks the summary and the 60 of 60 baseline report.
