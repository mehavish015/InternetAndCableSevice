import mongoose, { Schema } from 'mongoose';

export interface BusinessSettingsDoc {
  _id: string;
  businessName: string;
  address: string;
  contactPhone: string;
  billPrefix: string;
  receiptPrefix: string;
  ticketPrefix: string;
  defaultDueDay: number;
  overdueThresholdDays: number;
  complaintSlaHours: number;
  upiId: string;
  currentCycle: string;
  reminderTemplates: {
    beforeDue: string;
    onDue: string;
    overdue: string;
  };
}

const settingsSchema = new Schema<BusinessSettingsDoc>(
  {
    _id: { type: String, required: true, default: 'default' },
    businessName: { type: String, required: true },
    address: { type: String, required: true },
    contactPhone: { type: String, required: true },
    billPrefix: { type: String, required: true },
    receiptPrefix: { type: String, required: true },
    ticketPrefix: { type: String, required: true },
    defaultDueDay: { type: Number, required: true, min: 1, max: 28 },
    overdueThresholdDays: { type: Number, required: true, min: 1 },
    complaintSlaHours: { type: Number, required: true, min: 1 },
    upiId: { type: String, default: '' },
    currentCycle: { type: String, required: true },
    reminderTemplates: {
      beforeDue: { type: String, required: true },
      onDue: { type: String, required: true },
      overdue: { type: String, required: true },
    },
  },
  { collection: 'settings', timestamps: true }
);

export const SettingsModel = mongoose.model<BusinessSettingsDoc>('Settings', settingsSchema);
