---
name: node-express-engineering
description: Use when building, reviewing, or extending a REST API in Node.js + Express + TypeScript — covers clean layered architecture, database-portable persistence (Prisma, MySQL + PostgreSQL), authentication/authorization, OWASP-aligned security, error handling, testing (Vitest + Supertest), performance, and deployment standards for enterprise/SaaS backend work. Trigger on "Express API", "Node REST API", "backend architecture", "Prisma", "API security review", or when a project's package.json shows express + typescript.
license: Proprietary
---

# Node.js + Express REST API Engineering

Professional, production-grade standards for building REST APIs with Node.js, Express.js, and TypeScript. This skill establishes how to architect, secure, test, and ship backend services that must run reliably across client projects, SaaS products, and enterprise systems — including supporting both MySQL and PostgreSQL from a single codebase.

## When to use this skill

Use this skill whenever:
- Creating a new Express + TypeScript REST API project from scratch.
- Adding endpoints, services, or data-access code to an existing Express project.
- Reviewing or refactoring backend code for architecture, security, or database-portability issues.
- Setting up authentication, authorization, or multi-tenant access control.
- Designing database schemas/migrations that must work on both MySQL and PostgreSQL.
- Writing tests for API, database, or auth behavior.
- Preparing a Node/Express service for deployment (Docker, CI/CD, cloud).

Do not force every standard in this skill onto every project. Inspect the existing codebase and dependencies first (see "Before you write code" below), and apply only what fits.

## Git commit authorship

**Never commit using Claude's name or a Claude/AI co-author line as the git user identity.** Before making the first commit in a project (or if the current `git config user.name` / `user.email` is unset, generic, or clearly not the user's own), ask the user which git identity (name + email) to commit as. Use that identity for `git config user.name` / `user.email` (locally, scoped to the repo, unless the user says to set it globally), and do not default to an AI-attributed author or co-author line unless the user explicitly asks for one.

## Before you write code

1. **Inspect, don't assume.** Read `package.json`, `tsconfig.json`, existing folder structure, and any `prisma/schema.prisma` or `drizzle` config before introducing a new pattern or dependency. Match the project's existing conventions when they are already reasonable; use this skill to fill gaps, not to force a rewrite.
2. **Identify the target database(s).** If the project must support both MySQL and PostgreSQL, read [references/database-portability.md](references/database-portability.md) before writing any model, query, or migration.
3. **Identify scale/complexity.** Don't add Redis, queues, or microservice-style abstractions without a concrete requirement (see [references/scalability.md](references/scalability.md)).
4. **Decompose non-trivial work into tasks.** See [references/task-management.md](references/task-management.md) for when and how to break work into tracked tasks versus just doing it.

## How this skill is organized

### References (read the relevant ones before acting)

| File | Read before... |
|---|---|
| [architecture.md](references/architecture.md) | Creating new modules/features, structuring folders, wiring dependencies |
| [coding-standards.md](references/coding-standards.md) | Writing any TypeScript code (strictness, typing, SOLID/DRY/KISS application) |
| [naming-conventions.md](references/naming-conventions.md) | Naming files, variables, functions, types, DB columns |
| [database-portability.md](references/database-portability.md) | Any schema, query, migration, or repository touching persistence |
| [mysql-standards.md](references/mysql-standards.md) | Working specifically with MySQL (types, collation, locking quirks) |
| [postgresql-standards.md](references/postgresql-standards.md) | Working specifically with PostgreSQL (types, enums, locking quirks) |
| [api-standards.md](references/api-standards.md) | Designing routes, response envelopes, pagination, versioning |
| [authentication.md](references/authentication.md) | Implementing login, sessions, JWT, RBAC, multi-tenancy |
| [security.md](references/security.md) | Any request-handling code — input, headers, uploads, secrets |
| [error-handling.md](references/error-handling.md) | Defining error classes, the global error handler, API error shapes |
| [logging.md](references/logging.md) | Adding logging, correlation IDs, redaction |
| [testing.md](references/testing.md) | Writing unit, integration, or API tests |
| [performance.md](references/performance.md) | Query tuning, caching, compression, timeouts |
| [scalability.md](references/scalability.md) | Deciding on Redis, queues, horizontal scaling, statelessness |
| [task-management.md](references/task-management.md) | Planning multi-step backend work, context handoffs |
| [deployment.md](references/deployment.md) | Docker, CI/CD, environment config, rollback, health checks |

### Templates (copy and adapt, don't invent a new layout per feature)

- [templates/route-template.ts](templates/route-template.ts)
- [templates/controller-template.ts](templates/controller-template.ts)
- [templates/service-template.ts](templates/service-template.ts)
- [templates/repository-template.ts](templates/repository-template.ts)
- [templates/middleware-template.ts](templates/middleware-template.ts)
- [templates/validation-template.ts](templates/validation-template.ts)
- [templates/test-template.ts](templates/test-template.ts)

### Scripts

- [scripts/validate-project.sh](scripts/validate-project.sh) — checks that a project follows this skill's layering and config conventions.
- [scripts/check-quality.sh](scripts/check-quality.sh) — runs typecheck, lint, and test suite as a quality gate.

## Core technology baseline

Use the latest *stable* versions compatible with the existing project, not necessarily the newest major release if it breaks compatibility:

Node.js LTS · Express.js · TypeScript (strict mode) · Zod · Prisma (default ORM) · Drizzle (alternative ORM) · MySQL · PostgreSQL · Pino · Vitest · Supertest · OpenAPI/Swagger · Helmet · CORS · rate limiting middleware · Redis (only when needed) · Docker · pnpm.

Never add a dependency from this list to a project that doesn't need it. A single-tenant internal tool does not need RBAC, multi-tenancy, or Redis.

## The one non-negotiable: database portability

If a project targets both MySQL and PostgreSQL, the **same business logic and application code** must work against either, selected via `DATABASE_PROVIDER` and `DATABASE_URL` environment variables. Database-specific details stay inside the repository/adapter layer — never in controllers or services. Read [references/database-portability.md](references/database-portability.md) in full before implementing persistence in such a project, and never claim portability without the verification steps described there (schema generation, migration workflow per-provider, and running the same test suite against both engines).

## Quick checklist for any new endpoint

1. Route defines path + method + middleware chain only (templates/route-template.ts).
2. Validation schema (Zod) validates request shape before the controller runs.
3. Controller parses the request, calls one service method, shapes the HTTP response — no business logic, no direct DB access.
4. Service holds business rules, calls repositories, stays database-agnostic.
5. Repository is the only place that talks to Prisma/Drizzle/SQL.
6. Errors thrown as typed `AppError` subclasses, caught by the central error handler (references/error-handling.md).
7. Every sensitive operation re-checks authorization server-side — never trust client-supplied IDs/roles (references/authentication.md).
8. Response uses the project's existing envelope convention, or the one in references/api-standards.md if none exists yet.
9. Tests added/updated: unit test for the service, integration test for the route (references/testing.md).
10. If the change affects persistence, verify it mentally (or with tests) against both MySQL and PostgreSQL when the project supports both.
