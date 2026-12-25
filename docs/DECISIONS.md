# Orbyte Echo decision register

Orbyte Echo is the AI Sales Automation Platform from ORBYTE Developer Infrastructure. The parent company is ORBYTE. Use **ORBYTE ECHO** for the wordmark and **Find. Call. Close.** as the tagline.

Use `orbyte-echo` for the repository and package, `orbyteEcho` for the internal identifier and `ORBYTE_ECHO_` for application environment variables. Preserve external contracts and tool-specific variable names.

## Baseline from the [README](../README.md)

- Use TypeScript across web, modular API, workers and voice gateway to share contracts. PostgreSQL owns durable state. Redis supports delivery. Separate streaming from asynchronous work. Defer other runtimes pending the evidence required under When to use another language. Add detailed records under docs/decisions when needed.
- Treat provider names as candidates. Keep fake mode independent of credentials. The owner approved only two monthly subscriptions, Basic at ₹399 and Premium at ₹599. Usage packs grant credits only. Allowances and expiry policies remain proposals subject to cost review.
- The double-extension file mirrors README.md. Maintain README.md as the product specification. The owner's approval gate precedes its First assignment.

## Frontend direction

The owner selected Charcoal Black #101211, Bright White #FFFFFF and Electric Lime #B6F500 exclusively, including opacity variants. Use an original mechanical voice core, GSAP marketing sequences and restrained operational motion. The existing two-plan decision governs the supplied pricing example. Frontend approval remains separate from milestone sequencing.

## Proposed M00 interpretations

- Reserve /health/live and /health/ready for infrastructure outside /api/v1. Return minimal status and no connection details. Readiness should return HTTP 503 during dependency failure. Liveness must remain independent.
- Introduce each suite with its first behavior and consolidate the runner in item 4. Validate empty optional service inventory explicitly. Exercise real foundation safety checks in the critical suite and expand it as business rules arrive.
- Use the existing local Git repository. Confirm the intended remote before publishing or changing branch protection. A local simulation cannot establish hosted enforcement.
- Pin Node 24.24.0 and pnpm 11.25.0. Native TypeScript stripping and node:test avoid an extra runner. Use Turbo for workspace tasks, TypeScript for strict checks and declarations, ESLint with typescript-eslint for linting and Prettier for formatting. The bootstrap validator deliberately accepts only credential-free loopback PostgreSQL URLs on the default port with exact development and test database names. Revisit credentials and verify actual database identity before M00.3 seeding. Keep session secrets locally generated and provider credentials optional in fake mode.

## M00.2 implementation

- Next.js and React serve a static shell with one client status component. CSS and an inline SVG keep the illustration available with WebGL disabled. GSAP and interactive 3D remain outside the smoke shell.
- NestJS with Fastify handles loopback probes. The Nest runtime uses reflect-metadata and RxJS. The two explicit Next rewrites avoid browser CORS configuration. Health responses contain no provider, tenant or exception details.
- A narrow generator derives the two typed probe calls from OpenAPI 3.1 without an additional runtime dependency. Expand or replace it before general API generation. Check in the generated client and detect drift on typecheck and build.
- Vitest with V8, jsdom and React Testing Library covers component behavior and cancellation. Playwright runs against built apps in Chromium. Axe checks serious and critical accessibility issues. No paid integrations.

## Roadmap risks

M02 pricing precedes M03 plan enforcement. Share a reviewed price fixture to prevent drift. M11 precedes M12 workflows and M13 public API access. Disclose unavailable features and exclude them from sale until verified. Revisit provider costs, applicable rules and release approvals before enabling real traffic.

## M00.3 local infrastructure

Use pgvector on PostgreSQL 17, Redis with no eviction and a digest-pinned RustFS S3 emulator because the proposed MinIO registry image was unavailable. Prisma 6 manages migrations and pg executes parameterized queries. BullMQ handles delivery and ioredis probes the local service. The AWS SDK uses explicit loopback endpoints and local credentials. These dependencies are for local or isolated CI use. No cloud account is required.

