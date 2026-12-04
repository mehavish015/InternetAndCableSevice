import mongoose, { Schema } from 'mongoose';

export interface AnalyticsEventDoc {
  eventName: string;
  userId?: string;
  role?: string;
  properties: Record<string, unknown>;
  occurredAt: Date;
}

const analyticsEventSchema = new Schema<AnalyticsEventDoc>(
  {
    eventName: { type: String, required: true, index: true },
    userId: { type: String, index: true },
    role: { type: String },
    properties: { type: Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, default: Date.now, index: true },
  },
  { collection: 'analytics_events', timestamps: false }
);

export const AnalyticsEventModel = mongoose.model<AnalyticsEventDoc>(
  'AnalyticsEvent',
  analyticsEventSchema
);
