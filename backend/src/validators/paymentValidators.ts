import { z } from 'zod';

export const paymentListQuerySchema = z.object({
  date: z.string().trim().optional(),
  mode: z.enum(['all', 'Cash', 'UPI', 'Bank Transfer', 'Other']).optional(),
  collectedBy: z.string().trim().max(120).optional(),
  customerId: z.string().trim().max(40).optional(),
  includeReversed: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const recordPaymentSchema = z
  .object({
    customerId: z.string().trim().min(1, 'Customer ID is required'),
    amount: z.coerce.number().positive('Payment amount must be greater than 0').max(1000000),
    mode: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']),
    reference: z.string().trim().max(120).optional().default(''),
    collectedBy: z.string().trim().max(120).optional(),
    paymentDate: z.string().trim().optional(),
    note: z.string().trim().max(400).optional(),
    confirmDuplicate: z.boolean().optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.mode === 'UPI' || data.mode === 'Bank Transfer') && !data.reference.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reference'],
        message: `Transaction reference (UTR) is required for ${data.mode}.`,
      });
    }
  });

export const reversePaymentSchema = z
  .object({
    reason: z.string().trim().min(2, 'A mandatory reason is required to reverse a payment').max(400),
  })
  .strict();

export const dailySummaryQuerySchema = z.object({
  date: z.string().trim().optional(),
});

export const submitHandoverSchema = z
  .object({
    date: z.string().trim().regex(/^\d{2}\/\d{2}\/\d{4}$/, 'Date must be DD/MM/YYYY'),
    handedOverCash: z.coerce.number().min(0),
    note: z.string().trim().max(400).optional(),
  })
  .strict();

export const confirmHandoverSchema = z
  .object({
    varianceReason: z.string().trim().max(400).optional(),
  })
  .strict();

export const duesQuerySchema = z.object({
  area: z.string().trim().max(100).optional(),
  bucket: z.enum(['all', '0-10', '11-30', '31-60', '60+']).optional(),
  sort: z.enum(['amount', 'age']).optional().default('amount'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
