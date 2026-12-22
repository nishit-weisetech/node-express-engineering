# Intelligent Task Management & Context Optimization

Applies the same standard used in the Next.js engineering skill, adapted for backend API work.

## When to decompose into tracked tasks

Decompose a request into discrete tracked tasks when it involves **multiple independent, non-trivial units of work** — e.g., "add a new resource" typically means: schema/migration, repository, service, validation, controller, routes, tests, OpenAPI doc. Track these as a short task list so progress and scope stay visible.

Do **not** create tasks for:
- A single file edit or a small, obviously-scoped fix.
- Trivial renames, formatting, or one-line config changes.
- Anything resolvable in one or two tool calls.

## Complexity-based task creation

| Signal | Action |
|---|---|
| New CRUD resource across all layers | One task per layer (schema, repository, service, controller/routes, tests, docs), or one task if small enough to do in one pass |
| Cross-cutting change (e.g., add a new auth strategy, change error envelope) | One task per affected module, since changes ripple across the codebase |
| Bug fix confined to one function | No task breakdown — just fix it |
| Database portability work (dual-provider schema/migration) | Separate tasks per provider verification step (schema, migrate dev, run tests) since each needs independent confirmation |

## Task dependencies

Order tasks by actual dependency, not by file-list order: schema/migration before repository, repository before service, service before controller, controller before route wiring, implementation before tests that exercise it (though writing the test first, TDD-style, is also fine if that's the project's practice — just don't mark a test task "done" before the code it tests exists).

## Persistent project context

Track, for the duration of a multi-step backend task:
- Which database provider(s) the project targets (affects every schema/migration decision).
- Which ORM (Prisma vs Drizzle) and which response-envelope convention the project already uses — don't re-derive this from scratch on every task; carry it forward.
- Auth strategy in use (JWT vs sessions) and multi-tenancy model, since new endpoints must follow the existing pattern, not introduce a second one.

## Module-level handoffs

When work spans multiple modules (e.g., a feature touching `users` and `orders`), finish and verify one module's layer-stack before starting the next, rather than half-wiring every module simultaneously — reduces the chance of leaving the codebase in a broken intermediate state if the task is interrupted.

## Context optimization

- Don't re-read the entire codebase for each new task in the same session — recall architecture decisions already established (ORM choice, envelope format, auth strategy) rather than re-deriving them.
- When returning to a backend task after a break, re-check only what's likely to have changed (the specific module being worked on, recent migrations) rather than a full project re-scan.
- Prefer targeted reads (the specific service/repository file, the relevant Prisma schema section) over loading unrelated modules into context.

## Session recovery

If a multi-step task is interrupted (e.g., partway through adding a resource across layers), on resume: check which layers already exist and are consistent (schema applied? repository matches schema? service/controller wired?) before continuing, rather than assuming the last known plan state is still accurate — a partial implementation left in an inconsistent state is worse than finishing it correctly.

## Parallel execution when safe

Independent tasks (e.g., writing tests for module A while module B's repository is implemented, or running the MySQL and PostgreSQL integration suites) can run in parallel. Tasks that touch the same files, or where one's output is another's input (schema before repository), must run sequentially.
