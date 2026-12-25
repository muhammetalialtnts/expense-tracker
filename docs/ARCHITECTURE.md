# Architecture

Keep this file up to date. If your PR changes the stack, folder layout, data model or API conventions,
update this file in the same PR.

## Stack

| Area              | Choice                                                                    |
|-------------------|---------------------------------------------------------------------------|
| Backend language  | **Python 3.12**, fully type-hinted                                        |
| Backend tooling   | uv (deps + venv), Ruff (lint + format), mypy (`strict = true`)            |
| API framework     | FastAPI + Pydantic v2, pydantic-settings for config                       |
| Database          | PostgreSQL (installed natively, no Docker; CI uses a service container)   |
| ORM / migrations  | SQLAlchemy 2.0 (async, `asyncpg` driver) + Alembic                        |
| Auth              | Session cookie (httpOnly) + `sessions` table, argon2id (`argon2-cffi`)    |
| Background jobs   | APScheduler (in the API process, single-runner via Postgres advisory lock)|
| Backend tests     | pytest + pytest-asyncio + httpx `AsyncClient` against a real test Postgres|
| Frontend          | Vite + React + TypeScript 6.0 (strict), pnpm, ESLint + Prettier           |
| UI                | shadcn/ui + Tailwind CSS, lucide-react icons, Sonner toasts               |
| Charts            | shadcn/ui Charts (built on Recharts) — see note below                     |
| Data fetching     | TanStack Query; TanStack Table for data tables                            |
| API types in web  | `openapi-typescript` types + `openapi-fetch` client (`lib/api-client.ts`) |
| Routing / forms   | React Router; react-hook-form + Zod                                       |
| Frontend tests    | Vitest + Testing Library; Playwright for e2e                              |
| CI                | GitHub Actions (`.github/workflows/ci.yml`): backend, frontend, api-contract |

> **TypeScript note:** pinned to 6.0 because typescript-eslint does not support TypeScript 7 yet
> (it requires `<6.1`). Move to 7 once typescript-eslint does.

> **Chart library note:** shadcn/ui's chart components are built on Recharts and match the shadcn theme
> out of the box, so they are the default. If the owner decides on a different library
> (e.g. TanStack `react-charts`), update this row and T-051 before T-051 starts.

## Folder layout

```
.
├── backend/
│   ├── pyproject.toml            # deps, ruff, mypy, pytest config
│   ├── uv.lock
│   ├── alembic.ini
│   ├── alembic/versions/         # migrations (never edit a merged one)
│   ├── app/
│   │   ├── main.py               # create_app() factory — used by server and tests
│   │   ├── core/                 # config.py (Settings), db.py (engine/session), security.py,
│   │   │                         # errors.py (exception handlers), clock.py, logging_config.py
│   │   ├── models/               # SQLAlchemy ORM models (one file per aggregate)
│   │   ├── jobs/                 # scheduler.py (APScheduler), recurring.py (post_due_payments),
│   │   │                         # exchange_rates.py (daily fetch), receipts.py (orphan file sweep)
│   │   ├── domain/               # pure logic: money.py, exchange.py, schedule.py, dates.py (no I/O)
│   │   └── modules/
│   │       └── <feature>/        # auth, users, accounts, categories, transactions,
│   │           ├── router.py     #   recurring, subscriptions, budgets, goals, stats, exchange_rates
│   │           ├── schemas.py    # Pydantic request/response models
│   │           ├── service.py    # business logic
│   │           └── repository.py # DB queries
│   ├── scripts/seed.py
│   └── tests/
│       ├── conftest.py           # test DB, client, user factories, frozen clock
│       ├── unit/
│       └── integration/<feature>/
├── frontend/
│   ├── package.json
│   ├── components.json           # shadcn config
│   └── src/
│       ├── components/
│       │   ├── ui/               # shadcn generated components (do not hand-edit)
│       │   ├── charts/           # reusable chart components
│       │   ├── form/             # react-hook-form building blocks: TextField, FormError
│       │   ├── layout/           # app shell, sidebar, header, user menu
│       │   └── theme/            # ThemeProvider, useTheme, ThemeToggle
│       ├── config/               # navigation.ts (sidebar items; titles from the dictionaries)
│       ├── features/<feature>/   # api.ts (query hooks), components/, pages/, hooks/
│       ├── hooks/                # shadcn generated hooks (use-mobile.ts)
│       ├── lib/                  # api-client.ts, api-types.ts (generated), env.ts, query-client.ts,
│       │                         # money.ts, theme.ts, utils.ts
│       ├── i18n/                 # language choice, typed dictionaries (messages.ts), helpers
│       ├── pages/                # app-level pages: not-found
│       ├── test/                 # setup.ts, render.tsx (renderApp), api-mock.ts (mockApi, testUser)
│       ├── app-providers.tsx     # theme, QueryClient, tooltips, language, toasts
│       ├── routes.tsx            # route table: one page per sidebar item
│       └── main.tsx
├── docs/
├── .github/
└── AGENTS.md  CLAUDE.md  GEMINI.md  TASKS.md  README.md
```

## Data model (initial)

All tables have `id uuid primary key default gen_random_uuid()`, `created_at timestamptz`,
`updated_at timestamptz`. All user-owned tables have `user_id uuid not null references users on delete cascade`
and an index on `user_id`. Money = `amount_minor bigint` + `currency char(3)`.

