import React, { useEffect, useState } from 'react';

export interface ConsoleUser {
  id?: string;
  _id?: string;
  fullName?: string;
  name?: string;
  email?: string;
  signInMethod?: string;
  provider?: string;
  country?: string;
  deviceName?: string;
  device?: string;
  appVersion?: string;
  lastActiveAt?: string;
  lastActive?: string;
  createdAt?: string;
  isPro?: boolean;
  plan?: string;
  status?: string;
  credits?: number;
  streak?: number;
  moodHistory?: Array<{ mood: string; recordedAt: string }>;
}

export interface UserDrawerProps {
  user?: ConsoleUser | null;
  selectedUser?: ConsoleUser | null;
  isOpen?: boolean;
  onClose: () => void;
  [key: string]: any;
}

const API_BASE =
  ((import.meta as any).env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'https://aura-mobile-pi.vercel.app/api';

function formatMinutesAgo(iso?: string): string {
  if (!iso) return 'Just now';
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return iso;
  const diffMin = Math.max(0, Math.floor((Date.now() - parsed) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  return `${Math.floor(diffHr / 24)} days ago`;
}

function formatJoinedDays(iso?: string): string {
  if (!iso) return '-';
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return iso;
  const days = Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
  return `${days} days ago`;
}

export function UserDrawer({ user, selectedUser, isOpen, onClose }: UserDrawerProps) {
  const incomingUser = user ?? selectedUser ?? null;
  const [liveUser, setLiveUser] = useState<ConsoleUser | null>(incomingUser);
  const [userActivities, setUserActivities] = useState<any[]>([]);
  const [tab, setTab] = useState<'overview' | 'activity' | 'content' | 'actions'>('overview');

  useEffect(() => {
    setLiveUser(incomingUser);
    const targetId = incomingUser?.id || incomingUser?._id;
    if (!targetId || isOpen === false) return;

    let active = true;

    const loadUserDetail = async () => {
      try {
        const res = await fetch(`${API_BASE}/activity/users/${targetId}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (active && data?.success && data.user) {
          setLiveUser((prev) => ({ ...prev, ...data.user }));
          setUserActivities(Array.isArray(data.activities) ? data.activities : []);
        }
      } catch {
        // Keep current snapshot if offline
      }
    };

    loadUserDetail();
    const timer = setInterval(loadUserDetail, 4000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [incomingUser, isOpen]);

  if (isOpen === false || !liveUser) return null;

  const displayName = liveUser.fullName || liveUser.name || 'Aura Member';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const rawDevice = (liveUser.deviceName || liveUser.device || '').trim();
  const phoneDisplayName =
    rawDevice && rawDevice.toLowerCase() !== 'mobile' ? rawDevice : 'Unknown phone';

  const planLabel = liveUser.plan || (liveUser.isPro ? 'Pro' : 'Free');

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-800 bg-[#0B0F19] p-6 text-slate-100 shadow-2xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-600/20 text-base font-bold text-fuchsia-400">
            {initials || 'A'}
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{displayName}</h2>
            <p className="text-xs text-slate-400">{liveUser.email || '-'}</p>
            <div className="mt-1.5 flex gap-2">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                {liveUser.status || 'Active'}
              </span>
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                {planLabel}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close user drawer"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-5 border-b border-slate-800 pb-2.5 text-sm font-medium">
        {(['overview', 'activity', 'content', 'actions'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`capitalize transition ${
              tab === t ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-5 space-y-5 overflow-y-auto">
          {/* Mood Box */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-4 text-center">
            {liveUser.moodHistory && liveUser.moodHistory.length > 0 ? (
              <div className="flex flex-wrap justify-center gap-2">
                {liveUser.moodHistory.slice(-6).map((m, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300"
                  >
                    {m.mood}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Not enough mood check-ins recorded yet.</p>
            )}
          </div>

          {/* Metadata Table */}
          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-slate-900/40 px-4">
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">User ID</span>
              <span className="font-mono text-slate-200">{liveUser.id || liveUser._id || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">Sign-in method</span>
              <span className="font-medium text-slate-200">
                {liveUser.signInMethod || liveUser.provider || 'Google'}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">Country</span>
              <span className="font-medium text-slate-200">{liveUser.country || 'IN'}</span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">Joined</span>
              <span className="font-medium text-slate-200">
                {formatJoinedDays(liveUser.createdAt)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">Last active</span>
              <span className="font-medium text-slate-200">
                {formatMinutesAgo(liveUser.lastActiveAt || liveUser.lastActive)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">Device</span>
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="text-slate-400"
                >
                  <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                  <line x1="12" y1="18" x2="12.01" y2="18" />
                </svg>
                {phoneDisplayName}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5 text-xs">
              <span className="text-slate-400">App version</span>
              <span className="font-medium text-slate-200">{liveUser.appVersion || '-'}</span>
            </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="mt-5 space-y-2.5 overflow-y-auto">
          {userActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No recent activities yet.</p>
          ) : (
            userActivities.map((act) => (
              <div
                key={act._id}
                className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs"
              >
                <div className="flex justify-between text-slate-400">
                  <span className="uppercase text-indigo-400">{act.type}</span>
                  <span>{formatMinutesAgo(act.createdAt)}</span>
                </div>
                <p className="mt-1 text-slate-200">{act.summary}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'content' && (
        <div className="mt-5 rounded-xl border border-slate-800/90 bg-slate-900/40 p-4 text-xs text-slate-300">
          <div className="flex justify-between py-2">
            <span className="text-slate-400">Current streak</span>
            <span className="font-semibold text-white">{liveUser.streak ?? 1} days</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-slate-400">Available credits</span>
            <span className="font-semibold text-white">{liveUser.credits ?? 9999}</span>
          </div>
        </div>
      )}

      {tab === 'actions' && (
        <div className="mt-5 rounded-xl border border-slate-800/90 bg-slate-900/40 p-4 text-xs text-slate-400">
          Account status is active. Live telemetry syncs automatically every 4 seconds.
        </div>
      )}
    </div>
  );
}

export default UserDrawer;