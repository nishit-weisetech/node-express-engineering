# REST API Standards

## Resource URLs

- Plural nouns, kebab-case: `/api/v1/users`, `/api/v1/order-items`.
- Nest only one level deep for true ownership relations: `/api/v1/users/:userId/addresses`. Avoid deeper nesting — prefer `/api/v1/addresses?userId=...` once you'd need a third level.
- No verbs in URLs for CRUD (`/users/create` is wrong); use HTTP methods. Verbs are acceptable for genuine non-CRUD actions: `POST /api/v1/orders/:id/cancel`, `POST /api/v1/users/:id/reset-password`.

## HTTP methods and status codes

| Method | Use | Success status |
|---|---|---|
| GET | Read, no side effects | 200 |
| POST | Create, or a non-idempotent action | 201 (create) / 200 (action) |
| PUT | Full replace of a resource | 200 |
| PATCH | Partial update | 200 |
| DELETE | Remove | 204 (no body) or 200 with confirmation payload |

Common error statuses: `400` validation, `401` unauthenticated, `403` unauthorized, `404` not found, `409` conflict (e.g., unique constraint), `422` semantically invalid, `429` rate limited, `500` unexpected server error. Never return `200` for an error condition.

## Versioning

- Default to URL path versioning: `/api/v1/...`. Simple, visible, cache-friendly, and the most common choice for public/partner APIs.
- Bump the major version only for breaking changes (removed fields, changed types, changed auth). Additive, backward-compatible changes (new optional fields, new endpoints) don't need a version bump.
- Support at least one previous major version during a deprecation window; communicate deprecation via a `Deprecation`/`Sunset` response header, not just docs.

## Response envelope

Use a consistent envelope **only when the project already has one, or is starting fresh and wants one** — it's a convention choice, not a REST requirement. If adopting one:

```jsonc
// success
{
  "success": true,
  "message": "User retrieved successfully",
  "data": { "id": "...", "email": "..." },
  "meta": { "requestId": "..." }
}
```

```jsonc
// error
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [ { "field": "email", "message": "Invalid email address" } ]
}
```

**When standard HTTP semantics should take precedence instead:** for public APIs consumed by many third-party clients or generic HTTP tooling, a thinner response (the resource itself as the body, relying on status codes and headers for success/failure, with [RFC 9457 `application/problem+json`](https://www.rfc-editor.org/rfc/rfc9457) for errors) is often preferred — it plays better with generic HTTP clients, OpenAPI codegen, and caching. Pick one convention per project and apply it consistently; don't mix enveloped and bare responses across endpoints of the same API.

## Pagination

Default to cursor or offset pagination, exposed consistently:

```
GET /api/v1/users?page=2&pageSize=25
```

```jsonc
{
  "success": true,
  "data": [ /* items */ ],
  "meta": { "page": 2, "pageSize": 25, "total": 134, "totalPages": 6 }
}
```

Cap `pageSize` server-side (e.g., max 100) regardless of what the client requests. For very large or frequently-mutated collections, prefer cursor-based pagination (`?cursor=...&limit=25`) to avoid the "skipped/duplicated row on page 2" problem that offset pagination has under concurrent writes.

## Filtering, sorting, search

```
GET /api/v1/users?status=active&sort=-createdAt&search=jane
```

- Allow-list filterable and sortable fields per endpoint — never pass a raw client-supplied field name into `orderBy`/`where` (also a security control, see security.md).
- `sort=-createdAt` convention: leading `-` for descending.
- Full-text `search` is a single query param mapped internally to whatever search mechanism the database supports (see database-portability.md on full-text search differences).

## Idempotency

- `GET`, `PUT`, `DELETE` must be idempotent by definition — repeating them produces the same end state.
- For `POST` endpoints that create resources with real-world side effects (payments, order creation), support an `Idempotency-Key` request header: on a repeated request with the same key, return the original response instead of creating a duplicate. Store recently-seen idempotency keys (with the resulting response) for a bounded window (e.g., 24h) — see performance.md for storage choice (DB table or Redis).

## Rate limiting

Return `429` with a `Retry-After` header when a client exceeds limits. Apply stricter limits on unauthenticated/auth endpoints (login, password reset) than on general authenticated traffic. See security.md for middleware setup.

## Documentation

Every endpoint gets an OpenAPI definition (hand-written YAML/JSON, or generated from Zod schemas via `zod-to-openapi` or similar — prefer generation so the spec can't drift from the validation schema). Serve `/api-docs` via Swagger UI in non-production environments; decide per-project whether to expose it in production.

## Backward compatibility

- Adding a new optional field: safe.
- Adding a new endpoint: safe.
- Removing/renaming a field, changing a field's type, changing required-ness, changing an error code a client may be branching on: breaking — needs a version bump or a deprecation window.
- When deprecating, keep the old behavior working, add the `Deprecation` header, and document the replacement in the OpenAPI spec's `deprecated: true` + description.
