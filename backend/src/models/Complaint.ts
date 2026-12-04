import mongoose, { Schema } from 'mongoose';
import {
  COMPLAINT_CHANNELS,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  type ComplaintChannel,
  type ComplaintPriority,
  type ComplaintStatus,
} from '../constants/enums.js';

export interface ComplaintHistoryItem {
  action: string;
  user: string;
  at: string;
  note?: string;
}

export interface ComplaintDoc {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  areaName: string;
  category: string;
  title: string;
  description: string;
  channel: ComplaintChannel;
  priority: ComplaintPriority;
  slaOverdue: boolean;
  assignedTechId: string | null;
  assignedTechName: string | null;
  status: ComplaintStatus;
  loggedAt: string;
  loggedAtMs: number;
  meta: string;
  resolutionNote?: string;
  rating?: number;
  reopenCount: number;
  repeatFlag?: boolean;
  disconnectedCustomerFlag?: boolean;
  history: ComplaintHistoryItem[];
}

const complaintSchema = new Schema<ComplaintDoc>(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    customerAddress: { type: String, required: true },
    areaName: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    channel: { type: String, required: true, enum: COMPLAINT_CHANNELS },
    priority: { type: String, required: true, enum: COMPLAINT_PRIORITIES, default: 'Normal' },
    slaOverdue: { type: Boolean, default: false },
    assignedTechId: { type: String, default: null, index: true },
    assignedTechName: { type: String, default: null },
    status: { type: String, required: true, enum: COMPLAINT_STATUSES, index: true },
    loggedAt: { type: String, required: true },
    loggedAtMs: { type: Number, required: true, default: () => Date.now() },
    meta: { type: String, required: true },
    resolutionNote: { type: String },
    rating: { type: Number, min: 1, max: 5 },
    reopenCount: { type: Number, default: 0 },
    repeatFlag: { type: Boolean, default: false },
    disconnectedCustomerFlag: { type: Boolean, default: false },
    history: {
      type: [
        {
          _id: false,
          action: { type: String, required: true },
          user: { type: String, required: true },
          at: { type: String, required: true },
          note: { type: String },
        },
      ],
      default: [],
    },
  },
  { collection: 'complaints', timestamps: true }
);

complaintSchema.index({ assignedTechId: 1, status: 1 });
complaintSchema.index({ status: 1, areaName: 1 });
complaintSchema.index({ customerId: 1, category: 1, loggedAtMs: -1 });

export const ComplaintModel = mongoose.model<ComplaintDoc>('Complaint', complaintSchema);
