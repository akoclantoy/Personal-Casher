const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const entries = [
  ["IN", 450000, "Monthly salary", "Salary"],
  ["OUT", 12500, "Market groceries", "Food"],
  ["OUT", 3200, "Train and jeepney", "Transport"],
  ["OUT", 8900, "Electric bill", "Bills"],
  ["IN", 25000, "Freelance project", "Other"],
  ["OUT", 4600, "Lunch with the team", "Food"],
  ["OUT", 1800, "Coffee", "Food"],
  ["OUT", 7400, "Household supplies", "Shopping"],
  ["OUT", 2600, "Ride share", "Transport"],
  ["IN", 12000, "Cashback reward", "Other"],
  ["OUT", 22000, "Weekend dinner", "Food"],
  ["OUT", 5500, "Mobile plan", "Bills"],
  ["OUT", 9800, "Running shoes", "Shopping"],
  ["IN", 5000, "Shared utilities", "Other"],
  ["OUT", 3500, "Bus pass", "Transport"],
  ["OUT", 15000, "Savings transfer", "Savings"],
  ["OUT", 6800, "Weekly groceries", "Food"],
  ["OUT", 4200, "Internet bill", "Bills"],
  ["IN", 18000, "Weekend tutoring", "Other"],
  ["OUT", 2600, "Coffee beans", "Food"],
];

async function main() {
  const wallet = await prisma.wallet.upsert({
    where: { id: "primary" },
    update: { balanceCents: 0n },
    create: { id: "primary", balanceCents: 0n },
  });

  await prisma.transaction.deleteMany({ where: { walletId: wallet.id } });
  let balance = 0n;
  const now = new Date();

  for (const [index, [type, amount, description, category]] of entries.entries()) {
    const amountCents = BigInt(amount);
    balance += type === "IN" ? amountCents : -amountCents;
    const createdAt = new Date(now.getTime() - (entries.length - index) * 31 * 60 * 60 * 1000);

    await prisma.transaction.create({
      data: {
        walletId: wallet.id,
        type,
        amountCents,
        balanceAfterCents: balance,
        description,
        category,
        createdAt,
      },
    });
  }

  await prisma.wallet.update({ where: { id: wallet.id }, data: { balanceCents: balance } });
  console.log(`Seeded ${entries.length} transactions. Balance: ${balance} cents.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());