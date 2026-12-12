import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { User, IUser } from '../models/User.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import {
  verifyGoogleToken,
  verifyAppleToken,
  signSessionJwt,
} from '../services/authService.js';

const router = Router();
const BYPASS_CREDITS = process.env.BYPASS_CREDITS !== 'false';
const TESTING_CREDITS = 9999;

function extractTelemetry(req: Request) {
  const deviceName = String(
    req.body?.deviceName || req.headers['x-device-name'] || ''
  ).trim();
  const appVersion = String(
    req.body?.appVersion || req.headers['x-app-version'] || ''
  ).trim();
  const country = String(
    req.headers['x-vercel-ip-country'] || req.body?.country || ''
  ).trim();

  return { deviceName, appVersion, country };
}

function formatUserResponse(user: IUser) {
  const effectiveCredits = BYPASS_CREDITS
    ? Math.max(user.credits ?? 0, TESTING_CREDITS)
    : (user.credits ?? 20);

  const phoneName = user.deviceName || '';

  return {
    id: String(user._id),
    _id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    gender: user.gender,
    dateOfBirth: user.dateOfBirth,
    avatarUrl: user.avatarUrl,
    country: user.country || 'IN',
    deviceName: phoneName,
    device: phoneName,
    appVersion: user.appVersion || '',
    lastActiveAt: user.lastActiveAt || user.updatedAt,
    moodHistory: user.moodHistory || [],
    onboardingCompleted: user.onboardingCompleted,
    preferences: user.preferences,
    subscription: user.subscription,
    credits: effectiveCredits,
    streak: user.streak,
    createdAt: user.createdAt,
  };
}

// GET /api/auth/me — Refresh current authenticated user profile, telemetry & credit balance
router.get('/me', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const { deviceName, appVersion, country } = extractTelemetry(req);
    if (deviceName) user.deviceName = deviceName;
    if (appVersion) user.appVersion = appVersion;
    if (country) user.country = country;
    user.lastActiveAt = new Date();

    if (BYPASS_CREDITS && (user.credits ?? 0) < TESTING_CREDITS) {
      user.credits = TESTING_CREDITS;
    }
    await user.save();

    res.json({
      success: true,
      user: formatUserResponse(user),
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch user' });
  }
});

// POST /api/auth/google
router.post('/google', async (req: Request, res: Response): Promise<void> => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      res.status(400).json({ success: false, message: 'idToken is required' });
      return;
    }

    const verified = await verifyGoogleToken(idToken);
    const { deviceName, appVersion, country } = extractTelemetry(req);

    let user = await User.findOne({
      $or: [{ googleId: verified.oauthId }, { email: verified.email.toLowerCase() }],
    });

    if (!user) {
      user = await User.create({
        email: verified.email,
        googleId: verified.oauthId,
        fullName: verified.fullName || '',
        avatarUrl: verified.avatarUrl,
        country: country || 'IN',
        deviceName,
        appVersion,
        lastActiveAt: new Date(),
        onboardingCompleted: false,
        credits: BYPASS_CREDITS ? TESTING_CREDITS : 20,
      });
    } else {
      if (!user.googleId) user.googleId = verified.oauthId;
      if (verified.avatarUrl && !user.avatarUrl) user.avatarUrl = verified.avatarUrl;
      if (deviceName) user.deviceName = deviceName;
      if (appVersion) user.appVersion = appVersion;
      if (country) user.country = country;
      user.lastActiveAt = new Date();
      if (BYPASS_CREDITS && (user.credits ?? 0) < TESTING_CREDITS) {
        user.credits = TESTING_CREDITS;
      }
      await user.save();
    }

    const token = signSessionJwt(String(user._id));

    res.json({
      success: true,
      token,
      user: formatUserResponse(user),
    });
  } catch (error: any) {
    console.error('Google Auth Error:', error);
    res.status(401).json({
      success: false,
      message: error.message || 'Google authentication failed',
    });
  }
});

// POST /api/auth/apple
router.post('/apple', async (req: Request, res: Response): Promise<void> => {
  try {
    const { identityToken, user: userMetadata } = req.body;
    if (!identityToken) {
      res.status(400).json({ success: false, message: 'identityToken is required' });
      return;
    }

    const verified = await verifyAppleToken(identityToken, userMetadata);
    const { deviceName, appVersion, country } = extractTelemetry(req);

    let user = await User.findOne({
      $or: [{ appleId: verified.oauthId }, { email: verified.email.toLowerCase() }],
    });

    if (!user) {
      user = await User.create({
        email: verified.email,
        appleId: verified.oauthId,
        fullName: verified.fullName || '',
        country: country || 'IN',
        deviceName,
        appVersion,
        lastActiveAt: new Date(),
        onboardingCompleted: false,
        credits: BYPASS_CREDITS ? TESTING_CREDITS : 20,
      });
    } else {
      if (!user.appleId) user.appleId = verified.oauthId;
      if (deviceName) user.deviceName = deviceName;
      if (appVersion) user.appVersion = appVersion;
      if (country) user.country = country;
      user.lastActiveAt = new Date();
      if (BYPASS_CREDITS && (user.credits ?? 0) < TESTING_CREDITS) {
        user.credits = TESTING_CREDITS;
      }
      await user.save();
    }

    const token = signSessionJwt(String(user._id));

    res.json({
      success: true,
      token,
      user: formatUserResponse(user),
    });
  } catch (error: any) {
    console.error('Apple Auth Error:', error);
    res.status(401).json({
      success: false,
      message: error.message || 'Apple authentication failed',
    });
  }
});

// PATCH /api/auth/profile/:id — Save sequential onboarding data (Name, DOB, Gender)
router.patch('/profile/:id', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    if (req.userId !== id) {
      res.status(403).json({ success: false, message: 'Forbidden: cannot update another user profile' });
      return;
    }

    const { fullName, gender, dateOfBirth, preferences } = req.body;
    const { deviceName, appVersion } = extractTelemetry(req);

    const updates: Record<string, any> = {
      lastActiveAt: new Date(),
    };
    if (fullName !== undefined) updates.fullName = fullName;
    if (gender !== undefined) {
      updates.gender = gender;
      updates.onboardingCompleted = true;
    }
    if (dateOfBirth !== undefined) updates.dateOfBirth = dateOfBirth;
    if (preferences !== undefined) updates.preferences = preferences;
    if (deviceName) updates.deviceName = deviceName;
    if (appVersion) updates.appVersion = appVersion;

    const updatedUser = await User.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true }
    );

    if (!updatedUser) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.json({
      success: true,
      user: formatUserResponse(updatedUser),
    });
  } catch (error: any) {
    console.error('Profile Update Error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update user profile',
    });
  }
});

export default router;