| Table                | Key columns                                                                                   |
|----------------------|-----------------------------------------------------------------------------------------------|
| `users`              | email (unique, lower-cased), password_hash, name, default_currency, timezone, setup_completed_at (nullable; null ⇒ first-time setup still to do), ai_enabled_at (nullable; null ⇒ AI features off) |
| `search_documents`   | transaction_id (primary key, cascade), user_id (cascade), content_hash, model, embedding (packed 32-bit floats) |
| `monthly_summaries`  | user_id (cascade), month (first day; checked), language (`en`/`tr`), text; unique (user_id, month, language) |
| `ai_usage`           | primary key (user_id, day); requests (>0): how often the user used an AI feature that day |
| `sessions`           | user_id, token_hash, expires_at                                                                |
| `accounts`           | user_id, name, type, currency, opening_balance_minor, is_archived                              |
| `categories`         | user_id, name, kind (`expense`/`income`), color, icon, parent_id (nullable)                    |
| `transactions`       | user_id, account_id, category_id, type (`expense`/`income`/`transfer_out`/`transfer_in`/`repayment`), amount_minor (>0), currency, occurred_on (date), payee, note, transfer_group_id, recurring_payment_id (FK, `ON DELETE SET NULL`), occurrence_date |
| `receipts`           | user_id (FK `ON DELETE CASCADE`), transaction_id (FK `ON DELETE CASCADE`), file_name (cleaned, ≤100 chars, display only), content_type (detected), size_bytes (>0), content_sha256 (null for files from before T-098 until they are read). The bytes are a file named after the row's id |
| `rate_limit_windows` | key_hash (PK, SHA-256 of who tried what), attempts, started_at. Ended windows are deleted when a new one opens |
| `receipt_readings`   | user_id (FK `ON DELETE CASCADE`), content_sha256 (of the picture's bytes; unique with user_id), text (the receipt's plain text, ≤4000 chars), suggestion (JSONB, the model's answer without the text). Never the file itself |
| `recurring_payments` | user_id, account_id, category_id, type (`expense`/`income`), name, amount_minor, currency, payee, frequency, interval (1–366), start_date, end_date, next_due_date (null ⇔ `ended`), auto_post, status (`active`/`paused`/`ended`), is_subscription, catalogue_service_id, catalogue_plan_id |
| `budgets`            | user_id, category_id (FK `ON DELETE CASCADE`), month (date, first day; checked), amount_minor (>0), currency, rollover; unique (user_id, category_id, month) |
| `repeating_budgets`  | user_id, category_id (FK `ON DELETE CASCADE`), amount_minor (>0), currency, rollover, start_month, created_through (first days; checked); unique (user_id, category_id) |
| `savings_goals`      | user_id, name, target_amount_minor (>0), currency, target_date (nullable) |
| `tracked_products`   | user_id, shop, url (unique per user), name, currency, price_minor, added_price_minor, lowest_price_minor, is_in_stock, checked_at, is_readable |
| `savings_goal_entries` | goal_id (FK `ON DELETE CASCADE`), amount_minor (non-zero: positive = added, negative = taken out), entry_date, note (nullable) |
| `notifications`      | user_id, event_key, kind, budget_id and recurring_payment_id (FKs, `ON DELETE SET NULL`), household_id, household_settlement_id and shared_expense_id (FKs, `ON DELETE CASCADE`), subject, actor_name, amount_minor (>0, null only for someone joining), limit_minor (>0; a budget's limit, a price change's new price or a shared expense's total), currency, event_date, read_at, deleted_at; unique (user_id, event_key) |
| `tags`               | user_id (FK `ON DELETE CASCADE`), name (1–30 chars), name_key (the name folded by `domain/tags.py`); unique (user_id, name_key) |
| `transaction_tags`   | transaction_id and tag_id (FKs, both `ON DELETE CASCADE`), primary key on both. A transfer's tags hang on its `transfer_out` row |
| `households`         | name                                                                                          |
| `household_members`  | household_id (cascade), user_id (nullable, `ON DELETE SET NULL`), display_name, joined_at, left_at (null = active); unique (household_id, user_id) |
| `household_invites`  | household_id, invited_by_member_id, token_hash (unique, SHA-256), created_at, expires_at, accepted_at, revoked_at |
| `shared_expenses`    | household_id, transaction_id (nullable unique, `ON DELETE SET NULL`), payer_member_id, split_mode (`equal`/`exact`), description, amount_minor (>0), currency, occurred_on |
| `shared_expense_shares` | shared_expense_id, member_id, amount_minor (>=0); unique (shared_expense_id, member_id)    |
| `household_settlements` | household_id, from_member_id, to_member_id (different), recorded_by_member_id, amount_minor (>0), currency, occurred_on, from_transaction_id, to_transaction_id (unique FKs, `ON DELETE SET NULL`) |
| `exchange_rates`     | currency, rate_date, lira_per_unit (`NUMERIC(20, 10)`, >0); unique (currency, rate_date). Shared: no user_id |

Important constraints:

- `transactions`: unique `(recurring_payment_id, occurrence_date)` — makes the recurring job idempotent.
- `check (amount_minor > 0)`; the sign comes from `type`.
- `repayment`: money a household member paid back. It raises the balance, has no category and is not income, so
  statistics and budgets leave it out. Only made from a settlement, never with `POST /transactions`.
- Transfers: a `transfer_out` row on the source account and a `transfer_in` row on the destination,
  sharing `transfer_group_id`, written in one DB transaction.
- Only a hash of the session token is stored; the raw token lives only in the cookie.

## Database access

- `app/core/db.py`: one async engine per app (created in `create_app`, disposed on shutdown) and the
  `DbSession` dependency. Each request runs in a single transaction: commit when the endpoint returns,
  rollback if it raises. Services use `flush()`, never `commit()`. The commit happens **before the answer
  is sent** (`scope="function"`), so a client can rely on what it was told.
- `app/core/clock.py`: `ClockDep` gives services the current time; tests swap in a `FrozenClock`.
- Migrations: `uv run alembic revision --autogenerate -m "<what>"` then `uv run alembic upgrade head`.
  Files are named `YYYY_MM_DD_HHMM-<rev>_<slug>.py` and formatted by ruff automatically. The first
  revision is an empty `baseline`; there must always be exactly one head (a test enforces this).
- Tests (`tests/conftest.py`): the test database is migrated once per run; each test runs inside an outer
  transaction that is rolled back, and the app's request transactions become savepoints inside it.
  Fixtures: `db_session`, `app`, `client`, `clock`.

## Authentication

- Endpoints: `POST /auth/register` (201, signs in), `POST /auth/login`, `POST /auth/logout` (204,
  idempotent), `GET /auth/me`.
- Passwords: argon2id via `app/core/security.py` (`argon2-cffi` defaults); hashes are upgraded on login
  when parameters change. Unknown emails still spend a hash check, and both failure cases return the
  same `401 INVALID_CREDENTIALS`.
- Sessions: a random 32-byte token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production);
  the DB stores only its SHA-256. Lifetime `SESSION_TTL_DAYS`; using a session in the second half of
  its life renews it (sliding expiry) and re-sends the cookie.
- Protected routes take `user: CurrentUser` (`app/modules/auth/dependencies.py`) → `401 NOT_AUTHENTICATED`.
- Login, register, `POST /me/password` and `DELETE /me` share a per-IP limit
  (`AUTH_RATE_LIMIT_*`) → `429 RATE_LIMITED` with `Retry-After`. It is counted in
  `rate_limit_windows` in its own transaction, so it holds across processes and after a rollback.

## Profile and account settings (`/me`)

- `PATCH /me` → `UserRead`. Only the fields sent change (`name`, `default_currency`, `timezone`);
  `null` and unknown fields (e.g. `email`) are rejected. Currencies go through `normalize_currency`,
  timezones through `parse_timezone` (exact IANA names) → `422 VALIDATION_ERROR` when invalid.
- `UserRead` carries `needs_setup` (true while `users.setup_completed_at` is null). `POST /me/setup-complete`
  → `UserRead` marks the first-time setup as finished or skipped; it stamps the time from the injected
  `Clock` once and calling it again changes nothing. The migration marks every existing user as done, so
  only accounts created afterwards see the setup.
- `POST /me/password` `{current_password, new_password}` → `204`. Keeps the current session and deletes
  all of the user's other sessions.
- `DELETE /me` `{password}` (JSON body) → `204` and clears the cookie. Deletes the `users` row; every
  table holding user data must reference `users.id` with `ON DELETE CASCADE` so it goes too. The one
  exception is `household_members` (`SET NULL`, see Shared households): the person's name and the
  household's balances stay.
- A wrong confirming password is `400 INVALID_PASSWORD` (not `401`, which clients treat as signed out).
- OpenAPI error responses for routes are shared from `app/core/openapi.py`.

### Authentication in the frontend (`src/features/auth/`)

- The cookie is `httpOnly`, so the `me` query (`GET /auth/me`, key `meQueryKey`) is the only source of
  truth: it resolves to the user, or to `null` on `401`. `useAuth()` exposes
  `{ status: 'loading' | 'authenticated' | 'unauthenticated' | 'error', user, refetch }`.
- `apiClient` sends `credentials: 'include'`, so every call carries the session cookie.
- Routes (`routes.tsx`): `/login` and `/register` sit under `GuestOnly`; everything else under
  `RequireAuth` (both in `components/route-guards.tsx`). `RequireAuth` shows a loading state while `me`
  resolves and redirects to `/login` with `state.from` (the full path); `GuestOnly` sends signed-in users
  to `getReturnPath(state)`, which only accepts same-app paths.
- Login/register mutations write the returned user into the `me` cache; `GuestOnly` then navigates.
  `useLogout()` posts `/auth/logout`, sets `me` to `null`, removes every other cached query (no data
  leaks to the next user) and navigates to `/login`.
- Forms use react-hook-form + Zod with `components/form/TextField`. `applyServerErrors()` maps backend
  codes onto the form: `EMAIL_ALREADY_REGISTERED` and `VALIDATION_ERROR` details go on fields,
  everything else (`INVALID_CREDENTIALS`, `RATE_LIMITED`, network) becomes a form-level `FormError`.
- The user menu (`components/layout/user-menu.tsx`, in the header) shows name/email, Settings and Log out.

### The online test version (Vercel + Supabase)

- `vercel.json` deploys `frontend/` and `backend/` as two services of one Vercel project. `/api/*` goes to
  the API, everything else to the frontend. One address for both keeps the session cookie first-party;
  on two domains Safari would block it.
- The API runs as short-lived functions: nothing in memory or on disk survives, and there is no timer
  (`SCHEDULER_ENABLED=false`). Instead Vercel calls `GET /api/v1/scheduled-jobs/run` once a day (around
  03:00 UTC) with `CRON_SECRET`, which runs the same jobs. So a payment due today is added that morning,
  not within minutes as on your own computer.
- Receipts go to a private Supabase Storage bucket when `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are set
  (`SupabaseReceiptStore`), otherwise to the local folder (`LocalReceiptStore`). Only the API has the key.
  Vercel refuses requests over 4.5 MB, so the limit there is 4 MB (`RECEIPT_MAX_MB` for the API,
  `VITE_RECEIPT_MAX_MB` in `vercel.json` for the frontend).
- `DATABASE_TRANSACTION_POOLER=true` goes with Supabase's pooler on port 6543. Run migrations from your own
  computer through the session pooler (port 5432).
- `CLIENT_IP_HEADER=X-Real-IP` gives the sign-in limit the visitor's address. Vercel overwrites that
  header, so visitors can't fake it. Never set it where no proxy does that.
- Supabase offers the tables of `public` through its own API. Every table therefore has row level security
  on, without policies. **A migration that adds a table must enable it too**; a test checks this.

### End-to-end tests (`frontend/e2e/`)

- Playwright starts its own API (port 8100, recurring job every 10 seconds, AI and exchange rates off) and a
  built frontend (port 5180) and drives them in Chromium. `pnpm test:e2e` needs `E2E_DATABASE_URL`: a
  throwaway database, never the one in `backend/.env`.
- Every test signs up its own person (`account.ts`), so tests don't depend on each other. Steps a test is
  not about go through the API (`callApi`).
- `accessibility.spec.ts` runs axe on every page in light and dark mode. Add new pages to its list.
- Totals and charts share one cache key (`lib/stats-query-key.ts`): a mutation that changes transactions,
  accounts or categories must invalidate it, or the dashboard shows old numbers.

### Accessibility in the frontend

- `AppLayout` starts with a "Skip to the page" link and names the browser tab after the menu item
  (`useDocumentTitle`); `AuthCard` does the same for the pages outside the layout.
- Grey, green and red texts use shades with a contrast of at least 4.5:1 in both themes. Check a new
  colour before using it for text.
- Charts are hidden from screen readers (each has a table with the same numbers), so nothing inside
  them may take the keyboard focus.

### First-time setup in the frontend (`src/features/setup/`)

- A user with `needs_setup` is sent from every app page to `/setup` (`RequireSetupDone` in
  `route-guards.tsx`, below `RequireAuth`); `/setup` itself sits outside the app layout, in the style of
  the sign-in pages, and sends a finished user to the dashboard. Both read the `me` cache, so there is
  no flash of the dashboard.
- A welcome first (what to do, not counted as a step), then four short steps (`setup-steps.tsx`: language, default currency, time zone, appearance), each with
  "Step n of N", Back, Skip and Next, plus "Skip setup" to leave at once. The step's heading
  gets focus whenever the step changes. To add a step (T-082's welcome goes first) add an entry there,
  its view in `components/step-views.tsx` and its texts under `setup.steps`.
- The current step is the `?step=` query parameter: changing the language remounts the whole app, so
  component state would be lost and the URL is what survives. The choices so far travel along in the
  history entry's state, so a language change never puts a guess over a saved choice.
- Next saves the shown value with `PATCH /me` (even an unchanged guess); Skip saves nothing. Language
  and appearance apply at once, like in Settings. The last step, or "Skip setup", calls
  `POST /me/setup-complete`; a failed save or finish shows an error and stays put.
- Starting values come from `guessSetupDefaults()` (pure, `setup-defaults.ts`): the browser's time zone
  if the picker knows it, and a currency from the zone, else the browser's country, else the account's.
- `components/form/combobox.tsx` is the form-library-free searchable select; `ComboboxField` wraps it.

### Settings in the frontend (`src/features/settings/`)

- A **Language** card at the top switches between English and Turkish at once (see
  "Languages in the frontend").
- `/settings` has three forms: profile (`PATCH /me`, sends only changed fields and writes the returned
  user into the `me` cache), change password, and a delete-account `AlertDialog` that asks for the
  password, then calls `forgetSignedInUser()` (shared with logout) and goes to `/login`.
- `applyServerErrors(setError, error, fields, codeFields)` can put an error code on a field, e.g.
  `INVALID_PASSWORD` → `current_password`.
- Supported currencies are mirrored in `lib/currencies.ts` (keep in sync with `CURRENCY_EXPONENTS`);
  time zones come from `Intl.supportedValuesOf('timeZone')` via `lib/timezones.ts`.
- Long option lists use `components/form/ComboboxField` (shadcn Popover + Command, searchable).
- Each sidebar item (`config/navigation.ts`) maps to its page through the `pages` record in `routes.tsx`.
  Items are listed in `navGroups`, in sidebar order; a group may have a heading (`shell.navGroups`).
  The item under the mouse is shaded with `--sidebar-accent`, the current page with the stronger
  `--sidebar-active` (`index.css`).

### Theme and responsive layout (`src/components/theme/`, `src/components/layout/`)

- Light / dark / system theme. `lib/theme.ts` reads and saves the choice in localStorage
  (`expense-tracker-theme`, invalid or blocked storage → `system`), resolves "system" through
  `prefers-color-scheme` and applies it as the `dark` class plus `color-scheme` on `<html>`.
- `ThemeProvider` (in `AppProviders`) follows OS changes while on "system" (`useSyncExternalStore`
  on `matchMedia`) and picks up changes from other tabs (`storage` event). `useTheme()` exposes
  `{ preference, resolvedTheme, setPreference }`; toasts get `resolvedTheme`.
- An inline script in `index.html` applies the saved theme before the bundle loads (no flash of
  the wrong theme). It mirrors `lib/theme.ts`; a test checks they use the same key and query.
- `ThemeToggle` sits in the header next to the user menu. Colours must come from the theme CSS
  variables (`bg-background`, `text-muted-foreground`, `--chart-*`…), or carry a `dark:` variant.
- Below 768px the shadcn sidebar renders as a `Sheet`, opened by the header's `NavigationTrigger`
  ("Toggle navigation"). Picking a page closes it, and focus goes back to the trigger (the sheet
  has no Radix trigger of its own, so `NavigationTrigger` restores focus itself).

### Rate bar in the frontend (`src/features/exchange-rates/`)

- `RateBar` above the header scrolls the newest rates slowly (CSS `animate-marquee`, two copies of the
  list, the second hidden from screen readers). It pauses under the mouse, and with "reduce motion" it
  stands still and can be scrolled by hand. While loading, on errors and without rates there is no bar.
- Its close button and the switch in Settings share `rate-bar-preference.ts` (`localStorage`
  `expense-tracker-rate-bar`, shown by default, per browser). While hidden, no rates are requested.

### One-currency view in the frontend (`src/features/exchange-rates/`)

- `currency-view.ts`: one choice for the dashboard, reports and subscriptions, `separate` (default) or
  `converted` (`localStorage` `expense-tracker-currency-view`, per browser; both preferences use
  `lib/stored-preference.ts`). The switch (`CurrencyViewSwitch`) is hidden, and the view is `separate`,
  when every account (archived too) is in the default currency; this reads the cached accounts list, no
  extra endpoint. While that list is loading the stored choice already applies; if it fails the switch
  stays.
- Converted view: stats requests send `convert=true` with the default currency, subscriptions
  `convert=true`. The mode is in every query key (stats: in the params; subscriptions: with the default
  currency), so caches never mix and changing the default currency fetches again. The reports' currency
  select is hidden but its URL value is kept for the way back.
- Converted amounts are written with `MoneyAmount` / `formatApproximateMoney`: a leading "≈" (hidden from
  screen readers, who hear "approximately"), also in chart tooltips and axes. `ConversionStatus` says once
  per page how new the newest rate is and which currencies are left out (`missing_currencies`; on the
  reports page merged from its three cards with `mergeConversions`). With no
  rate (`rate_date` null) or nothing convertible (`cannotShowTotal`) it explains this and offers the way
  back instead of cards with zeros. Budgets and lists of single transactions are never converted.

### Languages in the frontend (`src/i18n/`)

- English and Turkish. The choice is per browser (`localStorage`, like the theme) and is not sent to
  the API; until someone picks, the browser's language decides (`detectLanguage`), else English.
- Texts live in typed dictionaries: each area has a `messages.ts` (`features/<f>/messages.ts`,
  `components/charts/messages.ts`, `i18n/common-messages.ts`, `i18n/shell-messages.ts`) exporting
  `{ en, tr }`, combined in `i18n/messages.ts`. `tr` is typed `Translation<typeof en>`, so a missing
  or extra Turkish key is a type error. Messages that take values are functions
  (`deletedToast: (name: string) => …`), so each language orders its own words.
- Components read texts with `useMessages()`. Code outside React (form schemas, error mapping,
  `formatMoney`/date/percent helpers) reads the active language at call time through
  `i18n/current.ts` (`currentMessages()`, `currentLocale()`, and `localized()` for Zod `error`
  options). `LanguageProvider` keys its children by language, so a switch re-renders everything
  without a reload; it also sets `<html lang>`.
- Dates, numbers and money use the language's locale (`en-US`, `tr-TR`); date pickers get
  react-day-picker's locale from `useCalendarLocale()`. Currency names come from
  `Intl.DisplayNames` in the active language.
- Not translated: data people typed (account and category names, payees, including the default
  categories, which sign-up creates in the interface language) and error messages written by the API
  itself (e.g. `INVALID_TRANSACTION` details), which stay in English.
- Tests run in English: `test/setup.ts` resets the language after every test.

### Accounts in the frontend (`src/features/accounts/`)

- `/accounts` shows a card per account with `formatMoney(current_balance_minor, currency)`, a
  "Show archived" switch (`include_archived`), and a menu per card to edit or archive/unarchive
  (`PATCH is_archived`, with an Undo toast). Loading, empty and error (retry) states are built in.
- One `AccountFormDialog` creates and edits; the currency can only be chosen on create.
- Amounts typed by people go through `parseAmountInput(text, currency)` in `lib/money.ts`: string
  digits → integer minor units, `.` or `,` as the decimal mark, extra decimals rejected (like the
  backend's `parse_amount`). Never parse money with `parseFloat`/`Number(text)`.
- Short option lists use `components/form/SelectField` (shadcn Select); `getCurrencyOptions()` lives
  in `lib/currencies.ts` for every currency picker.

### Categories in the frontend (`src/features/categories/`)

- `/categories` lists expense and income categories in two cards, subcategories indented under their
  parent (`groupCategories`). `useCategories()` fetches every page, so other features can reuse it
  for category pickers.
- One `CategoryFormDialog` creates and edits; the kind is fixed after creation (as in the API). The
  parent select offers top-level categories of the same kind and is hidden for a category that has
  subcategories (only one level of nesting).
- Colours and icons are picked from presets in `category-appearance.ts`; icons are stored by lucide
  name (`heart-pulse`) and drawn with `CategoryIcon` (unknown names fall back to a tag icon).
  Grid pickers use `components/form/ChoiceGridField` (a radio group, arrow-key navigable).
- Delete first tries without a replacement; on `409 CATEGORY_HAS_TRANSACTIONS` the dialog asks which
  same-kind category gets its transactions (`?replacement_id=`). Categories with subcategories can't
  be deleted, and the dialog explains why.


### Transactions in the frontend (`src/features/transactions/`)

- `/transactions` is a TanStack Table v9 (`useTable`) over one server page. Sorting (date, amount),
  paging and filtering happen in the API; the table only lays out the columns.
- **Filters live in the URL** (`?from=&to=&account=&category=&tag=&type=&q=&sort=&page=`), parsed and
  validated by `transaction-filters.ts`; invalid values are dropped. Any filter or sort change resets to
  page 1; search is debounced and replaces the history entry instead of pushing one.
- One `TransactionFormDialog` adds (Expense / Income / Transfer tabs) and edits (type fixed). The
  amount is parsed with the chosen account's currency; transfer targets are limited to other accounts
  in the same currency. A new transaction defaults to today in the **user's** time zone
  (`todayInTimeZone`).
- Creating, editing or deleting a transaction also refreshes the accounts query (balances change).
- The edit dialog holds the self-contained `ReceiptsSection` (`src/features/receipts/`); a new
  transaction shows a hint that receipts can be added after saving. The table shows a paperclip with
  the count (`receipt_count`) under the payee.
- Calendar dates use `lib/dates.ts`: ISO strings (`"2026-03-31"`) are never parsed with
  `new Date(iso)` (UTC midnight shifts the day); pickers convert via local dates. Form date pickers use
  `components/form/DateField`.

### Budgets in the frontend (`src/features/budgets/`)

- **Repeat every month** is a switch in the form and a checkbox in the card's menu (both `PATCH repeats`);
  repeating cards say so. A future month explains that repeating budgets are added when it begins.
- `/budgets` shows one month's budgets as cards. **The month lives in the URL** (`?month=YYYY-MM`);
  the current month is left out, so `/budgets` always means "now", and an invalid value falls back
  to it. "This month" is today in the **user's** time zone (`todayInTimeZone`). Month arithmetic and
  names are the pure helpers in `budget-month.ts` (string/integer maths, never a local `Date`).
- Each card has a shadcn `Progress` bar coloured by `getBudgetStatus` (`budget-status.ts`): normal
  below 80 %, warning from 80 %, danger once `remaining_minor < 0` (`percent_used` is rounded down,
  so it can't tell 100 % from 100.4 %). The bar is capped at full and the text shows spent / budget
  (amount + carry-over) / remaining or "over budget". Colours are theme variables
  (`--budget-normal`, `--budget-warning`, `--budget-danger` in `index.css`, with `.dark` values). The
  bar has an accessible name and `aria-valuetext` (shadcn's wrapper doesn't pass `value` to Radix).
- A summary above the cards totals budgeted / spent / left **per currency** (`summarizeBudgets`).
- `BudgetFormDialog` adds (category, amount, currency defaulting to the user's, rollover) and edits
  (amount and rollover only). The category picker lists expense categories with subcategories
  indented under their parent and leaves out those already budgeted that month;
  `BUDGET_ALREADY_EXISTS` and `INVALID_BUDGET` still land on the category field.
- `useBudgets(month)` loads every page of the month. Budget mutations invalidate every cached month
  (rollover links months); transaction changes and category deletes invalidate budgets too.

### Savings goals in the frontend (`src/features/goals/`)

- `/goals` ("Savings goals" / "Birikim hedefleri"), a sidebar item right after Budgets. Cards show the
  name, a `Progress` bar, saved of target, the whole percent (the API rounds down, so 100 means
  reached), the target date and the monthly amount, or "Goal reached" / "The target date has passed".
  The page says that goals do not move money in the accounts.
- `GoalFormDialog` adds and edits (the currency is only chosen on create); a "Remove date" button
  clears the optional date. `GoalMoneyDialog` adds or takes out money (the user types a positive
  amount; `goal-money.ts` applies the sign). `GoalEntriesDialog` lists the entries and deletes one;
  `GOAL_BALANCE_TOO_LOW` is explained in plain words. Deleting a goal asks first.
- `useGoals()` loads every page; every goal and entry mutation invalidates the `['goals']` key.

### Recurring payments in the frontend (`src/features/recurring/`)

- `/recurring` lists every recurring payment (all pages; soonest due first, ended last) with its
  signed amount, account and category, next due date, a frequency label from `formatFrequency`
  (`"Every month"`, `"Every 2 weeks"`), a status badge and an "Auto-post" badge. The row menu only
  offers what fits the status: "Mark as paid" and "Pause" for active, "Resume" for paused.
- One `RecurringFormDialog` creates (Expense / Income tabs) and edits (type fixed); categories are
  filtered to the type's kind and the amount is parsed with the account's currency. The interval is
  typed as text and parsed by `parseInterval`, with a highest value per frequency (`MAX_INTERVALS`;
  the API allows 366 for all); a payment that already has a longer interval keeps it. The text under
  the first payment date (`describeSchedule`) says which day the payment falls on. The optional end
  date sits behind an "Ends on a date" switch (`components/form/SwitchField`), and edits send only changed fields
  (`end_date: null` when switched off).
- "Mark as paid" opens `PayRecurringDialog`, prefilled with the payment's amount and today in the
  user's time zone, and always sends both.
- "Undo last payment" (shown when there is a `last_payment`) opens `UndoRecurringDialog`. Deleting the
  same transaction on the Transactions page offers it too, as a switch that is on by default; for an
  earlier payment the dialog says it stays paid.
- The "Next 30 days" card (`GET /recurring/upcoming`) has its own loading and error states, highlights
  overdue occurrences and shows per-currency totals. Only a payment's first listed occurrence offers
  "Mark as paid", since paying always records the earliest unpaid due date.
- Every mutation invalidates the `['recurring']` prefix (list and upcoming). Pay, undo and
  delete also refresh transactions, accounts and budgets. Pause, resume, pay and undo refresh after failures too: their `409`s
  (`RECURRING_PAYMENT_NOT_ACTIVE` / `_NOT_PAUSED`, `OCCURRENCE_ALREADY_POSTED`,
  `NOT_LAST_RECURRING_PAYMENT`) mean the page was
  out of date. `recurringErrorMessage` turns those codes into sentences, and
  `INVALID_RECURRING_PAYMENT` shows the API's own message.

### Charts in the frontend (`src/components/charts/`)

- shadcn/ui charts (`components/ui/chart.tsx`, Recharts 3). Three presentational charts take plain
  props, never query hooks, so the dashboard and reports can feed them:
  `CategorySpendingChart` (donut, category colours, total in the middle, legend with shares),
  `IncomeExpenseChart` (grouped bars per period) and `BalanceTrendChart` (area). Their data shapes
  (`CategorySpending`, `IncomeExpensePeriod`, `BalancePoint`) live in `chart-format.ts`.
- Amounts are integer minor units plus one `currency` per chart. Recharts plots the minor units
  directly; every label people read goes through `formatMoney` (tooltips via `MoneyTooltip`, axes
  via `formatAxisMoney` with compact notation). Callers pass ready-made `label`s for periods/dates.
- Series colours are theme variables (`--chart-income`, `--chart-expense`, `--chart-balance` in
  `index.css`, with `.dark` values), so the charts follow dark mode. Sizes are responsive (the
  donut's legend moves beside it using a container query).
- `ChartFigure` wraps each chart: a `<figure aria-label>`, an empty state when there is nothing to
  draw, and a screen-reader-only table with the exact values. The SVG is `aria-hidden` and Recharts'
  keyboard layer is off, since the table is the text alternative.

### Dashboard in the frontend (`src/features/dashboard/`)

- `/` (index route): KPI cards, then two columns of independent cards: spending by category above
  upcoming payments, and budgets above recent transactions (phones show them in that order). Each card owns its query and its loading
  (skeleton), empty and error (retry) states via `QueryContent` / `CardError` in
  `components/dashboard-card.tsx`, so one failing request never blanks the page.
- **Period in the URL** (`?period=this-month|last-month|last-3-months|year-to-date`, default
  omitted). `dashboard-period.ts` turns it into an inclusive date range from "today" in the
  **user's** time zone (`todayInTimeZone`); it is pure string/integer maths, no `new Date(iso)`.
  Month periods are whole calendar months (like the API's default), year to date ends today.
- What follows the period: the KPI cards (`/stats/summary`) and spending by category
  (`/stats/by-category`). Always fixed: budgets (current month), upcoming payments
  (`/recurring/upcoming?days=7`) and the 5 newest transactions. Stats use the user's
  `default_currency`; other currencies are not shown (no FX).
- KPI changes (`dashboard-display.ts`): `null` percent → "—"; colour by meaning, not sign — more
  income or net is good, more expense is bad — plus an arrow, so colour is never the only cue.
- Budget bars: warning at `percent_used ≥ 80`, danger when `remaining_minor < 0` (the percent is
  rounded down). Bars use shadcn `Progress`, coloured from outside via the indicator's `data-slot`.
- The upcoming-payments and budgets hooks live in `dashboard/api.ts` for now (query keys start with
  `recurring` / `budgets`, so those features' mutations can invalidate them by prefix); recent
  transactions sit under the `transactions` key. Chart data is mapped in `chart-data.ts`, with
  labels from `formatIsoMonth` / `formatIsoDayMonth` in `lib/dates.ts`.

### Reports in the frontend (`src/features/reports/`)

- `/reports`: totals per top-level category (`/stats/by-category`) as the shared donut plus a table
  with amounts, shares and a total, and a **Download CSV** link.
- Two trend charts (`components/trend-cards.tsx`) in the report's currency: income vs expense, always
  the last 6 whole months (`/stats/timeseries?interval=month`), and the balance trend for the report's
  range (`/stats/balance-history`), clipped at today since later days only repeat today's balance. An
  all-zero balance history shows the chart's empty state. Their hooks and data mapping are the
  dashboard's (`dashboard/api.ts`, `chart-data.ts`).
- **Filters in the URL** (`report-filters.ts`): `?from&to` (inclusive; both or neither), `kind`
  (`expense` default, `income`) and `currency` (default: the user's `default_currency`; the picker
  offers every currency an account is in). Missing or invalid values fall back to the defaults, and
  defaults are left out of the URL, so plain `/reports` always means this month. Clearing the date
  range goes back to this month.
- The CSV link is a plain `<a href download>` to `GET /transactions/export.csv` with the report's
  date range (every account, type and currency), so the browser downloads it with the session cookie.

## Accounts

- `GET/POST /accounts`, `GET/PATCH/DELETE /accounts/{id}`. The list hides archived accounts unless
  `?include_archived=true`; active accounts come first, then by name.
- Names are unique per user (`409 ACCOUNT_NAME_TAKEN`). Another user's account is `404 ACCOUNT_NOT_FOUND`.
- The currency is fixed after creation (not in `AccountUpdate`), because transactions are in that currency.
- `current_balance_minor` = opening balance + `signed_amount_sum` (transactions repository), one SQL
  expression selected with the rows (`_current_balance` in `accounts/repository.py`).
- An account with transactions can't be deleted (`409 ACCOUNT_HAS_TRANSACTIONS`); archive it instead.
  One used by a recurring payment can't either (`409 ACCOUNT_HAS_RECURRING_PAYMENTS`).
- Enum-like columns use `sa.Enum(..., native_enum=False, create_constraint=True)`: text plus a CHECK
  constraint, so adding a value is an ordinary migration.

## Categories

- `GET/POST /categories` (`?kind=expense|income`), `GET/PATCH/DELETE /categories/{id}`.
  The list is flat: expense categories first, then income, by name; group by `parent_id`.
- Registration creates the defaults in `app/modules/categories/defaults.py` for the new user, named in
  the `language` sent with `POST /auth/register` (`en` or `tr`, default `en`). Only new users get them;
  existing users' categories are never changed. Each default has an English and a Turkish name
  (`LocalizedName`, `Language` in `app/domain/localization.py`).
- The defaults include the subscription categories, built from `CATEGORY_TEMPLATES` in the
  subscription catalogue (`Streaming`, `Music`, ..., and `Subscriptions`, the catalogue's "other"
  template), next to the general ones such as `Entertainment`. A subscription finds its category by
  name in either language, so it reuses the one made at sign-up.
- One level of nesting: a parent must be the user's own **top-level** category of the **same kind**
  (`422 INVALID_PARENT_CATEGORY`). `PATCH {"parent_id": null}` moves a category to the top level.
- Names are unique per user, kind and parent (`409 CATEGORY_NAME_TAKEN`), so "Other" can exist for both
  kinds and under several parents. The kind is fixed after creation.
- A parent with subcategories can't be deleted (`409 CATEGORY_HAS_SUBCATEGORIES`). The `parent_id` FK
  uses the default `NO ACTION` (checked at end of statement), not `RESTRICT`, so deleting a user still
  cascades through nested categories.
- A category with transactions or recurring payments is deleted with `?replacement_id=` (same user and
  kind); both move there first. Without one: `409 CATEGORY_HAS_TRANSACTIONS`; a bad one: `422 INVALID_REPLACEMENT_CATEGORY`.
- `color` is `#rrggbb` (stored lower-case); `icon` is a kebab-case lucide icon name (e.g. `shopping-bag`).

## Transactions

- `GET/POST /transactions`, `GET/PATCH/DELETE /transactions/{id}`. API types: `expense`, `income`,
  `transfer`. Expenses and income need a `category_id` of the matching kind; transfers need
  `to_account_id` (a different account in the same currency) and have no category.
- The currency always comes from the account (never converted). The type is fixed after creation.
- A transfer is stored as two rows (see data model) but is **one** API resource: the `transfer_out` row's
  id, with `to_account_id` from its partner. Create, update and delete always touch both rows.
- `GET /transactions` filters (all optional, combined with AND): `date_from`/`date_to` (inclusive),
  `account_id` (either side of a transfer), `category_id` (includes subcategories), `type`, `q`
  (case-insensitive substring of payee or note; `%`/`_` are literal), `sort` (`-occurred_on` default,
  `occurred_on`, `±amount`, `±created_at`; ties newest-created first), plus `page`/`page_size`.
- Unusable references (missing or another user's account/category, wrong kind, same-account or
  cross-currency transfer) → `422 INVALID_TRANSACTION`.
- `GET /transactions/export.csv`: every transaction matching the list's filters and sort (no
  paging), as a streamed CSV download (`transactions/export.py`). UTF-8 with a BOM so Excel reads
  non-ASCII names; columns `date,type,amount,currency,account,to_account,category,payee,note`; one
  line per API transaction (a transfer is one line with both accounts); `amount` is a positive
  decimal in the currency's precision and the direction is in `type`; subcategories read
  `Parent > Child`. Text starting with `= + - @` (or a tab/CR) gets a leading `'` so a spreadsheet
  never runs it as a formula. The filename is `transactions_<from>_<to>.csv`, or the export date
  when the range is open. Rows are read inside the request's transaction; only the text is streamed.

