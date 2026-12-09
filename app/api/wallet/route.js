import { addDays, getDay } from "date-fns";
import { NextResponse } from "next/server";
import { getAuthenticatedUserId, requireAuthenticatedRequest } from "@/lib/session";
import { handleApiError } from "@/lib/api";
import { getActiveWallet, getCategoryOptions, getWalletLedger } from "@/lib/cashier-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localParts(date, timeZone) {
  const values = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  return Object.fromEntries(values.filter((part) => part.type !== "literal").map(({ type, value }) => [type, Number(value)]));
}

function zonedMidnight(parts, timeZone) {
  const target = Date.UTC(parts.year, parts.month - 1, parts.day);
  let timestamp = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const observed = localParts(new Date(timestamp), timeZone);
    timestamp += target - Date.UTC(observed.year, observed.month - 1, observed.day);
  }
  return new Date(timestamp);
}

function dateBoundaries(now, timeZone) {
  const parts = localParts(now, timeZone);
  const localDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dayStart = zonedMidnight(parts, timeZone);
  const weekday = getDay(localDate);
  const weekStart = zonedMidnight(localParts(addDays(localDate, -((weekday + 6) % 7)), "UTC"), timeZone);
  const monthStart = zonedMidnight({ ...parts, day: 1 }, timeZone);
  return { dayStart, weekStart, monthStart };
}

export async function GET(request) {
  const unauthorized = requireAuthenticatedRequest(request);
  if (unauthorized) return unauthorized;
  const accountId = getAuthenticatedUserId(request);

  try {
    const timeZone = new URL(request.url).searchParams.get("timezone") || "UTC";
    try {
      new Intl.DateTimeFormat("en-US", { timeZone });
    } catch {
      return NextResponse.json({ error: "Invalid timezone." }, { status: 400 });
    }

    const wallet = await getActiveWallet(prisma, accountId);
    const categories = await getCategoryOptions(prisma, wallet.userId);
    const transactions = await getWalletLedger(prisma, wallet, categories);
    const now = new Date();
    const { dayStart, weekStart, monthStart } = dateBoundaries(now, timeZone);

    const totals = (start) => {
      let totalIn = 0n;
      let totalOut = 0n;
      for (const transaction of transactions) {
        if (transaction.createdAt < start) continue;
        if (transaction.type === "IN") totalIn += transaction.amountCents;
        else totalOut += transaction.amountCents;
      }
      return { inCents: totalIn.toString(), outCents: totalOut.toString() };
    };

    const todayParts = localParts(now, timeZone);
    const today = new Date(Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day));
    const days = Array.from({ length: 7 }, (_, index) => {
      const localDay = addDays(today, index - 6);
      const key = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(localDay);
      return { date: key, label: new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }).format(localDay), inCents: 0, outCents: 0 };
    });
    const chartStart = zonedMidnight(localParts(addDays(today, -6), "UTC"), timeZone);
    for (const transaction of transactions) {
      if (transaction.createdAt < chartStart) continue;
      const key = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(transaction.createdAt);
      const day = days.find((item) => item.date === key);
      if (day) day[transaction.type === "IN" ? "inCents" : "outCents"] += Number(transaction.amountCents);
    }

    return NextResponse.json({
      id: wallet.id,
      name: wallet.name,
      currency: wallet.currency,
      balanceCents: (transactions.at(-1)?.balanceAfterCents ?? wallet.openingBalanceCents).toString(),
      totals: { today: totals(dayStart), week: totals(weekStart), month: totals(monthStart) },
      chart: days,
      categories,
      serverTime: now.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}