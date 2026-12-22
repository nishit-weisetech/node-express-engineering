// Template: service layer — business rules only. Must not import express or
// any Prisma/Drizzle-specific type; depends only on the repository interface.
import { ConflictError, NotFoundError } from "../shared/errors/app-error";
import type { ResourceRepository, ListResourceFilters } from "./resource.repository";
import type { Pagination } from "../shared/types/pagination";
import type { CreateResourceInput, UpdateResourceInput } from "./resource.validation";

export interface ResourceServiceDeps {
  resourceRepository: ResourceRepository;
}

export function createResourceService({ resourceRepository }: ResourceServiceDeps) {
  return {
    async getResource(id: string) {
      const resource = await resourceRepository.findById(id);
      if (!resource) throw new NotFoundError("Resource not found");
      return resource;
    },

    async listResources(filters: ListResourceFilters, pagination: Pagination) {
      return resourceRepository.findMany(filters, pagination);
    },

    async createResource(input: CreateResourceInput) {
      const existing = await resourceRepository.findByEmail(input.email);
      if (existing) throw new ConflictError("A resource with this email already exists");
      return resourceRepository.create(input);
    },

    async updateResource(id: string, input: UpdateResourceInput) {
      await this.getResource(id); // 404s if missing, before attempting the update
      return resourceRepository.update(id, input);
    },

    async deleteResource(id: string) {
      await this.getResource(id);
      await resourceRepository.delete(id);
    },
  };
}

export type ResourceService = ReturnType<typeof createResourceService>;
