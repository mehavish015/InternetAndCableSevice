import mongoose, { Schema } from 'mongoose';
import { PLAN_TYPES, type PlanType } from '../constants/enums.js';

export interface PlanPriceHistory {
  oldPrice: number;
  newPrice: number;
  changedAt: string;
  changedBy: string;
}

export interface PlanDoc {
  id: string;
  name: string;
  nameLower: string;
  type: PlanType;
  speedMbps?: number;
  speedLabel?: string;
  info?: string;
  price: number;
  active: boolean;
  priceHistory: PlanPriceHistory[];
}

const planSchema = new Schema<PlanDoc>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, required: true, enum: PLAN_TYPES },
    speedMbps: { type: Number },
    speedLabel: { type: String },
    info: { type: String },
    price: { type: Number, required: true, min: 1 },
    active: { type: Boolean, default: true, index: true },
    priceHistory: {
      type: [
        {
          _id: false,
          oldPrice: { type: Number, required: true },
          newPrice: { type: Number, required: true },
          changedAt: { type: String, required: true },
          changedBy: { type: String, required: true },
        },
      ],
      default: [],
    },
  },
  { collection: 'plans', timestamps: true }
);

planSchema.index({ type: 1, nameLower: 1 }, { unique: true });

export const PlanModel = mongoose.model<PlanDoc>('Plan', planSchema);
