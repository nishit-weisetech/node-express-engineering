# PostgreSQL-Specific Standards

Read [database-portability.md](database-portability.md) first. This file covers PostgreSQL details that stay inside the adapter/schema layer.

## Schema (`prisma/schema.postgresql.prisma`)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(uuid())
  email     String   @unique @db.VarChar(255)
  name      String   @db.VarChar(120)
  balance   Decimal  @db.Decimal(12, 2)
  metadata  Json?
  createdAt DateTime @default(now()) @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @db.Timestamptz(3)

  @@map("users")
}
```

## Connection

- Use `postgresql://` connection string; set `schema=public` explicitly if the project uses a non-default schema, via `?schema=myschema`.
- Set `connection_limit` explicitly in production (same rationale as MySQL) — especially important with PgBouncer in front, where `connection_limit=1` per Prisma instance combined with PgBouncer transaction pooling is the usual pattern for serverless/edge deployments.
- Enable `pgcrypto` or rely on Prisma's application-level `uuid()` default rather than Postgres's `gen_random_uuid()` — keeps UUID generation identical in app code when switching providers, rather than depending on a Postgres-only extension.

## Known quirks to watch for

- **Case-sensitive by default** — `=` and `LIKE` are case-sensitive on Postgres. If MySQL's default `*_ci` collation made a comparison case-insensitive, the equivalent Postgres query needs an explicit `mode: 'insensitive'` in Prisma (which Prisma implements as `ILIKE`/`LOWER()` under the hood) to match. Always set this explicitly in repository query code rather than relying on either provider's default — it's the only way the same repository method behaves identically on both.
- **`jsonb` vs MySQL `JSON`** — Postgres's `jsonb` supports indexing (`GIN`) and richer operators (`@>`, `?`). Don't rely on these operators in portable repository code; if a feature needs them, isolate it behind the adapter and document that it's Postgres-only (or implement an equivalent, possibly slower, fallback for MySQL).
- **Native enums are a real type** — adding a value to a Postgres native enum requires `ALTER TYPE ... ADD VALUE`, which (pre-PG12) couldn't run inside a transaction with other DDL. Prisma manages this for you via migrations; just don't hand-write enum alterations outside Prisma migrate.
- **Sequence-based defaults avoided** — per database-portability.md, don't use Postgres `serial`/`identity` columns for primary keys in a portable schema; use UUID/cuid so no sequence-vs-auto-increment reconciliation is needed.
- **`SELECT ... FOR UPDATE` under `READ COMMITTED`** (Postgres's default) behaves differently from MySQL's `REPEATABLE READ` default — Postgres re-evaluates the row after the lock is acquired, MySQL's gap locks can block differently on range scans. For code with real concurrency requirements (e.g., balance transfers), write an explicit concurrency test (testing.md) and run it against both engines rather than assuming identical behavior from identical code.
- **Timestamptz vs timestamp** — always use `@db.Timestamptz(3)` (not bare `Timestamp`) so stored values are unambiguous about UTC, matching the UTC-everywhere rule in database-portability.md.

## Testing against PostgreSQL locally

```yaml
# docker-compose.yml (excerpt)
postgres:
  image: postgres:16
  environment:
    POSTGRES_DB: app_test
    POSTGRES_PASSWORD: devpassword
  ports: ["5432:5432"]
```
