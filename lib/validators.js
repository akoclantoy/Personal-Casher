import { z } from "zod";

const categorySchema = z.string().trim().max(80).nullable().optional();
const amountSchema = z
  .union([
    z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/, "Enter a valid amount with at most two decimals."),
    z.number().finite().transform(String),
  ])
  .transform((value) => Math.round(Number(value) * 100))
  .refine((value) => Number.isSafeInteger(value) && value > 0 && value <= 99999999999, "Amount is out of range.");

export const createTransactionSchema = z.object({
  type: z.enum(["IN", "OUT"]),
  amount: amountSchema,
  description: z.string().trim().max(200).optional().default(""),
  category: categorySchema,
});

export const updateTransactionSchema = z.object({
  description: z.string().trim().max(200).optional(),
  category: categorySchema,
}).refine((value) => Object.keys(value).length > 0, "Provide a description or category to update.");

export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["IN", "OUT"]).optional(),
  category: z.string().trim().max(80).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  search: z.string().trim().max(200).optional(),
  currency: z.enum(["PHP", "USD", "EUR", "JPY"]).default("PHP"),
  timezone: z.string().trim().min(1).max(100).optional().refine((value) => {
    if (!value) return true;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Select a valid timezone."),
  locale: z.string().trim().min(1).max(50).optional().refine((value) => {
    if (!value) return true;
    try {
      new Intl.DateTimeFormat(value);
      return true;
    } catch {
      return false;
    }
  }, "Select a valid locale."),
  sort: z.enum(["date", "amount"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const transactionIdSchema = z.string().uuid();