# Database Portability (MySQL + PostgreSQL from One Codebase)

This is the most important constraint in this skill. The goal is **one application codebase**, not two parallel implementations. Business logic (services) must never know which database engine is active.

## Configuration contract

Two environment variables select the database:

```
DATABASE_PROVIDER=postgresql   # or: mysql
DATABASE_URL=postgresql://user:pass@host:5432/dbname
```

```
DATABASE_PROVIDER=mysql
DATABASE_URL=mysql://user:pass@host:3306/dbname
```

**Changing only `DATABASE_URL` is not sufficient with Prisma.** Prisma's `schema.prisma` has a hard-coded `provider` field (`"postgresql"` or `"mysql"`) and the generated client is provider-specific. There are three correct ways to handle this; pick one explicitly and document which:

### Option A — Separate schema files, selected at build/generate time (recommended default)

```
prisma/
  schema.mysql.prisma
  schema.postgresql.prisma
```

Both files declare the **same models**, differing only in the `datasource` block and any provider-specific field attributes (see per-provider notes below). A small script picks the active schema from `DATABASE_PROVIDER` before `prisma generate` / `prisma migrate`:

```json
// package.json
{
  "scripts": {
    "db:schema": "node scripts/select-prisma-schema.js",
    "db:generate": "pnpm db:schema && prisma generate --schema=prisma/schema.active.prisma",
    "db:migrate:dev": "pnpm db:schema && prisma migrate dev --schema=prisma/schema.active.prisma",
    "db:migrate:deploy": "pnpm db:schema && prisma migrate deploy --schema=prisma/schema.active.prisma"
  }
}
```

`scripts/select-prisma-schema.js` copies `schema.<provider>.prisma` to `schema.active.prisma` based on `process.env.DATABASE_PROVIDER`. CI runs this step once per target database before generating/migrating/testing.

Maintain both schema files together — a model added to one and not the other is a bug. Keep them diffable by structuring fields in the same order in both files.

### Option B — Drizzle instead of Prisma

Drizzle's query builder is more SQL-dialect-aware but supports writing portable schema code with `pg-core` and `mysql-core` definitions behind a common TS interface, selected at runtime by `DATABASE_PROVIDER`. Use this when the project already uses Drizzle or needs finer control over generated SQL. Still isolate the provider-specific schema definitions behind the repository layer — never import `pg-core`/`mysql-core` types into services.

### Option C — Single schema, lowest-common-denominator types only

Only viable for simple schemas with no JSON columns, no native enums, and no provider-specific indexing needs. Rarely sufficient for real applications — prefer Option A.

**Never claim "changing `DATABASE_URL` is enough" and leave it unverified.** State explicitly which option is in use in the project README and in `references: database-portability` notes for that project.

## Rules for the repository/adapter layer

1. All database operations live in repositories (or a thin adapter the repository calls). No raw SQL and no ORM calls in controllers or services — ever.
2. Repositories expose a provider-agnostic interface:
   ```ts
   export interface UserRepository {
     findById(id: string): Promise<User | null>;
     findManyByOrganization(orgId: string, page: Pagination): Promise<Paginated<User>>;
     create(data: CreateUserInput): Promise<User>;
   }
   ```
   The Prisma-backed implementation of this interface is the only place that imports `@prisma/client`.
3. If one feature genuinely cannot be implemented identically on both engines (see "Known differences" below), isolate it behind a method on the adapter with two implementations, and **document the difference** in the project's own docs (e.g., `docs/database-differences.md`), including which behavior is authoritative.
4. Use Prisma's generated types inside repositories only; map to domain types before returning from the repository.
5. Transactions: use the ORM's transaction API (`prisma.$transaction`) inside repositories/services via a passed transaction client — never open raw connections yourself. Keep transaction boundaries at the service layer (one service method = one logical transaction), not spread across multiple repository calls that should be atomic.

## Known MySQL vs PostgreSQL differences to handle explicitly

