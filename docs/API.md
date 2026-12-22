# Orbyte Echo health contract

Infrastructure requests are public, read-only GETs outside /api/v1. The [OpenAPI document](../packages/contracts/openapi.json) defines closed response objects with a single status field. No credentials or customer data are needed. Responses use Cache-Control no-store.

| Path | HTTP | JSON | Meaning |
|---|---|---|---|
| /health/live | 200 | `{"status":"live"}` | Nest and Fastify are answering HTTP requests |
| /health/ready | 200 | `{"status":"ready"}` | The API has initialized and its readiness check succeeds |
| /health/ready | 503 | `{"status":"unavailable"}` | The readiness check returned false, threw or exceeded 1.5 seconds |

The application checks the development database schema and vector type, Redis PING and authenticated S3 bucket listing in parallel. Any failure makes readiness unavailable. Keep liveness independent so an outage cannot trigger unnecessary API restarts.

The Next.js shell forwards only these two paths to the loopback API. The browser requests both concurrently on first render and on manual retry. It cancels pending requests on unmount and limits each check to five seconds. It treats non-200 responses, redirects, network errors and malformed payloads as unsuccessful probes.

Edit the OpenAPI file first. Run `pnpm --filter @orbyte-echo/contracts generate` and review the generated TypeScript diff. The generator supports only this two-probe schema. Type checking fails on drift. Run `pnpm test:contract` to exercise client validation and real HTTP responses.
