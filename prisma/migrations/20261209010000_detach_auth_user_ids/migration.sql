DO $migration$
DECLARE
  user_foreign_key RECORD;
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RETURN;
  END IF;

  FOR user_foreign_key IN
    SELECT foreign_key.conrelid, foreign_key.conname
    FROM pg_constraint AS foreign_key
    JOIN LATERAL unnest(foreign_key.conkey) WITH ORDINALITY AS source_key(attnum, ordinality)
      ON TRUE
    JOIN pg_attribute AS source_column
      ON source_column.attrelid = foreign_key.conrelid
      AND source_column.attnum = source_key.attnum
    JOIN LATERAL unnest(foreign_key.confkey) WITH ORDINALITY AS reference_key(attnum, ordinality)
      ON reference_key.ordinality = source_key.ordinality
    JOIN pg_attribute AS reference_column
      ON reference_column.attrelid = foreign_key.confrelid
      AND reference_column.attnum = reference_key.attnum
    WHERE foreign_key.contype = 'f'
      AND foreign_key.conrelid IN (
        to_regclass('public.cashier_wallets'),
        to_regclass('public.cashier_transactions')
      )
      AND foreign_key.confrelid = to_regclass('auth.users')
      AND source_column.attname = 'user_id'
      AND reference_column.attname = 'id'
      AND cardinality(foreign_key.conkey) = 1
  LOOP
    EXECUTE format(
      'ALTER TABLE %s DROP CONSTRAINT %I',
      user_foreign_key.conrelid::regclass,
      user_foreign_key.conname
    );
  END LOOP;
END;
$migration$;
