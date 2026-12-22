// Template: unit test (service) + integration test (API) for a resource.
// Split into <resource>.service.test.ts and test/integration/<resource>.api.test.ts
// in a real project.

// ---------------------------------------------------------------------------
// Unit test: service, with a faked repository (no real database).
// ---------------------------------------------------------------------------
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createResourceService } from "./resource.service";
import { ConflictError, NotFoundError } from "../shared/errors/app-error";
import type { ResourceRepository } from "./resource.repository";

function makeFakeRepository(overrides: Partial<ResourceRepository> = {}): ResourceRepository {
  return {
    findById: vi.fn().mockResolvedValue(null),
    findByEmail: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25, totalPages: 0 }),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    ...overrides,
  };
}

describe("ResourceService", () => {
  describe("createResource", () => {
    it("creates a resource when the email is not already taken", async () => {
      const repo = makeFakeRepository({
        create: vi.fn().mockResolvedValue({ id: "1", name: "Jane", email: "jane@x.com", createdAt: new Date() }),
      });
      const service = createResourceService({ resourceRepository: repo });

      const result = await service.createResource({ name: "Jane", email: "jane@x.com" });

      expect(result.email).toBe("jane@x.com");
      expect(repo.create).toHaveBeenCalledWith({ name: "Jane", email: "jane@x.com" });
    });

    it("rejects a duplicate email", async () => {
      const repo = makeFakeRepository({
        findByEmail: vi.fn().mockResolvedValue({ id: "1", name: "Jane", email: "jane@x.com", createdAt: new Date() }),
      });
      const service = createResourceService({ resourceRepository: repo });

      await expect(service.createResource({ name: "Jane 2", email: "jane@x.com" })).rejects.toThrow(ConflictError);
      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe("getResource", () => {
    it("throws NotFoundError when the resource does not exist", async () => {
      const repo = makeFakeRepository();
      const service = createResourceService({ resourceRepository: repo });

      await expect(service.getResource("missing-id")).rejects.toThrow(NotFoundError);
    });
  });
});

// ---------------------------------------------------------------------------
// Integration test: full HTTP stack against a real test database.
// ---------------------------------------------------------------------------
/*
import request from "supertest";
import { app } from "../../src/app";
import { resetTestDatabase } from "../setup/test-db";

describe("Resource API", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("POST /api/v1/resources creates a resource", async () => {
    const res = await request(app)
      .post("/api/v1/resources")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Jane", email: "jane@x.com" });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: "Jane", email: "jane@x.com" });
  });

  it("GET /api/v1/resources/:id returns 404 for an unknown id", async () => {
    const res = await request(app)
      .get("/api/v1/resources/00000000-0000-0000-0000-000000000000")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("NOT_FOUND");
  });

  it("rejects requests without authentication", async () => {
    const res = await request(app).get("/api/v1/resources");
    expect(res.status).toBe(401);
  });
});
*/
