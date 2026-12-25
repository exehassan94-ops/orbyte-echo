# Orbyte Echo API

Infrastructure requests are public, read-only GETs outside /api/v1. The [OpenAPI document](../packages/contracts/openapi.json) defines closed response objects with a single status field. No credentials or customer data are needed. Responses use Cache-Control no-store.

| Path | HTTP | JSON | Meaning |
|---|---|---|---|
| /health/live | 200 | `{"status":"live"}` | Nest and Fastify are answering HTTP requests |
| /health/ready | 200 | `{"status":"ready"}` | The API has initialized and its readiness check succeeds |
| /health/ready | 503 | `{"status":"unavailable"}` | The readiness check returned false, threw or exceeded 1.5 seconds |

The application checks the development database schema and vector type, Redis PING and authenticated S3 bucket listing in parallel. Any failure makes readiness unavailable. Keep liveness independent so an outage cannot trigger unnecessary API restarts.

The Next.js shell forwards only these two paths to the loopback API. The browser requests both concurrently on first render and on manual retry. It cancels pending requests on unmount and limits each check to five seconds. It treats non-200 responses, redirects, network errors and malformed payloads as unsuccessful probes.

Edit the OpenAPI file first. Run `pnpm --filter @orbyte-echo/contracts generate` and review the generated TypeScript diff. The generator covers health GETs, identity POSTs and workspace operations. Type checking fails on drift. Run `pnpm test:contract` to exercise client validation and real HTTP responses.

## M01.1 identity

Use POST with JSON under `/api/v1/auth`. Send only the documented fields. The generated `auth` client uses relative paths, accepts an AbortSignal as the final argument, omits cookies and rejects redirects. Use a trusted same-origin API gateway for browser integration. The M00 shell only proxies health.

| Suffix | JSON request fields | Additional header | HTTP 200 response |
| --- | --- | --- | --- |
| register | email, password | — | `{"status":"ok"}` |
| verify | token, password | — | `{"status":"ok"}` |
| sessions | email, password, optional otp | — | accessToken |
| rotate | empty object | Authorization bearer | accessToken |
| logout | empty object | Authorization bearer | `{"status":"ok"}` |
| forgot | email | — | `{"status":"ok"}` |
| reset | token, password | — | `{"status":"ok"}` |

Email uses the ASCII pattern in OpenAPI with a 254-character limit and is normalized to lowercase. Passwords use 15–128 characters and must contain a non-whitespace character. Verification requires the original registration password alongside the emailed token. Send a six-digit string for otp, including any leading zeros. Verification, reset and opaque session tokens use 43 base64url characters. Bearer requests use `Authorization: Bearer <accessToken>`. Replace the session token after rotation. Keep credentials, links and token values out of logs and persistent browser storage.

The identity API uses a generic `{"status":"error"}` response for invalid requests (400), authentication failures (401), throttling (429) and unavailability (503). The client reports the HTTP status without exposing the error body. Development delivery uses simulated providers only.

Local simulated delivery writes one private JSON message per link under the current user's home directory in `.orbyte-echo/mail`. Inspect only your local synthetic messages, keep them private and delete expired ones. Re-registering before verification replaces the pending password and link. After verification, duplicate registration leaves credentials unchanged. Forgot and register use the same response for existing and missing accounts.

## M01.2 workspaces

Use `Authorization: Bearer <accessToken>` for all routes below. The generated `workspaces` client takes the bearer value first, followed by any path identifiers in order, the JSON body if listed, then an AbortSignal. All paths are relative to `/api/v1/workspaces`.

| Method and suffix | Client | Body fields | HTTP 200 |
| --- | --- | --- | --- |
| GET at root | list | — | `{workspaces: [{id, name, role}]}` |
| POST at root | create | name | `{id, name, role}` |
| GET `/{id}/members` | members | — | `{members: [{userId, role}]}` |
| POST `/{id}/invitations` | invite | email, role | `{"status":"ok"}` |
| DELETE `/{id}/invitations` | revoke | email | `{"status":"ok"}` |
| POST `/accept` | accept | token | `{"status":"ok"}` |
| PATCH `/{id}/members/{userId}` | changeRole | role | `{"status":"ok"}` |
| DELETE `/{id}/members/{userId}` | remove | — | `{"status":"ok"}` |

