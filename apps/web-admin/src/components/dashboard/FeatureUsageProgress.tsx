import React from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

export function FeatureUsageProgress() {
  const { activities } = useLiveTelemetry(4000);
  const total = Math.max(activities.length, 1);

  const features = [
    {
      name: 'Mood Check-Ins',
      count: activities.filter((a) => a.type === 'mood').length,
      bar: 'bg-amber-500',
    },
    {
      name: 'AI Companion Chat',
      count: activities.filter((a) => a.type === 'chat').length,
      bar: 'bg-indigo-600',
    },
    {
      name: 'Voice Assistant Calls',
      count: activities.filter((a) => a.type === 'voice').length,
      bar: 'bg-violet-600',
    },
    {
      name: 'Guided Meditation',
      count: activities.filter((a) => a.type === 'meditate').length,
      bar: 'bg-teal-600',
    },
    {
      name: 'Reflection Journal',
      count: activities.filter((a) => a.type === 'journal').length,
      bar: 'bg-emerald-600',
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">Feature Usage</h2>
      <p className="mb-4 text-xs text-slate-500">Breakdown across live activity stream</p>

      <div className="space-y-3.5">
        {features.map((f) => {
          const pct = activities.length === 0 ? 0 : Math.round((f.count / total) * 100);
          return (
            <div key={f.name}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700">{f.name}</span>
                <span className="text-slate-500">
                  {f.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${f.bar} transition-all`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default FeatureUsageProgress;