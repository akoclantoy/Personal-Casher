import { NextResponse } from "next/server";
import {
  createSessionToken,
  credentialsMatch,
  getAuthCredentials,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  let credentials;
  try {
    credentials = getAuthCredentials();
  } catch (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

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

  if (
    typeof input?.username !== "string" ||
    typeof input?.password !== "string" ||
    input.username.length > 128 ||
    input.password.length > 256
  ) {
    return NextResponse.json({ error: "Enter a username and password." }, { status: 400 });
  }

  if (!credentialsMatch(input.username, input.password, credentials)) {
    return NextResponse.json(
      { error: "That username or password isn't right. Please try again." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    createSessionToken(credentials.username, credentials.secret),
    sessionCookieOptions(),
  );
  return response;
}