Use UUIDs for both path identifiers. The API trims workspace names and requires 1–100 characters after trimming. Control characters and unpaired surrogates are rejected. Email and token formats follow the identity contract. Send the invitation token in the JSON body. Assignable roles are administrator, manager, sales, analyst and billing. The owner role is read-only. The server determines access from current membership.

Every error uses `{"status":"error"}`. In addition to the identity error statuses, 403 indicates denied access and 409 indicates a conflict. Keep request bodies intact when forwarding invitation revocations through proxies.

## M01.3 member search, export and events

Both GET requests require a bearer session and a workspace UUID. Both return HTTP 200 with `{members: [{userId, role}]}` on success. The same error statuses apply as for workspace membership.

| Path | Generated client call | Access |
| --- | --- | --- |
| `/api/v1/workspaces/{id}/members/search?role=sales` | `workspaces.search(bearer, id, role, signal)` | Active workspace members. Supply exactly one role from owner, administrator, manager, sales, analyst or billing. |
| `/api/v1/workspaces/{id}/members/export` | `workspaces.export(bearer, id, signal)` | Owner or administrator with privileged MFA. |

Use Socket.IO with WebSocket transport only (`transports: ["websocket"]`). Browser origins are limited to HTTP localhost or 127.0.0.1 on port 3000. Connect with handshake `auth: {bearer, workspaceId}`. Pass the raw session token as `bearer` and the workspace UUID as `workspaceId`. Keep credentials out of the URL. The server checks the session and membership before sending `members.changed`. Its payload contains only `{workspaceId}`. Refresh the authorized member list to see changes. Reconnect with the current token after rotation.

## M02.3 connected dashboard

These authenticated routes are relative to `/api/v1/workspaces/{id}`. The generated client takes the bearer, workspace UUID, any listed body and an AbortSignal. Cancel old reads on workspace changes and fetch the selected workspace again after reconnecting. Keep session credentials out of persistent browser storage.

| Method and suffix | Client | Request | HTTP 200 |
| --- | --- | --- | --- |
| GET `/dashboard` | dashboard | No body | `{profile, notifications}` |
| PATCH `/profile` | saveProfile | name, industry, description, language, version | `{"status":"ok"}` |
| POST `/notifications` | updateNotifications | action, through | `{"status":"ok"}` |

The profile is null until first saved. A privileged owner or administrator sends the complete profile with an empty version string on creation and the returned UUID version on edits. Names and industries allow 1–100 Unicode characters each. Descriptions allow 1–500 including line breaks. Trim fields and select English, Hindi or Hinglish. On HTTP 409 fetch the current version and resolve the conflict before resubmitting.

Notifications contain a positive integer id, message and boolean read flag. The response includes up to 50 uncleared entries in descending ID order. To mark items read or clear them, send `action` as `read` or `clear` and `through` as the decimal string of the newest displayed notification ID. State is per member per workspace. Later arrivals remain untouched. Refresh after a successful mutation and verify state before retrying a request with an uncertain outcome.

## M03.1 simulated checkout

All routes are relative to /api/v1/workspaces/{id}. Send a bearer session. The privileged workspace owner can use the first two routes.

| Method and suffix | Client | Request | Result |
| --- | --- | --- | --- |
| POST /checkout | workspaces.checkout | plan (Basic or Premium), interval (month), requestId (UUID) | Simulated receipt with plan, version, interval, amountPaise, memberLimit, endsAt and simulated=true |
| GET /subscription | workspaces.subscription | None | Current subscription receipt or null and the member count including owner |
| POST /entitlements | workspaces.entitlement | feature | Active member access check, 200 with status ok or 403 |

