# Orbyte Echo API

Infrastructure requests are public, read-only GETs outside /api/v1. The [OpenAPI document](../packages/contracts/openapi.json) defines closed response objects with a single status field. No credentials or customer data are needed. Responses use Cache-Control no-store.

| Path | HTTP | JSON | Meaning |
|---|---|---|---|
| /health/live | 200 | `{"status":"live"}` | Nest and Fastify are answering HTTP requests |
| /health/ready | 200 | `{"status":"ready"}` | The API has initialized and its readiness check succeeds |
| /health/ready | 503 | `{"status":"unavailable"}` | The readiness check returned false, threw or exceeded 1.5 seconds |

The application checks the development database schema and vector type, Redis PING and authenticated S3 bucket listing in parallel. Any failure makes readiness unavailable. Keep liveness independent so an outage cannot trigger unnecessary API restarts.

The Next.js shell forwards only these two paths to the loopback API. The browser requests both concurrently on first render and on manual retry. It cancels pending requests on unmount and limits each check to five seconds. It treats non-200 responses, redirects, network errors and malformed payloads as unsuccessful probes.

Edit the OpenAPI file first. Run `pnpm --filter @orbyte-echo/contracts generate` and review the generated TypeScript diff. The generator covers health GETs and identity POSTs. Type checking fails on drift. Run `pnpm test:contract` to exercise client validation and real HTTP responses.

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
