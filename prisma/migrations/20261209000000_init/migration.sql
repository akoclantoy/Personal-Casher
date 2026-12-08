CREATE TYPE "TransactionType" AS ENUM ('IN', 'OUT');

CREATE TABLE "Wallet" (
  "id" TEXT NOT NULL DEFAULT 'primary',
  "balance_cents" BIGINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Transaction" (
  "id" TEXT NOT NULL,
  "wallet_id" TEXT NOT NULL,
  "type" "TransactionType" NOT NULL,
  "amount_cents" BIGINT NOT NULL,
  "balance_after_cents" BIGINT NOT NULL,
  "description" VARCHAR(200) NOT NULL DEFAULT '',
  "category" VARCHAR(40),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Transaction_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Transaction_wallet_id_created_at_idx" ON "Transaction"("wallet_id", "created_at" DESC);
CREATE INDEX "Transaction_type_category_idx" ON "Transaction"("type", "category");

ALTER TABLE "Transaction" ENABLE ROW LEVEL SECURITY;