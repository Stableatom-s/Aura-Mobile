import { useEffect, useState } from 'react';

export interface LiveActivityItem {
  _id: string;
  userId: string;
  userName: string;
  userEmail: string;
  type: 'login' | 'mood' | 'chat' | 'voice' | 'journal' | 'meditate';
  summary: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

const API_BASE =
  ((import.meta as any).env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'https://aura-mobile-pi.vercel.app/api';

export function useLiveTelemetry(pollMs = 3000) {
  const [activities, setActivities] = useState<LiveActivityItem[]>([]);
  const [totalUsers, setTotalUsers] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;

    const poll = async () => {
      try {
        const liveRes = await fetch(`${API_BASE}/activity/live`, { cache: 'no-store' });
        const liveJson = await liveRes.json();

        if (active && liveJson?.success && Array.isArray(liveJson.activities)) {
          setActivities(liveJson.activities);
          setLastUpdated(new Date());

          const uniqueUsers = new Set(
            liveJson.activities.map((item: LiveActivityItem) => item.userId || item.userEmail)
          );
          setTotalUsers((prev) => Math.max(prev, uniqueUsers.size));
        }

        // Optional stats endpoint if deployed
        const statsRes = await fetch(`${API_BASE}/activity/stats`, { cache: 'no-store' });
        if (statsRes.ok) {
          const statsJson = await statsRes.json();
          if (active && statsJson?.success && typeof statsJson.totalUsers === 'number') {
            setTotalUsers(statsJson.totalUsers);
          }
        }
      } catch {
        // Keep previous snapshot if a poll request fails transiently
      } finally {
        if (active) setLoading(false);
      }
    };

    poll();
    const timer = setInterval(poll, pollMs);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pollMs]);

  return { activities, totalUsers, loading, lastUpdated };
}