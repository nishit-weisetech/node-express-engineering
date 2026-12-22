# Error Handling

## Error class hierarchy

```ts
// shared/errors/app-error.ts
export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;
  readonly isOperational = true; // expected/handled error, vs. a programming bug

  constructor(message: string, public readonly details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  readonly statusCode = 400;
  readonly code = "VALIDATION_ERROR";
}

export class AuthenticationError extends AppError {
  readonly statusCode = 401;
  readonly code = "AUTHENTICATION_ERROR";
}

export class AuthorizationError extends AppError {
  readonly statusCode = 403;
  readonly code = "AUTHORIZATION_ERROR";
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "NOT_FOUND";
}

export class ConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = "CONFLICT";
}

export class ExternalServiceError extends AppError {
  readonly statusCode = 502;
  readonly code = "EXTERNAL_SERVICE_ERROR";
}
```

Services/repositories throw these typed errors; they never construct a raw HTTP response.

## Mapping database errors

Repositories catch provider-specific errors and re-throw as `AppError` subclasses, so services and controllers never branch on Prisma error codes directly:

```ts
try {
  return await prisma.user.create({ data });
} catch (err) {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new ConflictError("A user with this email already exists");
  }
  throw err; // unexpected — let it propagate to the global handler as a 500
}
```

Prisma error codes (`P2002` unique violation, `P2025` record not found, etc.) are shared across MySQL and Postgres — this mapping doesn't need to differ per provider.

## Global error-handling middleware

Registered last, after all routes:

```ts
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = req.context?.requestId;

  if (err instanceof AppError) {
    logger.warn({ err, requestId, code: err.code }, "handled application error");
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.details,
    });
  }

  if (err instanceof ZodError) {
    logger.warn({ err, requestId }, "validation error");
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      errors: err.issues.map(i => ({ field: i.path.join("."), message: i.message })),
    });
  }

  // Unexpected error: never leak internals to the client
  logger.error({ err, requestId }, "unhandled error");
  return res.status(500).json({
    success: false,
    message: "Internal server error",
    code: "INTERNAL_ERROR",
  });
}
```

Async route handlers must forward rejections to this middleware — wrap controllers with an `asyncHandler` utility (see middleware-template.ts) or rely on Express 5's native async error propagation if the project is on Express 5+; verify which applies before assuming async errors are caught automatically.

## Rules

- **No silent error swallowing.** An empty `catch {}` or a `catch` that only logs and continues as if nothing happened is a bug unless there's a documented reason the failure is safe to ignore (state the reason in a comment at that exact catch block).
- Distinguish **operational errors** (`AppError` subclasses — expected, handled, safe to return to the client with a clear message) from **programmer errors / unexpected exceptions** (bugs, unhandled - return a generic 500, log full detail server-side only).
- Never expose stack traces, SQL, or internal error messages in a production response (`NODE_ENV === "production"`); it's fine to include more detail in non-production environments if it speeds up debugging, gated by that same check.
- Every `AppError` subclass maps to exactly one HTTP status code and one stable `code` string that clients can branch on — don't change a `code` value once clients may depend on it; that's a breaking API change (see api-standards.md on backward compatibility).
- Validation errors return **all** failing fields in one response where feasible (Zod's `.issues`), not just the first — better UX than failing one field at a time.

## Graceful shutdown

```ts
// server.ts
const server = app.listen(port);

async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  server.close(async () => {
    await prisma.$disconnect();
    await redis?.quit();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref(); // force-exit if cleanup hangs
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => { logger.error({ reason }, "unhandled rejection"); });
process.on("uncaughtException", (err) => { logger.fatal({ err }, "uncaught exception"); process.exit(1); });
```
