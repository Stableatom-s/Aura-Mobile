import mongoose, { Schema, Document } from 'mongoose';

export interface IMoodEntry {
  mood: string;
  recordedAt: Date;
}

export interface IUser extends Document {
  email: string;
  googleId?: string;
  appleId?: string;
  fullName: string;
  gender?: string;
  dateOfBirth?: {
    month: string;
    day: number;
    year: number;
  };
  avatarUrl?: string;
  country?: string;
  deviceName?: string;
  appVersion?: string;
  lastActiveAt?: Date;
  moodHistory: IMoodEntry[];
  onboardingCompleted: boolean;
  preferences: {
    theme: 'dark' | 'light' | 'auto';
    accentColor: string;
    fontSize: 'small' | 'medium' | 'large';
    language: 'en' | 'hi';
    dailyReminders: boolean;
    hapticFeedback: boolean;
  };
  subscription: {
    isPro: boolean;
    plan?: string;
    expiresAt?: Date;
  };
  credits: number;
  streak: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    googleId: { type: String, sparse: true },
    appleId: { type: String, sparse: true },
    fullName: { type: String, default: '' },
    gender: { type: String },
    dateOfBirth: {
      month: String,
      day: Number,
      year: Number,
    },
    avatarUrl: { type: String },
    country: { type: String, default: 'IN' },
    deviceName: { type: String, default: '' },
    appVersion: { type: String, default: '' },
    lastActiveAt: { type: Date, default: Date.now },
    moodHistory: [
      {
        mood: { type: String, required: true },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    onboardingCompleted: { type: Boolean, default: false },
    preferences: {
      theme: { type: String, enum: ['dark', 'light', 'auto'], default: 'dark' },
      accentColor: { type: String, default: '#7C6BFF' },
      fontSize: { type: String, enum: ['small', 'medium', 'large'], default: 'medium' },
      language: { type: String, enum: ['en', 'hi'], default: 'en' },
      dailyReminders: { type: Boolean, default: true },
      hapticFeedback: { type: Boolean, default: true },
    },
    subscription: {
      isPro: { type: Boolean, default: false },
      plan: { type: String },
      expiresAt: { type: Date },
    },
    credits: { type: Number, default: 9999 },
    streak: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const User =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);