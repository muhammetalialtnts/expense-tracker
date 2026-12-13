# AGENTS.md — Rules for every AI agent (Claude, Gemini, others)

This repository is developed by **multiple AI agents working in parallel** (Claude Code and Gemini CLI),
with a human owner who reviews and merges. These rules are mandatory. If a rule conflicts with a
request from the human in chat, ask the human.

Read these files before doing anything else:

1. `AGENTS.md` (this file) — workflow and coding rules
2. `TASKS.md` — the task board: what to build, in what order
3. `docs/ARCHITECTURE.md` — stack, folder layout, data model, API conventions

**Stack in one line:** Python 3.12 + FastAPI + SQLAlchemy + Alembic + PostgreSQL in `backend/`;
Vite + React + TypeScript + shadcn/ui + charts in `frontend/`.

---

## 1. Start of every session: sync with GitHub FIRST

Another agent may have changed the codebase since you last looked. **Never start work on a stale
checkout.** Run these steps at the start of every session and again before you open a PR:

```bash
git fetch --all --prune
git switch main
git pull --ff-only origin main
git log --oneline -15                      # what landed recently
gh pr list --state open                    # what is in progress right now (claimed tasks)
gh pr list --state merged --limit 15       # what was finished recently
```

Then re-read `TASKS.md` from the freshly pulled `main`. Do not rely on memory of a previous session.
After pulling, refresh dependencies if they changed: `uv sync` in `backend/`, `pnpm install` in `frontend/`.

If `git pull --ff-only` fails because you have local changes on `main`, stop and tell the human —
never discard someone else's work.

## 2. Picking a task

- If the human assigned you a task ID, take that one.
- Otherwise take the **lowest-numbered task** in `TASKS.md` that:
  - is unchecked (`- [ ]`),
  - has **all of its `Depends on` tasks checked** (`- [x]`) on `main`,
  - and has **no open PR** whose title contains its ID (`gh pr list --state open --search "T-0XX"`).
- Work on **one task per branch / PR**. Do not bundle tasks.
- If a task is too big, split it: add sub-tasks (`T-022a`, `T-022b`) to `TASKS.md` in your PR and
  explain why in the PR description.

## 3. Claiming a task (prevents two agents doing the same work)

Claim the task **immediately**, before writing code, by opening a draft PR:

```bash
git switch -c feat/T-022-transactions-api
git commit --allow-empty -m "chore(T-022): start transactions API"
git push -u origin feat/T-022-transactions-api
gh pr create --draft --title "[T-022] Transactions API" --body "Claimed by <Claude|Gemini>. Work in progress."
```

Branch naming: `<type>/T-<id>-<short-kebab-description>` where type is `feat`, `fix`, `chore`,
`refactor`, `test` or `docs`.

An open PR (draft or not) with the task ID in its title **is the claim**. Do not edit `TASKS.md` just to
claim a task — that causes merge conflicts between agents.

## 4. While working

- Commit early and often, in small logical steps. Push regularly so the other agent can see progress.
- Use **Conventional Commits** with the task ID as scope:
  - `feat(T-022): add transaction list endpoint with filters`
  - `fix(T-030): handle 31st-of-month schedules in February`
  - `test(T-022): cover pagination edge cases`
- Add a trailer identifying the agent on every commit, e.g.
  `Co-Authored-By: Claude <noreply@anthropic.com>` or `Co-Authored-By: Gemini <noreply@google.com>`.
- Stay inside the scope of your task. If you notice an unrelated bug, add a new task to `TASKS.md`
  (Backlog section) instead of fixing it silently.
- If `main` moves while you work, rebase: `git fetch origin && git rebase origin/main`, fix conflicts,
  re-run checks, then `git push --force-with-lease` **on your own branch only**.
- Alembic migrations: if another merged PR added a migration after yours was created, regenerate or
  re-point your migration's `down_revision` so there is a single head (`uv run alembic heads`).

## 5. Definition of Done (before marking a PR ready)

Run the checks for every part you touched (all commands must pass):

**Backend** (`cd backend`)
```bash
uv run ruff check .
uv run ruff format --check .
uv run mypy app scripts
uv run pytest
uv run alembic upgrade head      # if you added a migration; also check it downgrades
uv run alembic check             # models and migrations agree (CI runs this too)
```

