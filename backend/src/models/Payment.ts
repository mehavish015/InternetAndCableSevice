import mongoose, { Schema } from 'mongoose';
import { PAYMENT_MODES, type PaymentMode } from '../constants/enums.js';

export interface PaymentAllocation {
  billId: string;
  cycle: string;
  allocatedAmount: number;
}

export interface PaymentDoc {
  id: string;
  receiptNo: string;
  customerId: string;
  customerName: string;
  areaName: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  collectedBy: string;
  collectedByUserId?: string;
  paymentDate: string;
  createdAtMs: number;
  note?: string;
  allocations: PaymentAllocation[];
  creditAdded: number;
  reversed: boolean;
  reversalReason?: string;
  reversedAt?: string;
  reversedBy?: string;
  idempotencyKey?: string;
}

const paymentSchema = new Schema<PaymentDoc>(
  {
    id: { type: String, required: true, unique: true },
    receiptNo: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    areaName: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    mode: { type: String, required: true, enum: PAYMENT_MODES },
    reference: { type: String, default: '' },
    collectedBy: { type: String, required: true },
    collectedByUserId: { type: String, index: true },
    paymentDate: { type: String, required: true, index: true },
    createdAtMs: { type: Number, required: true, index: true },
    note: { type: String },
    allocations: {
      type: [
        {
          _id: false,
          billId: { type: String, required: true },
          cycle: { type: String, required: true },
          allocatedAmount: { type: Number, required: true },
        },
      ],
      default: [],
    },
    creditAdded: { type: Number, default: 0, min: 0 },
    reversed: { type: Boolean, default: false, index: true },
    reversalReason: { type: String },
    reversedAt: { type: String },
    reversedBy: { type: String },
    idempotencyKey: { type: String },
  },
  { collection: 'payments', timestamps: true }
);

paymentSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string', $gt: '' } } }
);
paymentSchema.index({ customerId: 1, createdAtMs: -1 });
paymentSchema.index({ paymentDate: 1, reversed: 1 });
paymentSchema.index({ collectedBy: 1, paymentDate: 1 });

export const PaymentModel = mongoose.model<PaymentDoc>('Payment', paymentSchema);
