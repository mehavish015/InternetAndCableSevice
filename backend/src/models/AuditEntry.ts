import mongoose, { Schema } from 'mongoose';
import { AUDIT_ENTITY_TYPES, type AuditEntityType } from '../constants/enums.js';

export interface AuditEntryDoc {
  id: string;
  timestamp: string;
  createdAtMs: number;
  user: string;
  userId?: string;
  userRole: string;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  summary: string;
  reason?: string;
  changes?: Record<string, { old: unknown; new: unknown }>;
}

const auditEntrySchema = new Schema<AuditEntryDoc>(
  {
    id: { type: String, required: true, unique: true },
    timestamp: { type: String, required: true },
    createdAtMs: { type: Number, required: true, default: () => Date.now(), index: true },
    user: { type: String, required: true, index: true },
    userId: { type: String, index: true },
    userRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, enum: AUDIT_ENTITY_TYPES, index: true },
    entityId: { type: String, required: true, index: true },
    summary: { type: String, required: true },
    reason: { type: String },
    changes: { type: Schema.Types.Mixed },
  },
  { collection: 'audit_entries', timestamps: { createdAt: true, updatedAt: false } }
);

auditEntrySchema.index({ createdAtMs: -1 });

export const AuditEntryModel = mongoose.model<AuditEntryDoc>('AuditEntry', auditEntrySchema);