Reject unknown fields, supplied prices, unsupported plans and intervals with 400 before checkout. Reuse the same requestId after an uncertain result. A repeated request returns its original receipt even after expiration. A changed plan on the same key or an overlapping month returns 409. Refresh subscription status to check current access. A 503 does not establish payment success.

The common feature keys are crm, discovery, hinglish, calendar, email and csv. Premium adds advancedReporting, workflows, whatsapp, api and webhooks. The check grants no credentials or permission to execute an operation. Each implementing route must independently enforce role, subscription, quota, consent and spending rules. No real funds, automatic renewal, usage credits or payment events are involved.

## M03.2 simulated billing

Privileged owners use the generated workspace methods with the same session as checkout.

- GET /api/v1/workspaces/{id}/invoices returns newest first. Each invoice identifies its UUID, plan, version, amount in paise, original included minutes, UTC start and exclusive end, and current state. These are simulation records only.
- POST /api/v1/workspaces/{id}/cancel accepts only invoiceId. Cancelling the same term twice is safe. A stale or foreign invoice returns 409. Refresh subscription and invoices after uncertain outcomes.
- GET /api/v1/workspaces/{id}/subscription includes graceEndsAt only during recovery. The receipt's endsAt remains the original paid boundary.

POST /api/v1/webhooks/fake accepts application/json and x-echo-signature, lowercase hex HMAC-SHA256 of the original UTF-8 body using the configured secret string as the HMAC key. Keep the key off the client. The API accepts up to 2048 bytes and 120 deliveries per minute per instance. Only local fake mode with live payments explicitly disabled is eligible.

Provide exactly eventId, workspaceId, invoiceId (lowercase UUIDs), kind (renewed, failed, cancelled or refunded), and amountPaise (the original full invoice amount). Renewal and failure reference the expiring invoice. A refund references the paid invoice being reversed. Use a new event UUID for each event and keep it unchanged on retries. Success and accepted duplicates return 200. Invalid shape returns 400, bad signature or disabled intake 401, mismatched amounts, conflicting keys and invalid transitions 409. Retry 429 or 503 with the same bytes and key after backoff. Never infer success from transport failure.

## M03.3 Razorpay test links

Under /api/v1/workspaces/{id}, privileged owners can use the following generated operations.

- GET /subscription includes sandbox only in test mode or while a test order is unresolved. Values are ready, pending or unavailable (provider disabled with an outstanding order).
- POST /sandbox (startSandbox) takes plan, interval and requestId like checkout. The server pins the latest plan version, reserves a separate random reference and requests one payment link for the full INR price. One order can be pending per workspace. Reuse the same UUID after uncertainty.
- POST /sandbox/verify (verifySandbox) takes no fields. It looks up the outstanding server reference. Both POSTs return pending with an optional hosted url, failed for terminal failure, or verified after atomic issuance. Refresh subscription and invoices for current access. Disabled or unauthorized operations return 403. Changed terms or absent pending orders return 409. A 503 is inconclusive. Recheck the existing order before any new attempt.

The return route /checkout/return is an untrusted browser landing page. It remains pending regardless of query parameters. Sign in to the correct workspace and verify through Subscription. No browser redirect, posted payment ID or client amount can issue access.

## M04.1 internal wallet

The API workspace service exposes wallet(bearer, workspaceId, action) to trusted server code only. No customer HTTP route, model tool or provider endpoint accepts ledger mutations. Require a valid session and current privileged owner membership. Mutations use a lowercase UUID requestId. Reuse it only for an identical payload. The transaction returns 401 for a missing session, 403 for denied access and 409 for business conflicts. Infrastructure errors must be reconciled by request ID.

| Action | Additional fields | Meaning |
| --- | --- | --- |
| balance | None | Available, held and gross consumed minutes across buckets |
| hold | durationMs, version | Reserve maximum rounded units at the current rate. The request ID becomes the hold ID |
| uncertain | holdId | Record indeterminate provider acceptance without freeing funds |
| settle | holdId, durationMs | Consume rounded usage within the original cap and release the remainder |
| release | holdId | Return an unused reservation after confirmed cancellation |
| adjust | bucketId, units, reason | Append a signed correction against eligible credits. Internal accounting only |

