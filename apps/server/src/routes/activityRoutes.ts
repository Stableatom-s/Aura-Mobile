import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { SafetyFlag } from '../models/SafetyFlag.js';
import { evaluateSafetySignal } from '../utils/safetyDetector.js';

const router = Router();

// POST /api/activity — Record a live action, update phone telemetry & evaluate safety signals
router.post('/', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { type, summary, metadata } = req.body;
    if (!type || !summary) {
      res.status(400).json({ success: false, message: 'type and summary are required' });
      return;
    }

    const deviceName = String(
      req.body?.deviceName || metadata?.deviceName || req.headers['x-device-name'] || ''
    ).trim();
    const appVersion = String(
      req.body?.appVersion || metadata?.appVersion || req.headers['x-app-version'] || ''
    ).trim();

    const userUpdate: Record<string, any> = {
      $set: {
        lastActiveAt: new Date(),
        ...(deviceName ? { deviceName } : {}),
        ...(appVersion ? { appVersion } : {}),
      },
    };

    if (type === 'mood' && metadata?.mood) {
      userUpdate.$push = {
        moodHistory: {
          $each: [{ mood: String(metadata.mood), recordedAt: new Date() }],
          $slice: -30,
        },
      };
    }

    const user = await User.findByIdAndUpdate(req.userId, userUpdate, { new: true }).select(
      'fullName email deviceName appVersion'
    );

    const entry = await ActivityLog.create({
      userId: req.userId,
      userName: user?.fullName || 'Aura Member',
      userEmail: user?.email || '',
      type,
      summary,
      metadata: {
        ...metadata,
        deviceName: deviceName || user?.deviceName || '',
        appVersion: appVersion || user?.appVersion || '',
      },
    });

    if (type === 'mood' || type === 'voice' || type === 'journal') {
      await evaluateSafetySignal({
        userId: req.userId,
        source: type,
        text: String(metadata?.mood || summary),
      }).catch(() => {});
    }

    res.status(201).json({ success: true, activity: entry });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to log activity' });
  }
});

// GET /api/activity/live — Fetch the 50 most recent events for the web console
router.get('/live', async (_req: Request, res: Response): Promise<void> => {
  try {
    const activities = await ActivityLog.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, activities });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch live activities' });
  }
});

// GET /api/activity/stats — Aggregated 7-day metrics for overview cards & charts
router.get('/stats', async (_req: Request, res: Response): Promise<void> => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [totalUsers, recentActivities] = await Promise.all([
      User.countDocuments(),
      ActivityLog.find({ createdAt: { $gte: sevenDaysAgo } })
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
    ]);

    res.json({
      success: true,
      totalUsers,
      recentActivities,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to load stats' });
  }
});

// GET /api/activity/users — Fetch all users with real phone names & live status for the web console
router.get('/users', async (_req: Request, res: Response): Promise<void> => {
  try {
    const users = await User.find().sort({ lastActiveAt: -1, updatedAt: -1 }).lean();

    const formatted = users.map((u: any) => ({
      id: String(u._id),
      _id: String(u._id),
      fullName: u.fullName || 'Aura Member',
      email: u.email,
      signInMethod: u.googleId ? 'Google' : u.appleId ? 'Apple' : 'Email',
      country: u.country || 'IN',
      deviceName: u.deviceName || '',
      device: u.deviceName || '',
      appVersion: u.appVersion || '-',
      lastActiveAt: u.lastActiveAt || u.updatedAt,
      createdAt: u.createdAt,
      isPro: Boolean(u.subscription?.isPro),
      credits: u.credits ?? 0,
      streak: u.streak ?? 1,
      moodHistory: u.moodHistory || [],
    }));

    res.json({ success: true, users: formatted });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch users' });
  }
});

// GET /api/activity/users/:id — Fetch detailed user telemetry & recent activities for the inspector drawer
router.get('/users/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    const [user, activities] = await Promise.all([
      User.findById(id).lean(),
      ActivityLog.find({ userId: id }).sort({ createdAt: -1 }).limit(25).lean(),
    ]);

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const u = user as any;
    res.json({
      success: true,
      user: {
        id: String(u._id),
        _id: String(u._id),
        fullName: u.fullName || 'Aura Member',
        email: u.email,
        signInMethod: u.googleId ? 'Google' : u.appleId ? 'Apple' : 'Email',
        country: u.country || 'IN',
        deviceName: u.deviceName || '',
        device: u.deviceName || '',
        appVersion: u.appVersion || '-',
        lastActiveAt: u.lastActiveAt || u.updatedAt,
        createdAt: u.createdAt,
        isPro: Boolean(u.subscription?.isPro),
        credits: u.credits ?? 0,
        streak: u.streak ?? 1,
        moodHistory: u.moodHistory || [],
      },
      activities,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch user detail' });
  }
});

// GET /api/activity/safety — Fetch active and resolved safety flags
router.get('/safety', async (_req: Request, res: Response): Promise<void> => {
  try {
    const flags = await SafetyFlag.find().sort({ createdAt: -1 }).limit(100).lean();
    const active = flags.filter((f: any) => String(f.status).toLowerCase() !== 'resolved');
    const resolved = flags.filter((f: any) => String(f.status).toLowerCase() === 'resolved');

    res.json({
      success: true,
      flags,
      active,
      resolved,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to load safety flags' });
  }
});

// POST /api/activity/safety/test — Create a sample safety flag to verify the live queue
router.post('/safety/test', async (_req: Request, res: Response): Promise<void> => {
  try {
    const latestUser = (await User.findOne()
      .sort({ lastActiveAt: -1, updatedAt: -1 })
      .lean()) as any;

    const flag = await SafetyFlag.create({
      userId: latestUser?._id || new mongoose.Types.ObjectId(),
      userName: latestUser?.fullName || 'Aura Member',
      userEmail: latestUser?.email || 'test@aura.app',
      source: 'chat',
      severity: 'High',
      reason: 'Emotional distress signal detected in chat',
      excerpt: 'I am feeling really overwhelmed and stressed today.',
      status: 'Open',
    });

    res.status(201).json({ success: true, flag });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to create test flag' });
  }
});

// PATCH /api/activity/safety/:id/claim — Assign a safety flag to an admin
router.patch('/safety/:id/claim', async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid flag ID' });
      return;
    }

    const assigneeLabel = req.body?.assignee || 'Super Admin';
    const updated = await SafetyFlag.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'Reviewing',
          assignee: assigneeLabel,
          resolvedBy: assigneeLabel,
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      res.status(404).json({ success: false, message: 'Safety flag not found' });
      return;
    }

    res.json({ success: true, flag: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to claim flag' });
  }
});

// PATCH /api/activity/safety/:id/resolve — Mark a safety flag as resolved
router.patch('/safety/:id/resolve', async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid flag ID' });
      return;
    }

    const assigneeLabel = req.body?.resolvedBy || 'Super Admin';
    const updated = await SafetyFlag.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'Resolved',
          assignee: assigneeLabel,
          resolvedBy: assigneeLabel,
          resolvedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      res.status(404).json({ success: false, message: 'Safety flag not found' });
      return;
    }

    res.json({ success: true, flag: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to resolve flag' });
  }
});

export default router;