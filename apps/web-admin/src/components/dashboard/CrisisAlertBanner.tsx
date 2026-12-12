import React from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

const CRISIS_PATTERN = /\b(self-harm|suicide|hurt myself|end it all|crisis)\b/i;

export function CrisisAlertBanner() {
  const { activities } = useLiveTelemetry(3000);

  const flagged = activities.find((item) => CRISIS_PATTERN.test(item.summary));

  if (!flagged) {
    return null;
  }

  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-rose-800">
            Wellness Safety Alert — {flagged.userName || 'Aura Member'}
          </p>
          <p className="mt-0.5 text-xs text-rose-700">{flagged.summary}</p>
        </div>
        <span className="shrink-0 text-xs font-medium text-rose-600">
          {new Date(flagged.createdAt).toLocaleTimeString()}
        </span>
      </div>
    </div>
  );
}

export default CrisisAlertBanner;