# Personal Casher

Personal Casher is a responsive personal wallet and cash-management app built with Next.js App Router, React, Prisma, Supabase PostgreSQL, Zod, date-fns, and Recharts. Money is stored and calculated in integer cents; the browser never receives database credentials.

## Architecture

- `app/` contains pages and Node.js Route Handlers.
- `components/` contains the responsive shell with a live local clock, transaction modal, and count-up balance.
- `hooks/useAutoRefresh.js` silently refreshes dashboard and transaction data every second, pauses while hidden, and refreshes when the tab becomes visible.
- `public/finance-background.svg` provides a subtle, high-contrast-safe visual background across the app.
- `lib/prisma.js` exposes one server-only Prisma client for serverless reuse.
- `lib/validators.js` defines Zod validation for API input.
- `prisma/schema.prisma` defines the Wallet and Transaction models.
- `prisma/migrations/` contains the SQL migration, including Transaction RLS.
- `prisma/seed.js` creates 20 realistic sample transactions.

Transaction creation checks and changes the balance inside one Prisma interactive transaction, and a row-level `FOR UPDATE` lock serializes balance mutations. Deletes recalculate running balances and the wallet balance in the same transaction.

## Local setup

1. Create a Supabase project.
2. Copy the project URI from **Database > Connect**.
3. Create `.env` from `.env.example`:
   - `DATABASE_URL`: Supavisor pooled connection, port `6543`, include `?pgbouncer=true&connection_limit=1`.
   - `DIRECT_URL`: direct connection, port `5432`.
   - Set `PERSONAL_CASHER_USERNAME` and `PERSONAL_CASHER_PASSWORD` for the one permitted account. Set `PERSONAL_CASHER_SESSION_SECRET` to at least 32 random characters; generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
4. Install dependencies:

```bash
npm install
```

5. Apply the migration and seed sample data:

```bash
npx prisma migrate dev
npm run db:bootstrap
npx prisma db seed
npm run dev
```

Open `http://localhost:3000`.

The app has a sign-in screen and no public registration flow. Keep the account password and session secret in server-only environment variables; never expose them with a `NEXT_PUBLIC_` prefix.

## Supabase pooler details

Prisma runtime queries use `DATABASE_URL`. Prisma migrations use `DIRECT_URL`. Keep both environment variables server-only. The direct connection may require IPv4-compatible routing in some local networks; Supabase IPv4 or the pooler is the fallback. If Vercel reports `P2024` or connection-limit exhaustion, confirm `pgbouncer=true&connection_limit=1` and `PrismaClient` remains singleton-backed.

## API

- `POST /api/auth/login` starts a seven-day signed, HTTP-only session for the configured single account; `POST /api/auth/logout` clears it.
- `GET /api/wallet?timezone=Asia/Manila`
- `GET /api/transactions`
- `POST /api/transactions`
- `PATCH /api/transactions/[id]`
- `DELETE /api/transactions/[id]`
- `GET /api/transactions/export`

All wallet and transaction API routes require a valid session and return JSON errors with HTTP status codes. Filtered transactions support `page`, `limit`, `type`, `category`, `from`, `to`, `search`, `sort`, and `order`.

## Vercel deployment

1. Push the repository to GitHub.
2. Import it into Vercel as a Next.js project.
3. Add `DATABASE_URL` and `DIRECT_URL` under Project Settings > Environment Variables.
4. Add `PERSONAL_CASHER_USERNAME`, `PERSONAL_CASHER_PASSWORD`, and `PERSONAL_CASHER_SESSION_SECRET` as server-only variables for each deployment environment. Use the single account's configured username/password and a unique random session secret of at least 32 characters. Do not prefix these with `NEXT_PUBLIC_`.
5. Leave the Vercel build command at its default. The `vercel-build` script uses `DIRECT_URL` to apply pending Prisma migrations. It safely baselines compatible existing Wallet/Transaction or `cashier_wallets`/`cashier_transactions` tables without renaming them or changing their data. When `public` has unrelated tables but no finance tables, it creates the app tables additively. Incompatible finance tables stop deployment without changing database objects or data.
6. The Vercel build creates a zero-balance `Primary Wallet` only when `cashier_wallets` is empty. It leaves existing wallets and transactions unchanged. The included migration removes only `user_id` foreign keys from the app's cashier tables to `auth.users`; this app uses its own single-account sign-in and does not require Supabase Auth users. No `PERSONAL_CASHER_USER_ID` is required. You may set it to any UUID to keep a stable internal owner ID when creating a new wallet.
7. If `cashier_wallets` contains more than one wallet, add `PERSONAL_CASHER_WALLET_ID` in Vercel with the UUID of the wallet this app should use. If there is exactly one wallet, the app selects it automatically, even if an old configured ID no longer exists. To find wallet IDs, run `SELECT id, name FROM public.cashier_wallets;` in the Supabase SQL Editor. For multiple wallets, update the Vercel variable to an ID from that query and redeploy; the app will not guess which wallet to use.
8. Deploy and open the generated URL.
9. Confirm the sign-in form opens, then verify the Dashboard can read the wallet and create a test transaction.

If migrations fail on Vercel, verify `DIRECT_URL` uses port `5432`, is not the pooled URL, and is available from Vercel. Runtime API requests use the pooled `DATABASE_URL`; both variables must be configured for each Vercel deployment environment. Never set the Supabase service-role key or direct credentials in `NEXT_PUBLIC_*` variables.

For a local environment, copy `.env.example` to `.env` and replace its database connection placeholders and sign-in values. Once configured, `npm run db:deploy` applies the migrations and `npm run db:bootstrap` initializes a wallet if needed. Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.

The Prisma install scripts for the locked `6.19.3` versions are approved in `package.json` so npm can install Prisma engines and generate the client. If Vercel still reports an unknown `cache-dir` npm config, remove that unsupported setting from the Vercel project environment; npm's supported setting is `cache`.

## Scripts

- `npm run dev` starts Next.js locally.
- `npm run build` creates a production build.
- `npm run lint` runs ESLint.
- `npm run db:migrate` creates and applies a development migration.
- `npm run db:deploy` applies migrations in production.
- `npm run db:bootstrap` creates a zero-balance Primary Wallet if no wallet exists.
- `npm run db:seed` loads sample transactions.

## Key design decisions

- Integer cents prevent floating-point balance drift.
- Server-side UTC timestamps are formatted in the browser's timezone.
- Wallet mutations are serialized at the database row and recalculated transactionally.
- Route validation uses Zod, while UI loading, empty, error, and confirmation states remain visible and accessible.
- The calculator uses a small safe parser with an explicit operator stack; it never calls `eval`.

## Future upgrades

- Supabase Auth and per-user wallets
- Multi-currency and multi-wallet support
- Budgets and category spending alerts
- Recurring transactions and scheduled transfers
- PWA offline cache and install prompt
