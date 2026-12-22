# node-express-engineering

A Claude Engineering Skill for building production-grade REST APIs with **Node.js, Express.js, and TypeScript** — covering clean layered architecture, security, authentication, error handling, logging, testing, performance, scalability, and deployment, with first-class support for **database portability between MySQL and PostgreSQL** using Prisma.

## What this is

This is a Claude Code / Claude Agent Skill package, not an application. Install or reference it so Claude follows these standards when building or reviewing a Node/Express backend. See [SKILL.md](SKILL.md) for the entry point Claude reads first.

## Installing this skill in a project

Claude Code loads skills from specific directories. Pick one of the following depending on scope:

### Option A — Project-local skill (this project only)

1. From your project's root, create the skills folder if it doesn't exist:
   ```powershell
   New-Item -ItemType Directory -Force .claude/skills
   ```
2. Copy (don't move, if you want to keep a master copy) this whole `node-express-engineering/` folder into it:
   ```powershell
   Copy-Item -Recurse "D:\Skills\node-express-engineering" ".claude\skills\node-express-engineering"
   ```
   Resulting path: `<your-project>/.claude/skills/node-express-engineering/SKILL.md`.
3. Commit `.claude/skills/node-express-engineering/` to the project repo so every contributor (and every future Claude Code session) gets it automatically — no further configuration needed. Claude Code discovers any `SKILL.md` under `.claude/skills/` on its own.
4. Restart the Claude Code session (or start a new one) in that project so the skill list refreshes.

### Option B — Personal skill (available in every project you open)

1. Copy the folder into your user-level skills directory instead of the project:
   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills"
   Copy-Item -Recurse "D:\Skills\node-express-engineering" "$env:USERPROFILE\.claude\skills\node-express-engineering"
   ```
2. It's now available in every project opened under your user account — nothing project-specific to commit.

### Option C — Reference it without copying (quickest, least portable)

If you just want this session or a specific task to follow these standards without installing anything, point Claude at the folder directly, e.g.: "Follow the standards in `D:\Skills\node-express-engineering\SKILL.md` while building this API." This works for one-off use but won't auto-trigger in future sessions the way an installed skill does, and it won't travel with the repo to other contributors.

### Verifying it loaded

Start a new Claude Code session in the target project and ask something that matches the skill's trigger description (e.g., "set up a new Express REST endpoint for orders"). If installed correctly, Claude should mention following this skill's conventions (layering, Zod validation, Prisma repository pattern, etc.) without being told to. You can also explicitly invoke it by name if your Claude Code setup supports `/skill-name` or an equivalent skill-listing command.

### Updating the skill later

Since `references/` is the source of truth (not `SKILL.md`), re-copy the whole folder (Options A/B) to pick up changes — don't hand-patch only `SKILL.md` in an installed copy, since it will drift from the reference docs it links to.

## Structure

```
node-express-engineering/
├── SKILL.md                      # Entry point: when to use this skill, how it's organized
├── references/                   # Detailed standards, read on demand by topic
│   ├── architecture.md
│   ├── coding-standards.md
│   ├── naming-conventions.md
│   ├── database-portability.md   # MySQL + PostgreSQL from one codebase — read this first for persistence work
│   ├── mysql-standards.md
│   ├── postgresql-standards.md
│   ├── api-standards.md
│   ├── authentication.md
│   ├── security.md
│   ├── error-handling.md
│   ├── logging.md
│   ├── testing.md
│   ├── performance.md
│   ├── scalability.md
│   ├── task-management.md
│   └── deployment.md
├── templates/                    # Copy-and-adapt starting points for a new resource/module
│   ├── route-template.ts
│   ├── controller-template.ts
│   ├── service-template.ts
│   ├── repository-template.ts
│   ├── middleware-template.ts
│   ├── validation-template.ts
│   └── test-template.ts
├── scripts/
│   ├── validate-project.sh       # Checks a project follows this skill's layering/config conventions
│   └── check-quality.sh          # Runs typecheck + lint + tests (+ dual-DB tests if applicable) as a gate
└── README.md
```

## Why database portability gets special treatment

Most Node/Express skills treat the database as an implementation detail. This one treats **MySQL/PostgreSQL portability as a first-class constraint** when a project needs it: the same business logic (services) and the same application code must run against either engine, selected purely via `DATABASE_PROVIDER` + `DATABASE_URL`. [references/database-portability.md](references/database-portability.md) documents exactly how that works with Prisma (per-provider schema files, generation workflow, migration workflow) and what to verify before claiming it works — including running the full test suite against both engines, not just one.

If a project only ever needs one database, skip the dual-provider machinery entirely — don't force it.

## Using the templates

The templates in `templates/` use a generic `Resource` name and `resource.*` file naming. When starting a new feature/module:

1. Copy the six templates into `src/modules/<your-resource>/` (or wherever the project's layering convention places them).
2. Rename `Resource` → your domain entity, and `resource.*` → `<your-resource>.*`.
3. Adjust the Zod validation schema's fields to match the entity.
4. Adjust the Prisma model name in the repository to match `schema.prisma`.
5. Wire the route into the app's router (`app.ts`).
6. Fill in the unit and integration tests from `test-template.ts`.

Don't copy templates you don't need — a read-only resource doesn't need `create`/`update`/`delete` methods; delete what isn't used rather than leaving dead code.

## Running the scripts

```bash
./scripts/validate-project.sh /path/to/your/project
./scripts/check-quality.sh /path/to/your/project
```

Both are read-only / run-only — they don't modify the target project. `check-quality.sh` detects `pnpm`/`npm`/`yarn` from lockfiles and runs `typecheck`, `lint`, `test`, and (if dual-provider Prisma schemas are detected) the MySQL+PostgreSQL integration test matrix, failing loudly rather than assuming success.

## Testing checklist (quick reference — see references/testing.md for detail)

- [ ] Unit tests for every service method with real branching logic (success + each error path).
- [ ] Integration test per endpoint: happy path, validation failure, not-found, and auth/role failure.
- [ ] Multi-tenant isolation test for every tenant-scoped resource, if the project is multi-tenant.
- [ ] Concurrency test for any code with a real race condition (balances, limited inventory, idempotency keys).
- [ ] If dual-provider: the same integration suite passes against both MySQL and PostgreSQL, run separately and explicitly, not assumed from one passing.
- [ ] `pnpm audit` (or equivalent) run with no new high/critical findings.

## Sources consulted

Standards in this skill reflect official documentation and established guidance as of the stated verification date (2026-12-22):

- Node.js official docs (LTS release guidance, `node:` built-ins)
- Express.js official docs (routing, middleware, error handling — including the Express 5 async-error-propagation change)
- TypeScript official docs (strict mode flags, `satisfies`, template literal types)
- Prisma official docs (schema/datasource configuration per provider, migration workflow, `$transaction`, error codes `P2002`/`P2025`)
- MySQL and PostgreSQL official documentation (data types, isolation levels, collation/case-sensitivity defaults, JSON support)
- OWASP guidance (OWASP Top 10, OWASP REST Security Cheat Sheet, OWASP Password Storage Cheat Sheet)
- Anthropic Agent Skills specification (SKILL.md frontmatter and structure conventions)

Verify current version numbers and any since-changed API details against the live docs before relying on specifics in a long-lived project, since library APIs evolve after this skill's verification date.

## Maintaining this skill

- Keep `references/` as the source of truth; `SKILL.md` should only summarize and link, never duplicate detailed content.
- When Express, Prisma, or TypeScript ship a breaking change relevant to a pattern here (e.g., Express 5's async error handling), update the affected reference file and note the change rather than silently leaving stale guidance.
- Don't add a new baseline dependency (table in SKILL.md) without updating both SKILL.md and the relevant reference file.
