// Template: Zod validation schemas for a resource.
// Copy into modules/<resource>/<resource>.validation.ts and adapt field names.
import { z } from "zod";

export const createResourceSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(120),
    email: z.string().email().max(255),
    // Add fields as needed. Keep payload validation narrow and explicit —
    // this schema also defines the allow-list used to prevent mass assignment.
  }),
});

export const updateResourceSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    name: z.string().min(1).max(120).optional(),
    email: z.string().email().max(255).optional(),
  }).refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  }),
});

export const listResourceQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    sort: z.string().optional(),
    search: z.string().max(200).optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const resourceIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

export type CreateResourceInput = z.infer<typeof createResourceSchema>["body"];
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>["body"];
export type ListResourceQuery = z.infer<typeof listResourceQuerySchema>["query"];

// Allow-list of fields clients may sort by — never pass req.query.sort directly into `orderBy`.
export const SORTABLE_FIELDS = ["name", "email", "createdAt"] as const;
export const FILTERABLE_FIELDS = ["status"] as const;
