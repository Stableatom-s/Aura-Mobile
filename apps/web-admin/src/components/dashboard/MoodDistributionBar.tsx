import React, { useMemo } from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

const MOOD_COLORS: Record<string, string> = {
  Happy: 'bg-emerald-500',
  Calm: 'bg-sky-500',
  Neutral: 'bg-slate-400',
  Sad: 'bg-indigo-500',
  Anxious: 'bg-amber-500',
  Stressed: 'bg-rose-500',
};

export function MoodDistributionBar() {
  const { activities } = useLiveTelemetry(4000);

  const breakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of activities) {
      if (item.type !== 'mood') continue;
      const mood =
        item.metadata?.mood ||
        item.summary.replace(/^Selected mood:\s*/i, '').trim() ||
        'Calm';
      counts[mood] = (counts[mood] || 0) + 1;
    }

    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return Object.entries(counts).map(([mood, count]) => ({
      mood,
      count,
      pct: total > 0 ? Math.round((count / total) * 100) : 0,
      color: MOOD_COLORS[mood] || 'bg-indigo-500',
    }));
  }, [activities]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">Mood Distribution</h2>
      <p className="mb-4 text-xs text-slate-500">Live emotional check-ins from Aura users</p>

      {breakdown.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          No mood check-ins logged yet.
        </p>
      ) : (
        <>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
            {breakdown.map((entry) => (
              <div
                key={entry.mood}
                style={{ width: `${entry.pct}%` }}
                className={`${entry.color} transition-all`}
                title={`${entry.mood}: ${entry.pct}%`}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {breakdown.map((entry) => (
              <div
                key={entry.mood}
                className="flex items-center gap-1.5 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
              >
                <span className={`h-2 w-2 rounded-full ${entry.color}`} />
                <span className="font-medium">{entry.mood}</span>
                <span className="text-slate-400">({entry.pct}%)</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default MoodDistributionBar;