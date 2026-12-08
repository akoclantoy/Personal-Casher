import { NextResponse } from "next/server";
import { ApiError, handleApiError, serializeTransaction } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { transactionIdSchema, updateTransactionSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    transactionIdSchema.parse(id);
    const input = updateTransactionSchema.parse(await request.json());
    const transaction = await prisma.transaction.update({
      where: { id, walletId: "primary" },
      data: {
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
      },
    });
    return NextResponse.json({ transaction: serializeTransaction(transaction) });
  } catch (error) {
    if (error?.name === "ZodError") return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    return handleApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { id } = await params;
    transactionIdSchema.parse(id);
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "id" = 'primary' FOR UPDATE`;
      const removed = await tx.transaction.findFirst({ where: { id, walletId: "primary" } });
      if (!removed) throw new ApiError(404, "Transaction not found.");

      await tx.transaction.delete({ where: { id: removed.id } });
      const remaining = await tx.transaction.findMany({
        where: { walletId: "primary" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, type: true, amountCents: true },
      });
      let balance = 0n;
      for (const item of remaining) {
        balance += item.type === "IN" ? item.amountCents : -item.amountCents;
        await tx.transaction.update({ where: { id: item.id }, data: { balanceAfterCents: balance } });
      }
      await tx.wallet.update({ where: { id: "primary" }, data: { balanceCents: balance } });
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error?.name === "ZodError") return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    return handleApiError(error);
  }
}