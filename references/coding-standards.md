# TypeScript Coding Standards

## tsconfig baseline

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "target": "ES2022",
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true
  }
}
```

Don't weaken `strict` mode or add broad `// @ts-ignore` / `any` to make code compile. Fix the type.

## Typing rules

- No unexplained `any`. If a third-party type is genuinely unknown, use `unknown` and narrow it, or write a minimal local type.
- Prefer `type` for unions/intersections/DTOs, `interface` for object shapes meant to be extended or implemented by a class.
- Infer Zod types with `z.infer<typeof schema>` rather than hand-duplicating the shape.
- Explicit return types on exported functions, public service methods, and repository methods. Return types may be inferred for small private helpers.
- Avoid unsafe type assertions (`as SomeType`) except at validated boundaries (e.g., right after a Zod `.parse()`, which already guarantees the shape). Never assert away an error from a genuine type mismatch.
- Handle `null`/`undefined` explicitly — don't silence them with non-null assertions (`!`) unless a prior check on the same line truly guarantees non-null (e.g., just after `if (!x) throw ...`).
- Discriminated unions over boolean flag soup for state that has more than two mutually exclusive shapes.

## Code shape

- One exported "thing" of real size per file (a service, a controller, a repository); small helpers can live alongside it.
- Pure functions for business rules wherever possible — easier to unit test without mocking.
- No side effects at module load time beyond safe constant setup (no DB connections, no network calls at import time — initialize those lazily or in `server.ts`).
- Avoid deeply nested conditionals; prefer early returns / guard clauses.
- Keep functions focused — if a function needs a comment to explain what each section does, it is usually several functions.

## What NOT to do

- Don't build generic "framework" abstractions (plugin systems, generic CRUD base classes covering every future case) for a single current use. Add the abstraction when a second real case appears.
- Don't introduce a new dependency (date library, utility library, validation library) when the project already has one that covers the need.
- Don't leave `console.log` in application code — use the structured logger (see logging.md).
- Don't catch errors just to re-throw them unchanged ("no silent error swallowing" applies to pointless catch blocks too — see error-handling.md).
