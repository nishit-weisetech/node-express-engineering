# Scalability

This file complements [performance.md](performance.md): performance.md covers how to make a single request fast, this file covers how to run many instances correctly.

## When to reach for each tool

| Need | Tool | Trigger |
|---|---|---|
| Multiple API instances behind a load balancer | Stateless design (performance.md) | Default from day one — costs nothing to design for, expensive to retrofit |
| Shared rate limiting / locks / cache across instances | Redis | Only once running more than one instance, or a measured hot path needs caching |
| Async/deferred work (email, reports, webhooks) | Queue (BullMQ, SQS, etc.) | Only once a workflow genuinely shouldn't block the request |
| Read-heavy reporting queries competing with write traffic | Read replica | Only once measured contention exists, not preemptively |
| Independent scaling of distinct workloads | Separate services/processes | Only once one workload's resource needs (CPU/memory/scale pattern) genuinely diverge from the rest — don't split into microservices by default |

## Stateless API design

- No in-memory sessions, counters, or caches that matter for correctness across requests.
- Any "the server remembers something between requests" need goes through the database or Redis, keyed appropriately, with explicit TTLs/cleanup.
- Health checks (`/health`, `/health/ready`) must not depend on in-memory state unique to one instance — they should reflect real dependency health (DB reachable, Redis reachable if used).

## Database connection limits at scale

- Each API instance holds its own connection pool; `instances × connection_limit` must stay under the database's `max_connections`. At higher instance counts, put a connection pooler (PgBouncer for Postgres, ProxySQL for MySQL) in front and drop each instance's `connection_limit` accordingly rather than just raising `max_connections` indefinitely.

## Graceful scaling events

- New instances must be ready (DB migrations already applied — see deployment.md's migration-before-deploy rule) before receiving traffic.
- Scaling down must drain in-flight requests (graceful shutdown, error-handling.md) before the instance is terminated — the load balancer/orchestrator's deregistration delay must exceed the app's shutdown grace period.

## Don't default to microservices or sharding

A modular monolith (feature-based modules within one deployable service, architecture.md) scales further than most teams expect, and is far cheaper to operate and debug than a distributed system. Split into separate services only when there's a concrete reason: independently scaling a hot workload, a genuinely separate team/release cadence, or a hard isolation requirement (compliance, different runtime). Don't shard a database until a single instance's write throughput or storage is the actual bottleneck, measured, not anticipated.
