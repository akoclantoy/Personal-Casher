import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "personal-casher-session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSessionSigningKey() {
  const configuredSecret = process.env.PERSONAL_CASHER_SESSION_SECRET;
  if (configuredSecret && Buffer.byteLength(configuredSecret) < 32) {
    throw new Error("PERSONAL_CASHER_SESSION_SECRET must be at least 32 characters.");
  }
  const secretSource = configuredSecret || process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!secretSource) {
    throw new Error("Set DATABASE_URL or DIRECT_URL to enable signed sessions.");
  }
  return createHmac("sha256", secretSource).update("personal-casher-session-v1").digest();
}

export function createSessionToken(accountId, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    sub: accountId,
    exp: Math.floor(now / 1000) + SESSION_DURATION_SECONDS,
  })).toString("base64url");
  const signature = createHmac("sha256", getSessionSigningKey()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token) {
  if (typeof token !== "string" || token.length > 2048) return false;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  let expected;
  try {
    expected = createHmac("sha256", getSessionSigningKey()).update(payload).digest();
  } catch {
    return false;
  }
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof session.sub === "string" &&
      uuidPattern.test(session.sub) &&
      Number.isInteger(session.exp) &&
      session.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function requireAuthenticatedRequest(request) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (verifySessionToken(token)) return null;

  return NextResponse.json(
    { error: "Please sign in to continue." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
    priority: "high",
  };
}
