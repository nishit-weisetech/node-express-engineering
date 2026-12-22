// Template: route — declares path + method + middleware chain only.
import { Router } from "express";
import { asyncHandler, requireAuth, requireRole } from "../middleware/middleware-template";
import { validate } from "../middleware/middleware-template";
import {
  createResourceSchema,
  updateResourceSchema,
  listResourceQuerySchema,
  resourceIdParamSchema,
} from "./resource.validation";
import { createResourceRepository } from "./resource.repository";
import { createResourceService } from "./resource.service";
import { createResourceController } from "./resource.controller";

const router = Router();

// Composition: wire repository -> service -> controller once per module.
const resourceRepository = createResourceRepository();
const resourceService = createResourceService({ resourceRepository });
const controller = createResourceController(resourceService);

router.get(
  "/",
  requireAuth,
  validate(listResourceQuerySchema),
  asyncHandler(controller.listResources)
);

router.get(
  "/:id",
  requireAuth,
  validate(resourceIdParamSchema),
  asyncHandler(controller.getResource)
);

router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validate(createResourceSchema),
  asyncHandler(controller.createResource)
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate(updateResourceSchema),
  asyncHandler(controller.updateResource)
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate(resourceIdParamSchema),
  asyncHandler(controller.deleteResource)
);

export { router as resourceRoutes };