**Frontend** (`cd frontend`)
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e                    # if you changed sign-up, transactions, recurring, budgets or a page's layout
pnpm gen:api                     # if the API changed — commit the regenerated src/lib/api-types.ts
```

And all of these are true:

- [ ] Rebased on the latest `origin/main`
- [ ] New code has tests (see §7)
- [ ] Every acceptance criterion of the task in `TASKS.md` is met
- [ ] `TASKS.md`: the task's checkbox is changed to `- [x]` **in this PR**
- [ ] `docs/ARCHITECTURE.md` updated if you changed the schema, an API contract, or folder layout
- [ ] New env vars are added to `.env.example` with a comment and to `Settings`
- [ ] No secrets, `.env` files, `print()` / `console.log` debugging, commented-out code, or TODOs without a task ID

## 6. Opening the PR

Fill in the PR template (`.github/pull_request_template.md`), then:

```bash
gh pr ready            # turn the draft into a ready PR
gh pr checks --watch   # make sure CI is green
```

- PR title: `[T-022] Short description`
- **Never merge your own PR.** The human reviews and merges.
- **Never push directly to `main`**, never force-push `main`, never rewrite shared history.
- If CI fails, fix it on the same branch. If review comments arrive, address each one and reply.
- If you are blocked (missing decision, failing dependency), comment on the PR explaining what you
  need, and tell the human in chat.

---

## 7. Clean code rules

### General
- Small, single-purpose functions (aim < 40 lines) and files (aim < 300 lines).
- Descriptive names: `calculate_next_due_date`, not `calc`. Booleans read as questions: `is_active`, `has_budget`.
- No magic numbers or strings: named constants or enums (`StrEnum` in Python, union types / `as const` in TS).
- No duplicated logic. Prefer pure functions and early returns. Avoid deep nesting.
- Handle errors explicitly. Never swallow exceptions (`except Exception: pass` is forbidden).
- Comments explain **why**, not what. No commented-out code.
- Follow existing patterns in the codebase before inventing new ones.

### Money and dates (critical for an expense tracker)
- **Never use `float` for money** (Python or TS). Store and compute amounts as integer **minor units**
  (cents) in a `BIGINT` column. In Python use `int`, and `decimal.Decimal` only for parsing/formatting
  via `app/domain/money.py`. In the frontend, format only with `lib/money.ts`.
- Every amount travels with its ISO 4217 currency code.
- Timestamps: timezone-aware `datetime` (UTC) in `timestamptz`. Calendar dates: `date`.
  Use the user's timezone (`zoneinfo`) for "today" and month boundaries.
- Never call `datetime.now()` / `date.today()` directly in business logic — use the injected `Clock`
  from `app/core/clock.py` so tests are deterministic.
- Which helper to use:
  - Currency codes from users → `normalize_currency()` (only currencies in `CURRENCY_EXPONENTS`).
  - Amounts typed by users → `parse_amount()` (rejects extra decimals). Computed amounts (splits,
    percentages) → `to_minor_units()` (rounds half away from zero).
  - User timezone names → `parse_timezone()`. "Today" → `today_in(tz, clock.now())`.
    Filtering a month of `timestamptz` rows → `month_bounds_utc(year, month, tz)` (end is exclusive).
  - Frontend display → `formatMoney(amountMinor, currency)`.

### Backend (Python / FastAPI, `backend/`)
- **Full type hints, `mypy --strict` clean.** No bare `Any` without a comment explaining why; no
  `# type: ignore` without an error code and reason.
- PEP 8 via Ruff; imports sorted by Ruff. Modern syntax (`list[int]`, `X | None`).
- Layered per feature in `app/modules/<feature>/`:
  `router.py` (HTTP only) → `service.py` (business logic) → `repository.py` (SQLAlchemy queries).
  Routers never run queries; services never import FastAPI `Request`/`Response`.
- Pure domain logic (money, schedule, dates) lives in `app/domain/` with **no I/O** and no DB imports.
- Pydantic v2 models in `schemas.py` for every request and response (`response_model` on every route);
  never return ORM objects directly. Separate `XCreate`, `XUpdate`, `XRead` schemas.
- Dependency injection via FastAPI `Depends` for DB session, current user, clock, settings.
- **Every query on user data is filtered by `user_id`.** A user must never read or modify another user's
  data — every new resource has a test proving it returns 404 for another user.
- SQLAlchemy 2.0 style only (`select()`, `Mapped[...]`, `mapped_column`). Avoid N+1 queries
  (use joins / `selectinload`). Aggregations in SQL.
- Transactions: the `DbSession` dependency wraps each request in **one transaction** (commit on success,
  rollback on any exception). Services and repositories call `session.flush()` when they need generated
  values and **never call `commit()` or `begin()`**. Background jobs open their own session the same way.
- Models inherit `Base` plus `UUIDPrimaryKeyMixin` and `TimestampMixin` from `app/models/base.py`, and are
  imported in `app/models/__init__.py` so Alembic autogenerate sees them. Review every autogenerated
  migration by hand before committing it.
- DB constraints (FKs, unique, check) back up the app-level validation.
- Errors: raise domain exceptions (`NotFoundError`, `ConflictError`, …) from services; the central handler
  maps them to HTTP responses with `{ "error": { "code", "message" } }`.
- Schema changes only through Alembic migrations — never edit an already-merged migration.
- Config only through `Settings` (pydantic-settings); never read `os.environ` elsewhere.

### Frontend (`frontend/`)
- TypeScript `strict`. No `any` (use `unknown` + narrowing), no `@ts-ignore`.
- API types come from the generated `src/lib/api-types.ts` — do not hand-write response types.
- Use shadcn/ui components (`pnpm dlx shadcn@latest add <component>`) before writing custom ones.
  Do not hand-edit `components/ui`; wrap them instead.
- All server data via TanStack Query hooks in `features/<feature>/api.ts`, calling the typed
  `apiClient` and `unwrap()` from `lib/api-client.ts` (failures become `ApiError` with the backend's
  error `code`). No `fetch` in components.
- Forms: react-hook-form + Zod. Components presentational where possible; logic in hooks.
- Every page handles loading, empty and error states. Accessible by default (labels, focus, contrast).

### Tests
- Backend unit tests (pytest, parametrized) for `app/domain/*`.
- Backend integration tests with httpx `AsyncClient` against the **real test Postgres** (not mocks) for
  every endpoint: happy path, validation error, unauthenticated, other-user access.
- Frontend: Vitest + Testing Library for non-trivial components; Playwright e2e for critical flows.
- Tests are deterministic and independent: frozen clock, no shared state, no network calls.

---

## 8. Things you must NOT do

- Do not merge PRs, push to `main`, or delete branches you did not create.
- Do not commit `.env`, credentials, tokens, or real personal data.
- Do not add a new major dependency (ORM, web framework, UI kit, chart lib, state library) without noting
  the reason in the PR description; prefer what `docs/ARCHITECTURE.md` already lists.
- Do not change another agent's open PR branch unless the human asks you to.
- Do not mark a task done in `TASKS.md` unless all of its acceptance criteria are met.
