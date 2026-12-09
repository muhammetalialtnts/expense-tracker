# Expense Tracker

A personal expense tracker with users, accounts, categories, transactions, recurring (continuous)
payments, budgets, and a chart-based dashboard.

**Stack:** PostgreSQL · Python 3.12 + FastAPI + SQLAlchemy + Alembic · Vite + React + TypeScript + shadcn/ui.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How this project is built

The code is written by AI agents (Claude Code and Gemini CLI) working in parallel and reviewed by a human.

- [AGENTS.md](AGENTS.md) — shared workflow and clean-code rules every agent follows
- [TASKS.md](TASKS.md) — task board (phases, dependencies, acceptance criteria)
- [CLAUDE.md](CLAUDE.md) / [GEMINI.md](GEMINI.md) — per-agent entry points (both import `AGENTS.md`)

Workflow: **sync with GitHub → pick an unblocked task → claim it with a draft PR → implement with
tests → check the box in `TASKS.md` → mark the PR ready → human reviews and merges.**

## One-time repository setup (human)

```bash
git init -b main
git add .
git commit -m "chore: project plan and agent instructions"
gh repo create <repo-name> --private --source . --push
```

Recommended: protect `main` on GitHub (require a PR and passing CI, block direct pushes).

## Starting an agent

In this folder run `claude` or `gemini` and say:

> Read AGENTS.md and TASKS.md, sync with GitHub, then pick and complete the next available task.

## Development (available after Phase 0)

Requirements: [uv](https://docs.astral.sh/uv/) (installs Python 3.12 itself), Node.js 22+, pnpm,
and a locally running PostgreSQL server.

```bash
cd backend
uv sync
uv run python scripts/create_dbs.py       # creates expense_dev / expense_test (once)
uv run alembic upgrade head
uv run uvicorn app.main:app --reload      # http://localhost:8000/docs

cd ../frontend
pnpm install
pnpm dev                                  # http://localhost:5173
```
