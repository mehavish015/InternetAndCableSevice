import mongoose, { Schema } from 'mongoose';

export type JobType = 'BILL_GENERATION' | 'REMINDER_BATCH';
export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'dead_letter';

export interface JobDoc {
  id: string;
  type: JobType;
  payload: Record<string, unknown>;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  nextRunAt: Date;
  lockedUntil: Date | null;
  progress?: Record<string, unknown>;
  result?: Record<string, unknown>;
  errorSummary?: string;
  createdBy: string;
}

const jobSchema = new Schema<JobDoc>(
  {
    id: { type: String, required: true, unique: true },
    type: { type: String, required: true, enum: ['BILL_GENERATION', 'REMINDER_BATCH'] },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'processing', 'completed', 'failed', 'dead_letter'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    nextRunAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date, default: null },
    progress: { type: Schema.Types.Mixed },
    result: { type: Schema.Types.Mixed },
    errorSummary: { type: String },
    createdBy: { type: String, required: true },
  },
  { collection: 'jobs', timestamps: true }
);

jobSchema.index({ status: 1, nextRunAt: 1 });

export const JobModel = mongoose.model<JobDoc>('Job', jobSchema);
