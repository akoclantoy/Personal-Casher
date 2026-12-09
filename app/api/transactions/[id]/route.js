import { NextResponse } from "next/server";
import { ApiError, handleApiError } from "@/lib/api";
import { getAuthenticatedUserId, requireAuthenticatedRequest } from "@/lib/session";
import {
  getActiveWallet,
  getCategoryOptions,
  getWalletLedger,
  resolveCategoryName,
  serializeCashierTransaction,
} from "@/lib/cashier-store";
import { prisma } from "@/lib/prisma";
import { transactionIdSchema, updateTransactionSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function updateTransaction(tx, wallet, id, input, categoryName) {
  const rows = await tx.$queryRaw`
    SELECT id::text AS id
    FROM public.cashier_transactions
    WHERE id = ${id}::uuid
      AND user_id IS NOT DISTINCT FROM ${wallet.userId}::uuid
      AND (wallet_id = ${wallet.id}::uuid OR destination_wallet_id = ${wallet.id}::uuid)
    FOR UPDATE
  `;
  if (!rows.length) throw new ApiError(404, "Transaction not found.");

  if (input.description !== undefined && input.category !== undefined) {
    await tx.$executeRaw`
      UPDATE public.cashier_transactions
      SET description = ${input.description}, category = ${categoryName}, category_id = NULL
      WHERE id = ${id}::uuid
    `;
  } else if (input.description !== undefined) {
    await tx.$executeRaw`
      UPDATE public.cashier_transactions SET description = ${input.description}
      WHERE id = ${id}::uuid
    `;
  } else if (input.category !== undefined) {
    await tx.$executeRaw`
      UPDATE public.cashier_transactions SET category = ${categoryName}, category_id = NULL
      WHERE id = ${id}::uuid
    `;
  }
}

export async function PATCH(request, { params }) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;
  const accountId = getAuthenticatedUserId(request);

  try {
    const { id } = await params;
    transactionIdSchema.parse(id);
    const input = updateTransactionSchema.parse(await request.json());
    const wallet = await getActiveWallet(prisma, accountId);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const categoryName = input.category !== undefined
      ? input.category ? await resolveCategoryName(prisma, wallet.userId, input.category) : null
      : undefined;

    const transaction = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.cashier_wallets WHERE id = ${wallet.id}::uuid FOR UPDATE
      `;
      await updateTransaction(tx, wallet, id, input, categoryName);
      const ledger = await getWalletLedger(tx, wallet, categories);
      return ledger.find((item) => item.id === id);
    });

    if (!transaction) throw new ApiError(404, "Transaction not found.");
    return NextResponse.json({ transaction: serializeCashierTransaction(transaction) });
  } catch (error) {
    if (error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    }
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;
  const accountId = getAuthenticatedUserId(request);

  try {
    const { id } = await params;
    transactionIdSchema.parse(id);
    const wallet = await getActiveWallet(prisma, accountId);

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.cashier_wallets WHERE id = ${wallet.id}::uuid FOR UPDATE
      `;
      const rows = await tx.$queryRaw`
        SELECT id
        FROM public.cashier_transactions
        WHERE id = ${id}::uuid
          AND user_id IS NOT DISTINCT FROM ${wallet.userId}::uuid
          AND (wallet_id = ${wallet.id}::uuid OR destination_wallet_id = ${wallet.id}::uuid)
        FOR UPDATE
      `;
      if (!rows.length) throw new ApiError(404, "Transaction not found.");
      await tx.$executeRaw`DELETE FROM public.cashier_transactions WHERE id = ${id}::uuid`;
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error?.name === "ZodError") {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    }
    return handleApiError(error);
  }
}
