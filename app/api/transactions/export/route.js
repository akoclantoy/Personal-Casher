import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { getAuthenticatedUserId, requireAuthenticatedRequest } from "@/lib/session";
import { getActiveWallet, getCategoryOptions, getWalletLedger } from "@/lib/cashier-store";
import { convertPhpCents, currencyOptions } from "@/lib/currency";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function amountFromCents(cents, currency) {
  const fractionDigits = currency === "JPY" ? 0 : 2;
  return (convertPhpCents(cents, currency) / 100).toFixed(fractionDigits);
}

export async function GET(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;
  const accountId = getAuthenticatedUserId(request);

  try {
    const requestedCurrency = new URL(request.url).searchParams.get("currency") || "PHP";
    if (!currencyOptions.some(({ code }) => code === requestedCurrency)) {
      return NextResponse.json({ error: "Select a supported currency." }, { status: 400 });
    }
    const currency = requestedCurrency;
    const wallet = await getActiveWallet(prisma, accountId);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const transactions = await getWalletLedger(prisma, wallet, categories);
    const rows = [
      ["Date", "Type", `Amount (${currency})`, "Description", "Category", `Running balance (${currency})`],
      ...transactions.map((transaction) => [
        transaction.createdAt.toISOString(),
        transaction.type,
        amountFromCents(transaction.amountCents, currency),
        transaction.description,
        transaction.category || "",
        amountFromCents(transaction.balanceAfterCents, currency),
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