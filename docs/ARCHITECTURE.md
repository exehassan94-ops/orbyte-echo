# Orbyte Echo architecture

Use `orbyte-echo` for the repository and package, `orbyteEcho` for the internal identifier and `ORBYTE_ECHO_` for application environment variables. Preserve external contracts and tool-specific variable names.

This is a design baseline. No runtime exists. See the [specification](../README.md) for the complete layout and [decisions](DECISIONS.md) for unresolved boundaries.

## Trust and execution

Next.js customer and operator clients consume generated contracts. Protect operator routes independently and audit privileged access. The modular NestJS API on Fastify owns identity, policy, sales, scheduling and money. A UI state, queue payload or model response cannot authorize an operation.

Resolve membership and role for each request. Set transaction-local workspace context on restricted pooled PostgreSQL connections. Combine row policies with scoped foreign keys. Apply the same boundary to pgvector retrieval, private object keys, caches, exports, worker claims and Socket.IO subscriptions. Revocation must invalidate live access.

Use Prisma migrations. Record UTC instants, display Asia/Kolkata initially, measure durations in milliseconds and store money in integer paise. Version event schemas and carry request, workspace and entity identifiers. Correlate traces without raw contacts or secrets.

## From approval to settlement

1. Snapshot the approved audience, assistant version, budget and tariff. Check server entitlements, lock budget and commit reservation, unique attempt and outbox record together.
2. Relay committed events to Redis and BullMQ. A worker claims the attempt and revalidates consent, suppression, window, campaign state and remaining hold through the API before dispatch. Cancel safely and release unused holds.
3. Stream speech directly through the voice gateway. Keep queue latency outside the audio path. Support interruption, language switching and handoff. Stop on refusal or before exceeding the reservation. Persist suppression and cancel follow-ups.
4. Verify signed callbacks before processing. Deduplicate both provider event and business effect. Preserve terminal state. Reconcile ambiguous calls and bookings by key before retrying. A failed summary never redials.
5. Settle rounded units once, release unused credit and preserve disputed holds. Use compensating entries for corrections. Update CRM and confirmed bookings independently.

## Commercial boundaries

Only Basic (₹399/month) and Premium (₹599/month) are available. Version limits separately from prices. Grant each paid month’s allowance once. Usage top-ups cannot change subscription access. Separate included, purchased and promotional units. Block unknown tariffs and over-quota additions while preserving existing records. Reconcile provider cost separately from sales pipeline estimates.

## Foundation boundary

M00 proves configuration, web-to-API connectivity, disposable dependencies, a synthetic job and enforceable verification. Two fictional workspaces exercise fixture separation. Full membership and isolation enforcement belongs to M01. No customer workflow or commercial readiness follows from a successful health check.
