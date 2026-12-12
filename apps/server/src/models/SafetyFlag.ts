import mongoose, { Schema, Document } from 'mongoose';

export interface ISafetyFlag extends Document {
  userId: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  source: 'chat' | 'voice' | 'journal' | 'mood';
  severity: 'high' | 'medium';
  reason: string;
  excerpt: string;
  status: 'active' | 'resolved';
  resolvedBy?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SafetyFlagSchema = new Schema<ISafetyFlag>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: 'Aura Member' },
    userEmail: { type: String, default: '' },
    source: {
      type: String,
      enum: ['chat', 'voice', 'journal', 'mood'],
      required: true,
    },
    severity: {
      type: String,
      enum: ['high', 'medium'],
      default: 'medium',
    },
    reason: { type: String, required: true },
    excerpt: { type: String, required: true },
    status: {
      type: String,
      enum: ['active', 'resolved'],
      default: 'active',
      index: true,
    },
    resolvedBy: { type: String },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

export const SafetyFlag =
  mongoose.models.SafetyFlag ||
  mongoose.model<ISafetyFlag>('SafetyFlag', SafetyFlagSchema);