import { z } from 'zod';

export const complaintListQuerySchema = z.object({
  status: z.enum(['all', 'Open', 'Assigned', 'In Progress', 'Resolved', 'Closed']).optional(),
  techId: z.string().trim().max(40).optional(),
  area: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  priority: z.enum(['all', 'Normal', 'Urgent']).optional(),
  slaOverdue: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const createComplaintSchema = z
  .object({
    customerId: z.string().trim().min(1).optional(),
    category: z.string().trim().min(2, 'Category is required').max(80),
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().min(2, 'Description is required').max(1000),
    priority: z.enum(['Normal', 'Urgent']).default('Normal'),
    channel: z.enum(['Phone', 'WhatsApp', 'Walk-in', 'Portal']).default('Phone'),
    assignedTechId: z.string().trim().nullable().optional(),
  })
  .strict();

export const assignComplaintSchema = z
  .object({
    techId: z.string().trim().min(1, 'Technician ID is required'),
  })
  .strict();

export const updateComplaintStatusSchema = z
  .object({
    status: z.enum(['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed']),
    note: z.string().trim().max(1000).optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
  })
  .strict();

export const createServiceRequestSchema = z
  .object({
    customerId: z.string().trim().optional(),
    prospectName: z.string().trim().max(140).optional(),
    prospectPhone: z.string().trim().max(20).optional(),
    areaName: z.string().trim().max(100).optional(),
    address: z.string().trim().max(300).optional(),
    type: z.enum(['new_connection', 'plan_change', 'disconnection', 'shifting']),
    requestedPlanId: z.string().trim().optional(),
    details: z.string().trim().min(2, 'Details are required').max(1000),
  })
  .strict();

export const decideServiceRequestSchema = z
  .object({
    status: z.enum(['In Review', 'Approved', 'Rejected', 'Completed']),
    decisionReason: z.string().trim().max(400).optional(),
    convertToCustomer: z.boolean().optional(),
  })
  .strict();

export const sendRemindersSchema = z
  .object({
    customerIds: z.array(z.string().trim().min(1)).min(1, 'Select at least one customer'),
    template: z.enum(['Before Due', 'On Due Date', 'Overdue Follow-up']),
    channel: z.enum(['WhatsApp', 'SMS', 'Email']).default('WhatsApp'),
  })
  .strict();

export const updateSettingsSchema = z
  .object({
    businessName: z.string().trim().min(2).max(160).optional(),
    address: z.string().trim().min(2).max(300).optional(),
    contactPhone: z.string().trim().min(5).max(40).optional(),
    billPrefix: z.string().trim().min(1).max(20).optional(),
    receiptPrefix: z.string().trim().min(1).max(20).optional(),
    ticketPrefix: z.string().trim().min(1).max(20).optional(),
    defaultDueDay: z.coerce.number().int().min(1).max(28).optional(),
    overdueThresholdDays: z.coerce.number().int().min(1).max(365).optional(),
    complaintSlaHours: z.coerce.number().int().min(1).max(720).optional(),
    upiId: z.string().trim().max(120).optional(),
    currentCycle: z.string().trim().max(40).optional(),
    reminderTemplates: z
      .object({
        beforeDue: z.string().trim().min(5).max(1000),
        onDue: z.string().trim().min(5).max(1000),
        overdue: z.string().trim().min(5).max(1000),
      })
      .optional(),
  })
  .strict();
