ALTER TABLE public.cashier_transactions
  ADD COLUMN IF NOT EXISTS "category" TEXT;
