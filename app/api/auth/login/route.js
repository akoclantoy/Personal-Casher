import { NextResponse } from "next/server";
import {
  ensureBootstrapAccount,
  normalizeUsername,
  passwordMatches,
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
    return NextResponse.json({ error: "Enter a username and password." }, { status: 400 });
  }

  let credentials;
  try {
    credentials = normalizeUsername(input?.username);
    validatePassword(input?.password);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  let account;
  try {
    account = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext('personal-casher'),
          hashtext('auth-account-bootstrap')
        ) IS NULL AS locked
      `;
      await ensureBootstrapAccount(tx);
      const [row] = await tx.$queryRaw`
        SELECT id::text AS id, password_salt AS salt, password_hash AS hash
        FROM public.personal_casher_accounts
        WHERE username_normalized = ${credentials.normalizedUsername}
        LIMIT 1
      `;
      return row;
    });
  } catch (error) {
    console.error("Could not load Personal Casher sign-in account.", error);
    const message = error.message.startsWith("Set ") ||
      error.message.startsWith("Choose ") ||
      error.message.startsWith("Use a password") ||
      error.message.startsWith("The configured account")
      ? error.message
      : "Sign-in is unavailable. Check the database connection and apply the latest database migrations.";
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  if (!account || !(await passwordMatches(input.password, account.salt, account.hash))) {
    return NextResponse.json(
      { error: "That username or password isn't right. Please try again." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    await prisma.$transaction((tx) => ensureAccountWallet(tx, account.id));
  } catch (error) {
    console.error("Could not initialize the Personal Casher account wallet.", error);
    return NextResponse.json(
      { error: "Your wallet could not be initialized. Please try again or contact the administrator." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    createSessionToken(account.id),
    sessionCookieOptions(),
  );
  return response;
}
