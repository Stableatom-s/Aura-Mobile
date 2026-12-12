import mongoose, { Schema, Document } from 'mongoose';

export interface IActivityLog extends Document {
  userId: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  type: 'login' | 'mood' | 'chat' | 'voice' | 'journal' | 'meditate';
  summary: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: 'Aura Member' },
    userEmail: { type: String, default: '' },
    type: {
      type: String,
      enum: ['login', 'mood', 'chat', 'voice', 'journal', 'meditate'],
      required: true,
    },
    summary: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ActivityLog =
  mongoose.models.ActivityLog ||
  mongoose.model<IActivityLog>('ActivityLog', ActivityLogSchema);