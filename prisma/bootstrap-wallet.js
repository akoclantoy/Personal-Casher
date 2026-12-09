const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

      const userId = configuredUserId || randomUUID();
      const walletId = configuredWalletId || randomUUID();
      try {
        await tx.$executeRaw`
          INSERT INTO public.cashier_wallets (id, user_id, name, currency, opening_balance)
          VALUES (${walletId}::uuid, ${userId}::uuid, 'Primary Wallet', 'PHP', 0)
        `;
      } catch (error) {
        if (error?.code === "P2010" && error?.meta?.code === "23503") {
          throw new Error(
            "A foreign-key constraint still blocks cashier_wallets.user_id. Apply the auth-independent user-id migration with npm run db:deploy, then retry wallet initialization.",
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
