import { z } from 'zod';

export const customerListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  area: z.string().trim().max(100).optional(),
  planId: z.string().trim().max(80).optional(),
  connectionStatus: z
    .enum(['all', 'Pending Installation', 'Active', 'Suspended', 'Disconnected'])
    .optional(),
  paymentStatus: z.enum(['all', 'paid', 'due', 'overdue']).optional(),
  includeArchived: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(2, 'Customer name is required').max(140),
    phone: z.string().trim().min(10, 'Primary phone must be 10 digits').max(20),
    altPhone: z.string().trim().max(20).optional().or(z.literal('')),
    email: z.string().trim().email('Invalid email').max(160).optional().or(z.literal('')),
    areaName: z.string().trim().min(1, 'Area is required').max(100),
    address: z.string().trim().min(3, 'Address is required').max(300),
    internetPlanId: z.string().trim().optional().or(z.literal('')),
    cablePlanId: z.string().trim().optional().or(z.literal('')),
    notes: z.string().trim().max(1000).optional().or(z.literal('')),
    confirmDuplicatePhone: z.boolean().optional(),
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(140),
    phone: z.string().trim().min(10).max(20),
    altPhone: z.string().trim().max(20).optional().or(z.literal('')),
    email: z.string().trim().email().max(160).optional().or(z.literal('')),
    areaName: z.string().trim().min(1).max(100),
    address: z.string().trim().min(3).max(300),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const archiveCustomerSchema = z
  .object({
    reason: z.string().trim().min(2, 'A mandatory reason is required to archive a customer').max(400),
    confirmWithDues: z.boolean().optional(),
  })
  .strict();

export const addCustomerNoteSchema = z
  .object({
    text: z.string().trim().min(1, 'Note text is required').max(1000),
  })
  .strict();

export const addConnectionSchema = z
  .object({
    type: z.enum(['internet', 'cable']),
    planId: z.string().trim().min(1),
    deviceId: z.string().trim().max(100).optional().or(z.literal('')),
    installedAt: z.string().trim().optional(),
    serviceAddress: z.string().trim().max(300).optional(),
    status: z.enum(['Pending Installation', 'Active', 'Suspended', 'Disconnected']).default('Active'),
  })
  .strict();

export const updateConnectionStatusSchema = z
  .object({
    status: z.enum(['Pending Installation', 'Active', 'Suspended', 'Disconnected']),
    reason: z.string().trim().max(400).optional(),
  })
  .strict();

export const changeConnectionPlanSchema = z
  .object({
    planId: z.string().trim().min(1),
  })
  .strict();

export const updateDebChannelsSchema = z
  .object({
    channelIds: z.array(z.string().trim().min(1)),
  })
  .strict();
