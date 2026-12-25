# TASKS.md — Expense Tracker task board

> **Agents:** read `AGENTS.md` first. Sync with GitHub (`git pull`, `gh pr list`) before picking a task.
> A task is **claimed** when an open PR has its ID in the title. A task is **done** when its box is
> checked on `main` (you check it in the same PR that completes it).
>
> Pick the lowest-numbered unchecked task whose dependencies are all done and that has no open PR.

Legend: `- [ ]` todo · `- [x]` done · **Depends on** = tasks that must be merged first.
Backend = Python (FastAPI) in `backend/` · Frontend = Vite + React in `frontend/`.

---

## Phase 0 — Foundation

- [x] **T-001 Backend scaffold (Python / FastAPI)**
  - Depends on: —
  - `backend/` managed with uv; `pyproject.toml` with FastAPI, uvicorn, pydantic-settings,
    and dev deps ruff, mypy, pytest, pytest-asyncio, httpx.
  - Ruff configured (lint rules incl. `E,F,I,B,UP,N,SIM,RUF` + formatter), mypy `strict = true`.
  - `app/main.py` with `create_app()`, `app/core/config.py` (`Settings`, fail fast on bad env),
    structured logging, central exception handlers (`{ "error": { code, message } }`), CORS for the
    frontend origin, `/api/v1` prefix.
  - `GET /api/v1/health` returns `{ "status": "ok" }`.
  - Acceptance: `uv run ruff check`, `uv run ruff format --check`, `uv run mypy app`, `uv run pytest`
    all pass; `uv run uvicorn app.main:app --reload` serves `/docs`.

- [x] **T-002 Local Postgres setup (no Docker)**
  - Depends on: —
  - Postgres runs natively on the developer machine (no Docker). Add `backend/scripts/create_dbs.py`
    (run with `uv run`) that creates the `expense_dev` and `expense_test` databases if they don't exist,
    using an admin connection URL from env.
  - `.env.example` with `DATABASE_URL`, `TEST_DATABASE_URL`, `SECRET_KEY`, `FRONTEND_ORIGIN`, and every
    other var documented.
  - Acceptance: running the script twice is safe; both DBs are reachable with the example URLs.

- [x] **T-003 Database layer (SQLAlchemy 2.0 + Alembic)**
  - Depends on: T-001, T-002
  - Async engine + session dependency (`get_db`), declarative `Base` with id/created_at/updated_at mixin,
    Alembic configured for async with autogenerate, naming convention for constraints.
  - Health endpoint also checks DB connectivity.
  - `tests/conftest.py`: migrates `TEST_DATABASE_URL` once per session, wraps each test in a
    transaction that rolls back, provides an `AsyncClient` fixture and an injectable frozen clock.
  - Acceptance: `uv run alembic upgrade head` works on an empty DB; health test uses the real DB.

- [x] **T-004 Frontend scaffold (Vite + React + shadcn/ui)**
  - Depends on: —
  - `frontend/`: Vite + React + TypeScript (strict), pnpm, ESLint (flat config) + Prettier,
    Tailwind CSS, shadcn/ui initialised (`components.json`), React Router, TanStack Query, Vitest.
  - Typed API client (`lib/api-client.ts`) with base URL from `VITE_API_URL`, `credentials: "include"`.
  - `gen:api` script using `openapi-typescript` → `src/lib/api-types.ts`.
  - App shell: sidebar (Dashboard, Transactions, Recurring, Budgets, Accounts, Categories, Reports,
    Settings), header with user menu, placeholder pages, 404 page.
  - Acceptance: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass in `frontend/`.

- [x] **T-005 CI pipeline (GitHub Actions)**
  - Depends on: T-001, T-003, T-004
  - Backend job: uv sync, ruff check, ruff format --check, mypy, pytest with a Postgres service container.
  - Frontend job: pnpm install (cached), lint, typecheck, test, build.
  - Contract job: start the API, run `gen:api`, fail if `api-types.ts` differs from the committed file.
  - Acceptance: CI runs green on the PR that adds it.

