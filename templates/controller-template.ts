// Template: controller — HTTP <-> domain translation only. No business logic,
// no direct database access. Calls exactly one service method per handler.
import type { Request, Response } from "express";
import type { ResourceService } from "./resource.service";
import type { CreateResourceInput, UpdateResourceInput, ListResourceQuery } from "./resource.validation";

export function createResourceController(resourceService: ResourceService) {
  return {
    async getResource(req: Request, res: Response) {
      const resource = await resourceService.getResource(req.params.id);
      res.status(200).json({
        success: true,
        message: "Resource retrieved successfully",
        data: resource,
      });
    },

    async listResources(req: Request, res: Response) {
      const query = req.query as unknown as ListResourceQuery;
      const result = await resourceService.listResources(
        { status: query.status, search: query.search, sort: query.sort },
        { page: query.page, pageSize: query.pageSize }
      );
      res.status(200).json({
        success: true,
        message: "Resources retrieved successfully",
        data: result.items,
        meta: { page: result.page, pageSize: result.pageSize, total: result.total, totalPages: result.totalPages },
      });
    },

    async createResource(req: Request, res: Response) {
      const input = req.body as CreateResourceInput;
      const resource = await resourceService.createResource(input);
      res.status(201).json({
        success: true,
        message: "Resource created successfully",
        data: resource,
      });
    },

    async updateResource(req: Request, res: Response) {
      const input = req.body as UpdateResourceInput;
      const resource = await resourceService.updateResource(req.params.id, input);
      res.status(200).json({
        success: true,
        message: "Resource updated successfully",
        data: resource,
      });
    },

    async deleteResource(req: Request, res: Response) {
      await resourceService.deleteResource(req.params.id);
      res.status(204).send();
    },
  };
}