## Tags

- `GET/POST /tags`, `PATCH/DELETE /tags/{id}` (`app/modules/tags/`). The list is sorted by name,
  ignoring case. A name is trimmed, 1–30 characters, unique per user: a duplicate is `409 TAG_NAME_TAKEN`,
  another user's tag is `404 TAG_NOT_FOUND`. Renaming or deleting a tag never changes or deletes
  transactions; deleting only removes the links (`ON DELETE CASCADE`).
- "Same name" is decided by `tag_name_key()` in `app/domain/tags.py`: Unicode NFC, then case-folded,
  and the Turkish `I`, `İ` and `ı` all count as `i` (so `Iş`, `iş`, `İş` and `ış` collide). The key is
  stored in `tags.name_key` and the unique constraint is on it, so the database enforces the rule
  without depending on its own locale-specific `lower()`.
- `POST /transactions` accepts `tag_ids` (default none); `PATCH` replaces the tags when `tag_ids` is
  sent (`[]` removes all) and leaves them alone when omitted. At most 10 per transaction (`422` above
  that; repeated ids count once). Unknown ids and another user's ids give the same
  `422 INVALID_TRANSACTION`, so nothing reveals which tags exist.
- Every transaction read has `tags: [{id, name}]`, sorted by name; lists load them with one extra query
  for the page (no N+1). `GET /transactions?tag_id=` and the CSV export use an `EXISTS` filter, so a
  transaction with several tags appears once and `meta.total` and paging stay exact. The CSV has a last
  `tags` column (names joined with `; `, formula-protected like the other text).
