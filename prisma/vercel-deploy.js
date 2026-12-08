const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const baselineMigration = "20261209000000_init";
const expectedColumns = [
  ["Wallet", "id", "text", "text", null, null, "NO", "'primary'::text"],
  ["Wallet", "balance_cents", "bigint", "int8", null, null, "NO", "0"],
  ["Wallet", "created_at", "timestamp without time zone", "timestamp", null, 3, "NO", "CURRENT_TIMESTAMP"],
  ["Wallet", "updated_at", "timestamp without time zone", "timestamp", null, 3, "NO", null],
  ["Transaction", "id", "text", "text", null, null, "NO", null],
  ["Transaction", "wallet_id", "text", "text", null, null, "NO", null],
  ["Transaction", "type", "USER-DEFINED", "TransactionType", null, null, "NO", null],
  ["Transaction", "amount_cents", "bigint", "int8", null, null, "NO", null],
  ["Transaction", "balance_after_cents", "bigint", "int8", null, null, "NO", null],
  ["Transaction", "description", "character varying", "varchar", 200, null, "NO", "''::character varying"],
  ["Transaction", "category", "character varying", "varchar", 40, null, "YES", null],
  ["Transaction", "created_at", "timestamp without time zone", "timestamp", null, 3, "NO", "CURRENT_TIMESTAMP"],
  ["Transaction", "updated_at", "timestamp without time zone", "timestamp", null, 3, "NO", null],
];
const expectedCashierColumns = [
  ["cashier_wallets", "id", "uuid", "uuid"],
  ["cashier_wallets", "user_id", "uuid", "uuid"],
  ["cashier_wallets", "name", "text", "text"],
  ["cashier_wallets", "currency", "text", "text"],
  ["cashier_wallets", "opening_balance", "numeric", "numeric"],
  ["cashier_wallets", "created_at", "timestamp with time zone", "timestamptz"],
  ["cashier_transactions", "id", "uuid", "uuid"],
  ["cashier_transactions", "user_id", "uuid", "uuid"],
  ["cashier_transactions", "wallet_id", "uuid", "uuid"],
  ["cashier_transactions", "destination_wallet_id", "uuid", "uuid"],
  ["cashier_transactions", "category_id", "uuid", "uuid"],
  ["cashier_transactions", "transaction_type", "text", "text"],
  ["cashier_transactions", "amount", "numeric", "numeric"],
  ["cashier_transactions", "description", "text", "text"],
  ["cashier_transactions", "occurred_at", "timestamp with time zone", "timestamptz"],
  ["cashier_transactions", "created_at", "timestamp with time zone", "timestamptz"],
];

function runPrisma(args) {
  execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), ...args], { stdio: "inherit" });
}

async function applyInitialMigration(prisma) {
  const migrationPath = path.join(__dirname, "migrations", baselineMigration, "migration.sql");
  const statements = readFileSync(migrationPath, "utf8")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  if (!statements.length) {
    throw new Error(`The initial migration is empty: ${migrationPath}`);
  }

  await prisma.$transaction(async (transaction) => {
    for (const statement of statements) {
      await transaction.$executeRawUnsafe(statement);
    }
  });
}

