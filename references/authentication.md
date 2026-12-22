# Authentication & Authorization

Authentication (who you are) and authorization (what you can do) are separate concerns — never let one middleware do both implicitly.

## Password storage

- Hash with `argon2id` (preferred) or `bcrypt` (acceptable, widely supported) — never MD5/SHA1/plain SHA256 for passwords.
- Argon2id params: tune to ~250-500ms hash time on target hardware (library defaults are usually a reasonable start); bcrypt: cost factor 12+.
- Never log a password, even hashed, and never include password hashes in any API response — exclude explicitly at the repository/DTO mapping layer, don't rely on remembering to omit it per-endpoint.

## JWT authentication (when appropriate)

Use JWT for stateless API authentication (e.g., mobile/SPA clients, service-to-service). For traditional server-rendered apps or when you need instant revocation, prefer server-side sessions instead.

- Short-lived access token (15 min range), long-lived refresh token (7-30 days), stored separately.
- Sign with a strong secret (HS256 minimum 256-bit secret) or asymmetric keys (RS256/ES256) if multiple services must verify tokens without sharing a signing secret.
- **Refresh token rotation**: each refresh issues a new refresh token and invalidates the old one (store a hash of the current valid refresh token per session/device; reusing an old one indicates token theft — revoke the whole session family).
- Store refresh tokens in an `httpOnly`, `secure`, `sameSite=strict` (or `lax` if cross-site flows require it) cookie for browser clients; never in `localStorage` (XSS-exposed). Mobile/native clients can use secure platform storage (Keychain/Keystore).
- Access token claims: `sub` (user id), `orgId` if multi-tenant, `iat`, `exp`. Do **not** put roles/permissions directly in the token as the sole source of truth if they can change mid-session and must take effect immediately — either keep the token short-lived enough that staleness is acceptable, or check authorization against the database/cache on sensitive operations rather than trusting token claims alone.

## Sessions (alternative to JWT)

- Server-side session store (Redis, or DB-backed) keyed by an opaque, random session ID in an `httpOnly` secure cookie.
- Session data never includes secrets; it's a pointer to server-side state, which is what makes instant revocation possible (delete the session row/key).

## RBAC / permission-based authorization

- Model roles and permissions explicitly (`Role` has many `Permission`s, or a flatter `user.permissions: string[]` depending on complexity needed) — don't hardcode role-name string comparisons scattered across controllers (`if (user.role === 'admin')` in 15 places). Centralize the check:

```ts
export function can(user: AuthUser, action: string, resource?: unknown): boolean {
  // single place that knows the permission model
}
```

- Authorization middleware/guard checks happen **after** authentication middleware, and failures return `403` (authenticated but not allowed) vs `401` (not authenticated at all) — don't conflate them.

## Organization-based access / multi-tenancy

- Every tenant-scoped query filters by `organizationId` (or tenant key) **derived from the authenticated session/token, never from a client-supplied request parameter or body field**. If a route accepts `organizationId` in the URL for readability, the server must still verify it matches the authenticated user's organization (or that the user has cross-org access explicitly granted) before using it.
- Add a repository-level guard or a Prisma middleware/extension that automatically injects the tenant filter on every query for tenant-scoped models, so a missing `where: { organizationId }` can't silently leak cross-tenant data.
- Write a multi-tenant isolation test for every tenant-scoped resource (testing.md) — attempt to access another org's resource and assert `403`/`404`.

## API keys

- For machine-to-machine or partner integrations. Generate a high-entropy random key, store only a hash (e.g., SHA-256) server-side, show the plaintext key to the user exactly once at creation.
- Scope API keys to specific permissions/resources, not full account access, where the use case allows it.
- Support revocation and rotation; log key usage (last-used timestamp) for auditing.

## Account protection

- **Lockout / rate limiting on login**: limit attempts per account and per IP (e.g., 5 attempts / 15 min), with exponential backoff or temporary lockout, to slow credential-stuffing/brute-force attacks. Don't permanently lock accounts on failed attempts alone without an unlock path (support, email-based unlock) — that itself becomes a denial-of-service vector.
- **Password reset**: single-use, time-limited (e.g., 15-60 min) token sent to the verified email; invalidate the token after use or after a new reset is requested; never reveal whether an email exists in the system in the response message ("If that email exists, we've sent a reset link").
- **Email verification**: require it before allowing sensitive actions (or before allowing login at all, per product requirements); time-limited verification tokens, resend with rate limiting.
- **Audit logging**: record authentication events (login success/failure, password change, role change, API key creation) with actor, timestamp, and IP — see logging.md for format; never log the credential itself.

## Non-negotiable rule

**Never trust a client-provided user ID, role, or organization ID for an authorization decision.** Always derive identity and permissions from the verified session/token on the server, and re-check authorization on every sensitive operation server-side — even if the UI already hides the action from unauthorized users. The UI is not a security boundary.
