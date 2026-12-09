import { NextResponse } from "next/server";
import { requireAuthenticatedRequest } from "@/lib/session";
import { ApiError, handleApiError } from "@/lib/api";
import {
  getActiveWallet,
  getCategoryOptions,
  getStoredTransactionType,
  getWalletLedger,
  newTransactionId,
  resolveCategoryId,
  serializeCashierTransaction,
} from "@/lib/cashier-store";
import { prisma } from "@/lib/prisma";
import { createTransactionSchema, transactionQuerySchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function matchesQuery(transaction, query) {
  if (query.type && transaction.type !== query.type) return false;
  if (query.category && transaction.categoryId !== query.category &&
      transaction.category?.toLocaleLowerCase() !== query.category.toLocaleLowerCase()) return false;
  if (query.search && !transaction.description.toLocaleLowerCase().includes(query.search.toLocaleLowerCase())) return false;
  if (query.from && transaction.createdAt < new Date(query.from)) return false;
  if (query.to && transaction.createdAt > new Date(query.to)) return false;
  return true;
}

export async function GET(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;

  try {
    const query = transactionQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const wallet = await getActiveWallet(prisma);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const ledger = await getWalletLedger(prisma, wallet, categories);
    const filtered = ledger.filter((transaction) => matchesQuery(transaction, query));

    filtered.sort((left, right) => {
      let comparison;
      if (query.sort === "amount") {
        comparison = left.amountCents < right.amountCents ? -1 : left.amountCents > right.amountCents ? 1 : 0;
      } else {
        comparison = left.createdAt.getTime() - right.createdAt.getTime();
      }
      if (comparison !== 0) return query.order === "asc" ? comparison : -comparison;
      return query.order === "asc" ? left.id.localeCompare(right.id) : right.id.localeCompare(left.id);
    });

    const total = filtered.length;
    const transactions = filtered
      .slice((query.page - 1) * query.limit, query.page * query.limit)
      .map(serializeCashierTransaction);

    return NextResponse.json({
      transactions,
      categories,
      currency: wallet.currency,
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    });
  } catch (error) {
    if (error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    }
    return handleApiError(error);
  }
}

export async function POST(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;

  try {
    const input = createTransactionSchema.parse(await request.json());
    const wallet = await getActiveWallet(prisma);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const categoryId = input.category
      ? await resolveCategoryId(prisma, wallet.userId, input.category)
      : null;
    const transactionType = await getStoredTransactionType(prisma, wallet.userId, input.type);
    const id = newTransactionId();
    const amountCents = BigInt(input.amount);

    const transaction = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.cashier_wallets WHERE id = ${wallet.id}::uuid FOR UPDATE
      `;
      const ledger = await getWalletLedger(tx, wallet, categories);
      const balance = ledger.at(-1)?.balanceAfterCents ?? wallet.openingBalanceCents;
      if (input.type === "OUT" && amountCents > balance) {
        throw new ApiError(409, "This withdrawal is higher than your current balance.");
      }

      await tx.$executeRaw`
        INSERT INTO public.cashier_transactions
          (id, user_id, wallet_id, category_id, transaction_type, amount, description)
        VALUES (
          ${id}::uuid,
          ${wallet.userId}::uuid,
          ${wallet.id}::uuid,
          ${categoryId}::uuid,
          ${transactionType},
          ${amountCents.toString()}::numeric / 100,
          ${input.description}
        )
      `;
      const updatedLedger = await getWalletLedger(tx, wallet, categories);
      return updatedLedger.find((item) => item.id === id);
    });

    if (!transaction) throw new ApiError(500, "The transaction was saved but could not be reloaded.");
    return NextResponse.json({ transaction: serializeCashierTransaction(transaction) }, { status: 201 });
  } catch (error) {
    if (error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    }
    return handleApiError(error);
  }
}
