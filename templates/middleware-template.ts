// Template: common middleware. Split into separate files per concern in a real
// project (validate.middleware.ts, auth.middleware.ts, error.middleware.ts, ...).
import type { NextFunction, Request, Response } from "express";
import type { AnyZodObject, ZodError } from "zod";
import { AppError, AuthenticationError, AuthorizationError } from "../shared/errors/app-error";
import { verifyAccessToken } from "../shared/auth/jwt";
import { logger } from "../config/logger";

// --- Validation middleware -------------------------------------------------
// Validates req.body/query/params against a Zod schema shaped like
// { body?, query?, params? } and replaces req fields with the parsed (typed,
// defaulted, coerced) values.
export function validate(schema: AnyZodObject) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse({ body: req.body, query: req.query, params: req.params });
      if (parsed.body) req.body = parsed.body;
      if (parsed.query) req.query = parsed.query;
      if (parsed.params) req.params = parsed.params;
      next();
    } catch (err) {
      next(err); // a ZodError — handled by the global error handler
    }
  };
}

// --- Async handler wrapper ---------------------------------------------------
// Forwards rejected promises from async controllers to the error middleware.
// Skip this if the project is on Express 5+, which propagates async errors natively.
export function asyncHandler<T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(fn: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

// --- Authentication middleware ----------------------------------------------
export interface AuthUser {
  id: string;
  organizationId?: string;
  roles: string[];
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new AuthenticationError("Missing or invalid Authorization header"));
  }
  try {
    const token = header.slice("Bearer ".length);
    const payload = verifyAccessToken(token); // throws on invalid/expired token
    req.user = { id: payload.sub, organizationId: payload.orgId, roles: payload.roles ?? [] };
    next();
  } catch {
    next(new AuthenticationError("Invalid or expired token"));
  }
}

// --- Authorization middleware --------------------------------------------
// Authentication must run first; this only checks permissions on an already-identified user.
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AuthenticationError("Authentication required"));
    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) return next(new AuthorizationError("Insufficient permissions"));
    next();
  };
}

// --- Global error handler ---------------------------------------------------
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = res.getHeader("x-request-id");

  if (err instanceof AppError) {
    logger.warn({ err, requestId, code: err.code }, "handled application error");
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.details,
    });
  }

  const zodErr = err as ZodError;
  if (zodErr?.issues) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      errors: zodErr.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
  }

  logger.error({ err, requestId }, "unhandled error");
  return res.status(500).json({
    success: false,
    message: "Internal server error",
    code: "INTERNAL_ERROR",
  });
}
