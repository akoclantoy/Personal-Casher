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
        SELECT reference_schema.nspname AS schema_name,
          reference_table.relname AS table_name,
          reference_column.attname AS id_column
        FROM pg_constraint foreign_key
        JOIN pg_class source_table
          ON source_table.oid = foreign_key.conrelid
        JOIN pg_namespace source_schema
          ON source_schema.oid = source_table.relnamespace
        JOIN LATERAL unnest(foreign_key.conkey) WITH ORDINALITY AS source_key(attnum, ordinality)
          ON TRUE
        JOIN pg_attribute source_column
          ON source_column.attrelid = source_table.oid
          AND source_column.attnum = source_key.attnum
        JOIN LATERAL unnest(foreign_key.confkey) WITH ORDINALITY AS reference_key(attnum, ordinality)
          ON reference_key.ordinality = source_key.ordinality
        JOIN pg_class reference_table
          ON reference_table.oid = foreign_key.confrelid
        JOIN pg_namespace reference_schema
          ON reference_schema.oid = reference_table.relnamespace
        JOIN pg_attribute reference_column
          ON reference_column.attrelid = reference_table.oid
          AND reference_column.attnum = reference_key.attnum
        WHERE foreign_key.contype = 'f'
          AND source_schema.nspname = 'public'
          AND source_table.relname = 'cashier_wallets'
          AND source_column.attname = 'user_id'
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
          else if (users.length === 0) {
            throw new Error(
              `No user exists in ${schema_name}.${table_name}. Create an Auth user, set PERSONAL_CASHER_USER_ID to its UUID in Vercel, and redeploy.`,
            );
          } else {
            throw new Error(
              `Multiple users exist in ${schema_name}.${table_name}. Set PERSONAL_CASHER_USER_ID to the intended user's ${id_column} UUID in Vercel, then redeploy.`,
            );
          }
        } else {
          const userRows = await tx.$queryRawUnsafe(
            `SELECT EXISTS (SELECT 1 FROM ${table} WHERE ${column} = $1::uuid) AS exists`,
            userId,
          );
          if (!userRows[0]?.exists) {
            throw new Error(
              `PERSONAL_CASHER_USER_ID does not match an existing user at ${schema_name}.${table_name}.${id_column}.`,
            );
          }
        }
      }

      const walletId = configuredWalletId || randomUUID();
      try {
        await tx.$executeRaw`
          INSERT INTO public.cashier_wallets (id, user_id, name, currency, opening_balance)
          VALUES (${walletId}::uuid, ${userId}::uuid, 'Primary Wallet', 'PHP', 0)
        `;
      } catch (error) {
        if (error?.code === "P2010" &&
            error?.meta?.code === "23503" &&
            String(error.meta.message).includes("cashier_wallets_user_id_fkey")) {
          throw new Error(
            "The default wallet needs an existing auth user. Set PERSONAL_CASHER_USER_ID to the referenced user's UUID in Vercel and redeploy.",
          );
        }
        throw error;
      }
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
