# Security Standards (OWASP-Aligned)

## Baseline middleware (every project)

```ts
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,          // explicit allow-list, never `*` with credentials
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
}));
app.use(express.json({ limit: "1mb" }));   // explicit body size limit
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));
```

- **Helmet**: sets sane security headers (CSP, `X-Content-Type-Options`, HSTS, etc.) by default; customize CSP if serving any HTML/assets.
- **CORS**: explicit origin allow-list from config, never `origin: "*"` combined with `credentials: true` (browsers reject it anyway, but don't rely on that). Restrict methods/headers to what's actually used.
- **Rate limiting**: global baseline plus stricter per-route limits on auth endpoints (login, register, password reset — see authentication.md). Back the limiter with Redis (`rate-limit-redis`) in multi-instance deployments; an in-memory limiter only protects a single process.
- **Request size limits**: explicit `limit` on `express.json()`/`express.urlencoded()` — never leave it at an unbounded default.

## Input validation

- Validate **every** request input (body, query, params, headers used for logic) with Zod at the edge, before the controller runs (middleware-template.ts / validation-template.ts). Reject on first validation failure with `400` and a structured error list.
- Validate types, lengths, formats (email, UUID, enum membership) and business constraints that are cheap to check synchronously (e.g., `startDate < endDate`).

## Injection prevention

- **SQL injection**: never build queries by string concatenation/interpolation with user input, on either provider. Prisma's query builder parameterizes automatically. If raw SQL is unavoidable, use Prisma's tagged-template `$queryRaw` (parameterized) — never `$queryRawUnsafe` with interpolated user input.
- **NoSQL/ORM injection equivalent**: don't pass raw user-supplied objects as Prisma `where`/`orderBy` filters — allow-list the fields (see api-standards.md on filtering/sorting).
- **Command injection**: never pass user input to `child_process.exec`/`execSync` with shell interpolation; use `execFile`/`spawn` with an argument array, and validate/allow-list inputs regardless.

## XSS prevention

- API responses are JSON (`Content-Type: application/json`), which browsers don't execute as HTML — the main XSS risk for a pure REST API is in any HTML the API renders itself (error pages, Swagger UI) or in data later rendered by a frontend. Set `Content-Type` explicitly, never reflect raw user input into an HTML response, and let Helmet's CSP reduce impact if any HTML is served.
- If the API ever returns user-generated HTML/rich text, sanitize server-side (e.g., `dompurify` on a server-side DOM, or a allow-list-based sanitizer) before storage or output — don't rely on the frontend to sanitize.

## CSRF protection

- Not needed for token-based APIs (JWT in `Authorization` header) consumed by non-browser or SPA clients using `fetch`/`axios` with the token attached manually — CSRF relies on the browser auto-attaching credentials (cookies).
- **Required** when using cookie-based sessions/refresh tokens for browser clients: use `sameSite=strict`/`lax` cookies as the primary defense, and add a CSRF token (double-submit cookie or synchronizer token pattern) for state-changing requests (`POST`/`PUT`/`PATCH`/`DELETE`) if `sameSite=strict` isn't sufficient for the app's cross-site needs.

## Secure cookies

```ts
res.cookie("refreshToken", token, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/v1/auth/refresh",
  maxAge: 30 * 24 * 60 * 60 * 1000,
});
```

## File upload security

- Validate MIME type from actual file content (magic-byte sniffing, e.g., `file-type` package), **never** trust the client-supplied `Content-Type` header or file extension alone.
- Enforce a maximum file size at the middleware level (e.g., `multer` `limits.fileSize`) before the body is fully buffered.
- Store uploads outside the web root / in object storage (S3-compatible), never in a path derived directly from user input — generate a server-side random filename/key; keep the original filename only as metadata.
- Serve downloads via signed, time-limited URLs rather than public static paths for anything not meant to be fully public.
- Scan for malware where the threat model warrants it (e.g., ClamAV integration, or a cloud provider's built-in scanning) for user-uploaded files that other users will later download.

## Secrets management

- Never commit secrets. `.env` files are git-ignored; commit `.env.example` with placeholder values and comments.
- Load and validate all secrets/config through a single typed `config/env.ts` (Zod-validated) at startup — fail fast with a clear error if a required secret is missing, rather than failing obscurely later.
- In production, prefer a secrets manager (AWS Secrets Manager, GCP Secret Manager, Vault, or the platform's built-in env var encryption) over plain `.env` files on disk.
- Rotate secrets (JWT signing keys, API keys, DB passwords) on a defined schedule and immediately on suspected compromise; design JWT verification to support key rotation (e.g., a `kid` header and multiple valid keys during overlap).

## Dependency vulnerability scanning

- Run `pnpm audit` (or `npm audit`) in CI; fail the build on new high/critical vulnerabilities introduced by the change (don't necessarily fail on pre-existing ones already triaged/accepted).
- Keep dependencies current via Dependabot/Renovate; review changelogs for security-relevant dependencies (auth libraries, the ORM, Express itself) before merging major bumps.

## Sensitive data redaction

- Redact passwords, tokens, API keys, and full credit card numbers from logs — configure Pino redaction paths (see logging.md) rather than remembering to omit fields manually at each call site.
- Never include stack traces, SQL, internal file paths, or dependency versions in API error responses sent to clients in production (see error-handling.md).

## Mass assignment protection

- Never do `prisma.user.update({ data: req.body })`. Validate the request body with a Zod schema that explicitly allow-lists updatable fields, and pass only that validated, narrowed object to the ORM. This also prevents a client from setting `role: "admin"` or `organizationId` on their own record via an update endpoint.

## SSRF prevention (outbound integrations)

- When the server makes outbound HTTP requests based on user-supplied input (webhook URLs, "fetch this image" endpoints), validate the target isn't a private/internal address (`10.0.0.0/8`, `127.0.0.0/8`, `169.254.169.254` cloud metadata endpoint, `::1`, link-local ranges) before issuing the request, and after DNS resolution (to prevent DNS-rebinding bypass) — not just a string check on the hostname.
- Disable HTTP redirects or re-validate the target after each redirect hop for such requests.
- Use an allow-list of permitted destination domains where the integration's purpose allows it (e.g., known webhook providers) instead of an open fetch-anything endpoint.

## Production error responses

Never expose: stack traces, internal exception messages, database error details (constraint names, table names), environment variables, or dependency versions. See error-handling.md for the mapping from internal errors to safe client-facing messages.