async function checkBaselineSchema(prisma, { walletTable = "Wallet", transactionTable = "Transaction" } = {}) {
  const mismatches = [];
  const expected = expectedColumns.map(([table, ...column]) => [
    table === "Wallet" ? walletTable : transactionTable,
    ...column,
  ]);
  const columns = await prisma.$queryRaw`
    SELECT table_name, column_name, data_type, udt_name,
      column_default,
      character_maximum_length, datetime_precision, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (${walletTable}, ${transactionTable})
    ORDER BY CASE table_name WHEN ${walletTable} THEN 0 ELSE 1 END, ordinal_position
  `;
  const actualColumns = columns.map((column) => [
    column.table_name,
    column.column_name,
    column.data_type,
    column.udt_name,
    column.character_maximum_length,
    column.datetime_precision,
    column.is_nullable,
    column.column_default,
  ]);
  if (JSON.stringify(actualColumns) !== JSON.stringify(expected)) {
    mismatches.push("columns and types");
  }

  const enumValues = await prisma.$queryRaw`
    SELECT e.enumlabel AS label
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'TransactionType'
    ORDER BY e.enumsortorder
  `;
  if (enumValues.map(({ label }) => label).join(",") !== "IN,OUT") {
    mismatches.push("TransactionType enum");
  }

  const primaryKeys = await prisma.$queryRaw`
    SELECT tc.table_name, kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_catalog = tc.constraint_catalog
      AND kcu.constraint_schema = tc.constraint_schema
      AND kcu.constraint_name = tc.constraint_name
    WHERE tc.constraint_schema = 'public'
      AND tc.table_name IN (${walletTable}, ${transactionTable})
      AND tc.constraint_type = 'PRIMARY KEY'
    ORDER BY tc.table_name
  `;
  if (JSON.stringify(primaryKeys.map(({ table_name, column_name }) => [table_name, column_name])) !==
      JSON.stringify([[transactionTable, "id"], [walletTable, "id"]])) {
    mismatches.push("primary keys");
  }

  const foreignKeys = await prisma.$queryRaw`
    SELECT kcu.column_name, ccu.table_name AS referenced_table,
      ccu.column_name AS referenced_column, rc.delete_rule, rc.update_rule
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_catalog = tc.constraint_catalog
      AND kcu.constraint_schema = tc.constraint_schema
      AND kcu.constraint_name = tc.constraint_name
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_catalog = tc.constraint_catalog
      AND ccu.constraint_schema = tc.constraint_schema
      AND ccu.constraint_name = tc.constraint_name
    JOIN information_schema.referential_constraints rc
      ON rc.constraint_catalog = tc.constraint_catalog
      AND rc.constraint_schema = tc.constraint_schema
      AND rc.constraint_name = tc.constraint_name
    WHERE tc.constraint_schema = 'public'
      AND tc.table_name = ${transactionTable}
      AND tc.constraint_type = 'FOREIGN KEY'
  `;
  const foreignKey = foreignKeys[0];
  if (foreignKeys.length !== 1 || !foreignKey ||
      foreignKey.column_name !== "wallet_id" ||
      foreignKey.referenced_table !== walletTable ||
      foreignKey.referenced_column !== "id" ||
      foreignKey.delete_rule !== "CASCADE" ||
      foreignKey.update_rule !== "CASCADE") {
    mismatches.push("wallet foreign key");
  }

  const indexes = await prisma.$queryRaw`
    SELECT indexdef
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = ${transactionTable}
  `;
  const indexDefinitions = indexes.map(({ indexdef }) => indexdef);
  if (!indexDefinitions.some((definition) => /\(\s*"?wallet_id"?\s*,\s*"?created_at"?\s+DESC\s*\)/i.test(definition)) ||
      !indexDefinitions.some((definition) => /\(\s*"?type"?\s*,\s*"?category"?\s*\)/i.test(definition))) {
    mismatches.push("transaction indexes");
  }

  const rowSecurity = await prisma.$queryRaw`
    SELECT c.relrowsecurity AS enabled
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = ${transactionTable}
  `;

  return {
    mismatches,
    actualColumns,
    enableRowSecurity: rowSecurity[0]?.enabled === false,
  };
}

async function checkCashierSchema(prisma) {
  const columns = await prisma.$queryRaw`
    SELECT table_name, column_name, data_type, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('cashier_wallets', 'cashier_transactions')
    ORDER BY table_name, ordinal_position
  `;
  const actualColumns = columns.map(({ table_name, column_name, data_type, udt_name }) =>
    [table_name, column_name, data_type, udt_name]);
  const actualByName = new Map(actualColumns.map(([table, column, dataType, databaseType]) =>
    [`${table}.${column}`, [dataType, databaseType]]));
  const mismatches = expectedCashierColumns.flatMap(([table, column, dataType, databaseType]) => {
    const actual = actualByName.get(`${table}.${column}`);
    return actual && actual[0] === dataType && actual[1] === databaseType
      ? []
      : [`${table}.${column}`];
  });

  return { mismatches, actualColumns };
}

