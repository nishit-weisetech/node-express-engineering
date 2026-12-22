# Deployment & DevOps

## Docker

```dockerfile
# Dockerfile
FROM node:20-slim AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm db:schema && pnpm prisma generate --schema=prisma/schema.active.prisma
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
```

- Multi-stage build keeps the runtime image lean (no devDependencies, no build tools).
- Run as a non-root user (`USER node`).
- Never bake secrets into the image; inject via environment variables / the orchestrator's secret mechanism at runtime.

## Docker Compose (local development)

```yaml
# docker-compose.yml
services:
  api:
    build: .
    ports: ["3000:3000"]
    env_file: .env
    depends_on: [postgres, redis]
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: app_dev
      POSTGRES_PASSWORD: devpassword
    ports: ["5432:5432"]
    volumes: ["pg-data:/var/lib/postgresql/data"]
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_DATABASE: app_dev
      MYSQL_ROOT_PASSWORD: devpassword
    ports: ["3306:3306"]
    volumes: ["mysql-data:/var/lib/mysql"]
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
volumes:
  pg-data:
  mysql-data:
```

Run only the database(s) actually needed for the current task (`docker compose up postgres` vs `docker compose up mysql`) — both services exist so either provider can be tested, not because every project needs both running simultaneously.

## CI (GitHub Actions example, matrix across both DB providers)

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  test:
    strategy:
      matrix:
        provider: [postgresql, mysql]
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_PASSWORD: ci, POSTGRES_DB: app_test }
        ports: ["5432:5432"]
        options: >-
          --health-cmd pg_isready --health-interval 10s --health-timeout 5s --health-retries 5
      mysql:
        image: mysql:8.0
        env: { MYSQL_ROOT_PASSWORD: ci, MYSQL_DATABASE: app_test }
        ports: ["3306:3306"]
        options: >-
          --health-cmd "mysqladmin ping" --health-interval 10s --health-timeout 5s --health-retries 5
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm typecheck
      - env:
          DATABASE_PROVIDER: ${{ matrix.provider }}
          DATABASE_URL: ${{ matrix.provider == 'postgresql' && 'postgresql://postgres:ci@localhost:5432/app_test' || 'mysql://root:ci@localhost:3306/app_test' }}
        run: |
          pnpm db:schema
          pnpm prisma migrate deploy --schema=prisma/schema.active.prisma
          pnpm test
      - run: pnpm audit --audit-level=high
```

Only run the matrix against both providers if the project actually targets both; a single-provider project drops the matrix and runs one job.

## Jenkins (equivalent pipeline shape)

Mirror the same stages (install → lint → typecheck → per-provider migrate+test → audit → build image → push) as a `Jenkinsfile` with a `matrix` or parallel block per provider if both are targeted.

## Environment-specific configuration

- One `.env.example` documenting every variable, with safe placeholder values and a comment on what each does and whether it's required.
- Load and validate config once via a Zod-validated `config/env.ts` (security.md) — fail fast on startup if required vars are missing, rather than failing deep in a request handler later.
- Never reuse production secrets in staging/dev; each environment gets its own database, JWT secret, and third-party API keys.

## Health checks

```ts
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "not ready" });
  }
});
```

`/health` (liveness) should be cheap and dependency-free; `/health/ready` (readiness) should check real dependencies (DB reachable) so the orchestrator won't route traffic to an instance that can't actually serve requests.

## Monitoring & error tracking

- Ship structured logs (logging.md) to a centralized aggregator.
- Integrate an error tracker (Sentry or equivalent) in the global error handler for unexpected (5xx) errors, tagged with `requestId` for cross-referencing logs.
- Track basic request metrics (latency, status code distribution, throughput) — via the platform's APM or a simple Prometheus `/metrics` endpoint if self-hosting.

## Database backups & migration safety

- Automated, regular backups with tested restore procedures — a backup nobody has restored from is unverified.
- Run `prisma migrate deploy` (not `migrate dev`) in CI/CD against production-like environments — it applies pending migrations without generating new ones or prompting interactively.
- Migrations that could lock a large table or cause downtime (e.g., adding a `NOT NULL` column without a default on MySQL pre-8.0, or certain Postgres `ALTER TABLE` operations) should be reviewed for online-migration strategies (add nullable → backfill → add constraint, in separate migrations) before running against production.
- **Migrate before deploy, not after**: new application code that depends on a schema change should only receive traffic once the migration has applied successfully; roll out migrations as a separate, preceding deploy step, and ensure migrations are backward-compatible with the *previous* app version for the brief window both may run during a rolling deploy.

## Rollback procedures

- Keep the previous container image available for immediate redeploy.
- Schema migrations should be written to be forward-only but backward-**compatible** when possible (expand-contract pattern: add new column/table in one deploy, migrate data, switch code over, remove old column in a later deploy) so a code rollback doesn't require an immediate schema rollback.
- Document, per migration, whether it's safely reversible (`prisma migrate resolve` / a down migration) or requires a restore-from-backup if something goes wrong.

## Supported platforms

AWS (ECS/Fargate, RDS for Postgres/MySQL, ElastiCache for Redis), DigitalOcean (App Platform or Droplets, Managed Databases), GCP (Cloud Run, Cloud SQL, Memorystore) — the Docker image and `DATABASE_PROVIDER`/`DATABASE_URL` contract in this skill are intentionally platform-agnostic; only the managed-service wiring (connection strings, secret injection) differs per platform.
