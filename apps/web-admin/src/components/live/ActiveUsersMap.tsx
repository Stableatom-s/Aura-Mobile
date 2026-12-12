import React, { useMemo } from 'react';
import { useLiveTelemetry } from '../../hooks/useLiveTelemetry';

export function ActiveUsersMap() {
  const { activities } = useLiveTelemetry(3000);

  const activeUsers = useMemo(() => {
    const map = new Map<
      string,
      {
        userId: string;
        userName: string;
        userEmail: string;
        lastAction: string;
        lastType: string;
        lastSeen: string;
        isOnline: boolean;
      }
    >();

    for (const item of activities) {
      const key = item.userId || item.userEmail;
      if (!key || map.has(key)) continue;
      const ageMs = Date.now() - new Date(item.createdAt).getTime();
      map.set(key, {
        userId: key,
        userName: item.userName || 'Aura Member',
        userEmail: item.userEmail || '',
        lastAction: item.summary,
        lastType: item.type,
        lastSeen: item.createdAt,
        isOnline: ageMs < 15 * 60 * 1000,
      });
    }

    return Array.from(map.values());
  }, [activities]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Active Mobile Users</h2>
          <p className="text-xs text-slate-500">Users active in the last 15 minutes</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          {activeUsers.filter((u) => u.isOnline).length} online
        </span>
      </div>

      {activeUsers.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No active user sessions yet.</p>
      ) : (
        <div className="space-y-3">
          {activeUsers.map((user) => (
            <div
              key={user.userId}
              className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 p-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                  {(user.userName[0] || 'A').toUpperCase()}
                  <span
                    className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                      user.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{user.userName}</p>
                  <p className="truncate text-xs text-slate-500">{user.lastAction}</p>
                </div>
              </div>
              <span className="ml-2 shrink-0 text-xs text-slate-400">
                {new Date(user.lastSeen).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ActiveUsersMap;