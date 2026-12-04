import mongoose, { type ClientSession, Schema } from 'mongoose';

interface CounterDoc {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<CounterDoc>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 1 },
  },
  { collection: 'counters', versionKey: false }
);

export const CounterModel = mongoose.model<CounterDoc>('Counter', counterSchema);

/**
 * Atomically allocates and returns the next sequence number for a given counter key.
 */
export async function nextSequence(
  key: string,
  session?: ClientSession,
  initialStart = 1
): Promise<number> {
  const existing = await CounterModel.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: false, session }
  );
  if (existing) {
    return existing.seq;
  }

  // Initialize safely when counter does not yet exist
  const created = await CounterModel.findOneAndUpdate(
    { _id: key },
    { $setOnInsert: { seq: initialStart + 1 } },
    { upsert: true, new: false, session }
  );
  return created ? created.seq : initialStart;
}
