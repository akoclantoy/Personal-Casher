import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const PASSWORD_HASH_LENGTH = 64;
const scrypt = promisify(scryptCallback);

export function normalizeUsername(username) {
  if (typeof username !== "string") {
    throw new Error("Choose a username using 3–32 letters, numbers, dots, underscores, or hyphens.");
  }
  const trimmed = username.trim();
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmed)) {
    throw new Error("Choose a username using 3–32 letters, numbers, dots, underscores, or hyphens.");
  }
  return { username: trimmed, normalizedUsername: trimmed.toLowerCase() };
}

export function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 256) {
    throw new Error("Use a password between 8 and 256 characters.");
  }
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, PASSWORD_HASH_LENGTH, { maxmem: 64 * 1024 * 1024 });
  return { salt, hash: hash.toString("hex") };
}

export async function passwordMatches(password, salt, storedHash) {
  const expected = Buffer.from(storedHash, "hex");
  const actual = await scrypt(password, salt, PASSWORD_HASH_LENGTH, { maxmem: 64 * 1024 * 1024 });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function ensureBootstrapAccount(db) {
  const username = process.env.PERSONAL_CASHER_USERNAME;
  const password = process.env.PERSONAL_CASHER_PASSWORD;
  if (!username && !password) return;
  if (!username || !password) {
    throw new Error("Set both PERSONAL_CASHER_USERNAME and PERSONAL_CASHER_PASSWORD to initialize the existing account.");
  }

  const { username: displayUsername, normalizedUsername } = normalizeUsername(username);
  validatePassword(password);
  const [existing] = await db.$queryRaw`
    SELECT id::text AS id, is_bootstrap AS "isBootstrap"
    FROM public.personal_casher_accounts
    WHERE username_normalized = ${normalizedUsername}
    LIMIT 1
  `;
  if (existing) {
    if (!existing.isBootstrap) {
      throw new Error(
        "The configured account username is already registered. Choose another PERSONAL_CASHER_USERNAME or remove the conflicting account.",
      );
    }
    return existing.id;
  }

  const { salt, hash } = await hashPassword(password);
  await db.$executeRaw`
    INSERT INTO public.personal_casher_accounts
      (username, username_normalized, password_salt, password_hash, is_bootstrap)
    VALUES (${displayUsername}, ${normalizedUsername}, ${salt}, ${hash}, TRUE)
    ON CONFLICT (username_normalized) DO NOTHING
  `;
  const [created] = await db.$queryRaw`
    SELECT id::text AS id, is_bootstrap AS "isBootstrap"
    FROM public.personal_casher_accounts
    WHERE username_normalized = ${normalizedUsername}
    LIMIT 1
  `;
  if (!created?.isBootstrap) {
    throw new Error(
      "The configured account username is already registered. Choose another PERSONAL_CASHER_USERNAME or remove the conflicting account.",
    );
  }
  return created.id;
}