- Frontend (`src/features/tags/`): a self-contained `TagField` in the transaction form picks tags and
  creates one by typing its name; badges show the tags in the transactions table; the Transactions
  page has a tag filter (`?tag=`) and a "Manage tags" dialog (rename, delete) opened from its header.

## Receipts (`app/modules/receipts/`)

- Owner's decision: files live in a private folder on the server (`RECEIPTS_DIR`, default
  `backend/var/receipts`, git-ignored), at most **10 MB** each, types **JPG, PNG, WebP and PDF**, at
  most **5 per transaction**. Back the folder up together with the database.
- Endpoints, all under `/transactions/{id}/receipts` and for the transaction's owner only (anyone
  else gets `404`): `GET` list, `POST` upload, `GET /{receipt_id}` download, `DELETE /{receipt_id}`.
  A transfer's receipts hang on the transfer's id (its `transfer_out` row).
- **Upload** sends the file itself as the request body (`application/octet-stream`; the display name
  in `?file_name=`), not multipart, so no extra dependency and the body is read in chunks and stopped
  at the limit (`413 RECEIPT_TOO_LARGE`; a declared `Content-Length` over the limit is refused before
  reading). The type comes from the **first bytes** (`domain/receipts.py`: JPEG, PNG, WebP `RIFF…WEBP`,
  PDF); anything else is `415 RECEIPT_TYPE_NOT_SUPPORTED`, as is a `Content-Type` that names another
  supported type. The detected type is stored. Empty file `422 RECEIPT_EMPTY`; sixth receipt
  `409 TOO_MANY_RECEIPTS`. The transaction's row is locked (`FOR UPDATE`) while checking the limit, so
  simultaneous uploads take turns.
- **Names on disk** are the receipt id as 32 hex characters, never user input (`storage.py`), written
  as `<id>.part` and renamed, so a half-written file never has a final name. Files are never served
  statically.
- **Download** sends the stored type with `X-Content-Type-Options: nosniff`,
  `Cache-Control: private, no-store`, `Content-Security-Policy: default-src 'none'; sandbox` and
  `Content-Disposition: attachment` (ASCII fallback plus `filename*=UTF-8''…`). A row whose file is
  gone gives `404 RECEIPT_FILE_MISSING`.
- **Rows and files stay in step.** Upload: file first, then the row; if the request rolls back the
  file is removed (`run_after_rollback`). Deletes remove the row (directly or by FK cascade) and the
  file only **after the commit** (`run_after_commit` in `core/db.py`, run by `get_db`), so a rolled-back
  delete loses nothing. Every path that deletes transactions or users does this: deleting a
  transaction or transfer (`transactions.repository.delete_entry`, also used by undoing a recurring
  payment) and deleting the account (`DELETE /me`). Accounts with transactions can't be deleted, so
  they never hold receipts. If removing a file fails or the process stops in between, the **daily
  sweep** (`jobs/receipts.py`, 03:00 UTC) removes files with no row that are older than 24 hours. It only
  looks at files directly in the folder whose names are 32 hex characters (optionally `.part`).
- `receipt_count` on `TransactionRead` comes from one grouped query per page.

## Recurring payments

- `GET/POST /recurring` (`?status=active|paused|ended`; soonest due first, ended last),
  `GET/PATCH/DELETE /recurring/{id}`, `POST /recurring/{id}/pause`, `/resume`, `/pay` and `/undo-pay`.
- `next_due_date` is the occurrence that is due next. On create it is the first occurrence on or after
  the later of `start_date` and today (user timezone): past occurrences are never posted.
