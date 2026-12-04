import mongoose, { Schema } from 'mongoose';

export interface AreaDoc {
  id: string;
  name: string;
  nameLower: string;
  baselineCustomers: number;
  baselineInternetLines: number;
  baselineCableLines: number;
  baselineBilled: number;
  baselineCollected: number;
  baselinePending: number;
}

const areaSchema = new Schema<AreaDoc>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true, unique: true, lowercase: true, trim: true },
    baselineCustomers: { type: Number, default: 0 },
    baselineInternetLines: { type: Number, default: 0 },
    baselineCableLines: { type: Number, default: 0 },
    baselineBilled: { type: Number, default: 0 },
    baselineCollected: { type: Number, default: 0 },
    baselinePending: { type: Number, default: 0 },
  },
  { collection: 'areas', timestamps: true }
);

export const AreaModel = mongoose.model<AreaDoc>('Area', areaSchema);
