import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function databaseConnectionMessage(errorCode) {
  if (!process.env.DATABASE_URL) {
    return "DATABASE_URL is missing from this deployment environment. Runtime API requests require the Supabase pooled URL; DIRECT_URL is only used for migrations.";
  }

  if (errorCode === "P1000") {
    return "Supabase rejected the database credentials. Verify the DATABASE_URL username and password in Vercel.";
  }
  if (errorCode === "P1001" || errorCode === "P1002") {
    return "The app cannot reach Supabase. Verify the DATABASE_URL host and pooler port, and confirm the Supabase project is active.";
  }
  if (errorCode === "P1013") {
    return "DATABASE_URL is invalid. Verify the connection string and URL-encode any special characters in its password.";
  }

  return "The app could not initialize its Supabase connection. Verify DATABASE_URL in this Vercel environment and redeploy.";
}

export function handleApiError(error) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    const message = String(error.message || "Database initialization failed.")
      .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted database URL]")
      .slice(0, 500);
    console.error("Prisma database initialization failed:", {
      code: error.errorCode || "unknown",
      message,
    });
    return NextResponse.json(
      { error: databaseConnectionMessage(error.errorCode) },
      { status: 503 },
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }

  console.error("API request failed:", error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export function centsFromAmount(amount) {
  return BigInt(Math.round(amount * 100));
}

export function serializeTransaction(transaction) {
  return {
    ...transaction,
    amountCents: transaction.amountCents.toString(),
    balanceAfterCents: transaction.balanceAfterCents.toString(),
  };
}