## M01.1 local identity

Use Node scrypt with versioned salts and fixed parameters. Random opaque bearer tokens have HMAC-SHA256 digests in PostgreSQL. A row lock on the account serializes one-time consumption, reset and session replacement. Re-registration replaces pending credentials only. Verification also requires that registration password to prevent approval of another registration. One active session per account. A session lasts 30 minutes from issue or rotation. Reset links expire after 15 minutes and verification after one hour. Key rotation invalidates every token.

Privileged users require operator-provisioned TOTP (RFC 6238, 30-second steps, six digits, one adjacent step either side). Consume counters monotonically. Password reset leaves MFA intact. The loopback API limits each route to 30 requests per source IP per minute per process. Before public deployment require distributed abuse prevention, encrypted MFA seed storage and an approved delivery provider. No real mail or production secrets in this stage.

## M01.2 workspace administration

Owner and administrator are privileged. Require operator-provisioned MFA under M01.1 before creating a workspace, becoming an administrator or managing a team. The creator is the sole owner. Ownership transfer is outside this increment. Only an owner can manage administrators. Other roles can list their own workspaces and see member IDs and roles in joined workspaces. Role changes and removal cancel invitations issued by the affected member.

Apply a server-managed member limit including the owner. New workspaces default to one seat. Until billing is connected use a trusted local fixture to set three for simulated Premium. Invites do not reserve seats. Serialize membership changes and acceptance by workspace using a transaction advisory lock. Check seats again at acceptance. Invite links use 32 random bytes and a keyed digest, expire after 24 hours and require the invited verified email. Replacement invalidates the prior link. Use only simulated local delivery. Never use the mail directory as a real outbox.

## M01.3 tenant boundaries

Use Socket.IO 4.8.4 on the existing Nest HTTP listener for the README real-time contract. Its matching client is test-only. No separate service or provider fees. Each WebSocket has one authenticated workspace. Check the bearer and current membership on connection, before server delivery and every five seconds while idle. Recheck following committed member changes. The only event is an invalidation carrying the workspace ID. Clients must refetch authorized data. The local server limits handshakes to 120 per minute across the process. Multi-instance fan-out and distributed limits require further work before scaling out.

Member exports use private RustFS storage. Only a privileged owner or administrator can request one. The API generates a new workspace-prefixed key, reads back and verifies the snapshot and attempts deletion before returning. No caller chooses the key or receives a storage credential or URL. Delivery fails closed on storage errors. Monitor for residual objects after outages or process termination. The local storage adapter uses the development service account. Require scoped production storage credentials and lifecycle cleanup before handling customer data.

Permission and session checks precede scoped queries. PostgreSQL independently checks membership against the transaction-local actor. Changing verification status, MFA seed or privilege now revokes credentials in the same transaction. Worker effects use a separate login, role and scoped transaction.

## M02.1 public rendering

Self-host variable Space Grotesk and Antonio via Fontsource for reproducible typography without third-party font requests. GSAP and ScrollTrigger coordinate the desktop story and release pins on reduced motion or cleanup. CSS and SVG keep the voice core usable without WebGL. Speech playback uses only local voices with a timed transcript fallback. Keep pricing in one fixture until billing is implemented.

## M02.2 workspace state

Keep bearer sessions in memory. The login and registration routes mount the dashboard after successful authentication. URL fragments contain a section and workspace ID for navigation only. Validate selection against authenticated membership before displaying a workspace. Unmount old forms and cancel pending reads during switches. Team permission denials clear the session locally. Profile edits and up to 50 recent notifications per workspace live only in React state until refresh or sign-out. They never configure a live sales assistant. M02.3 owns persistent data and reconnect work.

## M02.3 dashboard persistence

Supersedes the M02.2 session-only profile and inbox decision. PostgreSQL holds workspace data, with member-specific notification cursors. The editor retains its initial version while dirty, so conflicting updates are rejected. A fresh read follows each confirmed change. Reconnection uses browser connectivity events and explicit retries. Never replay writes automatically. This dashboard does not subscribe to continuous background updates. Refresh the inbox for changes from another session. Authentication remains in memory.