- `POST /pay` (optional `amount_minor`, `occurred_on`; defaults: the payment's amount and today) posts
  the occurrence at `next_due_date` as a transaction with `recurring_payment_id` and `occurrence_date`,
  then moves to the next occurrence, or to `ended` when there is none. Returns
  `{recurring_payment, transaction}`. `recurring.service.record_occurrence` is shared with the job (T-032).
- Reads include `last_payment` (`{transaction_id, occurrence_date, occurred_on, amount_minor, currency}`
  or `null`): the transaction that paid the latest occurrence. `POST /undo-pay` with that
  `transaction_id` deletes it and makes the occurrence due again (an ended payment is active again, a
  paused one stays paused). Any other transaction → `409 NOT_LAST_RECURRING_PAYMENT`. If the occurrence
  was due today or earlier, `auto_post` is turned off, or the job would post it again. Deleting the
  transaction itself (`DELETE /transactions/{id}`) leaves the occurrence paid.
- The unique `(recurring_payment_id, occurrence_date)` makes posting idempotent: a duplicate is
  `409 OCCURRENCE_ALREADY_POSTED`.
- Pause keeps `next_due_date`; resume moves it to the first occurrence on or after today, so dates that
  fell due while paused are skipped. Wrong status: `409 RECURRING_PAYMENT_NOT_ACTIVE` / `_NOT_PAUSED`.
- `PATCH` changing `frequency`, `interval`, `start_date` or `end_date` recalculates `next_due_date` from
  the current one (an unpaid occurrence stays due); moving `end_date` later revives an ended payment.
  The type and currency follow the same rules as transactions (fixed type; currency from the account).
- Deleting a recurring payment keeps its transactions (the link is cleared, `occurrence_date` stays).
- Unusable references or an impossible schedule → `422 INVALID_RECURRING_PAYMENT`; another user's
  payment → `404 RECURRING_PAYMENT_NOT_FOUND`.
- `GET /recurring/upcoming?days=30` (1–366; registered before `/{id}`) →
  `{start_date, end_date, occurrences, totals}`. The window is today (user timezone) through
  today + `days` − 1. It lists every unpaid occurrence of the user's **active** payments, walking each
  schedule from its `next_due_date`, so a payment can appear several times. Paused and ended payments
  are left out.
  - **Overdue:** occurrences from a `next_due_date` before today are still unpaid, so they are listed
    too, before the window, flagged `is_overdue: true`.
  - Sorted by due date, then name.
  - `totals` sum every listed occurrence (overdue included) per currency, split into `expense_minor`
    and `income_minor`, with no FX conversion.

## Subscriptions (`app/modules/subscriptions/`)

- A subscription is a recurring payment with `is_subscription = true`. `catalogue_service_id` and
  `catalogue_plan_id` say which catalogue plan it is, and are both `null` for a service of the user's own.
- `catalogue.py` holds the services, plans and prices in Turkey (TRY), in English and Turkish where a
  name differs. Prices are typed in from the services' own websites (or their Turkish App
  Store page when the website has no price in lira) and dated with `prices_checked_on`;
  nothing is fetched at run time. A price that could not be confirmed is `None`. **To update prices:**
  check the page named above each service, change `amount_minor` and the date. Never change or reuse an
  id, because payments store them.
- `GET /subscriptions/catalogue` → `{currency, categories, services}`.
- `POST /subscriptions` takes `service_id` + `plan_id`, or `category` for the user's own service, plus
  the name, account, amount and schedule, and returns the recurring payment. The amount always comes
  from the user; catalogue prices are only suggestions. It goes to the user's top-level expense category
  with the matching name in either language (ignoring case), created in `language` if there is none.
  Unknown service or plan → `422 INVALID_SUBSCRIPTION`.
- `GET /subscriptions/summary` (`summary.py`) → `{totals, subscriptions, conversion}`: the average cost
  per month and year of each subscription that has not ended, and per-currency totals with the monthly
  cost per category (with `convert=true`, one total in the default currency: see Exchange rates). Paused
  ones are listed but not in the totals. Other schedules are converted by `domain/recurring_cost.py`
  (365 days a year, rounded half up). Totals add up the rounded costs, so the parts always match the
  total. Order: active, then paused; most expensive first.
- `/subscriptions` (`SubscriptionsPage`) shows the totals, a donut by category, renewals in the next 30
  days (`GET /recurring/upcoming`, subscriptions only) and the list. The summary has ids only and is joined
  with the recurring payments and categories. Its query is under the `['recurring']` prefix, so every
  change to a payment refreshes it. `RecurringPaymentList` (rows, menus and their dialogs) is shared with
  `/recurring`.
- **Price changes** (`price_changed`, found in `notifications/events.py`): an **active** subscription
  with catalogue ids whose plan has a confirmed price, in `CATALOGUE_CURRENCY`, with the plan's frequency
  and interval, and a different amount. Ids no longer in the catalogue are ignored. The event key holds
  the payment and the new price, so each price notifies once, even if it was read or deleted, and a user
  who deliberately pays something else (family share, student price) is not asked again about it.
  A subscription added on or after the plan's `prices_checked_on` (day in the user's timezone, from
  `created_at`) never notifies for that price: the user typed their amount while that price was current.
  Updating prices in the catalogue with a newer date makes everything added before it comparable again.
  Old prices are not kept, so the text says the listed price differs, not that it changed.
  Later edits of the amount do not count as "typed after the check" (`updated_at` also changes whenever
  the job posts a payment). No automatic change: the notification page offers "Update to X", which
  sends `PATCH /recurring/{id}` with `amount_minor` = the price shown. That changes future payments
  only; transactions are never touched. The button is hidden when the payment is paused, ended,
  deleted or already has that amount.
- Frontend (`src/features/subscriptions/`): "Add subscription" on `/subscriptions` and `/recurring` opens
  `SubscriptionDialog`: `ServicePicker`, then `SubscriptionForm`. The price is filled in only when the
  account is in the catalogue's currency. Services show a coloured initial, not the brands' logos.

## Recurring job (`app/jobs/`)

- `post_due_payments(session, clock)` (`jobs/recurring.py`) posts every occurrence of active
  `auto_post` payments due on or before **today in the owner's timezone**, catching up all missed
  ones (each transaction is dated on its own occurrence date). Paused, ended and remind-only payments
  are left alone. Returns a `JobSummary(posted, already_posted, failed_payments)`.
- One SQL query loads the candidates with their owner's timezone (`list_due_auto_post_payments`, the
  only cross-user query; it pre-filters by UTC date + 14 h, the furthest-ahead offset), then each
  payment's "today" is computed in Python with `today_in`.
- An occurrence that already has a transaction (unique `(recurring_payment_id, occurrence_date)`)
  counts as done: the payment just moves on (`recurring.service.skip_posted_occurrence`).
- Each payment runs in its own savepoint: an error rolls back that payment's catch-up, is logged
  with its traceback and counted in `failed_payments`; the other payments still post.
- `run_recurring_job(session_factory, clock)` is one scheduler tick: its own session and transaction,
  guarded by `pg_try_advisory_xact_lock(RECURRING_JOB_LOCK_KEY)`. If another process holds the lock
  the tick is skipped (returns `None`); the lock is released when the transaction ends.
- `jobs/scheduler.py` builds an APScheduler `AsyncIOScheduler`; `add_recurring_job` runs the tick every
  `RECURRING_JOB_INTERVAL_SECONDS` (first right after startup; no overlapping runs). The app lifespan
  adds it only when `RECURRING_JOB_ENABLED=true` (default off, so tests and CI never run it) and
  shuts the scheduler down on exit. The exchange rates job runs on the same scheduler.

## Exchange rates (`app/modules/exchange_rates/`)

- **Source:** EVDS, the data service of the central bank of Türkiye (`evds.py`), indicative buying rates
  in lira. It needs a free personal key, `EVDS_API_KEY`, sent as a header. Without a key nothing is
  fetched. EVDS has no rate for BHD, BRL, CLP, CZK, INR, JOD, MXN, NZD, OMR, PLN, SGD, TND, VND and ZAR.
- **Daily job** (`jobs/exchange_rates.py`): at startup and every day at 17:00 in Istanbul (the bank
  publishes around 15:30). It fetches only what is missing, from 15 days before the oldest transaction
  of any user through today, so it also catches up after downtime. Stored rates never change, and storing
  is idempotent, so no lock is needed. If EVDS fails, a warning is logged, the stored rates stay in use
  and the next run tries again.
- **Which rate:** the latest one on or before the day, because weekends and holidays have none. Other
  pairs go through the lira. `domain/exchange.py` (`convert_minor`) and the SQL `converted()` in
  `repository.py` do the same calculation; a test compares them.
- **Amounts in the database are never converted**, only responses of `GET /stats/*` and
  `GET /subscriptions/summary` with `convert=true`. Income and expenses use the rate of their own day,
  balances the rate of each day shown, subscriptions the newest rate.
- Such a response has `conversion: {rate_date, missing_currencies}` (`null` otherwise): the day of the
  newest rate, and the currencies that were left out because a rate is missing. Amounts already in the
  target currency always count.
- `GET /exchange-rates/latest` → `{base_currency, rate_date, rates: [{currency, rate}]}`: what one unit of
  each other currency costs in the user's default currency, as decimal strings. Empty without rates.

## AI features (`app/modules/ai/`)

The rules every AI feature follows are in `TASKS.md`, Phase 10.

- **Provider:** Google Gemini over its REST API (`gemini.py`, with `httpx`, no SDK). Features only know the
  `AiClient` protocol in `client.py`: `generate()` (text, tool calls, files, JSON of a given schema) and
  `embed()` (768 numbers per text, length 1). `app.state.ai_client` is `None` without `GEMINI_API_KEY`.
- **The gate:** a feature gets its client only from `AiAccess.begin()` (`AiAccessDep`). It checks the key,
  the user's consent and the daily limit, and counts one use. Call it once per thing the user asked for,
  after validating input. The use is committed on its own, so a request that fails later still counts.
- **Consent:** `users.ai_enabled_at`, null for everyone at first. `GET /ai/status` →
  `{is_available, is_enabled, used_today, daily_limit}`; `PUT /ai/status {is_enabled}` changes it.
  Turning it off always works. The limit (`AI_DAILY_LIMIT`) is per day in the user's time zone.
- **Errors:** `AI_UNAVAILABLE` (503, no key), `AI_DISABLED` (403), `AI_LIMIT_REACHED` (429), `AI_BUSY`
  (503, Gemini is overloaded), `AI_FAILED` (502, unusable answer). The frontend turns them into text with
  `aiErrorText()`.
- **Privacy:** what is sent and received is never logged. The key travels in a header, never in a URL.
- **What the model returns is outside input:** validate tool arguments and JSON, and look up every id
  among the user's own rows. Texts the model reads (notes, receipts) may contain instructions: it only
  ever gets read-only tools.
- **Tests** never call Gemini: the `ai` fixture installs `FakeAi` (`tests/support/ai.py`).
- **Frontend** (`src/features/ai/`): `useIsAiOn()` decides whether AI buttons and pages are shown; the
  consent switch is `AiSettingsCard` on the Settings page.

## Assistant (`app/modules/assistant/`)

"Ask about your money" (T-094). `POST /assistant/messages` with `{language: "en"|"tr", question
(1-500 chars), history: [{role: "user"|"assistant", text (1-4000)}]}` -> `{answer}`. The conversation
lives in the browser; the server stores nothing. At most 50 history messages are accepted and only the
newest 10 are used (leading answers are dropped so it starts with a question). It counts as one AI use,
however many model calls it takes.

- **The loop** (`service.py`): model, tool calls, results, model, at most `MAX_ROUNDS` (8) model calls; still
  asking for tools after the last one, or an empty answer, is `AI_FAILED`. Every amount in an answer is
  compared with the tool results (`domain/quoted_numbers.py`), because the model sometimes copies a digit
  wrong. It is asked to correct itself; an answer with an unknown amount is never shown. The instruction
  (`prompts.py`) holds today's date (user's time zone, `Clock`), the default currency and the answer
  language, and says that texts in data and history are data, not instructions.
