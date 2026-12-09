const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const entries = [
  ["IN", 450000, "Monthly salary"],
  ["OUT", 12500, "Market groceries"],
  ["OUT", 3200, "Train and jeepney"],
  ["OUT", 8900, "Electric bill"],
  ["IN", 25000, "Freelance project"],
  ["OUT", 4600, "Lunch with the team"],
  ["OUT", 1800, "Coffee"],
  ["OUT", 7400, "Household supplies"],
  ["OUT", 2600, "Ride share"],
  ["IN", 12000, "Cashback reward"],
  ["OUT", 22000, "Weekend dinner"],
  ["OUT", 5500, "Mobile plan"],
  ["OUT", 9800, "Running shoes"],
  ["IN", 5000, "Shared utilities"],
  ["OUT", 3500, "Bus pass"],
  ["OUT", 15000, "Savings transfer"],
  ["OUT", 6800, "Weekly groceries"],
  ["OUT", 4200, "Internet bill"],
  ["IN", 18000, "Weekend tutoring"],
  ["OUT", 2600, "Coffee beans"],
];

function storedType(values, type) {
  const aliases = type === "IN"
    ? ["in", "income", "deposit", "credit", "money_in"]
    : ["out", "expense", "withdrawal", "debit", "money_out"];
  return values.find(({ value }) => aliases.includes(String(value).trim().toLowerCase().replace(/[\s-]+/g, "_")))?.value
    || (type === "IN" ? "income" : "expense");
}

async function main() {
  const configuredId = process.env.PERSONAL_CASHER_WALLET_ID?.trim();
  const configuredUsername = process.env.PERSONAL_CASHER_USERNAME?.trim().toLowerCase();
  if (configuredId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(configuredId)) {
    throw new Error("PERSONAL_CASHER_WALLET_ID must be a UUID.");
  }

  let wallets;
  if (configuredId) {
    wallets = await prisma.$queryRaw`
      SELECT id::text AS id, user_id::text AS "userId"
      FROM public.cashier_wallets WHERE id = ${configuredId}::uuid LIMIT 1
    `;
  } else if (configuredUsername) {
    wallets = await prisma.$queryRaw`
      SELECT id::text AS id, user_id::text AS "userId"
      FROM public.cashier_wallets AS wallet
      JOIN public.personal_casher_accounts AS account ON account.id = wallet.user_id
      WHERE account.username_normalized = ${configuredUsername}
      ORDER BY wallet.created_at ASC, wallet.id ASC
      LIMIT 2
    `;
  } else {
    wallets = await prisma.$queryRaw`
      SELECT wallet.id::text AS id, wallet.user_id::text AS "userId"
      FROM public.cashier_wallets AS wallet
      JOIN public.personal_casher_accounts AS account ON account.id = wallet.user_id
      ORDER BY account.is_bootstrap DESC, account.created_at ASC, wallet.created_at ASC, wallet.id ASC
      LIMIT 2
    `;
  }

  if (!wallets.length) throw new Error("No wallet exists in public.cashier_wallets.");
  if (!configuredId && wallets.length > 1) {
    throw new Error("Multiple account wallets exist. Set PERSONAL_CASHER_USERNAME to select an account or PERSONAL_CASHER_WALLET_ID to select a wallet.");
  }

  const wallet = wallets[0];
  const [existingSeed, storedTypes] = await Promise.all([
    prisma.$queryRaw`
      SELECT id FROM public.cashier_transactions
      WHERE user_id IS NOT DISTINCT FROM ${wallet.userId}::uuid
        AND wallet_id = ${wallet.id}::uuid
        AND description LIKE 'Personal Casher demo: %'
      LIMIT 1
    `,
    prisma.$queryRaw`
      SELECT DISTINCT transaction_type AS value
      FROM public.cashier_transactions
      WHERE user_id IS NOT DISTINCT FROM ${wallet.userId}::uuid
        AND transaction_type IS NOT NULL
    `,
  ]);
  if (existingSeed.length) {
    console.log("Demo transactions already exist; no data was changed.");
    return;
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM public.cashier_wallets WHERE id = ${wallet.id}::uuid FOR UPDATE
    `;
    for (const [index, [type, amountCents, description]] of entries.entries()) {
      const occurredAt = new Date(now.getTime() - (entries.length - index) * 31 * 60 * 60 * 1000);
      const transactionType = storedType(storedTypes, type);
      await tx.$executeRaw`
        INSERT INTO public.cashier_transactions
          (user_id, wallet_id, transaction_type, amount, description, occurred_at)
        VALUES (
          ${wallet.userId}::uuid,
          ${wallet.id}::uuid,
          ${transactionType},
          ${amountCents}::numeric / 100,
          ${`Personal Casher demo: ${description}`},
          ${occurredAt}
        )
      `;
    }
  });

  console.log(`Seeded ${entries.length} demo transactions for wallet ${wallet.id}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
