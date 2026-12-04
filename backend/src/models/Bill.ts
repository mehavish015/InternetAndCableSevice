import mongoose, { Schema } from 'mongoose';
import { BILL_STATUSES, type BillStatus } from '../constants/enums.js';

export interface BillLineItem {
  label: string;
  amount: number;
  connectionId?: string;
  isAdjustment?: boolean;
  reason?: string;
}

export interface BillDoc {
  id: string;
  customerId: string;
  customerName: string;
  areaName: string;
  cycle: string;
  issueDate: string;
  dueDate: string;
  dueDateObj?: Date;
  servicesSummary: string;
  breakdown: BillLineItem[];
  planAmount: number;
  carriedForward: number;
  paidAmount: number;
  status: BillStatus;
  daysPastDue: number;
  voidReason?: string;
  dueExtensionReason?: string;
  idempotencyKey?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const billSchema = new Schema<BillDoc>(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    areaName: { type: String, required: true, index: true },
    cycle: { type: String, required: true, index: true },
    issueDate: { type: String, required: true },
    dueDate: { type: String, required: true },
    dueDateObj: { type: Date },
    servicesSummary: { type: String, required: true },
    breakdown: {
      type: [
        {
          _id: false,
          label: { type: String, required: true },
          amount: { type: Number, required: true },
          connectionId: { type: String },
          isAdjustment: { type: Boolean },
          reason: { type: String },
        },
      ],
      default: [],
    },
    planAmount: { type: Number, required: true, min: 0 },
    carriedForward: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, required: true, enum: BILL_STATUSES, index: true },
    daysPastDue: { type: Number, default: 0, min: 0 },
    voidReason: { type: String },
    dueExtensionReason: { type: String },
    idempotencyKey: { type: String },
  },
  { collection: 'bills', timestamps: true }
);

// Prevent duplicate active bills for the same customer and cycle (NFR-REL-01)
billSchema.index(
  { customerId: 1, cycle: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['Draft', 'Issued', 'Partially Paid', 'Paid'] },
    },
  }
);
billSchema.index({ customerId: 1, status: 1, dueDateObj: 1 });
billSchema.index({ cycle: 1, status: 1 });

export const BillModel = mongoose.model<BillDoc>('Bill', billSchema);