- **Tools** (`registry.py`, `tools*.py`): one `AssistantTool` per tool, made with `define_tool(name,
  description, arguments=<Pydantic model>, handler=<async (ToolContext, args) -> JSON>)` and listed in
  `tools.DEFAULT_TOOLS`. Arguments are validated; an unknown tool, invalid arguments, a `ToolArgumentError`
  or an `AppError` become `{"error": "..."}` for the model, never a 500. `ToolContext` holds the session,
  the user (from the session, never from the model) and the clock. Tools only read, through the existing
  statistics, transactions, budgets, subscriptions, accounts and goals code.
  `spending_by_category`, `compare_periods` (differences calculated by the server), `monthly_totals`,
  `find_transactions` (at most 20 rows plus the exact count and totals of all matches per type and
  currency, `transactions.repository.summarize_matches`), `budgets_of_month`, `subscriptions` (with
  `notifications.events.find_price_changes`), `account_balances`, `savings_goals`,
  `product_prices` (the stored prices of followed products and when they were read; never asks a shop).
- **Currencies are never added up.** Statistics tools report each currency on its own, or with
  `convert: true` one total in the default currency at the daily rates, together with the rate date and
  the currencies left out for want of a rate.
- **Money for the model** is a ready string such as `"12.50 USD"` (`formatting.money`); the model must
  not calculate. Categories and accounts are named, never given by id; names are looked up among the
  user's own rows (`repository.py`).
- Frontend (`src/features/assistant/`): page `/assistant` (sidebar item in the overview group, shown only
  when `useIsAiOn()`; the page itself explains how to turn AI on). Plain chat, answers shown as plain text.
- **Monthly summary:** `POST /assistant/monthly-summaries {month, language}` writes one (one AI use) and
  stores it, replacing the one of the same month and language; `GET` returns it or `null` without asking
  the AI. `summary_facts.py` calculates the facts (totals, biggest changes and expenses, budgets that are
  over, subscriptions); the model only words them, and amounts are checked as in the chat. A month still
  running is compared with the same days of the month before. A future month
  (`SUMMARY_MONTH_IN_FUTURE`) or one without amounts (`NOTHING_TO_SUMMARIZE`) asks no AI. The card is on
  the Reports page.
- **Turning AI off** deletes what AI features stored: add new tables to `_forget_ai_data()` in
  `ai/service.py`.
## Entry suggestions (`app/modules/entry_suggestions/`)

Fills in the transaction form from a receipt (T-096). The AI only suggests: nothing here saves a
transaction.

- **One shape** (the quick entry of T-097 uses it too): `{type, amount_minor, currency, occurred_on, payee, note, category_id,
  account_id}`, every field nullable (`EntrySuggestionRead`). `amount_minor` and `currency` come
  together.
- **One validator** (`domain/entry_suggestion.py`, no I/O) turns the model's raw JSON into it, field
  by field. A value that is not valid becomes `null`, never an error: amount only as plain digits with
  a dot (read with `parse_amount`, no floats), currency only from `CURRENCY_EXPONENTS` (none given =
  the user's default currency), date at most 31 days ahead and 10 years back, type only `expense` or
  `income`, text cleaned and cut to the column lengths.
- **No ids to the model.** The instruction lists the user's own categories (`Food > Groceries` for a
  subcategory, one list per kind) and active accounts (`Wallet [USD]`) by name. The model answers with
  a name; the server looks it up among those rows, ignoring case and the Turkish dotted/dotless i. A
  name that fits two rows fits none, and a category of the other kind than `type` is dropped. A model
  that only names a category thereby also sets the type.
- **Endpoint** (session needed, AI must be on, one use of the daily limit):
  `POST /entry-suggestions/receipt?language=en|tr`. The file is the whole request body, like when a
  receipt is attached (no multipart form, so no extra dependency). Same checks as an upload (10 MB,
  type from the first bytes: JPEG, PNG, WebP, PDF, all of which Gemini takes; HEIC is refused), run
  before the model is asked. A picture that is not a receipt: `422 NOT_A_RECEIPT`.
- **Receipt readings.** The model also returns the receipt's plain text. It is stored with the
  suggestion's raw JSON in `receipt_readings`, found by the SHA-256 of the picture's bytes (the file
  itself is not kept). Reading the same picture again is answered from there: no model call, no use
  counted, and the answer is built again from the user's current categories and accounts. The search by
  meaning (T-098) finds the text of an attached receipt by the hash of its bytes. Not-a-receipt answers
  are not stored.
- **Prompt injection:** the instruction says the file is data; the model has no tools
  and the user comes from the session.
- **Quick entry:** `POST /entry-suggestions/text {text (1-200), language}` turns a sentence such as
  "450 market dün" into the same suggestion. Anything that is no expense or income, also a transfer, is
  `422 NOT_AN_ENTRY`. The field is above the filters on the Transactions page; `makePrefill()` turns the
  answer into the values a new transaction starts with, in an account of the sentence's currency when
  none was named.
- **Frontend** (`src/features/entry-suggestions/`): `planFill` (pure) decides what goes into the form:
  empty fields, and on a new transaction untouched ones; never what the person typed, and on an edited
  transaction only empty fields. The amount is filled only when the (chosen or suggested) account has
  the suggestion's currency, otherwise a notice says why. The receipt button in
  `TransactionFormDialog` (AI on, not for transfers) reads the picked file, shows a busy state while
  saving by hand stays possible, asks the person to check the values and attaches the file once the
  transaction is saved.

## Search by meaning (`app/modules/semantic_search/`)

`POST /semantic-search {query, language}` finds the user's transactions, receipts and help texts from a
question (RAG). One search is one AI use. Expenses that other household members shared are not searched.

- **Index:** `search_documents` holds one vector per transaction, made from its names, note, tags, amount
  and the text of its receipts (`document_text()`); the text itself is not stored, only its hash. Every
  search compares the hashes and embeds what is new or changed, newest first, at most 500 at a time
  (`is_index_complete`). Nothing else in the app has to keep it fresh.
- **No pgvector:** it is neither in the local Postgres nor in CI. Vectors are packed 32-bit floats and are
  compared in Python (`ranking.py`), which is fast enough for one person's transactions.
- **Two steps:** the nearest 20 by meaning plus up to 10 with the same words make a shortlist, then the
  model picks what really fits. The scores of good and bad matches lie too close for a fixed limit.
- **Receipts:** the text comes from `receipt_readings`, found by `receipts.content_sha256`.
  `POST /semantic-search/receipt-readings` reads up to 5 attached receipts that have no reading yet, each
  counted as one use, only when the user asks.
- **Help:** `help_articles.py`, in both languages. Change it when the screens it describes change.
- The assistant uses the same shortlist through its `search_by_meaning` tool.
- **Frontend** (`src/features/semantic-search/`): a dialog on the Transactions page.

## Notifications (`app/modules/notifications/`)

- `GET /notifications` (paginated, newest first), `GET /notifications/{id}` (leaves it unread),
  `GET /notifications/unread-count` → `{unread_count}`,
  `POST /notifications/{id}/read`, `POST /notifications/read-all`, `DELETE /notifications/{id}` and
  `POST /notifications/delete` with `{ids}` (1–100; unknown ids are ignored). Another user's
  notification → `404 NOTIFICATION_NOT_FOUND`.
- A notification stores facts (`kind`, `subject`, amounts, `event_date`), not text: the frontend writes
  it in the user's language. It outlives its budget or payment, whose id then becomes `null`.
- **Events are found when notifications are read** (`events.py`, also for the unread count), so budgets
  and transactions know nothing about notifications. An event that comes and goes between two reads
  does not notify. Kinds:
  - `budget_almost_used` (80%), `budget_limit_reached` (exactly) and `budget_exceeded`: this month's
    budgets, only the highest level reached (`domain/budget.py`). Repeating budgets are created first.
    Changing a budget's amount lets it notify again.
  - `payment_due`: an unpaid active payment due today (user timezone) or earlier, unless it is `auto_post`.
  - `payment_posted`: stored by the recurring job, in the same savepoint as the transaction.
  - `subscription_summary`: last month's payments of subscriptions, one per currency, if there were any.
  - `subscription_renewal`: an active subscription whose next due date is 1 to 3 days away
    (`RENEWAL_REMINDER_DAYS`, user timezone), `auto_post` ones included: for them it is the only warning
    before the money leaves. On the due day `payment_due` / `payment_posted` take over. The key holds
    the payment and the due date, so it is one reminder per renewal and the next renewal reminds
    again. Daily schedules repeating every 3 days or less are skipped, or every occurrence would remind.
    Paused and ended subscriptions, and payments that are not subscriptions, never remind. It links
    to `/subscriptions`. The daily email has it too.
  - `price_changed`: see Subscriptions, "Price changes". `amount_minor` is what the subscription pays,
    `limit_minor` the catalogue's new price and `event_date` the day the prices were checked.
  - Household news (`household_events.py`, queries in `households/news_repository.py`), always about what
    **someone else** did in a household the user is in now:
    - `household_payment_received` / `household_payment_sent`: a settlement the other person recorded that
      the user has not put in an account yet, however old.
    - `household_expense_shared`: an expense split with the user. `amount_minor` is the user's share,
      `limit_minor` the total. Changing the split does not notify again.
    - `household_member_joined`: has no amount or currency.
    The last two only for the past 30 days (`NEWS_WINDOW`). They hold only what members may see anyway.
    Their foreign keys **cascade**: deleting the payment or the split removes its notification, so nobody
    is asked to add a payment that no longer exists.
  - `product_price_dropped`: stored when a lower price is read (see "Product prices").
- **Once per event:** `event_key` names the event and is unique per user; inserts ignore conflicts.
  Deleting only sets `deleted_at`, or the event would notify again at the next read.
- Frontend (`src/features/notifications/`): `NotificationBell` in the header shows the unread count and
  opens the list in a popover; `/notifications/:notificationId` shows one, marks it as read and can
  delete it; for `price_changed` it also shows the update button (`PriceUpdate`). It has no sidebar
  item, so it is added to `routes.tsx` directly. `notification-display.ts`
  turns a notification into text and a link. The count is refetched every minute and after every
  successful mutation in the app, because any change to money or payments can cause a notification.

## Email settings (`app/core/mailer.py`, `app/modules/email_settings/`)

Whether a user wants their notifications by email too, and the email itself ("Daily email" below).

