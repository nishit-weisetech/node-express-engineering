# Naming Conventions

## Case conventions

| Construct | Convention | Example |
|---|---|---|
| Variables, functions, methods | camelCase | `getUserById`, `isActive` |
| Classes, interfaces, types, enums | PascalCase | `UserService`, `AppError`, `UserRole` |
| Constants that are true fixed configuration | UPPER_SNAKE_CASE | `MAX_LOGIN_ATTEMPTS`, `DEFAULT_PAGE_SIZE` |
| Ordinary `const` bindings (not global config) | camelCase | `const activeUsers = ...` |
| Files | kebab-case, suffixed by role | `user.service.ts`, `user.repository.ts`, `user.controller.ts`, `user.routes.ts`, `user.validation.ts`, `user.types.ts` |
| Directories | kebab-case, plural for resource collections | `modules/users/`, `modules/orders/` |
| Database tables | snake_case, plural | `users`, `order_items` |
| Database columns | snake_case | `created_at`, `organization_id` |
| Environment variables | UPPER_SNAKE_CASE | `DATABASE_URL`, `JWT_SECRET` |
| Route paths | kebab-case, plural nouns | `/api/v1/order-items` |

Prisma models are PascalCase/singular by convention (`model User`) and map to snake_case plural tables via `@@map("users")` — keep this mapping explicit rather than relying on defaults, so renaming a model never silently renames the table.

## Naming clarity

- Names should describe *what*, not *how*: `getActiveUsers`, not `getUsersWhereDeletedAtIsNull`.
- Boolean variables/functions read as a predicate: `isAdmin`, `hasPermission`, `canDelete`.
- Avoid unexplained abbreviations (`usr`, `cfg`, `req` is fine as it's an Express convention; `ctx` is fine for request context; `tmp`/`i`/`j` fine in tight local scope).
- Contextually clear generic names are fine and preferred over forced specificity: `data`, `item`, `result`, `response`, `error` are acceptable when the surrounding code makes their meaning obvious. Don't rename `data` to `userServiceGetUserByIdResponseData` for the sake of "descriptiveness."
- Repository methods read like queries: `findById`, `findManyByOrganization`, `existsByEmail`, `countActive`.
- Service methods read like use cases: `registerUser`, `deactivateAccount`, `transferFunds`.
- Avoid stutter: inside `UserService`, name a method `create`, not `createUser`, when the class name already disambiguates. Public-facing module exports can keep the fuller name.

## Consistency

Pick one synonym per concept and use it everywhere: don't mix `remove`/`delete`/`destroy` for the same operation across modules, don't mix `id`/`ID`/`Id` casing, don't mix `userId` and `user_id` in the same TypeScript object (TypeScript side is camelCase; only raw DB rows/SQL are snake_case, and the repository layer is responsible for converting at the boundary).