## M03.1 simulated monthly access

Supersedes the M01 manual seat fixture. PostgreSQL supplies authoritative versioned limits. The fake provider records a successful simulated charge in the workspace transaction. No external side effect is possible. One non-overlapping term per workspace avoids granting overlapping access on retries. Existing records survive expiry. M03.2 owns signed events, actual subscription transitions, renewals, allowance grants, grace, cancellation, refunds and invoices. Keep real payments disabled. Assistant, lead and campaign quotas are policy functions until the corresponding resources exist.

## M03.2 fake renewal policy

A paid month issues the pinned version's included minutes and invoice in the same transaction. No card, wallet spending, tax invoice or automatic collection is involved. Paid access ends at the UTC month boundary recorded at checkout. A due invoice can recover within 96 hours from that boundary. This provisional duration covers a short-month rollover and recovery delays. Only a signed failure during this window permits grace access to plan features. No allowance carries over. A signed renewal within the window starts at the original boundary, with the same price and version. After expiry a fresh checkout is required. A replacement checkout supersedes any earlier due invoice.

Owner or signed cancellation prevents renewal and preserves the remainder of paid access. During grace it ends access immediately. A signed full refund voids that term and its allowance immediately without reversing later independently paid periods. Late renewals cannot revive a cancelled, refunded, superseded or expired term. Partial refunds and live payments are unsupported. Confirm commercial policy before launch.

## M03.3 test mode only