| Concern | Postgres | MySQL | Portable approach |
|---|---|---|---|
| Native enums | `enum` type supported | Emulated via `VARCHAR` + check, or Prisma emulates with `ENUM` column | Let Prisma manage it the same way in schema (`enum Role { ADMIN USER }`); don't hand-write raw enum DDL |
| UUIDs | Native `uuid` type | No native type; stored as `CHAR(36)`/`BINARY(16)` | Use Prisma's `String @id @default(uuid())` — it handles the storage type per provider; don't assume a native UUID type exists in app code |
| JSON | `jsonb` (indexable, rich operators) | `JSON` (no native indexing on content) | Use Prisma's `Json` type; avoid relying on provider-specific JSON query operators in repositories — if needed, isolate behind the adapter and document that JSON querying differs |
| Case sensitivity / collation | Typically case-sensitive by default (`LIKE` is case-sensitive, `ILIKE` is not) | Depends on collation, often case-insensitive by default | Never rely on implicit case sensitivity; use Prisma's `mode: 'insensitive'` filter where you explicitly want case-insensitive matching — it's normalized across providers |
| Auto-increment vs sequences | Sequences (`serial`/`identity`) | `AUTO_INCREMENT` | Prefer `String @id @default(uuid())` or `@default(cuid())` over integer autoincrement IDs in portable schemas — sidesteps the difference entirely and avoids ID collisions across sharded/merged data |
| Decimal precision | `numeric(p,s)` exact | `DECIMAL(p,s)` exact | Use Prisma's `Decimal` type with explicit `@db.Decimal(p,s)` matching precision needs on both; never use `Float`/`Double` for money |
| Date/time & timezone | `timestamptz` stores UTC, timezone-aware | `DATETIME` has no timezone awareness (`TIMESTAMP` has limited range) | Always store UTC. Use Prisma `DateTime @db.Timestamptz(3)` for Postgres and `DateTime @db.DateTime(3)` for MySQL in the respective schema file; convert to/from UTC only at the API boundary |
| Full-text search | Built-in `tsvector`/`to_tsquery` | `FULLTEXT` index, different syntax | Treat as a provider-specific feature behind the adapter; document which provider it's verified on, or use a portable `LIKE`/`ILIKE`-based fallback for simple cases |
| Row locking | `SELECT ... FOR UPDATE` | `SELECT ... FOR UPDATE` (similar, but gap-lock behavior differs under `REPEATABLE READ`) | Use Prisma's transaction isolation options explicitly; test concurrent-write scenarios on both engines before relying on exact lock semantics |
| Identifier length/case folding | Identifiers case-sensitive, up to 63 bytes | Identifiers can be case-insensitive on some OS/filesystem combos, up to 64 chars | Keep table/column names lowercase snake_case everywhere — avoids the MySQL case-folding trap entirely |

## Portable pagination, filtering, sorting

Implement these once in a shared repository helper that works through Prisma's query API (which already abstracts `LIMIT/OFFSET` vs equivalent), not with hand-written SQL:

```ts
export interface Pagination { page: number; pageSize: number; }
export interface Paginated<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }

export async function paginate<T>(
  findMany: (args: { skip: number; take: number }) => Promise<T[]>,
  count: () => Promise<number>,
  { page, pageSize }: Pagination
): Promise<Paginated<T>> {
  const skip = (page - 1) * pageSize;
  const [items, total] = await Promise.all([findMany({ skip, take: pageSize }), count()]);
  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}
```

For filtering/sorting, build Prisma `where`/`orderBy` objects from a validated, allow-listed set of filterable/sortable fields per resource — never pass client-supplied field names straight into a raw query, on either provider (this also closes an injection vector).

## Migrations

- Run `prisma migrate dev` against each provider separately (different migration history per provider, since the generated SQL differs) — keep `prisma/migrations-mysql/` and `prisma/migrations-postgresql/` (or use Option A's per-schema folders, which Prisma creates automatically next to each schema file).
- Document provider-specific migration quirks in the project's `docs/database-differences.md` as they're discovered — e.g., a MySQL `ALTER TABLE` that requires downtime vs. Postgres's online `ALTER`.
- Never hand-edit generated SQL migrations to "fix" one provider without regenerating and re-verifying on the other.

## Verification — do not claim portability without this

Before saying a feature is "database portable":

1. Run `pnpm db:schema && pnpm prisma migrate deploy` (or dev) against a real MySQL instance and a real PostgreSQL instance (Docker Compose services, see deployment.md).
2. Run the full integration test suite against both (see testing.md "Database portability tests").
3. Manually verify: decimal math result is identical on both; a date stored and re-read round-trips to the same UTC instant on both; unique constraint violations throw the same mapped `AppError` on both (Prisma error codes are shared across providers — `P2002` for unique violations — so this should already be true; verify it, don't assume it).

If a step above wasn't actually run, say so explicitly rather than reporting portability as confirmed.
