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
- Each signed-in account has its own wallet and transaction history; wallet access is scoped to the verified account in the session.

Transaction creation checks and changes the balance inside one Prisma interactive transaction, and a row-level `FOR UPDATE` lock serializes balance mutations. Deletes recalculate running balances and the wallet balance in the same transaction.

## Local setup

1. Create a Supabase project.
2. Copy the project URI from **Database > Connect**.
3. Create `.env` from `.env.example`:
   - `DATABASE_URL`: Supavisor pooled connection, port `6543`, include `?pgbouncer=true&connection_limit=1`.
   - `DIRECT_URL`: direct connection, port `5432`.
   - To initialize the existing `Lantoy` account, set `PERSONAL_CASHER_USERNAME` and `PERSONAL_CASHER_PASSWORD` to its credentials. The account is created in the database on the first sign-in or signup request. `PERSONAL_CASHER_SESSION_SECRET` is optional; when omitted, the app derives a signing key from the server-only database URL.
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

Anyone can register a username and password. Each account receives a separate wallet and can view, add, edit, or delete only its own transactions. Passwords are stored as salted scrypt hashes. Keep the initial account credentials, database URLs, and any optional session secret in server-only environment variables; never expose them with a `NEXT_PUBLIC_` prefix.

The account-isolation migration preserves existing shared wallet data by assigning it to the bootstrap account, or otherwise the earliest registered account. Other existing accounts receive a new empty wallet. If the migration runs before any account exists, the first account to sign in or register claims the pre-existing wallet and its records.

The display currency preference converts stored PHP amounts using the configured rates (USD 64.08 PHP, EUR 69.69 PHP, JPY 0.40 PHP per unit). Transaction amounts entered while another currency is selected are converted back to PHP before they are saved. The transaction category choices are Foods, Appliances, Utang, Tung, Abuloy, Hatag, Profit, Expenses, and Other.

## Supabase pooler details

Prisma runtime queries use `DATABASE_URL`. Prisma migrations use `DIRECT_URL`. Keep both environment variables server-only. The direct connection may require IPv4-compatible routing in some local networks; Supabase IPv4 or the pooler is the fallback. If Vercel reports `P2024` or connection-limit exhaustion, confirm `pgbouncer=true&connection_limit=1` and `PrismaClient` remains singleton-backed.

## API

- `POST /api/auth/signup` creates a username and password and starts a 30-day signed, HTTP-only session; `POST /api/auth/login` signs in an existing account; `POST /api/auth/logout` clears the session.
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
4. To initialize the existing `Lantoy` account, add `PERSONAL_CASHER_USERNAME` and `PERSONAL_CASHER_PASSWORD` as server-only variables for each deployment environment. Set them to the intended credentials before the first sign-in/signup so the account is reserved and created automatically. `PERSONAL_CASHER_SESSION_SECRET` is optional; when omitted, a signing key is derived from `DATABASE_URL`. Do not prefix any credentials or database URLs with `NEXT_PUBLIC_`.
5. Leave the Vercel build command at its default. The `vercel-build` script uses `DIRECT_URL` to apply pending Prisma migrations, including creation of the account table. It safely baselines compatible existing Wallet/Transaction or `cashier_wallets`/`cashier_transactions` tables without renaming them. When `public` has unrelated tables but no finance tables, it creates the app tables additively. Incompatible finance tables stop deployment without changing database objects or data.
6. The Vercel build creates a zero-balance `Primary Wallet` when no wallet exists. Existing shared wallet and transaction data is assigned to the bootstrap account, or otherwise the earliest registered account; all other existing accounts get empty wallets. If there are no accounts yet, the first account to sign in or register claims the existing wallet. The migration removes `user_id` foreign keys to `auth.users` and binds cashier wallet ownership to Personal Casher accounts instead.
7. `PERSONAL_CASHER_WALLET_ID` is only needed if one account has multiple legacy wallets; it must identify a wallet belonging to that account. New accounts automatically receive their own `Primary Wallet`.
8. Deploy and open the generated URL.
9. Sign in with the initialized account or create a new account. Each account sees only its own wallet and transaction history.

If migrations fail on Vercel, verify `DIRECT_URL` uses port `5432`, is not the pooled URL, and is available from Vercel. Runtime API requests use the pooled `DATABASE_URL`; both variables must be configured for each Vercel deployment environment. Never set the Supabase service-role key or direct credentials in `NEXT_PUBLIC_*` variables.

For a local environment, copy `.env.example` to `.env` and replace its database connection placeholders and optional initial account credentials. Once configured, `npm run db:deploy` applies the migrations and `npm run db:bootstrap` initializes a wallet if needed.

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

- Supabase Auth
- Multi-currency and multi-wallet support
- Budgets and category spending alerts
- Recurring transactions and scheduled transfers
- PWA offline cache and install prompt
