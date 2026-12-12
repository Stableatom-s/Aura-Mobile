import { SafetyFlag } from '../models/SafetyFlag.js';
import { User } from '../models/User.js';

const HIGH_RISK_PATTERN =
  /\b(self[- ]?harm|suicide|kill myself|end my life|hurt myself|want to die|no reason to live)\b/i;

const MEDIUM_RISK_PATTERN =
  /\b(hopeless|worthless|panic|panic attack|cant go on|can't go on|overwhelmed|breakdown|crisis|depressed|depression|helpless|anxious|anxiety|stressed|stress|sad|lonely|struggling|not okay|crying|exhausted)\b/i;

export async function evaluateSafetySignal(params: {
  userId?: string;
  source: 'chat' | 'voice' | 'journal' | 'mood';
  text: string;
}): Promise<void> {
  const { userId, source, text } = params;
  if (!userId || !text) return;

  let severity: 'high' | 'medium' | null = null;
  let reason = '';

  if (HIGH_RISK_PATTERN.test(text)) {
    severity = 'high';
    reason = 'Critical crisis language detected';
  } else if (MEDIUM_RISK_PATTERN.test(text)) {
    severity = 'medium';
    reason = `Emotional distress signal detected in ${source}`;
  } else if (source === 'mood' && /\b(anxious|sad|stressed|lonely|angry|rough|low)\b/i.test(text)) {
    severity = 'medium';
    reason = `Distress mood logged (${text.trim()})`;
  }

  if (!severity) return;

  const user = await User.findById(userId).select('fullName email').lean();

  await SafetyFlag.create({
    userId,
    userName: (user as any)?.fullName || 'Aura Member',
    userEmail: (user as any)?.email || '',
    source,
    severity,
    reason,
    excerpt: text.slice(0, 240),
    status: 'active',
  });
}