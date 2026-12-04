import mongoose, { Schema } from 'mongoose';
import {
  SERVICE_REQUEST_STATUSES,
  SERVICE_REQUEST_TYPES,
  type ServiceRequestStatus,
  type ServiceRequestType,
} from '../constants/enums.js';

export interface ServiceRequestDoc {
  id: string;
  customerId?: string;
  prospectName?: string;
  prospectPhone?: string;
  areaName?: string;
  address?: string;
  type: ServiceRequestType;
  requestedPlanId?: string;
  details: string;
  status: ServiceRequestStatus;
  decisionReason?: string;
  createdBy: string;
  decidedBy?: string;
  convertedCustomerId?: string;
}

const serviceRequestSchema = new Schema<ServiceRequestDoc>(
  {
    id: { type: String, required: true, unique: true },
    customerId: { type: String, index: true },
    prospectName: { type: String },
    prospectPhone: { type: String },
    areaName: { type: String },
    address: { type: String },
    type: { type: String, required: true, enum: SERVICE_REQUEST_TYPES },
    requestedPlanId: { type: String },
    details: { type: String, required: true },
    status: { type: String, required: true, enum: SERVICE_REQUEST_STATUSES, default: 'New' },
    decisionReason: { type: String },
    createdBy: { type: String, required: true },
    decidedBy: { type: String },
    convertedCustomerId: { type: String },
  },
  { collection: 'service_requests', timestamps: true }
);

export const ServiceRequestModel = mongoose.model<ServiceRequestDoc>(
  'ServiceRequest',
  serviceRequestSchema
);
