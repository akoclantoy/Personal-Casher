import { NextResponse } from "next/server";
import {
  ensureBootstrapAccount,
  hashPassword,
  normalizeUsername,
  validatePassword,
} from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/session";
import { ensureAccountWallet } from "@/lib/cashier-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  let input;
  try {
    const body = await request.text();
    if (body.length > 4096) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    input = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Choose a username and password." }, { status: 400 });
  }

  let credentials;
  try {
    credentials = normalizeUsername(input?.username);
    validatePassword(input?.password);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { salt, hash } = await hashPassword(input.password);
  let account;
  try {
    account = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext('personal-casher'),
          hashtext('auth-account-bootstrap')
        ) IS NULL AS locked
      `;
      const bootstrapAccountId = await ensureBootstrapAccount(tx);
      if (bootstrapAccountId) await ensureAccountWallet(tx, bootstrapAccountId);
      const [row] = await tx.$queryRaw`
        INSERT INTO public.personal_casher_accounts
          (username, username_normalized, password_salt, password_hash, is_bootstrap)
        VALUES (
          ${credentials.username},
          ${credentials.normalizedUsername},
          ${salt},
          ${hash},
          FALSE
        )
        ON CONFLICT (username_normalized) DO NOTHING
        RETURNING id::text AS id
      `;
      if (row) await ensureAccountWallet(tx, row.id);
      return row;
    });
  } catch (error) {
    console.error("Could not create Personal Casher account.", error);
    const message = error.message.startsWith("Set ") ||
      error.message.startsWith("Choose ") ||
      error.message.startsWith("Use a password") ||
      error.message.startsWith("The configured account")
      ? error.message
      : "Sign-up is unavailable. Check the database connection and apply the latest database migrations.";
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  if (!account) {
    return NextResponse.json(
      { error: "That username is already taken. Choose another one." },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE_NAME, createSessionToken(account.id), sessionCookieOptions());
  return response;
}
