# Hesapça

[Türkçe](README.tr.md)

See your subscriptions and spending in one place: what you pay for, and when the next payment is due.
Hesapça is a web app in English and Turkish that runs on your own computer.

![Dashboard with income, expenses, spending by category and budgets](docs/images/dashboard-en.png)

## What it does

- **Subscriptions:** pick a known service or add your own, see the cost per month and year, and get told
  before a renewal and when a listed price changes.
- **Transactions:** expenses, income and transfers between your accounts, with categories, tags, filters,
  receipt photos and a CSV download.
- **Recurring payments:** rent, bills or a salary, added by the app on the day or as a reminder.
- **Budgets and savings goals:** a monthly limit per category with warnings, and goals to save for.
- **Household:** split expenses with the people you live with and see who owes whom.
- **Reports:** charts and totals, in one currency if you like (rates of the central bank of Türkiye).
- **AI, only if you turn it on:** ask about your money, read receipts, add an expense with one sentence,
  search in your own words, and get a monthly summary.

| Subscriptions | Transactions |
|---|---|
| ![Subscriptions with their cost per month and year](docs/images/subscriptions-en.png) | ![List of transactions with filters](docs/images/transactions-en.png) |

All names and amounts in the pictures are made up.

## Run it on your computer

### 1. Install what it needs

- [Git](https://git-scm.com/)
- [PostgreSQL](https://www.postgresql.org/download/), the database. Remember the password you choose for
  the `postgres` user.
- [uv](https://docs.astral.sh/uv/getting-started/installation/), which also installs Python 3.12
- [Node.js](https://nodejs.org/) 22 or newer, then pnpm: `npm install -g pnpm`

### 2. Get the code and set up the database

```bash
git clone https://github.com/muhammetalialtnts/expense-tracker.git
cd expense-tracker/backend
uv sync
```

Copy `backend/.env.example` to `backend/.env`. In the copy, replace `CHANGE_ME` in `POSTGRES_ADMIN_URL`
with your `postgres` password. Then, still in `backend`:

```bash
uv run python scripts/create_dbs.py
uv run alembic upgrade head
```

### 3. Start it

You need two terminals.

```bash
# Terminal 1, in backend/
uv run uvicorn app.main:app --reload
```

```bash
# Terminal 2, in frontend/
pnpm install
pnpm dev
```

Open http://localhost:5173 and create an account. The API describes itself at http://localhost:8000/docs.

### 4. After getting newer code

```bash
git pull
cd backend && uv sync && uv run alembic upgrade head
cd ../frontend && pnpm install
```

To put a test version online, see [docs/ONLINE_SETUP.md](docs/ONLINE_SETUP.md).

## Settings

Everything is set in `backend/.env`; `backend/.env.example` explains each line. Never share or commit
`backend/.env`. These are the ones you may want to change:

| Setting | What it is for | Needed? |
|---|---|---|
| `POSTGRES_ADMIN_URL` | Used once, to create the databases | Yes |
| `DATABASE_URL` | The database the app uses | Yes, the example works |
| `TEST_DATABASE_URL` | A separate database for the tests; keep nothing of yours in it | Yes, the example works |
| `RECURRING_JOB_ENABLED` | Adds due recurring payments by itself | No, on in the example |
| `EVDS_API_KEY` | Exchange rates. Free key from [EVDS](https://evds3.tcmb.gov.tr) | No |
| `GEMINI_API_KEY` | AI features. Key from [Google AI Studio](https://aistudio.google.com) | No |
| `AI_DAILY_LIMIT` | AI uses per person per day | No, 50 |
| `RECEIPTS_DIR` | Where receipt files are kept. Back it up together with the database | No |

**About AI and privacy:** the features are off until each person turns them on in Settings. What they need
is then sent to Google. On Gemini's free plan Google may use it to improve its products, and people may
read it.

## How the code is organised

| Folder | What is in it |
|---|---|
| `backend/app/modules/` | One folder per feature: HTTP routes, business rules, database queries |
| `backend/app/domain/` | Pure calculations with money, dates and schedules |
| `backend/alembic/` | Changes to the database structure |
| `frontend/src/features/` | One folder per feature: pages, components and API calls |
| `frontend/e2e/` | Tests that use the whole app in a browser |
| `docs/` | [ARCHITECTURE.md](docs/ARCHITECTURE.md) has the details: data model, API rules and decisions |

Built with PostgreSQL, Python, FastAPI and SQLAlchemy, and with React, TypeScript, Vite and shadcn/ui.

## Checks

```bash
# in backend/
uv run ruff check . && uv run ruff format --check . && uv run mypy app scripts && uv run pytest

# in frontend/
pnpm lint && pnpm typecheck && pnpm format:check && pnpm test && pnpm build
```

The end-to-end tests need a separate, empty database, so that they never touch your data. Create one, give
its address in `E2E_DATABASE_URL` (the same form as `DATABASE_URL`), then run in `frontend/`:

```bash
pnpm exec playwright install chromium   # once
pnpm test:e2e
```

GitHub runs all of these on every pull request.

## How this project is built

AI agents write the code and a human reviews and merges it. [AGENTS.md](AGENTS.md) has the rules they
follow, and [TASKS.md](TASKS.md) is the task board. To start an agent, run `claude` or `gemini` in this
folder and say:

> Read AGENTS.md and TASKS.md, sync with GitHub, then pick and complete the next available task.
