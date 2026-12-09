import { NextResponse } from "next/server";
import { getAuthenticatedUserId, requireAuthenticatedRequest } from "@/lib/session";
import { ApiError, handleApiError } from "@/lib/api";
import {
  getActiveWallet,
  getCategoryOptions,
  getStoredTransactionType,
  getWalletLedger,
  newTransactionId,
  resolveCategoryName,
  serializeCashierTransaction,
} from "@/lib/cashier-store";
import { convertPhpCents } from "@/lib/currency";
import { prisma } from "@/lib/prisma";
import { createTransactionSchema, transactionQuerySchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSearchableAmount(cents, currency, locale) {
  const amount = convertPhpCents(cents, currency) / 100;
  const fractionDigits = currency === "JPY" ? 0 : 2;
  return [
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount),
    amount.toFixed(fractionDigits),
    (Number(cents) / 100).toFixed(2),
  ];
}

function matchesSearch(transaction, query) {
  if (!query.search) return true;

  const timestamp = transaction.createdAt;
  const timeZone = query.timezone;
  const dateValues = [
    timestamp.toISOString(),
    new Intl.DateTimeFormat("en-US", {
      month: "2-digit",
      day: "2-digit",
      year: "2-digit",
      timeZone,
    }).format(timestamp),
    new Intl.DateTimeFormat("en-US", {
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      timeZone,
    }).format(timestamp),
    new Intl.DateTimeFormat(query.locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    }).format(timestamp),
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone,
    }).format(timestamp),
  ];
  const searchableText = [
    ...dateValues,
    transaction.type,
    transaction.type === "IN" ? "in money in income deposit" : "out money out expense withdrawal",
    transaction.description,
    transaction.category,
    ...getSearchableAmount(transaction.amountCents, query.currency, query.locale),
    ...getSearchableAmount(transaction.balanceAfterCents, query.currency, query.locale),
  ].filter(Boolean).join(" ").toLocaleLowerCase();
  const searchTerms = query.search.toLocaleLowerCase().split(/\s+/).filter(Boolean);

  return searchTerms.every((term) => searchableText.includes(term));
}

function matchesQuery(transaction, query) {
  if (query.type && transaction.type !== query.type) return false;
  if (query.category && transaction.categoryId !== query.category &&
      transaction.category?.toLocaleLowerCase() !== query.category.toLocaleLowerCase()) return false;
  if (!matchesSearch(transaction, query)) return false;
  if (query.from && transaction.createdAt < new Date(query.from)) return false;
  if (query.to && transaction.createdAt > new Date(query.to)) return false;
  return true;
}

export async function GET(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;
  const accountId = getAuthenticatedUserId(request);

  try {
    const query = transactionQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const wallet = await getActiveWallet(prisma, accountId);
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
  const accountId = getAuthenticatedUserId(request);

  try {
    const input = createTransactionSchema.parse(await request.json());
    const wallet = await getActiveWallet(prisma, accountId);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const categoryName = input.category
      ? await resolveCategoryName(prisma, wallet.userId, input.category)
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
        (id, user_id, wallet_id, category, transaction_type, amount, description)
        VALUES (
          ${id}::uuid,
          ${wallet.userId}::uuid,
          ${wallet.id}::uuid,
        ${categoryName},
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
