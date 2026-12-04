import { z } from 'zod';

export const billListQuerySchema = z.object({
  cycle: z.string().trim().max(40).optional(),
  status: z.enum(['all', 'Draft', 'Issued', 'Partially Paid', 'Paid', 'Void']).optional(),
  customerId: z.string().trim().max(40).optional(),
  area: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const generateBillsSchema = z
  .object({
    cycle: z.string().trim().min(3, 'Billing cycle is required (e.g., Dec 2026)').max(40),
    dueDay: z.coerce.number().int().min(1).max(28).optional(),
    dueDate: z.string().trim().optional(),
    async: z.boolean().optional(),
  })
  .strict();

export const adjustBillSchema = z
  .object({
    deltaAmount: z.coerce.number().finite().refine((v) => v !== 0, 'Adjustment amount cannot be 0'),
    reason: z.string().trim().min(2, 'A mandatory reason is required to adjust a draft bill').max(400),
  })
  .strict();

export const issueAllBillsSchema = z
  .object({
    cycle: z.string().trim().min(3).max(40),
  })
  .strict();

export const voidBillSchema = z
  .object({
    reason: z.string().trim().min(2, 'A mandatory audit reason is required to void a bill').max(400),
  })
  .strict();

export const extendDueDateSchema = z
  .object({
    newDueDate: z.string().trim().regex(/^\d{2}\/\d{2}\/\d{4}$/, 'Due date must be DD/MM/YYYY'),
    reason: z.string().trim().min(2, 'Reason is required to extend due date').max(400),
  })
  .strict();
