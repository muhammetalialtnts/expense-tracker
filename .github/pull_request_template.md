## Task

[T-XXX] <!-- task ID and title from TASKS.md -->

**Agent:** <!-- Claude | Gemini | Human -->

## What changed

<!-- Short summary of the change and why. -->

## How it was tested

<!-- Tests added/updated, manual checks done. -->

## Checklist

- [ ] Synced with GitHub and rebased on latest `origin/main`
- [ ] Backend: `ruff check`, `ruff format --check`, `mypy app scripts`, `pytest` pass (if touched)
- [ ] Frontend: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass (if touched)
- [ ] API changed → `pnpm gen:api` run and `api-types.ts` committed
- [ ] Migration added → upgrades and downgrades cleanly, single Alembic head
- [ ] Every acceptance criterion in `TASKS.md` is met
- [ ] Task checkbox set to `[x]` in `TASKS.md`
- [ ] `docs/ARCHITECTURE.md` / `.env.example` updated if needed
- [ ] No secrets, debug prints, or commented-out code

## Notes for reviewer

<!-- Decisions made, follow-ups added to the Backlog, anything risky. -->
