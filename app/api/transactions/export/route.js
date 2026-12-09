import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireAuthenticatedRequest } from "@/lib/session";
import { getActiveWallet, getCategoryOptions, getWalletLedger } from "@/lib/cashier-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function amountFromCents(cents) {
  const amount = BigInt(cents);
  const sign = amount < 0n ? "-" : "";
  const absolute = amount < 0n ? -amount : amount;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}

export async function GET(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;

  try {
    const wallet = await getActiveWallet(prisma);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const transactions = await getWalletLedger(prisma, wallet, categories);
    const rows = [
      ["Date", "Type", `Amount (${wallet.currency})`, "Description", "Category", `Running balance (${wallet.currency})`],
      ...transactions.map((transaction) => [
        transaction.createdAt.toISOString(),
        transaction.type,
        amountFromCents(transaction.amountCents),
        transaction.description,
        transaction.category || "",
        amountFromCents(transaction.balanceAfterCents),
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="personal-casher-transactions.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}