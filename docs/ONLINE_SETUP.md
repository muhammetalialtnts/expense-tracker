# Put the test version online

How to run Hesapça on Vercel (website and API) and Supabase (database and receipt files), both on their
free plans. It takes about half an hour.

**This is a test version.** Ask people not to enter real financial details, and leave the AI features off:
on Gemini's free plan Google may use what people enter, and people may read it.

## Before you start

- The app runs on your own computer ([README](../README.md#run-it-on-your-computer)).
- The **Vercel account must belong to the owner of this repository**. With a private repository, Vercel's
  free plan only deploys commits written by the owner of the Vercel account.
- Keep passwords and keys in a password manager. Never put them in the code, a pull request or a chat.

## 1. Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard). Choose the region
   **Central EU (Frankfurt)**: the API runs there too. Let it generate a database password and save it.
   Use only letters and digits if you choose your own.
2. Open **Integrations → Data API → Settings** and turn the Data API **off**. The app doesn't use it.
3. Open **Storage**, create a bucket named `receipts`, and leave **Public bucket** off.
4. Click **Connect** at the top and copy two addresses. Put your database password in both, in place of
   `[YOUR-PASSWORD]`:
   - **Session pooler** (port 5432), for step 2
   - **Transaction pooler** (port 6543), for step 3
5. Also note the **project URL** (`https://….supabase.co`) and a **secret key** (under API keys). The
   secret key opens everything in the project, so it only goes into Vercel.

## 2. Create the tables

On your own computer, create the file `backend/.env.online` (git ignores it) with one line, the
**session pooler** address:

```
DATABASE_URL=postgresql://...:5432/postgres
```

Then run in `backend/`:

```bash
uv run --env-file .env.online alembic upgrade head
```

Repeat this command **before** you merge anything that adds a migration.

## 3. Vercel

1. Sign in at [vercel.com](https://vercel.com) with the repository owner's GitHub account, on the free
   Hobby plan.
2. **Add New → Project**, give Vercel access to this repository only, and import it. Leave the root
   directory as it is; `vercel.json` describes the rest.
3. Add these environment variables, for **Production** only. A preview of a pull request then can't reach
   the real data.

| Name | Value |
|---|---|
| `ENVIRONMENT` | `production` |
| `FRONTEND_ORIGIN` | the address of the site, e.g. `https://hesapca.vercel.app` |
| `DATABASE_URL` | the **transaction pooler** address (port 6543) |
| `DATABASE_TRANSACTION_POOLER` | `true` |
| `CLIENT_IP_HEADER` | `X-Real-IP` |
| `SCHEDULER_ENABLED` | `false` |
| `RECURRING_JOB_ENABLED` | `true` |
| `CRON_SECRET` | a long random text, see below |
| `SUPABASE_URL` | the project URL |
| `SUPABASE_SECRET_KEY` | the secret key |
| `SUPABASE_PUBLISHABLE_KEY` | the publishable key (under API keys). With it, open apps show changes right away |
| `RECEIPT_MAX_MB` | `4` |
| `EVDS_API_KEY` | optional, for exchange rates |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | optional, for emails: a mail service's SMTP details (port `587` or `465`) |
| `EMAIL_FROM` | with the four above: the sender, an address the mail service has verified |

Don't add `GEMINI_API_KEY`: without it the AI features stay off for everyone.

Make a random `CRON_SECRET` with:

```bash
uv run python -c "import secrets; print(secrets.token_urlsafe(32))"
```

4. Click **Deploy**. If the site gets another address than you expected, correct `FRONTEND_ORIGIN` and
   deploy again.

From then on Vercel puts every merge to `main` online by itself.

## 4. Check that it works

- `https://<your site>/api/v1/health` shows `"database":"ok"`.
- Create an account with a made-up name, add an account and an expense, and reload a page such as
  `/transactions`.
- Sign in on an iPhone or in Safari.
- Attach a small photo to an expense and open it again. It also shows up in the `receipts` bucket.
- In Vercel, under **Settings → Cron Jobs**, run `/api/v1/scheduled-jobs/run` once. The log shows `200`.

## Good to know

- Recurring payments and exchange rates are updated once a day, around 03:00–04:00 UTC.
- Supabase pauses a free project after about a week of low activity. The daily job should prevent that,
  but there is no guarantee. You can resume a paused project from its dashboard.
- The free database holds 500 MB. Supabase's free plan has no backups you can restore, so don't keep
  anything important here.
- To take everything offline, delete the project in Vercel. To delete the data, delete the Supabase project.

## If something goes wrong

| What you see | What to check |
|---|---|
| The health page shows an error | `DATABASE_URL`: the password, and port 6543 |
| "prepared statement" errors in the log | `DATABASE_TRANSACTION_POOLER` must be `true` |
| `relation … does not exist` in the log | Step 2 was skipped, or a new migration is missing |
| A deployment is blocked because of its author | The Vercel account must be the repository owner's |
| Receipts fail, everything else works | The bucket's name, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` |
| There are no exchange rates | `EVDS_API_KEY` is missing, or was added after the last deployment (deploy again). Rates only arrive with the daily job: run it once under **Settings → Cron Jobs** |
| Changes only show up after a minute | `SUPABASE_PUBLISHABLE_KEY` is missing, or was added after the last deployment. In Supabase, **Realtime → Settings** must allow public access. The log says "Live update was not sent" when Supabase refuses |
| The daily job shows `401` | `CRON_SECRET` was added after the last deployment: deploy again |