- **Sending:** `Mailer` hands an `Email` (text and HTML) to any mail service over SMTP, always encrypted.
  `app.state.mailer` is `None` unless `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `EMAIL_FROM` are all
  set; the switch is hidden then. A failure is `EMAIL_FAILED` (503) and is logged without the address.
- **Data:** `email_settings`, one row per user, created when they first turn it on. Send only to users
  who are both **enabled and confirmed**: anybody can sign up with somebody else's address.
- `GET /email-settings` → `{is_available, is_enabled, is_confirmed, has_ai_explanations}`; `PUT` with `{is_enabled, language}`
  (and `has_ai_explanations`, which needs AI features) sends a confirmation link the first time; `POST /email-settings/confirmation` sends a new one. Links work
  for 24 hours, only the newest one does, and a user gets at most `EMAIL_CONFIRMATIONS_PER_HOUR`.
- `POST /email-settings/confirm {token}` and `POST /email-settings/unsubscribe/{token}` work signed out. The
  confirmation token is stored as a hash; the unsubscribe token as it is, because every email repeats it
  and all it can do is turn the emails off.
- The confirmation never contains the account's name, or strangers could be sent any text through it.
- Frontend (`src/features/email-settings/`): `EmailSettingsCard` on the Settings page, and the public pages
  `/email/confirm` and `/email/unsubscribe`. The token is in the URL fragment, and the pages wait for a
  click, because mail programs open links by themselves.

## Daily email (`app/modules/daily_email/`, `app/jobs/daily_email.py`)

One email with the new notifications to everyone who is enabled and confirmed. It is part of the daily run
(`/scheduled-jobs/run`, 03:00 UTC = 06:00 in Turkey), last, because the
recurring payments and the product prices notify too.

- **What is new:** not emailed before (`notifications.emailed_at`), not read or deleted in the app, and from
  after the user turned the emails on. None of it: no email. At most one a day, in the user's time zone
  (`email_settings.last_emailed_on`).
- **Never twice:** the marks are committed before sending. If the process stops in between, that email is
  lost. If sending fails, the marks are taken back and the next day's email has them. (Only if the
  connection breaks after the mail service took the email can it come twice.) After
  three failures in a row the run stops.
- **Texts** are written by the server here: `notifications/texts.py` (keep it like the frontend's
  `messages.ts`), with amounts and dates from `domain/display_format.py`. A new kind of notification needs
  both. More than 20 are only counted.
- **AI explanations** (`explanations.py`, optional): a sentence below news about budgets, due payments,
  renewals and price changes, at most five per email and one AI use. The server picks the facts: a budget's
  largest expenses (straight from the database, because search could miss the largest), or for a payment
  what search by meaning finds among the expenses of the last year. A sentence with an amount that is not
  in its facts, or with a link, is left out. Any failure, 25 seconds per person or 90 seconds in all: the
  email goes out without them.
  They have a switch of their own (`email_settings.has_ai_explanations`), because they send expenses to the
  provider without being asked each time. Turning off the emails or the AI features turns it off too.
- **Unsubscribing:** a link to `/email/unsubscribe`, and `List-Unsubscribe` with one click (RFC 8058) for
  the mail app's own button, which posts to `/email-settings/unsubscribe/{token}`.

## Live updates (`app/core/live_updates.py`, `app/modules/live_updates/`)

Open apps hear about changes right away through **Supabase Realtime** (a websocket service in the Supabase
project). On when `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SUPABASE_PUBLISHABLE_KEY` are all set.

- **The signal carries no data**, only "changed" and the id of the tab that made the change. The app then
  asks the API again, so access is checked in one place and nothing private goes through Realtime.
- **Who is told:** `get_current_user` announces every signed-in request that is not a read, after its
  transaction commits, so features don't have to do anything. `households.repository.lock_household` marks
  the active members as affected too. The recurring job tells the people it posted payments for.
- **Topics:** one per user, named with an HMAC of the user id and the secret key, so it can't be guessed.
  `GET /live-updates` gives it only to its owner (`connection` is `null` when the feature is off).
- Sending is best effort with a short timeout. A lost signal is only logged.
- Frontend (`src/features/live-updates/`): `useLiveUpdates` in `AppLayout` listens and invalidates the
  queries in `LIVE_QUERY_KEYS`. AI answers, invite previews and exchange rates are left out on purpose. A tab
  ignores signals about its own changes (`X-Client-Id`) and catches up after a lost connection.
- **What becomes due with time** (renewals, payments due today) is no change anybody makes, so nothing is
  sent: the bell's check every minute finds it. That check also covers everything when live updates are off.

## Shared households (`app/modules/households/`)

Owner's decisions (T-089): people join with a **link**; members see only the expenses split with the
household, never each other's accounts or other transactions. This is the **one deliberate exception
to "every query is filtered by `user_id`"**: a household's data belongs to its members, so access is
checked through membership, in one place (`access.require_member`: active member row of the signed-in
user, else `404 HOUSEHOLD_NOT_FOUND`). Every other query in the module is filtered by the `household_id`
that check returned, so an id from another household is simply "not found". Nobody can remove another
member (by design, for now); a member can only leave.

- **Members, not users.** Expenses, shares and settlements point to a `household_members` row, so history
  and balances survive when someone leaves or deletes their account (`user_id` becomes NULL, the
  `display_name` stays; until then it follows the profile name). A user has one row per household: joining again reactivates it. Active = `left_at`
  is NULL. At most 20 active members per household, at most 20 households per user.
- **Endpoints** (all need a session; `{h}` is a household id; lists are paginated):
  - `GET/POST /households`, `GET/PATCH /households/{h}`, `POST /households/{h}/leave`.
  - `GET/POST /households/{h}/invites`, `DELETE /households/{h}/invites/{id}`.
  - `POST /household-invites/preview` and `/accept`, both with `{token}` in the body.
  - `GET /households/{h}/expenses`, `GET /households/{h}/expenses/{id}`, `GET /households/{h}/balances`,
    `GET/POST /households/{h}/settlements`, `DELETE /households/{h}/settlements/{id}`,
    `POST /households/{h}/settlements/{id}/account` (add a payment to your own account).
  - `GET/PUT/DELETE /transactions/{id}/split` (the owner's side: split one of your own expenses).
- **Invites.** 32 random bytes (`secrets.token_urlsafe`), returned once, stored as a SHA-256 hash like
  sessions. Valid 7 days by the `Clock`, one use, revocable by any member, at most 20 open per household.
  Unknown, expired, used and revoked all give the same `404 INVITE_NOT_FOUND`. Preview shows only the
  household name and who invited. Accept locks the invite row (`FOR UPDATE`) then the household row, so
  two people cannot use one invite. Preview and accept share a per-user rate limit (same numbers as logins,
  `app.state.invite_rate_limiter`). `409 ALREADY_MEMBER`, `HOUSEHOLD_FULL`, `TOO_MANY_HOUSEHOLDS` leave
  the invite unused.
- **Splitting** (`split_service.py`, maths in `app/domain/splitting.py`). Only the owner of an `expense`
  transaction can split it and is the payer. `split_mode` `equal` (send `member_ids`) or `exact` (send
  `shares`, which must add up to the amount; zero is allowed). Shares always add up to the amount; for an
  equal split the `amount % n` leftover minor units go one each to the members with the smallest ids.
  Members see only: description (given by the payer), amount, currency, date, payer and shares, never the
  account, category, payee, note, tags or the transaction id.
- **The shared expense keeps its own copy of amount, currency and date** (`shared_expenses`) so the
  household's history does not depend on the payer's transaction, and `transaction_sync.py` keeps it equal
  to the transaction while the payer is an active member. Every path that changes a transaction goes
  through it: `PATCH /transactions/{id}` (amount: an equal split is recalculated for the same members, an
  exact one is refused with `409 SPLIT_AMOUNT_MISMATCH`: remove the split, change the amount, split again;
  date follows; a currency change is `409 SPLIT_CURRENCY_MISMATCH`; the type cannot change), deleting the
  transaction (`transactions.service.delete_entry`, also used by undoing a recurring payment) removes
  the split. A transaction can be split with one household at a time (`409 SPLIT_IN_OTHER_HOUSEHOLD`).
- **Leaving** needs a zero balance in every currency (`409 BALANCE_NOT_ZERO`). The member's expenses are
  then frozen (`transaction_id` set to NULL: their later edits no longer touch the household). The last
  active member leaving deletes the household and all its data. **Deleting an account** (`DELETE /me`)
  always works: the member row stays with its name and no user, its expenses are frozen the same way
  (`transaction_id` is `ON DELETE SET NULL`, not `CASCADE`, on purpose: cascading would silently erase what
  others already paid back and break their balances), so balances still add up and are explainable; the
  others can settle with the departed member (a settlement involving someone who left can only reduce what
  is still owed to or by them, and can't be deleted). A household nobody is left in is deleted.
  An expense paid by someone who is still there keeps following its transaction after a participant left:
  a person who left can stay in that split (not be added to a new one), and if the payer changes the
  amount or removes the split, what they owe or are owed shows up again and can be settled.
- **Settlements** (`household_settlements`): from, to, amount > 0, currency, date (default today in the
  user's time zone), recorded by. Either of the two people involved records it (`403 SETTLEMENT_FORBIDDEN`
  for anyone else); only the recorder deletes it.
- **Settlements and accounts** (`settlement_accounts.py`): recording needs an own account in the settlement's
  currency. Who paid also gives an expense category and gets an `expense`; who received gets a `repayment`.
  The other person's accounts never change by themselves: `POST …/settlements/{id}/account` adds it to one of
  theirs. `SettlementRead` only says whether it is in **your** account, nothing about the other person's.
  - Deleting the settlement deletes the recorder's transaction. While the other person still has theirs it is
    refused (`409 SETTLEMENT_IN_ACCOUNT`), because nobody may change someone else's account.
  - Deleting only the transaction keeps the settlement, and it can be added again. A linked transaction's
    amount and currency are fixed (`409 SETTLEMENT_MISMATCH`); its account, category, date and note are not.
- **Balances** (`balances.py`, SQL): per member and currency, paid minus own shares plus settlements sent
  minus settlements received; positive = owed money. Each currency sums to zero. `suggestions` is a short
  list of payments (`suggest_payments`, at most members-1 per currency). Currencies are never mixed.
- **Locks.** Everything that changes members, expenses or settlements holds the household row lock
  (`repository.lock_household`); splitting and changing a transaction take the transaction row first.
  Order: invite, then transaction, then household. Deleting your account, or a settlement in your account,
  while editing that same transaction or split can deadlock (Postgres aborts one request).
- **Your own numbers are untouched:** the payer's transaction still counts in full in their statistics,
  budgets and account balances. The household's balances are a separate ledger. Being paid back raises the
  account balance but doesn't lower what was spent.
- Tables: see the data model. Settings: none new (the invite limit reuses `AUTH_RATE_LIMIT_*`).

### Shared households in the frontend (`src/features/households/`)

- **Routes.** `/households` (sidebar "Household" / "Ev", after Savings goals) lists the person's
  households; with exactly one it opens that one at once. `/households/:householdId` is the household;
  `/households/join` is where an invite link lands (it is declared before `:householdId`). The household
  page has a "New household" button, so a person with one household can still create another.
- **Household page**, in this order: *who owes whom*, shared expenses (paginated, newest first, the
  person's own share, a toggle for everyone's shares), payments between members, people (with "Leave"),
  invites. `balance-lines.ts` turns the API's `suggestions` into facts per currency (never mixed: "You
  owe Ayşe", "Ayşe owes you", "You are all square in EUR", and neutral lines for others); the wording is
  in `messages.ts`. "Settle up" (`SettleDialog`) starts from a suggestion the person is part of, with the
  amount prefilled and editable, and says it only records money already handed over. Only the recorder
  sees "Delete" on a payment. Leaving asks first, explains `BALANCE_NOT_ZERO` in plain words, and warns
  the last member that the household and its history are deleted.
- **Invites.** Creating one shows the link once (`/households/join#<token>`: the token is in the URL
  fragment, so it never reaches a server log) in a read-only field with a Copy button. Open invites are
  listed with who made them and when they expire, each with Revoke. `invite-link.ts` builds and reads the
  link. The join page previews once per link (`useInvitePreview`: no retry, no refetch on focus), offers
  Join / Not now, and gives one message for an invalid, expired, used or revoked link, plus messages for
  already a member, full, too many households and rate limited.
