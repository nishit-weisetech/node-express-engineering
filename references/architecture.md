# Architecture

## Layering

A feature module is organized as:

```
src/
  modules/
    users/
      users.routes.ts
      users.controller.ts
      users.service.ts
      users.repository.ts
      users.types.ts
      users.validation.ts
    orders/
      ...
  middleware/
    auth.middleware.ts
    error.middleware.ts
    requestContext.middleware.ts
    validate.middleware.ts
  config/
    env.ts
    database.ts
  db/
    client.ts              # Prisma/Drizzle client factory
    adapters/
      mysql.adapter.ts
      postgresql.adapter.ts
  shared/
    errors/
    utils/
    types/
  app.ts                    # Express app wiring (middleware, routes)
  server.ts                 # HTTP server bootstrap, graceful shutdown
```

Prefer feature-based (`modules/users`) over layer-based-at-the-top (`controllers/`, `services/` globally) once a project has more than a handful of resources — it keeps related files together and avoids giant shared folders. For small projects, a flatter layer-first layout is fine; don't impose feature folders on a 3-endpoint service.

## Responsibilities

- **Routes**: declare HTTP method + path + middleware chain (auth, validation) + controller handler. No logic.
- **Controllers**: translate HTTP ↔ domain. Parse/validate input (via middleware), call exactly one service method, map the result/error to an HTTP response. No business rules, no direct DB calls.
- **Services**: business rules and workflows. Orchestrate one or more repositories. Must not import Express types (`Request`/`Response`) or any Prisma/Drizzle-specific type — keeps them testable and database-agnostic.
- **Repositories**: the only layer allowed to import the ORM client or write queries. Expose domain-shaped methods (`findActiveUsersByOrg`), never leak raw ORM result types into services when those types differ by provider.
- **Middleware**: auth, authorization, validation, logging/correlation IDs, rate limiting, request context.
- **Database adapters**: encapsulate provider-specific behavior (see database-portability.md) behind a common interface used by repositories.
- **Validation**: Zod schemas, one per endpoint/payload shape, colocated with the module.
- **Types**: domain types and DTOs, colocated with the module; shared cross-cutting types in `shared/types`.
- **Configuration**: centralized, validated at startup (parse `process.env` through a Zod schema once in `config/env.ts`), never read `process.env` ad hoc elsewhere.
- **Shared utilities**: only for code genuinely reused across modules. Don't create a "utils" dumping ground.

## Dependency direction

```
routes → controllers → services → repositories → db adapters
                 ↘ validation (zod)
middleware sits across all of the above (auth, logging, errors)
```

Never let a repository call a service. Never let a controller call a repository directly. Never let a service import `express`.

Use constructor or factory-function dependency injection for repositories into services (plain functions/closures are enough — no DI framework needed unless the project already uses one):

```ts
export function createUserService(deps: { userRepository: UserRepository }) {
  return {
    async getUser(id: string) { /* ... */ },
  };
}
```

This makes services unit-testable with fake repositories and keeps persistence swappable.

## Principles to enforce

- **SOLID where it earns its keep** — especially single responsibility (one reason to change per module) and dependency inversion (services depend on repository *interfaces*, not concrete ORM calls). Don't force interfaces/abstract classes where a single concrete implementation will ever exist.
- **DRY** — extract shared logic once it's duplicated 3+ times or the duplication crosses a domain boundary; two similar 5-line blocks in different modules are often fine to leave alone.
- **KISS** — the simplest design that satisfies today's requirement. No speculative plugin systems, no generic "framework" built for a single consumer.
- **No circular dependencies** between modules. If module A's service needs module B's data, call B's service (or repository through B's public interface), not B's internals, and watch for A↔B cycles — extract shared logic to a third module if they'd otherwise depend on each other.
- **No giant controllers/services.** If a service file exceeds roughly 300 lines or a controller has more than ~7 handlers, look for a missing seam (e.g., split by sub-resource or workflow).
- **No unnecessary abstractions.** A repository interface with exactly one real implementation and no portability requirement does not need an abstract base class — a typed object literal or a single class is enough until a second implementation actually exists.

## Composition root

`app.ts` wires middleware and routes; it contains no business logic. `server.ts` starts the HTTP server, owns graceful shutdown (close server → close DB connections → close Redis → exit), and is the only place that calls `process.exit`.
