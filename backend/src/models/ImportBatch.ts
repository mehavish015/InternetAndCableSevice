import mongoose, { Schema } from 'mongoose';

export interface ImportRowError {
  row: number;
  reason: string;
  phone?: string;
  name?: string;
}

export interface ImportBatchDoc {
  id: string;
  fileName: string;
  uploadedBy: string;
  totalRows: number;
  imported: number;
  skipped: number;
  openingBillsCreated: number;
  openingBalanceTotal: number;
  errors: ImportRowError[];
  status: 'Completed' | 'Failed';
}

const importBatchSchema = new Schema<ImportBatchDoc>(
  {
    id: { type: String, required: true, unique: true },
    fileName: { type: String, required: true },
    uploadedBy: { type: String, required: true },
    totalRows: { type: Number, required: true },
    imported: { type: Number, required: true },
    skipped: { type: Number, required: true },
    openingBillsCreated: { type: Number, default: 0 },
    openingBalanceTotal: { type: Number, default: 0 },
    errors: {
      type: [
        {
          _id: false,
          row: { type: Number, required: true },
          reason: { type: String, required: true },
          phone: { type: String },
          name: { type: String },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ['Completed', 'Failed'], default: 'Completed' },
  },
  { collection: 'import_batches', timestamps: true, suppressReservedKeysWarning: true }
);

export const ImportBatchModel = mongoose.model<ImportBatchDoc>('ImportBatch', importBatchSchema);
