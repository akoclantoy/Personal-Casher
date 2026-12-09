DO $migration$
DECLARE
  legacy_owner UUID;
BEGIN
  SELECT id
  INTO legacy_owner
  FROM public.personal_casher_accounts
  ORDER BY is_bootstrap DESC, created_at ASC, id ASC
  LIMIT 1;

  IF legacy_owner IS NOT NULL THEN
    UPDATE public.cashier_transactions
    SET user_id = legacy_owner;

    UPDATE public.cashier_wallets
    SET user_id = legacy_owner;

    INSERT INTO public.cashier_wallets (user_id, name, currency, opening_balance)
    SELECT account.id, 'Primary Wallet', 'PHP', 0
    FROM public.personal_casher_accounts AS account
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.cashier_wallets AS wallet
      WHERE wallet.user_id = account.id
    );
  END IF;
END;
$migration$;

ALTER TABLE public.cashier_wallets
  ADD CONSTRAINT cashier_wallets_id_user_id_key UNIQUE (id, user_id);

ALTER TABLE public.cashier_wallets
  ADD CONSTRAINT cashier_wallets_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.personal_casher_accounts (id)
  ON DELETE CASCADE
  ON UPDATE CASCADE
  NOT VALID;

ALTER TABLE public.cashier_transactions
  DROP CONSTRAINT IF EXISTS cashier_transactions_wallet_id_fkey;

ALTER TABLE public.cashier_transactions
  ADD CONSTRAINT cashier_transactions_wallet_id_user_id_fkey
  FOREIGN KEY (wallet_id, user_id)
  REFERENCES public.cashier_wallets (id, user_id)
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE public.cashier_transactions
  ADD CONSTRAINT cashier_transactions_user_id_fkey
  FOREIGN KEY (user_id)
  REFERENCES public.personal_casher_accounts (id)
  ON DELETE CASCADE
  ON UPDATE CASCADE
  NOT VALID;

CREATE INDEX cashier_wallets_user_id_idx
  ON public.cashier_wallets (user_id);

CREATE INDEX cashier_transactions_user_id_wallet_id_idx
  ON public.cashier_transactions (user_id, wallet_id);

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM public.personal_casher_accounts LIMIT 1) THEN
    ALTER TABLE public.cashier_wallets
      VALIDATE CONSTRAINT cashier_wallets_user_id_fkey;
    ALTER TABLE public.cashier_transactions
      VALIDATE CONSTRAINT cashier_transactions_user_id_fkey;
  END IF;
END;
$migration$;
