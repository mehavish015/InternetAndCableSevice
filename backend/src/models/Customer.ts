import mongoose, { Schema } from 'mongoose';
import {
  CONNECTION_STATUSES,
  CUSTOMER_STATUSES,
  PLAN_TYPES,
  type ConnectionStatus,
  type CustomerStatus,
  type PlanType,
} from '../constants/enums.js';

export interface ConnectionStatusHistory {
  from: ConnectionStatus | null;
  to: ConnectionStatus;
  date: string;
  user: string;
  reason?: string;
}

export interface ConnectionPlanHistory {
  oldPlanId: string;
  oldPlanName: string;
  newPlanId: string;
  newPlanName: string;
  date: string;
  user: string;
}

export interface ConnectionSubdoc {
  id: string;
  type: PlanType;
  planId: string;
  planName: string;
  price: number;
  deviceId: string;
  installedAt: string;
  serviceAddress: string;
  status: ConnectionStatus;
  selectedChannelIds?: string[];
  statusHistory: ConnectionStatusHistory[];
  planHistory?: ConnectionPlanHistory[];
}

export interface CustomerNoteSubdoc {
  id: string;
  text: string;
  author: string;
  createdAt: string;
  createdAtMs?: number;
}

export interface CustomerDoc {
  id: string;
  name: string;
  phone: string;
  altPhone?: string;
  email?: string;
  areaId: string;
  areaName: string;
  address: string;
  status: CustomerStatus;
  archivedReason?: string;
  creditBalance: number;
  connections: ConnectionSubdoc[];
  notes: CustomerNoteSubdoc[];
  createdAt: string;
  version: number;
}

const connectionSchema = new Schema<ConnectionSubdoc>(
  {
    id: { type: String, required: true },
    type: { type: String, required: true, enum: PLAN_TYPES },
    planId: { type: String, required: true },
    planName: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    deviceId: { type: String, default: '' },
    installedAt: { type: String, required: true },
    serviceAddress: { type: String, required: true },
    status: { type: String, required: true, enum: CONNECTION_STATUSES },
    selectedChannelIds: { type: [String], default: undefined },
    statusHistory: {
      type: [
        {
          _id: false,
          from: { type: String, default: null },
          to: { type: String, required: true, enum: CONNECTION_STATUSES },
          date: { type: String, required: true },
          user: { type: String, required: true },
          reason: { type: String },
        },
      ],
      default: [],
    },
    planHistory: {
      type: [
        {
          _id: false,
          oldPlanId: { type: String, required: true },
          oldPlanName: { type: String, required: true },
          newPlanId: { type: String, required: true },
          newPlanName: { type: String, required: true },
          date: { type: String, required: true },
          user: { type: String, required: true },
        },
      ],
      default: undefined,
    },
  },
  { _id: false }
);

const customerNoteSchema = new Schema<CustomerNoteSubdoc>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    author: { type: String, required: true },
    createdAt: { type: String, required: true },
    createdAtMs: { type: Number },
  },
  { _id: false }
);

const customerSchema = new Schema<CustomerDoc>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    altPhone: { type: String, trim: true },
    email: { type: String, trim: true },
    areaId: { type: String, required: true, index: true },
    areaName: { type: String, required: true, index: true },
    address: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: CUSTOMER_STATUSES, default: 'Active', index: true },
    archivedReason: { type: String },
    creditBalance: { type: Number, default: 0, min: 0 },
    connections: { type: [connectionSchema], default: [] },
    notes: { type: [customerNoteSchema], default: [] },
    createdAt: { type: String, required: true },
    version: { type: Number, default: 1 },
  },
  { collection: 'customers', timestamps: { createdAt: false, updatedAt: true } }
);

customerSchema.index({ phone: 1 });
customerSchema.index({ name: 1 });
customerSchema.index({ areaName: 1, status: 1 });
customerSchema.index({ 'connections.status': 1 });

export const CustomerModel = mongoose.model<CustomerDoc>('Customer', customerSchema);