async function main() {
  if (!process.env.DIRECT_URL) {
    throw new Error("DIRECT_URL is required to deploy Prisma migrations.");
  }

  const prisma = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
  try {
    const [{ exists: hasMigrationTable }] = await prisma.$queryRaw`
      SELECT to_regclass('public."_prisma_migrations"') IS NOT NULL AS exists
    `;
    const migrationHistory = hasMigrationTable
      ? await prisma.$queryRaw`
        SELECT migration_name
        FROM public."_prisma_migrations"
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
      `
      : [];
    const baselineIsRecorded = migrationHistory.some(({ migration_name }) => migration_name === baselineMigration);

    if (!baselineIsRecorded) {
      const [applicationObjects] = await prisma.$queryRaw`
        SELECT
          to_regclass('public."Wallet"') IS NOT NULL AS wallet_table,
          to_regclass('public."Transaction"') IS NOT NULL AS transaction_table,
          to_regtype('public."TransactionType"') IS NOT NULL AS transaction_type
      `;
      const [{ count: existingTables }] = await prisma.$queryRaw`
        SELECT COUNT(*)::int AS count
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE'
          AND table_name <> '_prisma_migrations'
      `;

      if (applicationObjects.wallet_table || applicationObjects.transaction_table || applicationObjects.transaction_type) {
        const { mismatches, enableRowSecurity } = await checkBaselineSchema(prisma);
        if (mismatches.length) {
          throw new Error(
            `The public schema is not empty and does not match the Personal Casher baseline (${mismatches.join(", ")}). ` +
            "Refusing to mark the migration as applied. No database objects or data were changed.",
          );
        }

        if (enableRowSecurity) {
          await prisma.$executeRaw`ALTER TABLE "Transaction" ENABLE ROW LEVEL SECURITY`;
        }
        console.log("Existing Personal Casher tables match the initial migration; recording the baseline.");
        runPrisma(["migrate", "resolve", "--applied", baselineMigration]);
      } else if (existingTables > 0) {
        const legacyTables = await prisma.$queryRaw`
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_type = 'BASE TABLE'
            AND (
              LOWER(table_name) LIKE '%wallet%'
              OR LOWER(table_name) LIKE '%transaction%'
            )
        `;
        const legacyTableNames = new Set(legacyTables.map(({ table_name }) => table_name));
        if (legacyTableNames.has("cashier_wallets") && legacyTableNames.has("cashier_transactions")) {
          const legacySchema = await checkCashierSchema(prisma);
          if (legacySchema.mismatches.length) {
            const columnSummary = legacySchema.actualColumns
              .map(([table, column, dataType, databaseType]) =>
                `${table}.${column}: ${dataType}${databaseType !== dataType ? ` (${databaseType})` : ""}`)
              .join(", ") || "none found";
            throw new Error(
              `The existing cashier_wallets/cashier_transactions tables are missing or have incompatible required columns (${legacySchema.mismatches.join(", ")}). ` +
              `Found columns/types: ${columnSummary}. ` +
              "Refusing to baseline them; no database objects or data were changed.",
            );
          }

          console.log("Existing cashier tables match the app schema; recording the baseline without changing their names or data.");
          runPrisma(["migrate", "resolve", "--applied", baselineMigration]);
        } else if (legacyTables.length) {
          throw new Error(
            `The public schema contains possible existing finance tables (${legacyTables.map(({ table_name }) => table_name).join(", ")}), ` +
            "but no matching Personal Casher tables. Refusing to create a parallel schema; no database objects or data were changed.",
          );
        } else {
          await applyInitialMigration(prisma);
          console.log("Created the Personal Casher baseline tables alongside unrelated public tables.");
          runPrisma(["migrate", "resolve", "--applied", baselineMigration]);
        }
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  runPrisma(["migrate", "deploy"]);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
