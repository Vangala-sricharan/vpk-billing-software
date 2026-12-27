import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface KhathaEntryDocument extends Document {
  billId: Types.ObjectId;
  billNumber: number;
  businessDate: string;
  customerName: string;
  customerKey: string;
  amount: number;
  billTotalAmount: number;
  createdAt: Date;
  updatedAt: Date;
}

const khathaEntrySchema = new Schema<KhathaEntryDocument>(
  {
    billId: {
      type: Schema.Types.ObjectId,
      ref: 'Bill',
      required: true,
      unique: true,
    },
    billNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    businessDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    customerName: {
      type: String,
      required: false,
      default: '',
      trim: true,
      maxlength: 120,
    },
    customerKey: {
      type: String,
      required: false,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 120,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    billTotalAmount: {
      type: Number,
      required: true,
      min: 0.01,
    },
  },
  {
    collection: 'khatha_entries',
    timestamps: true,
    versionKey: false,
  }
);

khathaEntrySchema.index({ customerKey: 1, businessDate: -1, billNumber: -1 });
khathaEntrySchema.index({ businessDate: -1, billNumber: -1 });

export const KhathaEntryModel =
  (mongoose.models.KhathaEntry as mongoose.Model<KhathaEntryDocument>) ||
  mongoose.model<KhathaEntryDocument>('KhathaEntry', khathaEntrySchema);
