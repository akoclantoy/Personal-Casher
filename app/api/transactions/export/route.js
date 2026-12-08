import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { walletId: "primary" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const rows = [
      ["Date", "Type", "Amount (PHP)", "Description", "Category", "Running balance (PHP)"],
      ...transactions.map((transaction) => [
        transaction.createdAt.toISOString(),
        transaction.type,
        (Number(transaction.amountCents) / 100).toFixed(2),
        transaction.description,
        transaction.category || "",
        (Number(transaction.balanceAfterCents) / 100).toFixed(2),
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