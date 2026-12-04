import mongoose, { Schema } from 'mongoose';

export interface RefreshSessionDoc {
  tokenId: string;
  userId: string;
  tokenHash: string;
  lastActivityAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

const refreshSessionSchema = new Schema<RefreshSessionDoc>(
  {
    tokenId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true },
    lastActivityAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    ip: { type: String },
    userAgent: { type: String },
  },
  { collection: 'refresh_sessions', timestamps: { createdAt: true, updatedAt: false } }
);

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshSessionModel = mongoose.model<RefreshSessionDoc>(
  'RefreshSession',
  refreshSessionSchema
);
