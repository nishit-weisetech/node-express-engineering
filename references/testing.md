# Testing Standards (Vitest + Supertest)

## Test types and where they live

```
src/modules/users/
  users.service.ts
  users.service.test.ts        # unit test — fakes the repository
  users.controller.test.ts     # optional — usually covered by the integration test below
test/
  integration/
    users.api.test.ts          # Supertest against the real Express app + test DB
  setup/
    test-db.ts                 # spins up/tears down a test database per run
```

## Unit tests (services)

Services take injected repositories (architecture.md), so unit tests use fakes/mocks instead of a real database:

```ts
import { describe, it, expect, vi } from "vitest";
import { createUserService } from "./users.service";

describe("UserService.registerUser", () => {
  it("rejects a duplicate email", async () => {
    const fakeRepo = {
      findByEmail: vi.fn().mockResolvedValue({ id: "1", email: "a@x.com" }),
      create: vi.fn(),
    };
    const service = createUserService({ userRepository: fakeRepo as any });

    await expect(service.registerUser({ email: "a@x.com", password: "x" }))
      .rejects.toThrow(ConflictError);
    expect(fakeRepo.create).not.toHaveBeenCalled();
  });
});
```

## Integration / API tests (Supertest)

Run against a real test database (Docker container, see deployment.md), not a mock — repository/ORM behavior (unique constraints, cascades, transactions) can't be verified against a fake.

```ts
import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app";
import { resetTestDatabase } from "../setup/test-db";

describe("POST /api/v1/users", () => {
  beforeEach(async () => { await resetTestDatabase(); });

  it("creates a user and returns 201", async () => {
    const res = await request(app)
      .post("/api/v1/users")
      .send({ email: "new@x.com", password: "StrongPass123!" });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: "new@x.com" });
    expect(res.body.data.password).toBeUndefined();
  });

  it("returns 409 on duplicate email", async () => {
    await request(app).post("/api/v1/users").send({ email: "dup@x.com", password: "x12345678!" });
    const res = await request(app).post("/api/v1/users").send({ email: "dup@x.com", password: "x12345678!" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
  });
});
```

Reset the test database between tests (`beforeEach`, not just `beforeAll`) for isolation — truncate tables rather than re-running migrations each time for speed.

## Authentication & authorization tests

- Unauthenticated request to a protected route → `401`.
- Authenticated but insufficient permission → `403`.
- Expired/invalid token → `401`.
- Refresh token rotation: using a rotated-out (already-used) refresh token should invalidate the whole session family, not just fail silently.

## Multi-tenant isolation tests

For every tenant-scoped resource, assert a user from org A cannot read/update/delete a resource belonging to org B (expect `403` or `404`, per the project's convention — pick one and apply it consistently so it doesn't leak which outcome distinguishes "doesn't exist" from "not yours").

## Concurrency tests (where relevant)

For code with real race conditions (balance transfers, limited-inventory reservations, idempotency-key handling), write a test that fires concurrent requests and asserts the invariant holds (balance never goes negative, inventory never oversold, duplicate request with the same idempotency key creates exactly one resource):

```ts
it("never oversells limited inventory under concurrent requests", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => request(app).post(`/api/v1/items/${itemId}/reserve`).send({ qty: 1 }))
  );
  const succeeded = results.filter(r => r.status === "fulfilled" && (r as any).value.status === 200);
  expect(succeeded.length).toBeLessThanOrEqual(availableStock);
});
```

## Database portability tests

When a project supports both MySQL and PostgreSQL, run the **same** integration test suite against both, parameterized by `DATABASE_PROVIDER`:

```json
// package.json
{
  "scripts": {
    "test:integration:mysql": "cross-env DATABASE_PROVIDER=mysql DATABASE_URL=mysql://... vitest run test/integration",
    "test:integration:postgresql": "cross-env DATABASE_PROVIDER=postgresql DATABASE_URL=postgresql://... vitest run test/integration",
    "test:integration:all": "pnpm test:integration:mysql && pnpm test:integration:postgresql"
  }
}
```

Run `test:integration:all` in CI (see deployment.md for the matrix job) and before claiming a persistence change is "portable." At minimum, cover: CRUD, relations (cascade/restrict behavior), transactions (commit + rollback), pagination, filtering, sorting, unique constraint violations, foreign key violations, decimal-precision math, date/timezone round-tripping, concurrent writes to the same row, and soft-deletion filtering (if used).

## Rules

- **Never claim tests passed unless they were actually executed in this session** — run the command and look at the output; don't infer pass/fail from reading the code.
- New business logic ships with a unit test for the service and, for new endpoints, an integration test for the route — not optional cleanup, part of the same change.
- Don't write a test that only asserts a mock was called with whatever the implementation happens to pass — assert on behavior/output, not on implementation details, or the test won't catch a real regression.
- Keep test data setup in shared fixtures/factories (`test/factories/user.factory.ts`) to avoid copy-pasted object literals drifting out of sync with the schema.
