# MySQL-Specific Standards

Read [database-portability.md](database-portability.md) first. This file covers MySQL details that stay inside the adapter/schema layer.

## Schema (`prisma/schema.mysql.prisma`)

```prisma
datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(uuid())
  email     String   @unique @db.VarChar(255)
  name      String   @db.VarChar(120)
  balance   Decimal  @db.Decimal(12, 2)
  metadata  Json?
  createdAt DateTime @default(now()) @db.DateTime(3)
  updatedAt DateTime @updatedAt @db.DateTime(3)

  @@map("users")
}
```

## Connection

- Use `mysql://` connection string with `connection_limit` tuned to the deployment's actual concurrency (Prisma defaults to `num_cpus * 2 + 1`; override explicitly in production via the URL query param `connection_limit=`).
- Always set `charset=utf8mb4` (not `utf8`, which doesn't support full Unicode/emoji) — `?charset=utf8mb4` in the connection string, and ensure the database/table default collation is `utf8mb4_unicode_ci` (or `utf8mb4_0900_ai_ci` on MySQL 8+) for case-insensitive, accent-aware comparisons where desired.
- Prefer MySQL 8.0+ for CTE support, window functions, and better JSON functions; document the minimum supported version in the project README.

## Known quirks to watch for

- **No native boolean** — Prisma maps `Boolean` to `TINYINT(1)`. Fine transparently; just don't write raw SQL comparing against `true`/`false` literals against a MySQL connection.
- **Implicit data truncation** — MySQL historically silently truncates over-length strings in non-strict mode. Ensure `sql_mode` includes `STRICT_TRANS_TABLES` (most managed MySQL 8 services default to this) so oversized inserts raise an error instead of silently corrupting data — validate this is set in both local Docker and production.
- **Case-insensitive collations by default** — unique constraints on `email` may treat `A@x.com` and `a@x.com` as duplicates under `*_ci` collations. This is usually desired for emails; if case-sensitive uniqueness is required somewhere, use a `*_bin` or `*_cs` collation column-level override and document it, since Postgres would need an explicit `citext`/lower-index equivalent to match.
- **Foreign key + index interaction** — MySQL (InnoDB) automatically creates an index for every foreign key; don't manually duplicate that index in the Prisma schema with `@@index`, it's redundant.
- **`SELECT ... FOR UPDATE` + gap locks** — under `REPEATABLE READ` (MySQL's default isolation level), range locks can block more than expected on indexed range scans. For high-contention write paths, consider `READ COMMITTED` via Prisma's transaction `isolationLevel` option, and load-test before relying on exact behavior.
- **`AUTO_INCREMENT` not used** — per database-portability.md, use UUID/cuid primary keys so there's no auto-increment behavior to reconcile with Postgres sequences.

## Testing against MySQL locally

```yaml
# docker-compose.yml (excerpt)
mysql:
  image: mysql:8.0
  environment:
    MYSQL_DATABASE: app_test
    MYSQL_ROOT_PASSWORD: devpassword
  ports: ["3306:3306"]
  command: --sql-mode=STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO
```
