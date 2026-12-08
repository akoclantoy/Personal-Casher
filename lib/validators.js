import { z } from "zod";

export const categories = [
  "Salary",
  "Food",
  "Transport",
  "Bills",
  "Shopping",
  "Savings",
  "Other",
];

const categorySchema = z.enum(categories).nullable().optional();

export const createTransactionSchema = z.object({
  type: z.enum(["IN", "OUT"]),
  amount: z.number().finite().positive().max(999999999.99),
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
  category: z.enum(categories).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  search: z.string().trim().max(200).optional(),
  sort: z.enum(["date", "amount"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const transactionIdSchema = z.string().min(1).max(40);