import mongoose, { Schema, model, Document, Types } from 'mongoose';

export interface ICreditTransaction extends Document {
  userId: Types.ObjectId;
  packId: string;
  credits: number;
  amountInPaise: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  status: 'created' | 'paid' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

const CreditTransactionSchema = new Schema<ICreditTransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    packId: { type: String, required: true },
    credits: { type: Number, required: true },
    amountInPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String },
    status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created' },
  },
  { timestamps: true }
);

export const CreditTransaction =
  mongoose.models.CreditTransaction ||
  model<ICreditTransaction>('CreditTransaction', CreditTransactionSchema);