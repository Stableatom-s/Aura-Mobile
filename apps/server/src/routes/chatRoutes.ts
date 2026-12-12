import { Router, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { evaluateSafetySignal } from '../utils/safetyDetector.js';

const router = Router();
const BYPASS_CREDITS = process.env.BYPASS_CREDITS !== 'false';
const TESTING_CREDITS = 9999;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on server');
  }
  return new GoogleGenAI({ apiKey });
}

const SYSTEM_INSTRUCTION = `
You are Aura, an empathetic, calm, and insightful emotional wellness companion.
- Guide users with active listening, non-judgmental validation, and gentle reflective questions.
- Maintain a warm, grounded, and concise tone (2-4 sentences per response unless the user asks for a deeper exercise).
- Never diagnose mental health conditions or prescribe medical treatments.
- If a user mentions self-harm or severe crisis, gently advise them to connect with trusted professionals or crisis resources immediately.
`;

// POST /api/chat/stream
router.post('/stream', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const { message, moodContext, conversationHistory = [] } = req.body;

  if (!message) {
    res.status(400).json({ success: false, message: 'Message is required' });
    return;
  }

  try {
    await evaluateSafetySignal({
      userId: req.userId,
      source: 'chat',
      text: String(message),
    });
  } catch (err) {
    console.warn('Safety signal evaluation failed:', err);
  }

  const deviceName = String(
    req.body?.deviceName || req.headers['x-device-name'] || ''
  ).trim();
  const appVersion = String(
    req.body?.appVersion || req.headers['x-app-version'] || ''
  ).trim();

  let chargedCredits = TESTING_CREDITS;

  if (!BYPASS_CREDITS) {
    const chargedUser = await User.findOneAndUpdate(
      { _id: req.userId, credits: { $gte: 1 } },
      {
        $inc: { credits: -1 },
        $set: {
          lastActiveAt: new Date(),
          ...(deviceName ? { deviceName } : {}),
          ...(appVersion ? { appVersion } : {}),
        },
      },
      { new: true }
    );

    if (!chargedUser) {
      res.status(402).json({
        success: false,
        code: 'INSUFFICIENT_CREDITS',
        credits: 0,
        message: 'You are out of Aura credits. Top up credits to keep chatting.',
      });
      return;
    }

    chargedCredits = chargedUser.credits;
  } else {
    await User.findByIdAndUpdate(req.userId, {
      $set: {
        lastActiveAt: new Date(),
        ...(deviceName ? { deviceName } : {}),
        ...(appVersion ? { appVersion } : {}),
      },
    }).catch(() => {});
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  let clientClosed = false;
  let emittedAnyChunk = false;
  req.on('close', () => {
    clientClosed = true;
  });

  const candidateModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

  try {
    const ai = getGeminiClient();

    const formattedContents = [
      ...conversationHistory.map((item: { sender: string; text: string }) => ({
        role: item.sender === 'user' ? 'user' : 'model',
        parts: [{ text: item.text }],
      })),
      {
        role: 'user',
        parts: [
          {
            text: moodContext
              ? `[Current mood: ${moodContext}]\nUser: ${message}`
              : message,
          },
        ],
      },
    ];

    let streamSuccess = false;
    let lastError: any = null;

    for (const modelName of candidateModels) {
      try {
        const responseStream = await ai.models.generateContentStream({
          model: modelName,
          contents: formattedContents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.7,
          },
        });

        for await (const chunk of responseStream) {
          if (clientClosed) break;
          const chunkText = chunk.text;
          if (chunkText) {
            emittedAnyChunk = true;
            res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
          }
        }

        streamSuccess = true;
        break;
      } catch (err: any) {
        lastError = err;
        const status = err?.status;
        const msg = String(err?.message || '');
        const canFallback =
          status === 503 || status === 429 || status === 404 || msg.includes('503') || msg.includes('404');

        if (canFallback) {
          console.warn(`Model ${modelName} unavailable (${status || 'error'}), trying fallback...`);
          continue;
        }
        throw err;
      }
    }

    if (!streamSuccess) {
      throw lastError || new Error('All AI models are temporarily busy.');
    }

    const activeUser = await User.findById(req.userId)
      .select('fullName email deviceName appVersion')
      .lean();

    await ActivityLog.create({
      userId: req.userId,
      userName: (activeUser as any)?.fullName || 'Aura Member',
      userEmail: (activeUser as any)?.email || '',
      type: 'chat',
      summary: `Chatted with Aura${moodContext ? ` (Mood: ${moodContext})` : ''}`,
      metadata: {
        mood: moodContext || null,
        deviceName: deviceName || (activeUser as any)?.deviceName || '',
        appVersion: appVersion || (activeUser as any)?.appVersion || '',
      },
    }).catch(() => {});

    if (!clientClosed) {
      res.write(`data: ${JSON.stringify({ creditsRemaining: chargedCredits })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (error: any) {
    console.error('Gemini Stream Error:', error);

    if (!BYPASS_CREDITS && !emittedAnyChunk) {
      await User.findByIdAndUpdate(req.userId, { $inc: { credits: 1 } }).catch(() => {});
    }

    const detail = error?.message ? ` (${error.message})` : '';
    const friendlyMessage =
      error?.status === 503 || String(error?.message).includes('503')
        ? 'Aura is experiencing high demand right now. Please try again.'
        : `Unable to reach Aura right now${detail}`;

    if (!clientClosed) {
      res.write(`data: ${JSON.stringify({ error: friendlyMessage, refunded: !emittedAnyChunk })}\n\n`);
      res.end();
    }
  }
});

export default router;