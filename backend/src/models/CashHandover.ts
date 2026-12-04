import mongoose, { Schema } from 'mongoose';

export interface CashHandoverDoc {
  id: string;
  collectorId: string;
  collectorName: string;
  date: string;
  recordedCash: number;
  handedOverCash: number;
  variance: number;
  varianceReason?: string;
  note?: string;
  status: 'Submitted' | 'Confirmed';
  confirmedBy?: string;
  confirmedAt?: string;
}

const cashHandoverSchema = new Schema<CashHandoverDoc>(
  {
    id: { type: String, required: true, unique: true },
    collectorId: { type: String, required: true, index: true },
    collectorName: { type: String, required: true },
    date: { type: String, required: true, index: true },
    recordedCash: { type: Number, required: true, min: 0 },
    handedOverCash: { type: Number, required: true, min: 0 },
    variance: { type: Number, required: true },
    varianceReason: { type: String },
    note: { type: String },
    status: { type: String, enum: ['Submitted', 'Confirmed'], default: 'Submitted' },
    confirmedBy: { type: String },
    confirmedAt: { type: String },
  },
  { collection: 'cash_handovers', timestamps: true }
);

export const CashHandoverModel = mongoose.model<CashHandoverDoc>(
  'CashHandover',
  cashHandoverSchema
);
