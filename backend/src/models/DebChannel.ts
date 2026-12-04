import mongoose, { Schema } from 'mongoose';

export interface DebChannelDoc {
  id: string;
  name: string;
  category: string;
  price: number;
}

const debChannelSchema = new Schema<DebChannelDoc>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
  },
  { collection: 'deb_channels', timestamps: true }
);

export const DebChannelModel = mongoose.model<DebChannelDoc>('DebChannel', debChannelSchema);
