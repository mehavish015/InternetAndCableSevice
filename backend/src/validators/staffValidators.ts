import { z } from 'zod';

export const createStaffSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is required').max(120),
    role: z.enum(['admin', 'technician', 'collector']),
    phone: z.string().trim().min(10, 'Phone must be 10 digits').max(20),
    email: z.string().trim().email('Invalid email address').max(160).optional().or(z.literal('')),
    assignedAreas: z.array(z.string().trim().min(1)).optional(),
    hasLogin: z.boolean().optional(),
  })
  .strict();

export const staffQuerySchema = z.object({
  role: z.enum(['all', 'admin', 'technician', 'collector', 'customer']).optional(),
  active: z.enum(['true', 'false', 'all']).optional(),
});

export const staffIdParamSchema = z.object({
  id: z.string().trim().min(1),
});
