import { Router, Request, Response } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { ActivityLog } from '../models/ActivityLog.js';

const router = Router();

// POST /api/activity — Record a live user action from the mobile app
router.post('/', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { type, summary, metadata } = req.body;
    if (!type || !summary) {
      res.status(400).json({ success: false, message: 'type and summary are required' });
      return;
    }

    const user = await User.findById(req.userId).select('fullName email');
    const entry = await ActivityLog.create({
      userId: req.userId,
      userName: user?.fullName || 'Aura Member',
      userEmail: user?.email || '',
      type,
      summary,
      metadata,
    });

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

export default router;