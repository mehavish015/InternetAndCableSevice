import mongoose, { Schema } from 'mongoose';
import { USER_ROLES, type UserRole } from '../constants/enums.js';

export interface UserDoc {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  phone: string;
  email: string;
  passwordHash: string;
  active: boolean;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: number | null;
  tokenVersion: number;
  assignedAreas: string[];
  customerId?: string;
  hasLogin: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, enum: USER_ROLES, index: true },
    roleLabel: { type: String, required: true },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    active: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Number, default: null },
    tokenVersion: { type: Number, default: 0 },
    assignedAreas: { type: [String], default: [] },
    customerId: { type: String, default: undefined, index: true },
    hasLogin: { type: Boolean, default: true },
  },
  { collection: 'users', timestamps: true }
);

userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string', $gt: '' } } }
);

export const UserModel = mongoose.model<UserDoc>('User', userSchema);
