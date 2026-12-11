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

export default app;