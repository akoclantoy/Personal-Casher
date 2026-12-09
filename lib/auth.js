import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "personal-casher-session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

function constantTimeEqual(left, right) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function getAuthCredentials() {
  const username = process.env.PERSONAL_CASHER_USERNAME;
  const password = process.env.PERSONAL_CASHER_PASSWORD;
  const secret = process.env.PERSONAL_CASHER_SESSION_SECRET;

  if (!username || !password || !secret || Buffer.byteLength(secret) < 32) {
    throw new Error(
      "Sign-in is not configured. Set PERSONAL_CASHER_USERNAME, PERSONAL_CASHER_PASSWORD, and a 32-character PERSONAL_CASHER_SESSION_SECRET.",
    );
  }

  return { username, password, secret };
}

export function credentialsMatch(username, password, credentials) {
  const usernameMatches = constantTimeEqual(username, credentials.username);
  const passwordMatches = constantTimeEqual(password, credentials.password);
  return usernameMatches && passwordMatches;
}

export function createSessionToken(username, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    sub: username,
    exp: Math.floor(now / 1000) + SESSION_DURATION_SECONDS,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token) {
  if (typeof token !== "string" || token.length > 2048) return false;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  const secret = process.env.PERSONAL_CASHER_SESSION_SECRET;
  const username = process.env.PERSONAL_CASHER_USERNAME;
  if (!secret || Buffer.byteLength(secret) < 32 || !username) return false;

  const expected = createHmac("sha256", secret).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return session.sub === username && Number.isInteger(session.exp) && session.exp > Math.floor(Date.now() / 1000);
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
