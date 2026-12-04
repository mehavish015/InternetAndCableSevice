import mongoose, { Schema } from 'mongoose';
import { REMINDER_TEMPLATES, type ReminderTemplateName } from '../constants/enums.js';

export interface ReminderLogDoc {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  amount: number;
  template: ReminderTemplateName;
  channel: 'WhatsApp' | 'SMS' | 'Email';
  status: 'Sent' | 'Failed';
  sentBy: string;
  sentAt: string;
  messagePreview: string;
  errorMessage?: string;
}

const reminderLogSchema = new Schema<ReminderLogDoc>(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    phone: { type: String, required: true },
    amount: { type: Number, required: true },
    template: { type: String, required: true, enum: REMINDER_TEMPLATES },
    channel: { type: String, required: true, enum: ['WhatsApp', 'SMS', 'Email'], default: 'WhatsApp' },
    status: { type: String, required: true, enum: ['Sent', 'Failed'], default: 'Sent' },
    sentBy: { type: String, required: true },
    sentAt: { type: String, required: true },
    messagePreview: { type: String, required: true },
    errorMessage: { type: String },
  },
  { collection: 'reminder_logs', timestamps: { createdAt: true, updatedAt: false } }
);

export const ReminderLogModel = mongoose.model<ReminderLogDoc>('ReminderLog', reminderLogSchema);
