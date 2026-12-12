import React, { useMemo } from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

export function DailyActiveChart() {
  const { activities } = useLiveTelemetry(5000);

  const days = useMemo(() => {
    const buckets: Array<{ label: string; key: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString([], { weekday: 'short' });
      buckets.push({ label, key, count: 0 });
    }

    for (const item of activities) {
      const dayKey = new Date(item.createdAt).toISOString().slice(0, 10);
      const target = buckets.find((b) => b.key === dayKey);
      if (target) target.count += 1;
    }

    return buckets;
  }, [activities]);

  const maxCount = Math.max(...days.map((d) => d.count), 1);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">7-Day Activity Volume</h2>
      <p className="mb-5 text-xs text-slate-500">Daily events logged from Aura Mobile</p>

      <div className="flex h-40 items-end justify-between gap-3 pt-4">
        {days.map((day) => {
          const heightPct = day.count === 0 ? 6 : Math.max(14, Math.round((day.count / maxCount) * 100));
          return (
            <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
              <span className="text-xs font-medium text-slate-500">{day.count}</span>
              <div className="flex h-28 w-full items-end justify-center rounded-md bg-slate-50 p-1">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full max-w-[32px] rounded transition-all ${
                    day.count > 0 ? 'bg-indigo-600' : 'bg-slate-200'
                  }`}
                />
              </div>
              <span className="text-xs text-slate-500">{day.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default DailyActiveChart;