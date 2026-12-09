import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api";
import { builtInCategories } from "@/lib/categories";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export async function ensureAccountWallet(db, accountId) {
  await db.$queryRaw`
    SELECT pg_advisory_xact_lock(
      hashtext('personal-casher'),
      hashtext('account-wallet-initialization')
    ) IS NULL AS locked
  `;

  let wallets = await db.$queryRaw`
    SELECT id::text AS id
    FROM public.cashier_wallets
    WHERE user_id = ${accountId}::uuid
    ORDER BY created_at ASC, id ASC
    LIMIT 1
  `;
  if (wallets.length) return wallets[0].id;

  const [{ accountCount }] = await db.$queryRaw`
    SELECT COUNT(*)::int AS "accountCount"
    FROM public.personal_casher_accounts
  `;
  if (accountCount === 1) {
    await db.$executeRaw`
      UPDATE public.cashier_wallets AS wallet
      SET user_id = ${accountId}::uuid
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.personal_casher_accounts AS account
        WHERE account.id = wallet.user_id
      )
    `;
    wallets = await db.$queryRaw`
      SELECT id::text AS id
      FROM public.cashier_wallets
      WHERE user_id = ${accountId}::uuid
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    `;
    if (wallets.length) {
      return wallets[0].id;
    }
  }

  const [wallet] = await db.$queryRaw`
    INSERT INTO public.cashier_wallets (user_id, name, currency, opening_balance)
    VALUES (${accountId}::uuid, 'Primary Wallet', 'PHP', 0)
    RETURNING id::text AS id
  `;
  return wallet.id;
}

export async function getActiveWallet(db, accountId) {
  const configuredId = process.env.PERSONAL_CASHER_WALLET_ID?.trim();
  if (configuredId) {
    if (!uuidPattern.test(configuredId)) {
      throw new ApiError(500, "PERSONAL_CASHER_WALLET_ID must be a UUID.");
    }

    const [configuredWallet] = await db.$queryRaw`
      SELECT id::text AS id, user_id::text AS "userId",
        COALESCE(name, 'Wallet') AS name, UPPER(COALESCE(NULLIF(currency, ''), 'PHP')) AS currency,
        ROUND(COALESCE(opening_balance, 0) * 100)::bigint AS "openingBalanceCents"
      FROM public.cashier_wallets
      WHERE id = ${configuredId}::uuid AND user_id = ${accountId}::uuid
      LIMIT 1
    `;
    if (configuredWallet) return configuredWallet;
  }

  const wallets = await db.$queryRaw`
    SELECT id::text AS id, user_id::text AS "userId",
      COALESCE(name, 'Wallet') AS name, UPPER(COALESCE(NULLIF(currency, ''), 'PHP')) AS currency,
      ROUND(COALESCE(opening_balance, 0) * 100)::bigint AS "openingBalanceCents"
    FROM public.cashier_wallets
    WHERE user_id = ${accountId}::uuid
    ORDER BY created_at ASC, id ASC
    LIMIT 2
  `;
  if (!wallets.length) {
    throw new ApiError(503, "No wallet is assigned to this account. Sign out and sign in again to initialize it.");
  }
  if (wallets.length > 1) {
    throw new ApiError(503, "Multiple wallets are assigned to this account. Set PERSONAL_CASHER_WALLET_ID to one of this account's wallet IDs.");
  }
  return wallets[0];
}

async function getCategorySpec(db) {
  const references = await db.$queryRaw`
    SELECT ccu.table_schema AS schema_name, ccu.table_name, ccu.column_name AS id_column
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_catalog = tc.constraint_catalog
      AND kcu.constraint_schema = tc.constraint_schema
      AND kcu.constraint_name = tc.constraint_name
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_catalog = tc.constraint_catalog
      AND ccu.constraint_schema = tc.constraint_schema
      AND ccu.constraint_name = tc.constraint_name
    WHERE tc.constraint_schema = 'public'
      AND tc.table_name = 'cashier_transactions'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'category_id'
  `;
  let reference = references[0];

  if (!reference) {
    const [fallback] = await db.$queryRaw`
      SELECT 'public' AS schema_name, 'cashier_categories' AS table_name, 'id' AS id_column
      WHERE to_regclass('public.cashier_categories') IS NOT NULL
    `;
    reference = fallback;
  }
  if (!reference) return null;

  const columns = await db.$queryRaw`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = ${reference.schema_name}
      AND table_name = ${reference.table_name}
  `;
  const columnNames = new Set(columns.map(({ column_name }) => column_name));
  const nameColumn = ["name", "label", "title", "category_name"].find((name) => columnNames.has(name));
  if (!columnNames.has(reference.id_column)) return null;

  return {
    ...reference,
    nameColumn: nameColumn || reference.id_column,
    hasUserId: columnNames.has("user_id"),
  };
}