Hold and settlement receipts include integer units and paise. Terminal receipts include released units. A replay returns historical information only. Never use a receipt to authorize dispatch. The eventual worker must recheck current reservation, policy and entitlement before action. An ambiguous timeout requires provider reconciliation before release or repeat dispatch.

## M04.2 owner wallet

All three operations require the privileged owner bearer session and a verified workspace membership under /api/v1/workspaces/{id}. Successful responses contain available and held minutes, calendar-month spentPaise, open reservedPaise, limitPaise, threshold, version, reviewCount, canBuy and simulation invoices. No client can submit a credit amount or post a ledger entry.

- GET /wallet (walletSummary) returns current controls and test invoices. Each invoice includes requestId, invoiceId, createdAt, amountPaise and minutes.
- PATCH /wallet/limits (saveLimits) takes canonical decimal integer strings limitPaise (0 through 100000000) and threshold (0 through 1000000 minutes). Send the previous version (empty string initially, otherwise UUID). Refresh on 409 before applying changes.
- POST /wallet/top-ups (topUp) takes one UUID requestId for one simulated ten-minute pack. Reuse it after an uncertain response and confirm against the matching invoice. An existing purchase replays without granting again. Ineligible or capped workspaces receive 409. Disabled simulation or denied access returns 403.

See packages/contracts/openapi.json and the generated workspaces client. No wallet statement or live charge endpoint is exposed.

## M04.3 · Usage statement

Privileged owners can GET `/api/v1/workspaces/{id}/wallet/entries`. Use the last cursor as `?before=<uuid>` while hasMore is true. Pages contain up to 25 newest-first entries. Unknown cursors return no rows. Each entry includes event ID, optional hold ID, UTC instant, workspace timezone, minute units, released remainder, optional paise per minute and rate version, and available minutes after the event. Adjustments are signed. Settlement units represent consumption against a previous hold.

## M05.1 · CRM

Under `/api/v1/workspaces/{id}/leads`, GET lists 25 newest contacts with eligible owners, plan limit and usage. Pass the final ID as `?before=` for older records. POST `imports` accepts csv and mode (preview or commit). Preview writes nothing. Commit revalidates and stores only ready rows atomically. PATCH `{leadId}` requires stage, ownerId and version. GET `{leadId}/timeline` returns the latest 100 changes. Stale versions, invalid batches, unchanged updates and quota conflicts return 409. No import grants permission.

## M05.2 · Contact permissions

Privileged owners and administrators POST under `/api/v1/workspaces/{id}`. Use `/eligibility/preview` with leadId, channel, purpose and scope. The permissionActive field only describes matching evidence. contactAllowed is always false. POST `/consents` adds source, reference, grantedAt and expiresAt to that request. Use UTC ISO timestamps including milliseconds. The server derives the actual recipient. POST `/consents/withdrawals` with leadId and consentId, or `/suppressions` with leadId for all channels. These writes are idempotent and available even if CRM access expires. Unknown targets and conflicts return 409.

## M05.3 · Contact policy

The eligibility preview now returns reasons, daily start and end (HH:mm in timezone), review and reviewVersion. POST `/api/v1/workspaces/{id}/eligibility/reviews` with leadId, review (verify-source, verify-recipient or resolved) and version from that preview. Empty version is valid only before the first review. Stale or invalid transitions return 409. GET `/api/v1/workspaces/{id}/leads/{leadId}/policy-history` returns 25 newest events. Use the last cursor as before for older pages. Requires the same privileged active CRM access as previews.

## M06.1 · Discovery

GET /api/v1/workspaces/{id}/discovery returns the latest 20 workspace searches, newest first. POST to the same path with requestId (UUID), city (All, Delhi, Mumbai or Pune), sector (All, Retail or Health) and budget (string 1–6). Both require a privileged owner or administrator with active Basic or Premium access. Repeating a request ID with identical filters and allowance returns the saved snapshot. A changed request returns HTTP 409.