Use [Razorpay Standard Payment Links](https://razorpay.com/docs/api/payments/payment-links/create-standard/) for a single test month. No recurring mandate, automatic collection, customer contact details or external notifications. Use Node fetch through the existing providers package. No new external dependency. [Reference lookup](https://razorpay.com/docs/api/payments/payment-links/fetch-all-standard/) with test credentials supplies the authoritative status. Require a single matching reference, link identity once known, currency INR, exact amount and full amount paid. Retries after ambiguous creation use lookup only. An empty result stays pending for operator investigation. Never infer settlement or start a second collection after a timeout. A real test-mode run is required before provider approval.

## M04.1 voice credit accounting

Only the local voice fixture has a tariff. Version 1 uses 60,000 milliseconds per minute and 100 paise per unit for synthetic cost checks. This is not a commercial price. Provision newer versions by migration. The latest version is required for new holds and settlement uses the pinned version. No other operation can use this voice rate. Unknown rates fail closed.

The API owns one internal transaction boundary for now. Only verified billing grants provision included minutes. Purchased and promotional funding in tests is synthetic. No public credit creation, automated release, wallet statement, live dispatch or vendor spending is enabled. Top-ups and reconciliation belong to M04.2 and the statement belongs to M04.3.

## M04.2 simulated cost controls

These are local test assumptions only. One simulated ₹10 pack adds ten non-expiring minutes, capped at ten packs per India calendar month. A current paid month is required to purchase. Purchased units survive subscription expiry and cannot enable service. No actual tax invoice, refunds or payment collection occur. Razorpay test mode cannot use this simulated purchase path. Commercial pack pricing and terms still require approval.

Default voice usage cap is ₹100 per month including held exposure. Zero stops new reservations. Lower limits preserve existing holds and settlements. Purchases are tracked separately. The default two-minute threshold sends a generic workspace inbox warning on entry into the low state. Restoring the balance above the threshold re-arms the warning. Reconciliation is a repeatable worker job invoked on demand. No external notification, new scheduler or production payment integration is enabled.

## M04.3 · Usage statement

Compute running balances before cursor filtering in a single PostgreSQL snapshot. This avoids a second ledger. Each page scans workspace history under the existing workspace lock. Benchmark large histories before production and consider immutable balance checkpoints if necessary.

## M05.1 · CRM

Privileged owners and administrators on an active plan manage CRM. Sales and manager memberships may own leads. Ownership alone grants no access. Accept UTF-8 CSV with the fixed header name,email,phone,company and one physical line per contact, maximum 100 records or 32 KiB. Support quoted commas and doubled quotes. Require name and at least one valid identifier. Normalize Indian mobiles to +91, accept international numbers with +, lowercase email and case-fold company keys. A match on either contact identifier skips the entire row. No automatic merges or outreach. Use existing membership IDs because display names are unavailable.

## M05.2 · Contact permissions

M05.2 supports voice and email for sales or follow-up about a demo or quote. Evidence references are unique per workspace. Owners or administrators attest to a signed form or verified opt-in. We do not independently verify external documents. Reject public listings, future grants, overlapping grants and reused references. Only the latest exact match applies from the grant instant up to but excluding expiry. A new grant after withdrawal requires newer evidence. An all-channel opt-out permanently overrides grants for this workspace lead. Changes share the workspace transaction lock. Delivery stays disabled. No live communication, queue or automated permission collection exists.

## M05.3 · Contact policy

Daily 10:00 inclusive to 18:00 exclusive in workspace time is a configurable database default for simulation only. It is neither a legal determination nor a recipient preference. Email has no voice window. Unknown or mismatched evidence, expiry, withdrawal, opt-out and pending manual review block contact. Review holds cover the whole lead. Privileged owners or administrators can resolve a hold without modifying consent. Every preview retains the delivery-disabled exclusion. No outbound integration is active.

## M06.1 · Discovery

Use two first-party synthetic source adapters under a static allowlist. The demo allowance is one to six observations per search. Charge zero paise and count raw observations before grouping by exact name, city and sector. The last 20 snapshots double as reusable filters. No external provider, paid tariff, wallet mutation, import, scoring or communication is enabled. Real sources require verified license terms, data retention rules and a separate metered workflow before use.

## M06.2 · Website evidence

Only local synthetic pages can be analyzed. Match complete supported booking sentences in bounded first-party text. Preserve both observations on conflict. Unavailable or inconclusive pages stay unknown. The adapter simulates timeout and performs no DNS, fetching, script execution, outreach or paid research. Reuse captures to avoid duplicate processing. Deletion applies to website evidence across an entire workspace. Live crawling, scoring and pitches remain outside this increment.

## M06.3 · Recommendations and pitch previews

The score represents evidence coverage, never lead quality or likelihood of purchase. Give one point per distinct directory (up to two) and two points for consistent booking evidence. Missing pages, timeouts and conflicts add zero website points. The customer can change the workspace note and pitch focus independently. Only validated booking categories can select a factual opener. Conflicting or absent information produces questions. Never interpolate notes, raw page text or identifiers into the preview. No contact status changes, provider requests, charging or delivery.

## M07.1 · Assistant publishing

Start with one service per assistant and positive integer paise represented as decimal strings. The minimum cannot exceed the list price. Unknown answers either trigger immediate handoff or one clarification before handoff. Store up to three approved UTF-8 text documents (4,000 characters each) and eight FAQ pairs inline per revision. Treat content as inert text. Removing it from the next publication preserves historical snapshots. Retrieval must exclude removed material independently of snapshot retention. No vectors, planner or campaign execution in this step.

## M07.2 · Published knowledge search

For the bounded M07.1 plain-text input, use synchronous PostgreSQL extraction and lexical search. A single transaction prevents a queue delay from exposing removed content. Match every normalized keyword within one passage, including FAQ questions and answers. Prefer contiguous text matches then shorter passages. Use 600-character windows with 160 characters of overlap and exclude broken edge words. This supports Hindi, English and mixed queries without provider calls. Semantic similarity, binary file extraction and generated answers are outside this implementation.

## M07.3 · Command planner

The planner is deterministic and calls no model. A closed registry has two tools: quote_price (free, compares an offer with the stored minimum) and prepare_campaign (chargeable, owner only, 1–500 calling minutes). Tool availability, authority, price floors and tariffs come only from server records. Uploaded documents are inert text and are never consulted. The cost is minutes at the latest local voice tariff (no commercial price) and must fit the monthly cap including held exposure. An unknown tariff or a cap breach denies the plan. Every plan is recorded. Approval is a separate append-only owner fact within 15 minutes. It repeats version, tariff and cap checks and neither reserves funds nor places calls. M09 must re-run authorization, consent, suppression, price, quota and spend checks immediately before any dispatch. Counting active campaigns against plan quotas waits for M09 because campaigns do not exist yet. The dashboard has no planner screen. It requires separate frontend approval.

Review follow-up (M07.3): plan requests carry no idempotency key, so retries append further immutable records and only the per-route rate limit bounds growth. Add request keys or retention rules before scaling. Approval conditions are also enforced by the database row policy, so a raw insert cannot approve a denied, expired or re-priced plan. Several unapproved plans can each fit under the cap. M09 must reserve funds and recheck at dispatch. Approval failures share one 409 by design.

## M08.1 · Voice playground input and output

Scope is the browser I/O layer only: microphone permission, a streaming-style transcript, speech output, interruption and a text fallback. Conversation states, the evaluation corpus and latency metrics belong to M08.2 and M08.3. No speech provider is approved, so a scripted demo transcriber stands in. It feeds fixed phrases as audio chunks arrive and never analyses audio. Chunks are discarded, nothing is recorded or uploaded, and the interface says so. Replies come only from the published-knowledge search (M07.2) and are spoken with the browser speech engine, so there is no provider cost. The browser speech engine may use network voices, and the typed message goes to the retrieve API. The microphone starts only on a button press. Starting it, or pressing Interrupt, cancels speech and any pending lookup, and late audio events are ignored through an utterance token. Blocked, missing and lost devices fall back to text. The planner is not called from the playground yet. A real transcription provider needs an approved service, credentials and consent copy.

## M08.2 · Conversation states

The conversation is a deterministic state machine in apps/web/app/conversation.ts, with no model. Stages are introduction, qualification, offer, scheduling, handoff, opt-out and end. The assistant names itself and says it is an AI in the first line. An opt-out phrase in English, Hindi or Hinglish wins over every other intent, from any stage, closes the call and ignores later turns. A below-floor price gets a consultation offer without any promise of a discount. A price between the floor and the list, or a request for a person, goes to a human. Time parsing resolves today, tomorrow and the day after in the business time zone (Asia/Kolkata for now). A time without AM or PM, such as "Kal chaar baje", asks which before anything is booked, and booking needs an explicit yes. Booking is a labelled demo and touches no calendar. Questions run the published-knowledge search. A missing answer clarifies once or hands off according to the assistant profile. Retrieved text is spoken but cannot change stage, price or tools. The opt-out is recorded as the session outcome and an on-screen event for the synthetic contact. Persisting it as a suppression needs a real lead and belongs to M09. Closing a call stops the microphone.

## M08.3 · Evaluation corpus and call metrics

The baseline corpus is 60 scenarios in apps/web/app/evaluation.ts: 20 behaviours, each in English, Hindi and Hinglish. It runs the same deterministic engine as the playground with a fixed clock (Friday 25 December 2026, 10:00 India time), a synthetic profile and scripted knowledge answers, so it needs no network, model or contact data. Each scenario asserts the outcome, the stage, the final reply text and, where it matters, the exact events. The runner is exposed in the playground as Run baseline scenarios and reports totals per language and any failing ids. A failing run lists the ids and never reports a pass.

The call summary shows outcome, turn count, reply latency and transcript confidence. Latency is the time the browser took to produce a reply after a message, including the knowledge lookup when one is made. It is not telephone or speech latency. Transcript confidence comes from the scripted demo transcriber, so it is labelled "scripted demo" and is not a measurement of any audio. Typed messages carry no confidence and the summary says so. The opening greeting has no latency because no message caused it. Real speech confidence and network latency arrive with the real speech adapters in M09 and must replace these labels then.

Limits: scenarios use regular expressions on reply text, so a wording change needs a corpus update; the corpus is a baseline, not coverage of real customer speech; the fixed time zone remains Asia/Kolkata.
