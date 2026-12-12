import React from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

export function MetricsCards() {
  const { activities, totalUsers } = useLiveTelemetry(4000);

  const chatAndVoiceCount = activities.filter(
    (a) => a.type === 'chat' || a.type === 'voice'
  ).length;
  const moodCheckIns = activities.filter((a) => a.type === 'mood').length;
  const journalCount = activities.filter((a) => a.type === 'journal').length;

  const cards = [
    { label: 'Active Accounts', value: totalUsers || 1, hint: 'Connected mobile profiles' },
    { label: 'Recent Events', value: activities.length, hint: 'Latest 50 live actions' },
    { label: 'AI Chat & Voice', value: chatAndVoiceCount, hint: 'Companion interactions' },
    { label: 'Mood & Journals', value: moodCheckIns + journalCount, hint: 'Wellness check-ins' },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {card.label}
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
          <p className="mt-1 text-xs text-slate-400">{card.hint}</p>
        </div>
      ))}
    </div>
  );
}

export default MetricsCards;