export async function getCategoryOptions(db, userId) {
  const spec = await getCategorySpec(db);
  if (!spec) return builtInCategories.map((name) => ({ id: name, name }));

  const table = `${quoteIdentifier(spec.schema_name)}.${quoteIdentifier(spec.table_name)}`;
  const idColumn = quoteIdentifier(spec.id_column);
  const nameColumn = quoteIdentifier(spec.nameColumn);
  const userFilter = spec.hasUserId
    ? `WHERE (${quoteIdentifier("user_id")} = $1::uuid OR ${quoteIdentifier("user_id")} IS NULL)`
    : "";
  const rows = spec.hasUserId
    ? await db.$queryRawUnsafe(
      `SELECT ${idColumn}::text AS id, ${nameColumn}::text AS name FROM ${table} ${userFilter} ORDER BY ${nameColumn}`,
      userId,
    )
    : await db.$queryRawUnsafe(
      `SELECT ${idColumn}::text AS id, ${nameColumn}::text AS name FROM ${table} ORDER BY ${nameColumn}`,
    );

  const names = new Set(builtInCategories.map((name) => name.toLocaleLowerCase()));
  return [
    ...builtInCategories.map((name) => ({ id: name, name })),
    ...rows
      .filter(({ name }) => !names.has(name.trim().toLocaleLowerCase()))
      .map(({ name }) => ({ id: name, name })),
  ];
}

export async function resolveCategoryName(db, userId, value) {
  if (!value) return null;
  const categories = await getCategoryOptions(db, userId);
  const normalized = value.trim().toLocaleLowerCase();
  const match = categories.find(({ id, name }) =>
    id === value || name.trim().toLocaleLowerCase() === normalized);
  if (!match) throw new ApiError(400, "Select a category that exists for this wallet.");
  return match.name;
}

function normalizeType(transaction, walletId) {
  const value = String(transaction.transactionType || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (transaction.destinationWalletId === walletId && transaction.walletId !== walletId) return "IN";
  if (["in", "income", "deposit", "credit", "money_in", "transfer_in"].includes(value)) return "IN";
  if (["out", "expense", "withdrawal", "debit", "money_out", "transfer_out"].includes(value)) return "OUT";
  if (["transfer", "internal_transfer"].includes(value)) {
    return transaction.walletId === walletId ? "OUT" : "IN";
  }
  throw new ApiError(500, `Unsupported transaction type in cashier_transactions: ${transaction.transactionType || "(empty)"}.`);
}

export async function getWalletLedger(db, wallet, categories) {
  const rows = await db.$queryRaw`
    SELECT id::text AS id, user_id::text AS "userId",
      wallet_id::text AS "walletId", destination_wallet_id::text AS "destinationWalletId",
      category_id::text AS "categoryId", category AS "categoryName",
      transaction_type AS "transactionType",
      ABS(ROUND(COALESCE(amount, 0) * 100))::bigint AS "amountCents",
      COALESCE(description, '') AS description,
      COALESCE(occurred_at, created_at) AS "createdAt"
    FROM public.cashier_transactions
    WHERE user_id IS NOT DISTINCT FROM ${wallet.userId}::uuid
      AND (wallet_id = ${wallet.id}::uuid OR destination_wallet_id = ${wallet.id}::uuid)
    ORDER BY COALESCE(occurred_at, created_at) ASC, created_at ASC, id ASC
  `;
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  let balance = BigInt(wallet.openingBalanceCents);

  return rows.map((row) => {
    const type = normalizeType(row, wallet.id);
    const amountCents = BigInt(row.amountCents);
    balance += type === "IN" ? amountCents : -amountCents;
    return {
      id: row.id,
      type,
      amountCents,
      balanceAfterCents: balance,
      description: row.description,
      categoryId: row.categoryId,
      category: row.categoryName || (row.categoryId ? categoryNames.get(row.categoryId) || row.categoryId : null),
      createdAt: row.createdAt,
    };
  });
}

export async function getStoredTransactionType(db, userId, type) {
  const candidates = type === "IN"
    ? ["in", "income", "deposit", "credit", "money_in"]
    : ["out", "expense", "withdrawal", "debit", "money_out"];
  const rows = await db.$queryRaw`
    SELECT DISTINCT transaction_type AS value
    FROM public.cashier_transactions
    WHERE user_id IS NOT DISTINCT FROM ${userId}::uuid
      AND transaction_type IS NOT NULL
  `;
  const existing = rows.find(({ value }) =>
    candidates.includes(String(value).trim().toLowerCase().replace(/[\s-]+/g, "_")));
  if (existing) return existing.value;

  const constraints = await db.$queryRaw`
    SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE conrelid = 'public.cashier_transactions'::regclass
      AND contype = 'c'
  `;
  const constrainedValues = constraints.flatMap(({ definition }) =>
    Array.from(definition.matchAll(/'((?:[^']|'')+)'/g), (match) => match[1].replaceAll("''", "'")));
  const constrained = constrainedValues.find((value) =>
    candidates.includes(value.trim().toLowerCase().replace(/[\s-]+/g, "_")));
  if (constrained) return constrained;
  return type === "IN" ? "income" : "expense";
}

export function newTransactionId() {
  return randomUUID();
}

export function serializeCashierTransaction(transaction) {
  return {
    ...transaction,
    amountCents: transaction.amountCents.toString(),
    balanceAfterCents: transaction.balanceAfterCents.toString(),
  };
}
