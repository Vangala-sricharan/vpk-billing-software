import mongoose, { Schema, type Document } from 'mongoose';

export interface DailySequenceDocument extends Document {
  businessDate: string;
  lastBillNumber: number;
  updatedAt: Date;
}

const dailySequenceSchema = new Schema<DailySequenceDocument>(
  {
    businessDate: {
      type: String,
      required: true,
      unique: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    lastBillNumber: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    collection: 'daily_sequences',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  }
);

export const DailySequenceModel =
  (mongoose.models.DailySequence as mongoose.Model<DailySequenceDocument>) ||
  mongoose.model<DailySequenceDocument>('DailySequence', dailySequenceSchema);
