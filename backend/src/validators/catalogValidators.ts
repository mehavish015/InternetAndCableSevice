import { z } from 'zod';
import { env } from '../config/env.js';

export const createAreaSchema = z
  .object({
    name: z.string().trim().min(2, 'Area name is required').max(100),
  })
  .strict();

export const renameAreaSchema = z
  .object({
    name: z.string().trim().min(2, 'Area name is required').max(100),
  })
  .strict();

export const createPlanSchema = z
  .object({
    type: z.enum(['internet', 'cable']),
    name: z.string().trim().min(2, 'Plan name is required').max(120),
    speedMbps: z.coerce.number().int().positive().max(10000).optional(),
    price: z.coerce.number().positive('Price must be greater than 0').max(env.MAX_PLAN_PRICE),
    info: z.string().trim().max(300).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === 'internet' && (!data.speedMbps || data.speedMbps <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['speedMbps'],
        message: 'Speed in Mbps is required for Internet plans.',
      });
    }
  });

export const updatePlanPriceSchema = z
  .object({
    price: z.coerce.number().positive('Price must be greater than 0').max(env.MAX_PLAN_PRICE),
  })
  .strict();

export const planQuerySchema = z.object({
  type: z.enum(['all', 'internet', 'cable']).optional(),
  active: z.enum(['all', 'true', 'false']).optional(),
});
