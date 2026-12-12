import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { User } from './src/models/User.js';
import authRoutes from './src/routes/authRoutes.js';
import adminRoutes from './src/routes/adminRoutes.js';
import chatRoutes from './src/routes/chatRoutes.js';
import journalRoutes from './src/routes/journalRoutes.js';
import paymentRoutes from './src/routes/paymentRoutes.js';
import activityRoutes from './src/routes/activityRoutes.js';


dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/aura_db';

// Cache MongoDB connection across warm Vercel serverless invocations
let cachedConnPromise: Promise<typeof mongoose> | null = null;

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!cachedConnPromise) {
    cachedConnPromise = mongoose.connect(MONGO_URI);
  }
  await cachedConnPromise;
}

// Global Middlewares (keep raw body parser for Razorpay webhook ahead of express.json)
app.use(cors());
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());

// Health Check
app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'Aura API', timestamp: new Date().toISOString() });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Ensure MongoDB is connected before hitting API routes
app.use('/api', async (_req, res, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (err: any) {
    cachedConnPromise = null;
    console.error('MongoDB connection error:', err);
    res.status(500).json({ success: false, message: 'Database connection unavailable' });
  }
});

// Core API Routes
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/activity', activityRoutes);

// Test Routes (disabled in production)
if (process.env.NODE_ENV !== 'production') {
  app.post('/api/users/test', async (req, res) => {
    try {
      const user = await User.create({
        email: req.body.email || `test_${Date.now()}@example.com`,
        fullName: req.body.fullName || 'Tanmay',
        dateOfBirth: req.body.dateOfBirth || { month: 'June', day: 15, year: 2002 },
      });
      res.status(201).json({ success: true, user });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  app.get('/api/users/test', async (_req, res) => {
    try {
      const users = await User.find().sort({ createdAt: -1 }).limit(10);
      res.json({ success: true, count: users.length, users });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });
}

// Start local HTTP listener only when not running inside Vercel serverless runtime
if (!process.env.VERCEL) {
  connectToDatabase()
    .then(() => {
      console.log('MongoDB Atlas connected successfully');
      app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
    })
    .catch((err) => {
      console.error('Database connection failed:', err);
    });
}

// Public Home, Privacy Policy & Terms pages for Google OAuth Branding
app.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Aura — Emotional Wellness Companion</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;line-height:1.6;color:#111}</style></head>
<body><h1>Aura</h1><p>Aura is an AI-powered emotional wellness and daily reflection companion.</p>
<p><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a></p></body></html>`);
});

app.get('/privacy', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Privacy Policy — Aura</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;line-height:1.6;color:#111}</style></head>
<body><h1>Privacy Policy</h1><p>Effective Date: December 2026</p>
<p>Aura collects your email address, display name, profile photo, mood selections, and journal entries solely to authenticate your account, personalize AI wellness conversations, and sync your data across devices.</p>
<p>We do not sell your personal data. You can export or permanently delete your account data anytime from the Aura app under Profile → Privacy &amp; Data.</p></body></html>`);
});

app.get('/terms', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Terms of Service — Aura</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;line-height:1.6;color:#111}</style></head>
<body><h1>Terms of Service</h1><p>Effective Date: December 2026</p>
<p>Aura provides AI-assisted emotional reflection and mindfulness tools for general wellness purposes and is not a substitute for professional medical or mental health care.</p>
<p>Chat credits purchased in the app are non-transferable and are automatically refunded if an AI response fails to generate.</p></body></html>`);
});

export default app;