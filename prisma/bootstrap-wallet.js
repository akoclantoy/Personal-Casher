const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

async function main() {
  const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DIRECT_URL or DATABASE_URL is required to initialize the default wallet.");
  }

  const configuredWalletId = process.env.PERSONAL_CASHER_WALLET_ID?.trim();
  const configuredUserId = process.env.PERSONAL_CASHER_USER_ID?.trim();
  if (configuredWalletId && !uuidPattern.test(configuredWalletId)) {
    throw new Error("PERSONAL_CASHER_WALLET_ID must be a UUID.");
  }
  if (configuredUserId && !uuidPattern.test(configuredUserId)) {
    throw new Error("PERSONAL_CASHER_USER_ID must be a UUID.");
  }

  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const [lock] = await tx.$queryRaw`
        SELECT pg_try_advisory_xact_lock(
          hashtext('personal-casher'),
          hashtext('bootstrap-wallet')
        ) AS acquired
      `;
      if (!lock?.acquired) {
        throw new Error("Another wallet initialization is in progress. Retry the deployment.");
      }

      const [existingWallet] = await tx.$queryRaw`
        SELECT id FROM public.cashier_wallets LIMIT 1
      `;
      if (existingWallet) return "exists";

      const userReferences = await tx.$queryRaw`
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
          AND tc.table_name = 'cashier_wallets'
          AND tc.constraint_type = 'FOREIGN KEY'
          AND kcu.column_name = 'user_id'
      `;

      if (userReferences.length > 1) {
        throw new Error("cashier_wallets.user_id has multiple foreign keys; initialize a wallet manually.");
      }

      let userId = configuredUserId || randomUUID();
      if (userReferences.length) {
        const { schema_name, table_name, id_column } = userReferences[0];
        const table = `${quoteIdentifier(schema_name)}.${quoteIdentifier(table_name)}`;
        const column = quoteIdentifier(id_column);

        if (!configuredUserId) {
          const users = await tx.$queryRawUnsafe(
            `SELECT ${column}::text AS id FROM ${table} ORDER BY ${column} LIMIT 2`,
          );
          if (users.length === 1 && users[0].id) userId = users[0].id;
          else {
            throw new Error(
              `cashier_wallets.user_id references ${schema_name}.${table_name}; set PERSONAL_CASHER_USER_ID to an existing user UUID before initializing the wallet.`,
            );
          }
        } else {
          const userRows = await tx.$queryRawUnsafe(
            `SELECT EXISTS (SELECT 1 FROM ${table} WHERE ${column} = $1::uuid) AS exists`,
            userId,
          );
          if (!userRows[0]?.exists) {
            throw new Error("PERSONAL_CASHER_USER_ID does not match an existing user record.");
          }
        }
      }

      const walletId = configuredWalletId || randomUUID();
      await tx.$executeRaw`
        INSERT INTO public.cashier_wallets (id, user_id, name, currency, opening_balance)
        VALUES (${walletId}::uuid, ${userId}::uuid, 'Primary Wallet', 'PHP', 0)
      `;
      return "created";
    });

    console.log(result === "created"
      ? "Created the default Primary Wallet in public.cashier_wallets."
      : "A cashier wallet already exists; no wallet data was changed.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
