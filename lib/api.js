import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function handleApiError(error) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return NextResponse.json(
      { error: "The wallet database is unavailable. Check DATABASE_URL and DIRECT_URL." },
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