import mongoose, { Schema, type Document } from 'mongoose';

export interface PaymentAllocation {
  enabled: boolean;
  amount: number;
}

export interface BillDocument extends Document {
  billNumber: number;
  businessDate: string;
  totalAmount: number;
  itemCount: number;
  payments: {
    cash: PaymentAllocation;
    upi: PaymentAllocation;
    khatha: PaymentAllocation;
  };
  khathaCustomerName: string;
  khathaCustomerKey: string;
  notes: string;
  clientRequestId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentAllocationSchema = new Schema<PaymentAllocation>(
  {
    enabled: { type: Boolean, required: true, default: false },
    amount: { type: Number, required: true, default: 0, min: 0 },
  },
  { _id: false }
);

const billSchema = new Schema<BillDocument>(
  {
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
    totalAmount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    itemCount: {
      type: Number,
      required: true,
      min: 1,
    },
    payments: {
      cash: { type: paymentAllocationSchema, required: true },
      upi: { type: paymentAllocationSchema, required: true },
      khatha: { type: paymentAllocationSchema, required: true },
    },
    khathaCustomerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    khathaCustomerKey: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 120,
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    clientRequestId: {
      type: String,
      sparse: true,
      unique: true,
      trim: true,
      maxlength: 100,
    },
  },
  {
    collection: 'bills',
    timestamps: true,
    versionKey: false,
  }
);

billSchema.index({ businessDate: 1, billNumber: 1 }, { unique: true });
billSchema.index({ businessDate: 1, createdAt: -1 });

export const BillModel =
  (mongoose.models.Bill as mongoose.Model<BillDocument>) ||
  mongoose.model<BillDocument>('Bill', billSchema);