Each snapshot contains the request fields, createdAt, used and results. Each result contains name, city, sector and sources with source and observedAt. Times are UTC. A duplicate observation uses another unit but retains both timestamps under one business. No contact details or outreach permissions are returned.

## M06.2 · Website evidence

POST /api/v1/workspaces/{id}/discovery/website accepts the saved search requestId, a zero-based position string from 0 to 5 and operation analyze or remove. The API resolves the business from the workspace snapshot. URLs and other additional fields are rejected. Privileged owners and administrators with an active plan can use this route. Missing results and removal before capture return 409.

The response includes capturedAt in UTC, status, reason and evidence. Known and conflicting outcomes include exact booking quotes, availability, page and observedAt. Unknown outcomes report missing or timeout with no evidence. Removed reports contain no evidence. Reopening or resubmitting after removal never recreates the report.

## M06.3 · Recommendations and pitch previews

POST /api/v1/workspaces/{id}/discovery/recommendation uses the same verified workspace and active-plan checks as website analysis. Supply the saved requestId, zero-based position string, note (1–300 trimmed characters, no controls), focus (booking, follow-up or tour) and version (empty on creation, previous UUID on edit). Success returns note, focus and a new version. A missing, removed or concurrently edited report returns 409. Analyze again to load the optional recommendation on the website report. Older strict clients should be updated before enabling saves.

The preview is local. No score, pitch, contact identifier, permission or delivery request is accepted by this endpoint.

## M07.1 · Assistant publishing

Under /api/v1/workspaces/{id}, authenticated privileged owners and administrators with current plan access can GET /assistants for the published heads and plan limit. POST /assistants/{assistantId}/publish with a client-generated UUID, an empty version for creation or the current version UUID for revision, and an approved profile. POST /assistants/{assistantId}/history takes a positive revision string. A successful response includes the immutable version UUID, revision, publication time and profile. Reload after 409 (stale version, unavailable revision or quota). A retry with the original version cannot append twice. Responses use no-store. See the AssistantProfile schema in OpenAPI.

## M07.2 · Published knowledge search

POST /api/v1/workspaces/{id}/assistants/{assistantId}/retrieve requires the current version UUID and a query of 1–120 characters including a letter or number. Privileged owners and administrators with current plan access receive up to three passages with sourceId, kind, title and text. The outcome is matches or, with no passages, the configured clarify or handoff. No action is executed. Unknown assistants and stale versions both return 409. Refresh the published list before searching again.

## M07.3 · Command planner

POST /api/v1/workspaces/{id}/assistants/{assistantId}/plans validates one registered tool request. Body: the current assistant version UUID, a tool (quote_price or prepare_campaign) and an amount string. For quote_price the amount is an offer in paise (1–9 digits). For prepare_campaign it is planned calling minutes (1–500). Unknown tools, extra fields or malformed amounts return 400. A stale version or unknown assistant returns 409. Privileged owners and administrators can quote prices. Only the privileged owner can plan prepare_campaign (403 otherwise).

The response is a plan with planId, tool, state, costPaise, reasons and expiresAt (15 minutes). State is ready (quote at or above the stored minimum), denied (reasons: below-minimum, no-tariff or over-spend-cap, cost 0) or awaiting-approval (chargeable, cost from the latest tariff, within the monthly cap). Authority, tools and prices come from server records only. Published text cannot add a tool or lower the minimum.

POST /api/v1/workspaces/{id}/assistants/{assistantId}/plans/{planId}/approve takes the current assistant version UUID and records the owner's approval of one awaiting-approval plan. The call rechecks owner authority, version, expiry, tariff and the spending cap, then returns planId, state approved, costPaise and approvedAt. A repeated, expired, denied, ready, foreign or superseded plan returns 409. Approval reserves nothing and executes nothing. Execution arrives with M09. Responses use no-store.
