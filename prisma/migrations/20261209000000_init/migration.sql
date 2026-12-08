CREATE TABLE "cashier_wallets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'PHP',
  "opening_balance" NUMERIC NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cashier_wallets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cashier_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "wallet_id" UUID NOT NULL,
  "destination_wallet_id" UUID,
  "category_id" UUID,
  "transaction_type" TEXT NOT NULL,
  "amount" NUMERIC NOT NULL,
  "description" TEXT,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cashier_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cashier_transactions_wallet_id_fkey"
    FOREIGN KEY ("wallet_id") REFERENCES "cashier_wallets"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "cashier_transactions_wallet_id_occurred_at_idx"
  ON "cashier_transactions"("wallet_id", "occurred_at" DESC);
CREATE INDEX "cashier_transactions_type_category_idx"
  ON "cashier_transactions"("transaction_type", "category_id");
