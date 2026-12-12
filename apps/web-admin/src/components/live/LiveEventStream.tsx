import React from 'react';
import { useLiveTelemetry, LiveActivityItem } from '../../hooks/useLiveTelemetry';

const TYPE_STYLES: Record<
  LiveActivityItem['type'],
  { label: string; badgeClass: string }
> = {
  login: { label: 'Sign In', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  mood: { label: 'Mood', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  chat: { label: 'AI Chat', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  voice: { label: 'Voice Call', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' },
  journal: { label: 'Journal', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  meditate: { label: 'Meditate', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
};

function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(isoDate).toLocaleDateString();
}

export function LiveEventStream() {
  const { activities, loading, lastUpdated } = useLiveTelemetry(3000);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <h2 className="text-base font-semibold text-slate-900">Live Activity Stream</h2>
        </div>
        <span className="text-xs text-slate-400">
          {lastUpdated ? `Synced ${lastUpdated.toLocaleTimeString()}` : 'Connecting...'}
        </span>
      </div>

      {loading && activities.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading live mobile events...</p>
      ) : activities.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          No activities recorded yet. Interact with Aura on mobile to see events appear here.
        </p>
      ) : (
        <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
          {activities.map((item) => {
            const style = TYPE_STYLES[item.type] || {
              label: item.type,
              badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            return (
              <div
                key={item._id}
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 transition hover:border-slate-200 hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${style.badgeClass}`}
                    >
                      {style.label}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.userName || 'Aura Member'}
                    </span>
                    {item.userEmail ? (
                      <span className="truncate text-xs text-slate-400">{item.userEmail}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{item.summary}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-slate-400">
                  {formatRelativeTime(item.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default LiveEventStream;