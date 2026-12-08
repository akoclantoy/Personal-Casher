import { NextResponse } from "next/server";
import { ApiError, centsFromAmount, handleApiError, serializeTransaction } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { createTransactionSchema, transactionQuerySchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const searchParams = Object.fromEntries(new URL(request.url).searchParams);
    const query = transactionQuerySchema.parse(searchParams);
    const where = {
      walletId: "primary",
      ...(query.type ? { type: query.type } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.search ? { description: { contains: query.search, mode: "insensitive" } } : {}),
      ...(query.from || query.to ? { createdAt: {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      } } : {}),
    };
    const orderBy = query.sort === "amount"
      ? [{ amountCents: query.order }, { createdAt: "desc" }]
      : [{ createdAt: query.order }, { id: query.order }];

    const [transactions, total] = await prisma.$transaction([
      prisma.transaction.findMany({ where, orderBy, skip: (query.page - 1) * query.limit, take: query.limit }),
      prisma.transaction.count({ where }),
    ]);

    return NextResponse.json({
      transactions: transactions.map(serializeTransaction),
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const input = createTransactionSchema.parse(await request.json());
    const amountCents = BigInt(input.amount);
    await prisma.wallet.upsert({ where: { id: "primary" }, update: {}, create: { id: "primary" } });

    const transaction = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "id" = 'primary' FOR UPDATE`;
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: "primary" } });
      if (input.type === "OUT" && amountCents > wallet.balanceCents) {
        throw new ApiError(409, "This withdrawal is higher than your current balance.");
      }

      const balanceAfterCents = wallet.balanceCents + (input.type === "IN" ? amountCents : -amountCents);
      const created = await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: input.type,
          amountCents,
          balanceAfterCents,
          description: input.description,
          category: input.category || null,
        },
      });
      await tx.wallet.update({ where: { id: wallet.id }, data: { balanceCents: balanceAfterCents } });
      return created;
    });

    return NextResponse.json({ transaction: serializeTransaction(transaction) }, { status: 201 });
  } catch (error) {
    if (error?.name === "ZodError") return NextResponse.json({ error: error.issues[0]?.message || "Invalid request." }, { status: 400 });
    return handleApiError(error);
  }
}