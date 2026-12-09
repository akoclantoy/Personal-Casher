CREATE TABLE "personal_casher_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "username" TEXT NOT NULL,
  "username_normalized" TEXT NOT NULL,
  "password_salt" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "is_bootstrap" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "personal_casher_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "personal_casher_accounts_username_normalized_key" UNIQUE ("username_normalized"),
  CONSTRAINT "personal_casher_accounts_username_length_check"
    CHECK (char_length("username") BETWEEN 3 AND 32),
  CONSTRAINT "personal_casher_accounts_password_salt_length_check"
    CHECK (char_length("password_salt") = 32),
  CONSTRAINT "personal_casher_accounts_password_hash_length_check"
    CHECK (char_length("password_hash") = 128)
);
