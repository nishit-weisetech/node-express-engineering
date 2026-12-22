// Template: repository layer — the ONLY layer allowed to import the ORM client.
// Copy into modules/<resource>/<resource>.repository.ts and adapt.
import { Prisma, type Resource as PrismaResource } from "@prisma/client";
import { prisma } from "../db/client";
import { ConflictError, NotFoundError } from "../shared/errors/app-error";
import type { Pagination, Paginated } from "../shared/types/pagination";
import { SORTABLE_FIELDS } from "./resource.validation";

export interface Resource {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

export interface CreateResourceData {
  name: string;
  email: string;
}

export interface ListResourceFilters {
  status?: "active" | "inactive";
  search?: string;
  sort?: string; // e.g. "-createdAt"
}

export interface ResourceRepository {
  findById(id: string): Promise<Resource | null>;
  findByEmail(email: string): Promise<Resource | null>;
  findMany(filters: ListResourceFilters, pagination: Pagination): Promise<Paginated<Resource>>;
  create(data: CreateResourceData): Promise<Resource>;
  update(id: string, data: Partial<CreateResourceData>): Promise<Resource>;
  delete(id: string): Promise<void>;
}

function toDomain(row: PrismaResource): Resource {
  return { id: row.id, name: row.name, email: row.email, createdAt: row.createdAt };
}

// Parses "-createdAt" / "createdAt" into a Prisma orderBy object, restricted
// to an allow-listed set of fields — never pass the raw client string through.
function parseSort(sort: string | undefined): Prisma.ResourceOrderByWithRelationInput {
  if (!sort) return { createdAt: "desc" };
  const direction: "asc" | "desc" = sort.startsWith("-") ? "desc" : "asc";
  const field = sort.replace(/^-/, "");
  if (!(SORTABLE_FIELDS as readonly string[]).includes(field)) return { createdAt: "desc" };
  return { [field]: direction } as Prisma.ResourceOrderByWithRelationInput;
}

export function createResourceRepository(): ResourceRepository {
  return {
    async findById(id) {
      const row = await prisma.resource.findUnique({ where: { id } });
      return row ? toDomain(row) : null;
    },

    async findByEmail(email) {
      const row = await prisma.resource.findUnique({ where: { email } });
      return row ? toDomain(row) : null;
    },

    async findMany(filters, { page, pageSize }) {
      const where: Prisma.ResourceWhereInput = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? { name: { contains: filters.search, mode: "insensitive" } } // normalized across MySQL/Postgres
          : {}),
      };

      const [items, total] = await Promise.all([
        prisma.resource.findMany({
          where,
          orderBy: parseSort(filters.sort),
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.resource.count({ where }),
      ]);

      return {
        items: items.map(toDomain),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      };
    },

    async create(data) {
      try {
        const row = await prisma.resource.create({ data });
        return toDomain(row);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          throw new ConflictError("A resource with this email already exists");
        }
        throw err;
      }
    },

    async update(id, data) {
      try {
        const row = await prisma.resource.update({ where: { id }, data });
        return toDomain(row);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
          throw new NotFoundError("Resource not found");
        }
        throw err;
      }
    },

    async delete(id) {
      try {
        await prisma.resource.delete({ where: { id } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
          throw new NotFoundError("Resource not found");
        }
        throw err;
      }
    },
  };
}
