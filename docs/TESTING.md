# Orbyte Echo verification strategy

The [README](../README.md) Test gates define the required suites and thresholds. This document describes their rollout. Commands below are planned until the manifest exists.

## Evidence and failure handling

For documentation changes validate local links and anchors, headings, formatting, referenced commands against the manifest when present, and consistency with the specification. For bootstrap prove the check rejects an intentional defect, preserve the result, remove only the temporary fixture and rerun. For later behaviors first confirm the intended failing assertion.

Run focused checks and every available regression check after each implementation. Record gaps until M00 item 4. Thereafter pnpm verify must enforce this order and propagate nonzero failures.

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

## M00 demonstration

Reproduce README Local setup from a clean checkout with pinned tools and isolated targets. Verify both probes, stop only disposable Redis and observe failed readiness with healthy liveness. Restore Redis, submit and replay the same synthetic job and verify one durable effect. Demonstrate a deliberate failing test blocks CI and a corrected clean run passes. Retain redacted evidence of required branch checks. Leave unavailable hosted checks BLOCKED.
