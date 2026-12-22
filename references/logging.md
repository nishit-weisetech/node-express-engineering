# Logging (Pino)

## Setup

```ts
// config/logger.ts
import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.token",
      "*.refreshToken",
      "*.accessToken",
      "*.apiKey",
      "*.creditCard",
    ],
    censor: "[REDACTED]",
  },
  transport: process.env.NODE_ENV === "development"
    ? { target: "pino-pretty", options: { colorize: true } }
    : undefined, // structured JSON in production — plug into log aggregation
});
```

## Log levels

| Level | Use for |
|---|---|
| `fatal` | Process is about to crash / can't continue |
| `error` | Unhandled exceptions, failed critical operations |
| `warn` | Handled `AppError`s (4xx), degraded-but-recovered situations |
| `info` | Request lifecycle, service startup, business events (user registered, order placed) |
| `debug` | Detailed flow useful in development/troubleshooting, not left noisy in production by default |

## Request correlation IDs

```ts
// middleware/requestContext.middleware.ts
import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

export const requestContext = new AsyncLocalStorage<{ requestId: string; userId?: string }>();

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction) {
  const requestId = (req.headers["x-request-id"] as string) || randomUUID();
  res.setHeader("x-request-id", requestId);
  requestContext.run({ requestId }, next);
}
```

Attach `requestId` to every log line within the request lifecycle (pino's child loggers, or read from `requestContext` in a logging wrapper) so a single request's logs can be traced end-to-end across services. Propagate the same header to any downstream service calls.

## What to log

- Every request's method, path, status code, and duration (via `pino-http` or custom middleware) at `info`.
- Every handled `AppError` at `warn` with its `code`.
- Every unexpected error at `error`/`fatal` with full stack (server-side only — never sent to the client).
- Significant business events (user created, payment processed, role changed) at `info`, structured with relevant IDs — this is often the first place to look during an incident, so make it specific (`{ event: "order.created", orderId, userId, amount }`) rather than a vague string.
- Authentication events (login success/failure, password reset requested) for audit purposes — see authentication.md.

## What never to log

- Passwords, raw tokens, API keys, full credit card numbers, or other secrets — even at `debug` level, and even if redaction is configured (redaction is a safety net, not a license to log secrets deliberately).
- Full request/response bodies by default for endpoints handling PII, unless explicitly needed for a specific debugging session and removed afterward.

## Production vs development

- Development: human-readable pretty-printed output (`pino-pretty`), `debug` level often enabled.
- Production: structured JSON to stdout, shipped to a log aggregator (CloudWatch, Datadog, ELK, etc.) — never write logs to local files that aren't collected, and never block the request on log I/O (Pino's default async/worker-thread transport avoids this).