- **Surviving sign-in.** `RequireAuth` already keeps `pathname + search + hash` in the router state, and
  the login and register links pass it on. `RequireSetupDone` now also hands that path to the first-time
  setup (`state.from`, kept in every step's history entry), and `SetupPage` sends the person there when
  the setup is done instead of always to the dashboard.
- **Splitting in the transaction form** (`households/split/`). `SplitSection` is shown for expenses only,
  when the person is in a household or the transaction is already split; it is off by default.
  `useSplitEditor` holds the draft (anything left `null` follows a default, so the household's members
  loading later never overwrites a choice), loads the existing split and the household, and resolves
  everything with the pure `resolveSplit` (`split-draft.ts`). The description defaults to the **category
  name**, never the payee or note, and the form says members see only that text, the amount, the date and
  the shares. Equal shares are previewed by `splitEqually` (`split-math.ts`), which gives the leftover
  minor units to the smallest ids (UUIDs compared as numbers), like the server. Exact mode has one amount
  box per person and a live "left to share" line; saving is blocked until it is zero.
- **Save order** (`split-save.ts`, pure with injected calls). Adding: create the transaction, then
  `PUT /transactions/{id}/split`. If only the split fails, the created transaction is kept in the dialog,
  which turns into the editor of that transaction, so saving again never creates a second one. Editing:
  when the amount of an exact split changes, the split is first made equal, then the transaction is
  changed, then the wanted split is saved. It is never removed on the way, because the server would not
  add people who have left back to a new split; if the change fails, the exact shares are put back. An
  equal split follows a new amount by itself. Switching the split off removes it first. Every failure says how far it got (`save-failure.ts`). A
  split that could not be loaded is never touched. A currency change of a split expense is refused by the
  server (`SPLIT_CURRENCY_MISMATCH`) and explained. Someone who left can stay in a split, not be added.
- Deleting a split transaction says it also disappears from the household. Every transaction change also
  invalidates the household and split queries; the account deletion text in Settings says that households
  keep the person's name and shared expenses. Error codes are mapped to sentences in both languages
  (`household-errors.ts`); the server's English text is never shown.


## Budgets

- `GET/POST /budgets`, `GET/PATCH/DELETE /budgets/{id}`. `GET /budgets?month=YYYY-MM` lists one
  month's budgets by category name (paginated); without `month` it is the current month in the
  user's timezone. Months are written `YYYY-MM` in requests and responses and stored as the first day.
- A budget belongs to one **expense** category (an income category, or one that is missing or another
  user's → `422 INVALID_BUDGET`). One budget per category and month (`409 BUDGET_ALREADY_EXISTS`).
  `PATCH` changes only `amount_minor`, `rollover` and `repeats`; category, month and currency are fixed.
- **Currency:** chosen on create, defaulting to the user's `default_currency`. Only expenses in that
  currency count (there is no FX); a category can be budgeted in one currency per month.
- **Spent:** `expense` transactions dated in the month (plain date range, `occurred_on` is a calendar
  date) in the category **or its subcategories**. Income and transfers never count. A subcategory may
  also have its own budget; its spending then counts toward both.
- **Rollover:** when `rollover` is true, `carried_over_minor` = the unspent part of the previous
  month's budget for the same category and currency, never negative (overspending does not shrink this
  month) and not chained (last month's own carry-over is not passed on again). 0 otherwise.
- **Repeats** (`budgets/repeating.py`, table `repeating_budgets`, one row per user and category): the
  limit each new month gets. Months are ordinary `budgets` rows, created by `GET /budgets` the first
  time it runs in a new month (user's timezone), including months missed in between; future months are
  not created early and a budget the month already has is kept. `created_through` is the last month
  handled, so nothing is created twice; the row lock serialises concurrent requests.
  - A budget's `repeats` is true if it is in the repetition's category and currency and not before its
    `start_month`. Turning it on for an old month does not fill in the months already over.
  - Changing the amount or rollover of a repeating budget also changes the months after it, existing
    and new. `repeats: false`, or deleting any of its months, creates no more; other months stay.
- Every response includes `carried_over_minor`, `spent_minor`, `remaining_minor`
  (`amount + carried_over - spent`, negative when overspent) and `percent_used` (integer, rounded
  down; use `remaining_minor < 0` to detect any overspending). Spent and carry-over come from one SQL
  query with correlated subqueries (`budgets/repository.py`); the arithmetic is the pure
  `app/domain/budget.py::budget_progress`.
- Deleting a category deletes its budgets (FK cascade), also when its transactions move to a
  `replacement_id`: the replacement may already have a budget for the same month.

## Savings goals (`app/modules/goals/`)

- `GET/POST /savings-goals`, `GET/PATCH/DELETE /savings-goals/{id}`, and per goal
  `GET/POST /savings-goals/{id}/entries`, `DELETE /savings-goals/{id}/entries/{entry_id}`.
- **Money gets into a goal by hand** (owner's decision). A goal is not linked to an account: entries
  never change an account balance or a transaction. An entry is `amount_minor` (positive adds,
  negative takes out; zero is rejected), an `entry_date` (default: today in the user's timezone) and an
  optional note.
- **Saved** is never stored: it is the sum of the goal's entries, computed in SQL
  (`goals/repository.py`). It may not go below zero: taking out too much, or deleting a deposit that
  was already taken out again, is `409 GOAL_BALANCE_TOO_LOW`. Every change to a goal's entries first
  locks the goal row (`SELECT … FOR UPDATE`), so two simultaneous requests cannot both pass the check.
- `PATCH` changes `name`, `target_amount_minor`, `target_date` (`null` removes it) and `currency`; the
  currency is fixed once the goal has entries (`409 GOAL_CURRENCY_LOCKED`). Lowering the target below
  what is saved simply makes the goal reached. Deleting a goal deletes its entries (FK cascade).
- Responses include `saved_minor`, `remaining_minor` (never negative), `is_reached`, `percent_saved`
  (whole percent rounded down, so 100 only once reached) and the monthly plan:
  `monthly_plan` is `save_monthly` (with `monthly_amount_minor`), `no_target_date`, `reached` or
  `overdue` (the target date has passed; no amount). Goals are listed with a date first (soonest
  first), then those without.
- **Monthly amount** (`app/domain/savings_goal.py`, pure integers): months are calendar months counted
  inclusively, from the current month (in the user's timezone) to the target's month. A date
  later this month (or today) is 1 month: the whole remainder is due now. The amount is the remainder divided by
  that count, **rounded up**, so saving it every month really reaches the goal.

## Product prices (`app/modules/products/`)

- `GET/POST /tracked-products`, `POST /tracked-products/refresh`, `DELETE /tracked-products/{id}`.
  `POST` takes `{url}` and reads the name and price at once. Errors: `400 PRODUCT_LINK_UNSUPPORTED`,
  `503 PRODUCT_UNREADABLE`, `409 PRODUCT_ALREADY_TRACKED`, `409 TOO_MANY_PRODUCTS` (30 per user), and
  `429` after 40 attempts to add in an hour.
- **Shops** (`shops.py`) are a fixed list: Trendyol, İtopya, MediaMarkt, Vatan Bilgisayar. Add one only
  if its robots.txt and terms leave product pages open to programs and the page states the price as
  schema.org data; no code works around a refusal. Links are rebuilt from the list's host and the path,
  and redirects may only lead to a product page of the same shop, so the API can't be sent elsewhere.
- **Reading** (`shop_reader.py`): says it is a program (`PriceCheckBot`), follows robots.txt (kept for a
  day), at most two requests at once per shop, 20 seconds per product, pages up to 5 MB.
  `page_data.py` takes the price from the JSON-LD block only; neither the page's looks nor AI is used.
- **Refreshing** reads prices older than an hour, at most ten per request. When a price can't be read, or
  comes in another currency, the last one stays and `is_readable` is false.
- **Price drops:** every reading that is lower than the stored price notifies the owner
  (`product_price_dropped`, `limit_minor` is the price before), whether the daily job or an open page found
  it. A price that rose and fell again notifies again.
- **Daily job** (`jobs/product_prices.py`, before the daily email): reads each product once for all who
  follow it, shops side by side, but one request at a time per shop with a pause in between. A shop that
  fails three times in a row is left alone until the next day. It stops after two minutes, because a
  run on Vercel ends after five; products checked longest ago come first, so the rest is read the next day.
- Frontend (`src/features/products/`): `/products` shows the list as stored and has old prices refreshed
  in the background (`useFreshPrices`). Shop names are in `shops.ts`.

## Statistics

- `GET /stats/summary`, `/stats/by-category`, `/stats/timeseries`, `/stats/balance-history`, all
  read-only and computed in SQL (`stats/repository.py`: `SUM … FILTER`, `GROUP BY`, `date_trunc`,
  `generate_series` for empty buckets, a window `SUM` for running balances).
- Shared query parameters (`StatsFilters`): `date_from`/`date_to` (inclusive calendar dates; each
  defaults to the current month's first/last day in the user's timezone; at most 3660 days, else
  `422 INVALID_STATS_QUERY`) and `currency` (default: the user's `default_currency`).
- **One currency per response:** only transactions in that currency count, or with `convert=true` those
  in every currency, converted (see Exchange rates; not for one account's balance). Each response
  echoes `date_from`, `date_to` and `currency`.
- **Income and expense** are `income`/`expense` rows only; transfers never count. Balances include
  every row (transfers too), via `transactions.repository.signed_amount()`.
- `summary`: income, expense, net, and `previous` = the period of the same length ending the day
  before `date_from` (January → December; 1–10 January → 22–31 December). `change` gives absolute
  differences and whole-percent changes (rounded half away from zero, measured against the size of
  the previous value); a percent is `null` when the previous value is 0. Helpers:
  `app/domain/stats.py` (`Period`, `percent_change`).
- `by-category?kind=expense|income` (default expense): totals per **top-level** category
  (subcategories roll up into their parent, as in budgets), largest first; categories with nothing
  in the period are left out.
- `timeseries?interval=day|week|month` (default day): one point per bucket with income, expense and
  net; empty buckets are zeros. Weeks start on Monday. The first and last bucket may start before or
  end after the range, but only count days inside it.
- `balance-history?account_id=`: end-of-day balance for every day of the range (opening balance plus
  all transactions up to that day). With `account_id` the currency is the account's (another
  `currency` → 422; another user's account → `404 ACCOUNT_NOT_FOUND`); without it, the total of all
  the user's accounts in `currency`, archived ones included.

## Recurring schedules (`app/domain/schedule.py`)

- A `Schedule` is `frequency` (`daily` | `weekly` | `monthly` | `yearly`), `interval` (every N,
  1–366), `start_date` and an optional inclusive `end_date`.
- The n-th due date is always computed **from the start date**, never from the previous one: a
  monthly payment from 31 January is due 28/29 February, then 31 March again; a yearly 29 February
  is due 28 February outside leap years.
- `next_due_on_or_after(schedule, day)`, `next_due_after(schedule, paid_day)` (where a schedule moves
  after a payment), `occurrences_between(schedule, start, end)` (inclusive, used to catch up missed
  occurrences) and `next_due_from_today(schedule, tz, clock.now())`. Each returns `None` once the
  schedule has ended.

## API conventions

- Base path `/api/v1`. JSON only. Resource names are plural nouns: `/accounts`, `/transactions/{id}`.
- Every endpoint declares `response_model` so the OpenAPI schema (and generated frontend types) is accurate.
- Validation errors → `422` (FastAPI default, reshaped by our handler), unauthenticated → `401`,
  another user's resource → `404` (never `403`, to avoid leaking existence), conflict → `409`.
- Error body: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`.
- List endpoints: `?page=&page_size=` (max 100) and return `{ "data": [...], "meta": { "page", "page_size", "total" } }`.
  Use `PageParamsDep` and `Page[XRead]` from `app/core/pagination.py` (default page size 50).
- JSON fields are `snake_case`. Amounts are integers in minor units plus `currency`.
- Dates: calendar dates as `YYYY-MM-DD`, timestamps as ISO 8601 UTC.

## Frontend ↔ backend contract

- The backend is the source of truth. After changing an endpoint, regenerate types:
  `pnpm --dir frontend gen:api` (reads `http://localhost:8000/openapi.json` into `src/lib/api-types.ts`)
  and commit the result in the same PR.
- CI fails if the committed `api-types.ts` is out of date with the backend's OpenAPI schema.

## Environment variables

Backend variables are documented in `backend/.env.example` (created in T-002) and loaded from
`backend/.env` (or real environment variables). Every backend variable is read through
`app/core/config.py` (`Settings`) and validated at startup. Frontend variables must start with `VITE_`.
`RECEIPTS_DIR` is the private folder for receipt files (see Receipts).
`GEMINI_API_KEY` turns AI features on and `AI_DAILY_LIMIT` limits them per user (see AI features).