- [x] **T-006 Money & date domain helpers**
  - Depends on: T-001
  - `app/domain/money.py`: amounts as `int` minor units; parse/format with `Decimal` (never `float`);
    currency exponent table (e.g. JPY = 0, USD/EUR/TRY = 2).
  - `app/domain/dates.py`: month start/end and "today" in a given IANA timezone (`zoneinfo`).
  - `frontend/src/lib/money.ts`: `formatMoney(amountMinor, currency, locale)` via `Intl.NumberFormat`.
  - Acceptance: unit tests covering rounding, negatives, zero-decimal currencies, DST month boundaries.

## Phase 1 — Users & authentication

- [x] **T-010 Users & sessions models**
  - Depends on: T-003
  - `users` (email unique case-insensitive, password_hash, name, default_currency, timezone) and
    `sessions` (user_id, token_hash, expires_at). Alembic migration + repository with tests.

- [x] **T-011 Auth API**
  - Depends on: T-010
  - `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.
  - argon2id hashing (`argon2-cffi`). Random session token in an `httpOnly`, `secure` (prod),
    `samesite=lax` cookie; only its SHA-256 hash stored. Sliding expiry.
  - Rate limiting on login/register (e.g. `slowapi`). Generic error on bad credentials.
  - `CurrentUser` FastAPI dependency used by every protected route.
  - Acceptance: integration tests incl. duplicate email, wrong password, expired session, logout.

- [x] **T-012 Profile & account settings API**
  - Depends on: T-011
  - `PATCH /me` (name, default currency, timezone validated against `zoneinfo`),
    `POST /me/password` (requires current password, invalidates other sessions),
    `DELETE /me` (requires password, cascades all user data).
  - Acceptance: integration tests, including that deleting a user removes all their data.

- [x] **T-013 Frontend: auth pages & protected routes**
  - Depends on: T-004, T-011
  - Login and Register pages (shadcn Form, Input, Button, Card), `useAuth` hook backed by `GET /auth/me`,
    protected route wrapper redirecting to `/login`, logout in user menu.
  - Acceptance: register, log in, refresh and stay logged in, log out.

- [x] **T-014 Frontend: settings page**
  - Depends on: T-012, T-013
  - Profile form, currency & timezone selects, change-password form, delete-account dialog.
  - Acceptance: changes persist with toast feedback (Sonner).

## Phase 2 — Core domain: accounts, categories, transactions

- [x] **T-020 Accounts API**
  - Depends on: T-011, T-006
  - Accounts: name, type (`cash`, `bank`, `credit_card`, `savings`, `other`), currency,
    opening balance, archived flag. CRUD. Current balance computed in SQL.
  - Acceptance: CRUD + balance tests; another user's account returns 404.

- [x] **T-021 Categories API**
  - Depends on: T-011
  - name, kind (`expense` | `income`), color, icon, optional parent (one level).
    Default categories created on registration (Food, Transport, Rent, Utilities, Subscriptions,
    Entertainment, Health, Shopping, Salary, Other…).
  - Deleting a category that has transactions requires a replacement category.
  - Acceptance: CRUD tests; defaults exist after register.

- [x] **T-022 Transactions API**
  - Depends on: T-020, T-021
  - account, category, type (`expense` | `income` | `transfer`), amount_minor (>0), currency,
    occurred_on, payee, note, optional `recurring_payment_id`.
  - Transfers stored as a linked pair, created/updated/deleted atomically.
  - `GET /transactions`: filters (date range, account, category, type, text search on payee/note),
    sorting, pagination.
  - Deleting a category or account that has transactions: categories take a `replacement_id` (same
    user, same kind) and their transactions move to it; accounts are refused (archive instead).
    (Carried over from T-020/T-021, which had no transactions to check yet.)
  - Acceptance: tests for filters, pagination, transfer atomicity, user isolation.

- [x] **T-023 Frontend: accounts page**
  - Depends on: T-013, T-020
  - Account cards with current balance, create/edit dialog, archive action.

- [x] **T-024 Frontend: categories page**
  - Depends on: T-013, T-021
  - Grouped by kind, color + icon picker, create/edit/delete (with replacement selection).

- [x] **T-025 Frontend: transactions page**
  - Depends on: T-013, T-022
  - shadcn Data Table (TanStack Table): sorting, filter bar (date range picker, account, category, type,
    search), pagination, add/edit dialog, delete with confirmation. Filters synced to the URL query.

## Phase 3 — Recurring (continuous) payments

- [x] **T-030 Schedule calculation (pure Python)**
  - Depends on: T-006
  - `app/domain/schedule.py`: frequency (`daily` | `weekly` | `monthly` | `yearly`), interval (every N),
    start date, optional end date → next due date and occurrences in a range.
  - Edge cases: 29th/30th/31st → last day of shorter months (and back to 31st later), leap years,
    end date reached, user timezone for "today".
  - Acceptance: exhaustive unit tests (parametrized pytest) for all edge cases.

- [x] **T-031 Recurring payments API**
  - Depends on: T-022, T-030
  - name, account, category, type, amount, currency, payee, frequency, interval, start_date, end_date,
    next_due_date, `auto_post` (auto-create transaction vs. remind only), status (`active`/`paused`/`ended`).
  - CRUD, pause/resume, `POST /recurring/{id}/pay` (record the current occurrence manually).
  - Adds `transactions.recurring_payment_id` (FK) and `occurrence_date` with the unique
    `(recurring_payment_id, occurrence_date)` constraint (deferred from T-022, which had no
    `recurring_payments` table to reference).
  - Acceptance: tests incl. pause/resume and next_due_date advancing correctly.

- [x] **T-032 Recurring job runner**
  - Depends on: T-031
  - APScheduler job (interval from env) guarded by a Postgres advisory lock so only one process runs it.
    Posts transactions for `auto_post` payments with `next_due_date <= today` (user timezone).
  - Idempotent via unique `(recurring_payment_id, occurrence_date)`; catches up missed occurrences.
  - Job logic in a plain function `post_due_payments(session, clock)` so it is testable without the scheduler.
  - Acceptance: tests with a frozen clock covering catch-up, idempotency, paused/ended payments.

- [x] **T-033 Upcoming payments API**
  - Depends on: T-031
  - `GET /recurring/upcoming?days=30`: occurrences due in the window with totals.

- [x] **T-034 Frontend: recurring payments page**
  - Depends on: T-025, T-031, T-033
  - List with next due date, frequency label ("Every 2 weeks"), status badge; create/edit dialog;
    pause/resume; "Mark as paid"; upcoming 30-day view.

## Phase 4 — Budgets

- [x] **T-040 Budgets API**
  - Depends on: T-022
  - Monthly budget per category (amount, currency, optional rollover). `GET /budgets?month=YYYY-MM`
    returns `spent`, `remaining`, `percent_used` per budget (user timezone month boundaries).
  - Acceptance: tests for month boundaries and categories with no transactions.

- [x] **T-041 Frontend: budgets page**
  - Depends on: T-025, T-040
  - Month switcher, progress bars (warning ≥ 80%, danger > 100%), create/edit budgets.

## Phase 5 — Dashboard, charts & reports

- [x] **T-050 Statistics API**
  - Depends on: T-022
  - `GET /stats/summary` (income, expense, net, change vs previous period), `GET /stats/by-category`,
    `GET /stats/timeseries?interval=day|week|month`, `GET /stats/balance-history`.
  - Aggregations in SQL (`GROUP BY`, `date_trunc` with timezone), not Python loops.
  - Acceptance: tests with fixed seed data asserting exact numbers.

- [x] **T-051 Frontend: chart components**
  - Depends on: T-004
  - Reusable charts (library per `docs/ARCHITECTURE.md`): donut (spending by category),
    bar (income vs expense over time), area/line (balance trend). Theme-aware, responsive,
    accessible tooltips, empty states.

- [x] **T-052 Frontend: dashboard**
  - Depends on: T-050, T-051, T-033, T-040
  - KPI cards (income/expense/net with % change), spending by category, income vs expense (6 months),
    balance trend, upcoming payments (7 days), budget status, recent transactions; period selector.

- [x] **T-053 Reports page + CSV export**
  - Depends on: T-050, T-051
  - Date range + filters, category breakdown table and chart; `GET /transactions/export.csv`
    (streaming response).

- [ ] **T-054 CSV import** — dropped by the owner (2026-12-13), do not build
  - Depends on: T-022, T-025
  - Upload CSV, map columns, preview, import with per-row validation errors, duplicate detection
    (same date + amount + payee).

## Phase 6 — Quality, polish, deployment

- [x] **T-060 Dark mode & responsive layout**
  - Depends on: T-004
  - Theme toggle (light/dark/system) persisted; sidebar becomes a sheet on mobile.

- [x] **T-061 End-to-end tests (Playwright)**
  - Depends on: T-025, T-034, T-052
  - register → create account → add expense → see it on dashboard; recurring payment posted by job;
    budget warning appears. Runs in CI.

- [x] **T-062 Accessibility & UX pass**
  - Depends on: T-052
  - Keyboard navigation, focus states, aria labels, form errors, loading skeletons.

- [ ] **T-063 Online test version (Vercel + Supabase)** — split into T-063a to T-063e
  - Depends on: T-032, T-052
  - Decided 2026-12-13, replacing the Docker plan: a test version for people to try, with frontend and
    backend in one Vercel project (one address, so the login cookie stays first-party), the database and
    receipt files on Supabase's free plan, and AI off. Running it on your own computer keeps working.

- [x] **T-063a Run on Vercel with a Supabase database**
  - Depends on: T-064
  - `vercel.json` with both services, the pooled database connection, the visitor's real IP address behind
    Vercel, and no access to the tables through Supabase's public API.

- [x] **T-063b Run the timed jobs on a schedule**
  - Depends on: T-063a
  - Recurring payments, exchange rates and the receipt clean-up run once a day through an endpoint only
    Vercel can call.

- [x] **T-063c Keep receipts in Supabase Storage**
  - Depends on: T-063a
  - A private bucket, reached only through the API. The local folder stays the default. Also an
    upload limit that fits Vercel.

- [x] **T-063d Count sign-in attempts in the database**
  - Depends on: T-063a
  - The limit holds even though Vercel runs several short-lived copies of the API.

- [x] **T-063e Setup guide for the online version**
  - Depends on: T-063b, T-063c, T-063d
  - Click-by-click steps for Supabase and Vercel, the settings to enter, and how to check that it works.

- [x] **T-064 Documentation**
  - Depends on: T-062 (no longer on T-063, which is postponed)
  - README: setup, commands, env vars, architecture overview, screenshots.

- [x] **T-065 Language setting (English / Turkish)**
  - Depends on: T-014
  - Promoted from the backlog at the owner's request. A language choice in Settings (English /
    Turkish), remembered per browser and detected from the browser on first visit; every screen,
    form error and label translated; dates, numbers and money formatted for the chosen language.
  - Acceptance: switching the language changes the whole UI without a reload; a missing Turkish
    string is a type error; tests for detection, persistence and the switch.

## Phase 7 — Subscriptions first

The owner's goal: the app is mainly a **subscription tracker**. You pick a service and a plan, and the
app shows what you pay each month, by category. These tasks build on recurring payments (Phase 3).
They come before the open Phase 5 and 6 tasks at the owner's request; see Phase 8 for the order.

- [x] **T-070 Subscription catalogue**
  - Depends on: T-034, T-065
  - A curated list of services (e.g. Spotify, Netflix, YouTube Premium, Disney+, Amazon Prime) with an
    icon, a category (Music, Streaming, …) and plans with prices in TRY. Prices are kept in the
    repository with the date they were last checked; nothing is scraped from the services' websites.
  - "Add subscription": pick service → plan → start date → account; creates a recurring payment in the
    matching category (created if missing). Price stays editable; a custom service is possible.
  - Acceptance: adding a catalogue plan creates the recurring payment, and its posted transactions
    show under the service's category in the dashboard donut.

- [x] **T-071 Subscriptions page**
  - Depends on: T-070
  - Monthly total (other frequencies converted to a monthly amount), donut by category, upcoming
    renewals, most expensive subscriptions. Agree with the owner which finance pages move to the
    background (decided: none, the menu stays as it is).

- [x] **T-072 Default categories in the user's language**
  - Depends on: T-070
  - Sign-up creates the default categories, including the subscription ones, in the chosen language.

- [x] **T-073 Price change notice**
  - Depends on: T-070, T-079
  - When a plan's catalogue price differs from what a subscription pays, send a notification and update it
    in one click. Never change an amount without the user's confirmation; past transactions stay as is.

- [x] **T-074 Renewal reminders**
  - Depends on: T-071, T-079
  - A notification a few days before a subscription renews (email stays in the backlog).

## Phase 8 — Owner feedback

Requested by the owner after using the app. Work order across Phases 7 and 8: T-075, T-076, T-077,
T-080, T-081, T-070, T-071, T-083, T-078, T-079, T-082, T-091, T-072, T-073, T-074.

- [x] **T-075 Tidier sidebar**
  - Depends on: T-065
  - More space between links and labelled groups; Transactions and Budgets next to each other.

- [x] **T-076 Simpler dashboard**
  - Depends on: T-052
  - Upcoming payments move up, directly below Spending by category. Less clutter: Income
    vs expense and Balance trend move to the Reports page (agreed with the owner).

- [x] **T-077 Budgets that repeat every month**
  - Depends on: T-041
  - A "Repeat every month" switch on a budget, in the form and the three-dot menu. While it is on, the
    next month gets the same category and limit automatically, with spending starting from zero.
  - Turning it off stops future months and keeps existing ones. Editing or deleting one month's budget
    has a defined, tested effect on later months.
  - Acceptance: tests for month boundaries in the user's timezone, no duplicate budgets, months in
    which the app was not opened, and turning it off.

- [x] **T-078 Notifications API**
  - Depends on: T-077, T-032
  - Stored notifications with a read state: budget almost used (80%), budget limit reached exactly,
    budget exceeded, payment due today (subscriptions included), payment posted automatically, and a
    monthly summary of what was spent on subscriptions. The same event notifies only once.
  - List, unread count, mark as read, delete one, delete selected.

- [x] **T-079 Frontend: notification bell and page**
  - Depends on: T-078
  - A bell left of the profile menu with the unread count in red. It opens a small box with the
    notifications (read ones faded) and "Mark all as read". A notification opens on its own page, which
    marks it as read, links to its budget or payment, and can delete it after confirming.

- [x] **T-080 Clearer recurring payment form**
  - Depends on: T-034
  - Say in words when a payment falls due ("Every month, on day 1. First payment: …"). "Start date"
    becomes "First payment date" and "Interval" asks "Every how many months?", with sensible limits.

- [x] **T-081 Undo a recurring payment**
  - Depends on: T-080
  - "Undo last payment" in the row menu deletes the payment's transaction and makes it due again.
    Deleting that transaction on the Transactions page offers the same.

- [x] **T-082 Introduce the app to new users**
  - Depends on: T-071
  - The log in and sign up pages say in one or two short paragraphs what the app is for.
  - After signing up, a welcome message names the app, thanks the user and explains the first steps
    (add an account, then a subscription). It shows once and can be closed.

- [x] **T-083 Clearer menu highlight**
  - Depends on: T-071
  - The menu item under the mouse and the current page have a clearly visible shade, in light and dark
    mode; the current page's is the stronger one. (The owner saw colour themes and decided against them.)

- [x] **T-091 First-time setup screen**
  - Depends on: T-082
  - After signing up, a short introduction lets the user set up the app: language, default currency, time
    zone and light or dark mode, already filled in with sensible guesses.
  - It shows once, every step can be skipped, and everything can be changed later in Settings. It comes
    together with T-082's welcome message as one flow, not two messages in a row.
  - Built before T-082 (the app's name is not chosen yet). T-082 adds its welcome as the first step of
    this flow (`features/setup/setup-steps.tsx`), so the user sees one introduction, not two messages.
- [x] **T-105 Answer only after the change is saved**
  - The API answered before its transaction was committed. A request sent right afterwards could fail
    (`401` after signing up, `422` for a new account), which also made the end-to-end tests fail at times.

---

## Phase 9 — Bigger features

Promoted from the backlog by the owner. Start after the open tasks of Phases 7 and 8, smallest first.
Where a task says "agree with the owner", ask before writing code.

- [x] **T-084 Tags on transactions**
  - Depends on: T-079
  - Tags of the user's own, next to the category; a transaction can have several. Add and remove them
    in the transaction form, filter the Transactions page by tag, and include them in the CSV export.
  - Renaming or deleting a tag never deletes transactions.
  - Decisions: names are trimmed, 1–30 characters, unique per user ignoring case (Turkish `I`/`İ`/`ı`
    count as `i`, checked in the database too); at most 10 tags per transaction; tags are created in the
    transaction form by typing a name; renaming and deleting happen in a "Manage tags" dialog on the
    Transactions page; tags are shown as small neutral badges.

- [x] **T-085 Savings goals**
  - Depends on: T-079
  - A goal has a name, a target amount, a currency and an optional target date. Show the progress and,
    with a date, how much to save per month.
  - Agree with the owner how money gets into a goal: linked to an account's balance, or added by hand.
  - **Owner's decision:** money gets into a goal by hand. It is not linked to an account and does not
    change any account balance or transaction. The saved amount is the sum of the goal's entries
    (additions and withdrawals) and never goes below zero.

- [x] **T-086 Receipt attachments**
  - Depends on: T-079
  - Attach photos or PDFs to a transaction, view and delete them. Limit the size and file types, and
    check the content, not just the file name. Deleting the transaction deletes its files.
  - Only the owner of the transaction can open a file. Agree with the owner where files are stored.
  - Owner's decision: files are kept in a private folder on the server (`RECEIPTS_DIR`), at most 10 MB
    each, types JPG, PNG, WebP and PDF (at most 5 per transaction).

- [x] **T-087 Exchange rates API**
  - Depends on: T-079
  - Stored daily rates and totals converted to the user's default currency. Original amounts never
    change, and past transactions use the rate of their own day. Rates are `Decimal`, never `float`.
  - Works when the rate source is down or has no rate for a currency. Agree with the owner on the source.

- [x] **T-088 Frontend: view in one currency**
  - Depends on: T-087
  - Switch the dashboard, reports and subscriptions between separate currencies and one total in the
    default currency. Converted amounts are marked as approximate, with the date of the rate.
  - Decisions: one shared choice for the three pages, saved in this browser; the switch is hidden when all
    accounts are in the default currency; the currency filter of reports is hidden (not reset) in the
    converted view; budgets stay out of scope.

- [x] **T-092 Exchange rate bar**
  - Depends on: T-087
  - A slim bar at the top of every page with the newest rates in the default currency, scrolling slowly.
  - Optional: a close button hides it, and a switch in Settings brings it back. It stands still for people
    who prefer reduced motion and pauses under the mouse. Without rates there is no bar.

- [x] **T-089 Shared households API**
  - Depends on: T-079
  - Create a household, invite people, leave it, and split an expense between members. Show who owes
    whom and record when a debt is settled. Shares always add up to the exact amount.
  - Members see only what is shared with the household. This changes the rule that every query is
    filtered by `user_id`, so agree on the design with the owner first and test access thoroughly.
  - Owner's decisions: people are invited with a link. Members see only the expenses split with the
    household, never each other's accounts or other transactions.
  - Design: this is the one deliberate exception
    to "every query is filtered by `user_id`": access is checked through household membership, in one
    place (`access.require_member`). Nobody can remove another member yet; a member can only leave.
    Your own statistics, budgets and balances are unchanged (the payer's transaction counts in full).
    Design and API: `docs/ARCHITECTURE.md`, "Shared households".

- [x] **T-090 Frontend: shared households**
  - Depends on: T-089
  - Manage the household and its members, split an expense in the transaction form, and see and settle
    debts.
  - Decisions (the owner's): people are invited with a link. Members see only the expenses split with the
    household, never each other's accounts or other transactions.

---

## Phase 10 — AI

The owner's wish: AI in the app with Google Gemini, and a search by meaning (RAG). These rules hold for
every task of this phase:

- **AI only suggests.** Nothing is saved, changed or deleted until the user confirms it.
- **Off until the user turns it on** in Settings, after reading what is sent to Google. Without a key,
  without consent or while Gemini is down, the rest of the app works as before.
- **Only the user's own data** (and expenses shared with their household). The model never chooses whose
  data is read: the server takes the user from the session.
- **The server calculates, the model explains.** Amounts come from our own queries through tools, never
  from the model's arithmetic. RAG is only for text.
- A daily limit per user. No investment advice.
- Develop and test with made-up data only. Real data needs a Gemini key with billing: on the free plan
  Google may use what is sent to improve its products and people may read it.

- [x] **T-093 AI foundation**
  - Depends on: T-079
  - The Gemini client behind an interface with a fake for tests, the consent switch in Settings, the daily
    limit, and the errors the features share.
- [x] **T-094 Ask about your money**
  - Depends on: T-093
  - A chat page: "Why did I spend more this month?". The model gets read-only tools over the existing
    statistics; answers name the period and amounts they are based on.
  - Decisions (the owner's): the conversation is kept only in the browser while the page is open; the
    server stores none of it. Read-only tools only; amounts come from the server, never from the model.
- [x] **T-095 Monthly summary**
  - Depends on: T-093
  - A few sentences on what changed in a month, written when the user asks for it. It is stored until it
    is written again; turning AI off deletes it.
- [x] **T-096 Read receipts**
  - Depends on: T-093
  - A photo or PDF fills in shop, date, amount and category in the transaction form. The user checks and
    saves.
  - Decisions: the file travels as the request body, like a receipt upload (no multipart, no new
    dependency). The currency comes from the chosen account: when the receipt's differs, the amount is
    left empty and the form says why. The reading (text and the model's JSON, not the file) is kept per
    picture hash, so reading it again costs no use and T-098 can search the text.
- [x] **T-097 Quick entry**
  - Depends on: T-093
  - A sentence such as "450 market dün" fills in the transaction form. The user checks and saves.
- [x] **T-098 Search by meaning (RAG)**
  - Depends on: T-094, T-096
  - Find transactions, receipts and help by meaning: "Where is the receipt for the headphones?". Turning
    AI off deletes the search index.
- [x] **T-099 Settle up from an account**
  - Depends on: T-089, T-090
  - "Settle up" recorded a payment without touching any account. Now whoever records it picks the account
    the money left or arrived in. The payer gets an expense, the receiver gets money paid back, which is
    not income. The other person adds it to their own account with one button.
  - Decisions: an account in the debt's currency is required. Nobody changes someone else's account, so a
    payment can only be deleted after the other person has removed it from theirs. Older payments stay as
    they are and get the same button.
- [x] **T-100 Household notifications**
  - Depends on: T-079, T-099
  - The bell tells you what others did in your household: a payment recorded with you, an expense split
    with you, and someone joining. A waiting payment says to add it to your account.
  - Decision: deleting the payment or the split removes its notification.
- [x] **T-101 Live updates**
  - Depends on: T-063a, T-100
  - Notifications, household pages, budgets, accounts and transactions refresh by themselves when something
    changes on another device or a household member does something.
  - Decisions: Supabase Realtime, because the project has it already and Vercel closes websockets after a
    time limit. The signal carries no data. Optional: without the key the app asks once a minute as before.
- [x] **T-102 Email address confirmation and settings**
  - Depends on: T-063a
  - A switch in Settings for notifications by email, off for everyone at first. Turning it on sends a link
    to confirm the address, and every email has a link that turns them off without signing in.
  - Decisions: plain SMTP, so the mail service can be chosen later. Hidden until a service is set up.
- [x] **T-103 Daily notification email**
  - Depends on: T-102
  - The daily job sends each person who turned it on one email with their new notifications, in their
    language, and none when there is nothing new. No notification is sent twice. Mail apps' own
    "unsubscribe" button works (`List-Unsubscribe`).
- [x] **T-104 Explanations in the daily email**
  - Depends on: T-098, T-103
  - For people who turn it on in Settings (it needs AI features): a sentence about what is behind news on budgets
    and payments, from a budget's largest expenses and the ones that search by meaning finds for a payment. Amounts and dates come from the database, never from the AI. Without AI,
    or when it fails, the email goes out without them.
- [x] **T-106 Track product prices**
  - Depends on: T-102
  - Paste the link of a product in an online shop to see its price, how it changed since and the lowest one
    seen. Old prices are read again when the page is opened.
  - Decisions: only shops whose robots.txt lets programs read product pages and that state the price as
    structured data. Shops that turn programs away (Hepsiburada, Teknosa, Amazon when checked) are not
    worked around. The price is never read by AI.
- [x] **T-107 Price drop alerts**
  - Depends on: T-103, T-106
  - The daily job reads the prices of all tracked products, spread out per shop. When one is cheaper than at
    the last check, its owner gets one notification, which also goes into the daily email. No alert for a
    price that could not be read.
- [x] **T-108 Product prices in the assistant**
  - Depends on: T-106
  - The assistant answers questions like "how much are my headphones now?" from the stored prices, and says
    when they were read. It never makes up a price.

---

## Backlog (not scheduled — the human promotes these into a phase)


<!-- Agents: add newly discovered work here as "- T-1XX Title — one-line reason (found in T-0YY)". -->
