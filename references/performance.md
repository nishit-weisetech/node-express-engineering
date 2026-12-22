# Performance

## Connection pooling

- Let Prisma manage its own pool (`connection_limit` in the connection string); size it to the deployment's actual concurrency, not a guess — a serverless/edge deployment usually wants `connection_limit=1` per instance behind PgBouncer/ProxySQL, while a long-running server process can use a larger pool.
- Never create a new Prisma client per request — instantiate once in `db/client.ts` and reuse it (import the same module everywhere).

## Query optimization

- Select only the fields actually needed (`select`/`include` in Prisma) rather than fetching full rows/relations by default, especially in list endpoints.
- Avoid N+1 queries: use `include`/`select` with nested relations in one query rather than looping and querying per-item. Check any loop that calls a repository method per iteration.
- Add `@@index` on columns used in `WHERE`, `ORDER BY`, and foreign keys that aren't already auto-indexed. Verify with `EXPLAIN ANALYZE` (Postgres) / `EXPLAIN` (MySQL) on slow queries rather than guessing which index is missing.
- Use database-level pagination (`skip`/`take` through Prisma, which the DB executes) — never fetch an entire table into memory to paginate in application code.

## Caching (Redis — only when needed)

Add Redis only when there's a real, measured requirement (a specific slow/expensive query hit repeatedly, a need for distributed rate limiting or distributed locks across multiple instances) — not preemptively.

- Cache-aside pattern: read from cache, on miss read from DB and populate cache with a TTL.
- Invalidate explicitly on writes that affect the cached data (`del` the key, or a short TTL if explicit invalidation is impractical) — don't let stale cached data silently outlive its usefulness; pick a TTL that bounds the staleness window to something acceptable for that data's use case.
- Key naming: `{resource}:{id}:{subresource?}` e.g. `user:123:profile`, namespaced per environment (`prod:user:123`) if the same Redis instance serves multiple environments.

## Background jobs / queues

Add a queue (BullMQ on Redis, or a managed queue) only for genuinely async work (email sending, report generation, webhook delivery with retries) — not as a default for every write. Keep job handlers idempotent (safe to run twice) since most queue systems guarantee at-least-once delivery.

## Horizontal scaling / statelessness

- API instances must be stateless: no in-memory session storage, no in-memory rate-limit counters, no in-process job queues if running more than one instance — all shared state goes in the database or Redis.
- Sticky sessions should not be required for correctness; if used, it's purely a performance optimization, not a correctness dependency.

## Compression

```ts
import compression from "compression";
app.use(compression()); // gzip/brotli response bodies above a size threshold
```

Skip compression for already-compressed payloads (images, pre-gzipped files) and for Server-Sent Events/streaming responses where buffering would hurt latency.

## Request timeouts

- Set a server-level request timeout (e.g., `http.Server.requestTimeout`) to avoid hanging connections exhausting resources.
- Set explicit timeouts on outbound calls to external services (HTTP clients, DB queries via Prisma's query timeout where supported) — an unbounded external call can tie up a request indefinitely.

## Graceful shutdown & resource cleanup

See error-handling.md's graceful shutdown snippet — close the HTTP server to stop accepting new connections, let in-flight requests finish, then close DB/Redis connections before exiting. Essential for zero-downtime deploys (new instance up before old one stops accepting, in-flight requests on the old instance complete rather than being dropped).

## Don't over-engineer

Don't add Redis, queues, read replicas, or a caching layer without a concrete, named requirement. A CRUD API with modest traffic rarely needs any of this on day one — add it when a real bottleneck is measured, not speculatively.
