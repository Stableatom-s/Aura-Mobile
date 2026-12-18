import { useState, useEffect, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { AdminLayout } from "./components/layout/AdminLayout";
import type { ViewKey } from "./components/layout/AdminSidebar";
import { DashboardPage, type DashboardStats } from "./pages/DashboardPage";
import { UsersPage } from "./pages/UsersPage";
import { SafetyPage } from "./pages/SafetyPage";
import { BillingPage, type BillingMetrics } from "./pages/BillingPage";
import { TeamRolesPage, type AdminMember } from "./pages/TeamRolesPage";
import { AuditLogsPage, type AuditEntry } from "./pages/AuditLogsPage";
import { LiveActivityPage, type LiveEvent, type LiveMetrics } from "./pages/LiveActivityPage";
import { AdminLoginPage } from "./pages/LoginPage";
import { UserDrawer } from "./components/users/UserDrawer";
import { ROLES, ADMINS, type RoleKey, type Perm, type User, type Flag } from "./data";

const API_BASE = (
  (import.meta as any).env?.VITE_API_URL || "https://aura-mobile-pi.vercel.app/api"
).replace(/\/$/, "");
const SESSION_KEY = "aura_admin_session";

const DUMMY_ADMIN_EMAILS = new Set([
  "priya@aura.ai",
  "dana@aura.ai",
  "marcus@aura.ai",
  "jun@aura.ai",
  "elise@aura.ai",
]);

const FEATURE_ORDER = ["Chat", "Journal", "Voice", "Insights", "Meditate"] as const;
const LIVE_WINDOW_MIN = 15;
const PREMIUM_PRICE_INR = 299;

interface AdminSession {
  name: string;
  email: string;
  role: RoleKey;
}

function minutesSince(iso?: string): number {
  if (!iso) return 0;
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((Date.now() - parsed) / 60000));
}

function daysSince(iso?: string): number {
  if (!iso) return 0;
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
}

function hashHue(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 360;
  }
  return Math.abs(hash);
}

function formatSourceLabel(raw?: string): string {
  const s = String(raw || "").toLowerCase();
  if (s === "chat") return "Chat";
  if (s === "voice") return "Voice";
  if (s === "journal") return "Journal";
  if (s === "mood") return "Mood Trend";
  return raw || "Chat";
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseMoodScore(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw >= 1 && raw <= 5) return Math.round(raw);
    return null;
  }
  if (typeof raw === "string") {
    const s = raw.trim().toLowerCase();
    if (!s) return null;
    const asNum = Number(s);
    if (Number.isFinite(asNum) && asNum >= 1 && asNum <= 5) return Math.round(asNum);

    if (
      /\b(great|amazing|awesome|excited|joy|joyful|wonderful|fantastic|ecstatic|elated|blessed|energized|thrilled)\b/.test(
        s
      )
    ) {
      return 5;
    }
    if (
      /\b(good|happy|content|relaxed|peaceful|calm|grateful|hopeful|proud|focused|cheerful|motivated|positive)\b/.test(
        s
      )
    ) {
      return 4;
    }
    if (/\b(okay|ok|neutral|fine|normal|alright|average|meh|steady)\b/.test(s)) {
      return 3;
    }
    if (
      /\b(low|sad|down|anxious|anxiety|worried|tired|lonely|nervous|uneasy|drained|exhausted|blue)\b/.test(
        s
      )
    ) {
      return 2;
    }
    if (
      /\b(rough|terrible|awful|angry|furious|stressed|stress|overwhelmed|bad|depressed|panic|miserable)\b/.test(
        s
      )
    ) {
      return 1;
    }
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    return (
      parseMoodScore(obj.score) ??
      parseMoodScore(obj.value) ??
      parseMoodScore(obj.rating) ??
      parseMoodScore(obj.mood) ??
      parseMoodScore(obj.emotion) ??
      parseMoodScore(obj.label) ??
      null
    );
  }
  return null;
}

function extractUserMoodHistory(rawUser: any, userEvents: any[]): number[] {
  const scores: number[] = [];

  if (Array.isArray(rawUser?.mood)) {
    for (const entry of rawUser.mood) {
      const s = parseMoodScore(entry);
      if (s !== null) scores.push(s);
    }
  }

  if (scores.length === 0) {
    const scalar =
      parseMoodScore(rawUser?.mood) ??
      parseMoodScore(rawUser?.latestMood) ??
      parseMoodScore(rawUser?.lastMood) ??
      parseMoodScore(rawUser?.currentMood) ??
      parseMoodScore(rawUser?.selectedEmotion) ??
      parseMoodScore(rawUser?.emotion);
    if (scalar !== null) scores.push(scalar);
  }

  // Pull mood check-ins from /activity/live events (oldest -> newest)
  const moodEvents = [...userEvents]
    .filter((ev) => {
      const t = String(ev.type || "").toLowerCase();
      return (
        t.includes("mood") ||
        t.includes("emotion") ||
        t.includes("check") ||
        ev.metadata?.mood !== undefined ||
        ev.metadata?.emotion !== undefined
      );
    })
    .sort((a, b) => {
      const ta = new Date(a.createdAt || a.timestamp || 0).getTime();
      const tb = new Date(b.createdAt || b.timestamp || 0).getTime();
      return ta - tb;
    });

  if (scores.length === 0 && moodEvents.length > 0) {
    for (const ev of moodEvents) {
      const isExplicitMoodEvent = /mood|emotion|check/.test(String(ev.type || "").toLowerCase());
      const score =
        parseMoodScore(ev.metadata?.mood) ??
        parseMoodScore(ev.metadata?.emotion) ??
        parseMoodScore(ev.metadata?.score) ??
        (isExplicitMoodEvent ? parseMoodScore(ev.summary || ev.detail || ev.action) : null);
      if (score !== null) scores.push(score);
    }
  }

  return scores.slice(-14);
}

function classifyFeature(ev: any): (typeof FEATURE_ORDER)[number] | null {
  const haystack = `${ev.type || ""} ${ev.action || ""} ${ev.summary || ""}`.toLowerCase();
  if (haystack.includes("meditat") || haystack.includes("breath")) return "Meditate";
  if (haystack.includes("voice") || haystack.includes("call") || haystack.includes("speech")) {
    return "Voice";
  }
  if (haystack.includes("journal") || haystack.includes("diary") || haystack.includes("reflect")) {
    return "Journal";
  }
  if (haystack.includes("insight") || haystack.includes("trend") || haystack.includes("report")) {
    return "Insights";
  }
  if (haystack.includes("chat") || haystack.includes("message") || haystack.includes("companion")) {
    return "Chat";
  }
  return null;
}

function normalizeServerFeatureUsage(raw: unknown): Array<{ name: string; v: number }> | null {
  if (!raw) return null;
  const map = new Map<string, number>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const name = String(obj.name ?? obj.feature ?? obj.label ?? "").trim();
      const val = Number(
        obj.v ?? obj.pct ?? obj.percent ?? obj.percentage ?? obj.value ?? obj.count ?? NaN
      );
      if (name && Number.isFinite(val)) {
        map.set(name.toLowerCase(), Math.max(0, Math.min(100, Math.round(val))));
      }
    }
  } else if (typeof raw === "object") {
    for (const [k, rawVal] of Object.entries(raw as Record<string, unknown>)) {
      const val = Number(rawVal);
      if (Number.isFinite(val)) {
        map.set(k.toLowerCase(), Math.max(0, Math.min(100, Math.round(val))));
      }
    }
  }

  if (map.size === 0 || !Array.from(map.values()).some((v) => v > 0)) return null;

  return FEATURE_ORDER.map((feature) => ({
    name: feature,
    v: map.get(feature.toLowerCase()) ?? 0,
  }));
}

function buildFeatureUsage(
  users: User[],
  events: any[]
): Array<{ name: string; v: number }> {
  const recentUsers = users.filter((u) => (u.lastMin ?? Infinity) <= 1440);
  const recentEvents = events.filter((ev) => (ev.min ?? Infinity) <= 1440);

  const tally = (targetUsers: User[], targetEvents: any[]) => {
    const cohortUserIds = new Set<string>(targetUsers.map((u) => u.id).filter(Boolean));
    const counts = new Map<(typeof FEATURE_ORDER)[number], Set<string>>();
    for (const name of FEATURE_ORDER) counts.set(name, new Set<string>());

    for (const ev of targetEvents) {
      const uid = String(ev.userId || ev.userEmail || ev.id || "");
      if (ev.userId) cohortUserIds.add(String(ev.userId));
      const feature = classifyFeature(ev);
      if (feature && uid) counts.get(feature)!.add(uid);
    }

    for (const u of targetUsers) {
      if ((u.messages ?? 0) > 0) counts.get("Chat")!.add(u.id);
      if ((u.journals ?? 0) > 0) counts.get("Journal")!.add(u.id);
      if ((u.voiceMin ?? 0) > 0) counts.get("Voice")!.add(u.id);
    }

    const anyHit = Array.from(counts.values()).some((s) => s.size > 0);
    const denom = Math.max(1, cohortUserIds.size);
    return {
      anyHit,
      rows: FEATURE_ORDER.map((name) => ({
        name,
        v: Math.min(100, Math.round((counts.get(name)!.size / denom) * 100)),
      })),
    };
  };

  if (recentUsers.length > 0 || recentEvents.length > 0) {
    const daily = tally(recentUsers, recentEvents);
    if (daily.anyHit) return daily.rows;
  }

  return tally(users, events).rows;
}

function computeAvgSessionMinutes(events: any[]): number | null {
  const durations: number[] = [];
  for (const ev of events) {
    const raw =
      ev.metadata?.durationMin ??
      ev.metadata?.durationMinutes ??
      ev.metadata?.duration;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      durations.push(raw > 180 ? raw / 60 : raw);
    }
  }
  if (durations.length > 0) {
    const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
    return Math.max(1, Math.round(avg));
  }

  const byUser = new Map<string, number[]>();
  for (const ev of events) {
    const uid = String(ev.userId || "");
    const rawTime = ev.createdAt || ev.timestamp;
    if (!uid || !rawTime) continue;
    const ms = new Date(rawTime).getTime();
    if (Number.isNaN(ms)) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid)!.push(ms);
  }

  const sessionLengthsMin: number[] = [];
  for (const times of byUser.values()) {
    times.sort((a, b) => a - b);
    let start = times[0];
    let prev = times[0];
    for (let i = 1; i < times.length; i++) {
      if (times[i] - prev <= 30 * 60000) {
        prev = times[i];
      } else {
        if (prev > start) sessionLengthsMin.push((prev - start) / 60000);
        start = times[i];
        prev = times[i];
      }
    }
    if (prev > start) sessionLengthsMin.push((prev - start) / 60000);
  }

  if (sessionLengthsMin.length === 0) return null;
  const avg = sessionLengthsMin.reduce((a, b) => a + b, 0) / sessionLengthsMin.length;
  return Math.max(1, Math.round(avg));
}

function buildDailySeries(
  users: Array<{
    id: string;
    joinedDays?: number;
    lastMin?: number;
    createdAt?: string;
    lastActiveAt?: string;
  }>,
  events: Array<{
    userId?: string;
    createdAt?: string;
    timestamp?: string;
  }>,
  days = 30
): Array<{ day: string; dau: number; signups: number }> {
  const buckets = new Map<string, { day: string; dauSet: Set<string>; signups: number }>();
  const orderedKeys: string[] = [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = localDateKey(d);
    orderedKeys.push(key);
    buckets.set(key, {
      day: `${d.getMonth() + 1}/${d.getDate()}`,
      dauSet: new Set<string>(),
      signups: 0,
    });
  }

  for (const u of users) {
    let signupDate: Date | null = null;
    if (u.createdAt) {
      const parsed = new Date(u.createdAt);
      if (!Number.isNaN(parsed.getTime())) signupDate = parsed;
    } else if (typeof u.joinedDays === "number" && Number.isFinite(u.joinedDays)) {
      const d = new Date();
      d.setDate(d.getDate() - Math.max(0, u.joinedDays));
      signupDate = d;
    }

    if (signupDate) {
      const bucket = buckets.get(localDateKey(signupDate));
      if (bucket) {
        bucket.signups += 1;
        if (u.id) bucket.dauSet.add(u.id);
      }
    }

    let activeDate: Date | null = null;
    if (u.lastActiveAt) {
      const parsed = new Date(u.lastActiveAt);
      if (!Number.isNaN(parsed.getTime())) activeDate = parsed;
    } else if (typeof u.lastMin === "number" && Number.isFinite(u.lastMin)) {
      activeDate = new Date(Date.now() - Math.max(0, u.lastMin) * 60000);
    }

    if (activeDate && u.id) {
      const bucket = buckets.get(localDateKey(activeDate));
      if (bucket) bucket.dauSet.add(u.id);
    }
  }

  for (const ev of events) {
    const rawTime = ev.createdAt || ev.timestamp;
    if (!ev.userId || !rawTime) continue;
    const parsed = new Date(rawTime);
    if (Number.isNaN(parsed.getTime())) continue;
    const bucket = buckets.get(localDateKey(parsed));
    if (bucket) bucket.dauSet.add(ev.userId);
  }

  return orderedKeys.map((key) => {
    const b = buckets.get(key)!;
    return {
      day: b.day,
      dau: b.dauSet.size,
      signups: b.signups,
    };
  });
}

function resolveCountryName(rawCode?: string): { code: string; name: string } {
  const cleaned = String(rawCode || "").trim();
  if (!cleaned) return { code: "UNKNOWN", name: "Unknown" };
  const upper = cleaned.toUpperCase();
  if (upper.length === 2 && /^[A-Z]{2}$/.test(upper)) {
    try {
      const display = new Intl.DisplayNames(["en"], { type: "region" }).of(upper);
      return { code: upper, name: display || upper };
    } catch {
      return { code: upper, name: upper };
    }
  }
  return { code: upper, name: cleaned };
}

function normalizeRegionList(raw: unknown): Array<{ name: string; pct: number }> | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const parsed = raw
    .map((item: any) => {
      const rawCode = item?.code || item?.country || item?.region || item?.name || "";
      const { name } = resolveCountryName(rawCode);
      const count = Number(item?.count ?? item?.users ?? item?.value ?? 0);
      const pct = Number(item?.pct ?? item?.percent ?? item?.percentage ?? 0);
      if (count <= 0 && pct <= 0) return null;
      return {
        name: String(item?.name || name),
        count: Number.isFinite(count) && count > 0 ? count : 0,
        pct: Number.isFinite(pct) && pct > 0 ? pct : 0,
      };
    })
    .filter(Boolean) as Array<{ name: string; count: number; pct: number }>;

  if (parsed.length === 0) return null;
  const totalCount = parsed.reduce((sum, r) => sum + r.count, 0) || 1;

  return parsed
    .sort((a, b) => (b.count || b.pct) - (a.count || a.pct))
    .slice(0, 5)
    .map((r) => ({
      name: r.name,
      pct: r.pct > 0 ? Math.round(r.pct) : Math.round((r.count / totalCount) * 100),
    }));
}

function buildTopRegions(
  users: User[],
  activeUsers: User[]
): Array<{ name: string; pct: number }> {
  const source = activeUsers.length > 0 ? activeUsers : users;
  if (source.length === 0) return [];

  const counts = new Map<string, { name: string; count: number }>();
  for (const u of source) {
    const { code, name } = resolveCountryName(u.country);
    const existing = counts.get(code);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(code, { name, count: 1 });
    }
  }

  const total = source.length;
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((r) => ({
      name: r.name,
      pct: Math.round((r.count / total) * 100),
    }));
}

function computeLiveMetrics(
  users: User[],
  events: Array<{
    id?: string;
    userId?: string;
    userEmail?: string;
    type?: string;
    action?: string;
    summary?: string;
    min?: number;
  }>,
  serverLive?: Record<string, any>
): LiveMetrics {
  const activeUsers = users.filter(
    (u) => typeof u.lastMin === "number" && u.lastMin <= LIVE_WINDOW_MIN
  );
  const recentEvents = events.filter(
    (ev) => typeof ev.min === "number" && ev.min <= LIVE_WINDOW_MIN
  );

  const onlineUsers = new Set<string>(activeUsers.map((u) => u.id).filter(Boolean));
  const inChatUsers = new Set<string>();
  const inVoiceUsers = new Set<string>();
  const journalingUsers = new Set<string>();

  for (const ev of recentEvents) {
    const uid = String(ev.userId || ev.userEmail || ev.id || "");
    if (!uid) continue;
    onlineUsers.add(uid);

    const haystack = `${ev.type || ""} ${ev.action || ""} ${ev.summary || ""}`.toLowerCase();
    if (haystack.includes("voice") || haystack.includes("call") || haystack.includes("speech")) {
      inVoiceUsers.add(uid);
    } else if (
      haystack.includes("journal") ||
      haystack.includes("diary") ||
      haystack.includes("reflect")
    ) {
      journalingUsers.add(uid);
    } else if (
      haystack.includes("chat") ||
      haystack.includes("message") ||
      haystack.includes("companion")
    ) {
      inChatUsers.add(uid);
    }
  }

  const online = Math.max(
    onlineUsers.size,
    Number(serverLive?.online) || 0,
    Number(serverLive?.activeNow) || 0
  );
  const inChat = Math.max(inChatUsers.size, Number(serverLive?.inChat) || 0);
  const inVoice = Math.max(inVoiceUsers.size, Number(serverLive?.inVoice) || 0);
  const journaling = Math.max(journalingUsers.size, Number(serverLive?.journaling) || 0);

  const topRegions =
    normalizeRegionList(serverLive?.topRegions) ??
    normalizeRegionList(serverLive?.regions) ??
    buildTopRegions(users, activeUsers);

  return {
    online,
    inChat,
    inVoice,
    journaling,
    topRegions,
  };
}

export default function App() {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      return saved ? (JSON.parse(saved) as AdminSession) : null;
    } catch {
      return null;
    }
  });

  const [currentView, setCurrentView] = useState<ViewKey>("overview");
  const role: RoleKey = adminSession?.role || "super";

  const [users, setUsers] = useState<User[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>(ADMINS);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [stats, setStats] = useState<DashboardStats | undefined>(undefined);
  const [billing, setBilling] = useState<BillingMetrics | undefined>(undefined);
  const [liveMetrics, setLiveMetrics] = useState<LiveMetrics | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const handleLoginSuccess = (session: AdminSession) => {
    setAdminSession(session);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore storage errors
    }
  };

  const can = (perm: Perm) => ROLES[role]?.perms.includes(perm);

  const VIEW_PERMISSIONS: Partial<Record<ViewKey, Perm>> = {
    revenue: "revenue",
    team: "team",
  };

  useEffect(() => {
    const requiredPerm = VIEW_PERMISSIONS[currentView];
    if (requiredPerm && !can(requiredPerm)) {
      setCurrentView("overview");
    }
  }, [role, currentView]);

  const fetchAdminData = useCallback(async () => {
    if (!adminSession) return;

    try {
      const [bootstrapRes, liveRes, usersRes, safetyRes] = await Promise.all([
        fetch(`${API_BASE}/admin/bootstrap`, { cache: "no-store" }).catch(() => null),
        fetch(`${API_BASE}/activity/live`, { cache: "no-store" }).catch(() => null),
        fetch(`${API_BASE}/activity/users`, { cache: "no-store" }).catch(() => null),
        fetch(`${API_BASE}/activity/safety`, { cache: "no-store" }).catch(() => null),
      ]);

      const bootstrapData =
        bootstrapRes && bootstrapRes.ok ? await bootstrapRes.json().catch(() => null) : null;
      const liveData =
        liveRes && liveRes.ok ? await liveRes.json().catch(() => null) : null;
      const usersData =
        usersRes && usersRes.ok ? await usersRes.json().catch(() => null) : null;
      const safetyData =
        safetyRes && safetyRes.ok ? await safetyRes.json().catch(() => null) : null;

      // 1. Normalize safety queue flags from /activity/safety (excluding legacy dummy IDs)
      const rawFlags: any[] = (
        Array.isArray(safetyData?.flags) ? safetyData.flags : bootstrapData?.flags || []
      ).filter((f: any) => !String(f._id || f.id || "").startsWith("flg_0"));

      const normalizedFlags: Flag[] = rawFlags.map((f: any) => {
        const rawSev = String(f.severity || "").toLowerCase();
        const severity: Flag["severity"] =
          rawSev === "high" ? "High" : rawSev === "low" ? "Low" : "Medium";

        const rawStatus = String(f.status || "").toLowerCase();
        const status: Flag["status"] =
          rawStatus === "resolved"
            ? "Resolved"
            : rawStatus === "reviewing" || f.resolvedBy
              ? "Reviewing"
              : "Open";

        return {
          ...f,
          id: String(f._id || f.id || ""),
          userId: String(f.userId || ""),
          severity,
          reason: f.reason || "Distress signal detected",
          status,
          min: typeof f.min === "number" ? f.min : minutesSince(f.createdAt),
          assignee: f.resolvedBy || f.assignee || null,
          source: formatSourceLabel(f.source),
        };
      });

      setFlags(normalizedFlags);

      // 2. Normalize live event stream from /activity/live
      const rawEvents: any[] = Array.isArray(liveData?.activities)
        ? liveData.activities
        : bootstrapData?.liveEvents || [];

      const normalizedEvents = rawEvents.map((ev: any) => {
        const rawDev = String(
          ev.metadata?.deviceName || ev.deviceName || ev.device || ""
        ).trim();
        return {
          ...ev,
          id: String(ev._id || ev.id || Math.random()),
          userId: String(ev.userId || ""),
          userName: ev.userName || "Aura Member",
          userEmail: ev.userEmail || "",
          type: ev.type || "activity",
          action: ev.summary || ev.action || "",
          summary: ev.summary || ev.action || "",
          detail: ev.summary || ev.detail || "",
          device: rawDev && rawDev.toLowerCase() !== "mobile" ? rawDev : "Unknown phone",
          min: typeof ev.min === "number" ? ev.min : minutesSince(ev.createdAt),
          timestamp: ev.createdAt || ev.timestamp || new Date().toISOString(),
          createdAt: ev.createdAt || ev.timestamp || new Date().toISOString(),
        };
      });

      setLiveEvents(normalizedEvents as unknown as LiveEvent[]);

      // 3. Normalize real users (excluding legacy dummy IDs)
      const rawUsers: any[] = (
        Array.isArray(usersData?.users) ? usersData.users : bootstrapData?.users || []
      ).filter((u: any) => !String(u.id || u._id || "").startsWith("usr_820"));

      const normalizedUsers: User[] = rawUsers.map((u: any) => {
        const uid = String(u.id || u._id || "");
        const rawDev = String(u.deviceName || u.device || "").trim();
        const phoneName =
          rawDev && rawDev.toLowerCase() !== "mobile" ? rawDev : "Unknown phone";

        const userOpenFlags = normalizedFlags.filter(
          (fl) => fl.userId === uid && fl.status !== "Resolved"
        );
        const risk: User["risk"] = userOpenFlags.some((fl) => fl.severity === "High")
          ? "High"
          : userOpenFlags.length > 0
            ? "Watch"
            : u.risk || "None";

        const userEvents = normalizedEvents.filter((ev) => ev.userId === uid);
        const moodHistory = extractUserMoodHistory(u, userEvents);

        return {
          ...u,
          id: uid,
          name: u.fullName || u.name || "Aura Member",
          email: u.email || "",
          provider: (u.signInMethod || u.provider) === "Apple" ? "Apple" : "Google",
          country: u.country || "IN",
          plan: u.isPro ? "Premium" : u.plan || "Free",
          status: u.status || "Active",
          joinedDays:
            typeof u.joinedDays === "number" ? u.joinedDays : daysSince(u.createdAt),
          lastMin:
            typeof u.lastMin === "number"
              ? u.lastMin
              : minutesSince(u.lastActiveAt || u.lastActive),
          sessions: typeof u.sessions === "number" ? u.sessions : Math.max(1, userEvents.length),
          messages:
            typeof u.messages === "number"
              ? u.messages
              : userEvents.filter((e) => e.type === "chat").length,
          voiceMin: typeof u.voiceMin === "number" ? u.voiceMin : 0,
          journals:
            typeof u.journals === "number"
              ? u.journals
              : userEvents.filter((e) => e.type === "journal").length,
          streak: typeof u.streak === "number" ? u.streak : 1,
          mood: moodHistory,
          device: phoneName,
          deviceName: phoneName,
          os: u.os || "Android",
          version: u.appVersion && u.appVersion !== "-" ? u.appVersion : u.version || "1.0.0",
          appVersion: u.appVersion && u.appVersion !== "-" ? u.appVersion : "-",
          lastActiveAt: u.lastActiveAt || u.lastActive,
          createdAt: u.createdAt,
          risk,
          hue: typeof u.hue === "number" ? u.hue : hashHue(uid),
        };
      });

      setUsers(normalizedUsers);

      if (Array.isArray(bootstrapData?.admins)) {
        const filteredAdmins: AdminMember[] = bootstrapData.admins
          .filter((a: any) => !DUMMY_ADMIN_EMAILS.has(String(a.email || "").toLowerCase()))
          .map((a: any) => ({
            ...a,
            twoFactor: typeof a.twoFactor === "boolean" ? a.twoFactor : Boolean(a.mfa ?? true),
            lastSignIn: a.lastSignIn || a.last || "Just now",
          }));
        setAdmins(filteredAdmins.length > 0 ? filteredAdmins : ADMINS);
      }

      if (Array.isArray(bootstrapData?.logs)) {
        setAuditLogs(
          bootstrapData.logs.filter(
            (l: any) => !["a1", "a2", "a3", "a4"].includes(String(l.id || ""))
          )
        );
      }
      if (bootstrapData?.billing) setBilling(bootstrapData.billing);

      const serverSeries = bootstrapData?.stats?.dailySeries;
      const hasServerActivity =
        Array.isArray(serverSeries) &&
        serverSeries.some((d: any) => (d?.dau ?? 0) > 0 || (d?.signups ?? 0) > 0);
      const dailySeries = hasServerActivity
        ? serverSeries
        : buildDailySeries(normalizedUsers, normalizedEvents, 30);

      const featureUsage =
        normalizeServerFeatureUsage(bootstrapData?.stats?.featureUsage) ??
        buildFeatureUsage(normalizedUsers, normalizedEvents);

      const serverAvgSession = Number(bootstrapData?.stats?.avgSessionMinutes);
      const avgSessionMinutes =
        Number.isFinite(serverAvgSession) && serverAvgSession > 0
          ? Math.round(serverAvgSession)
          : computeAvgSessionMinutes(normalizedEvents) ?? undefined;

      const premiumCount = normalizedUsers.filter((u) => {
        const plan = String(u.plan || "").toLowerCase();
        return plan === "premium" || plan === "pro";
      }).length;
      const mrrInr = premiumCount * PREMIUM_PRICE_INR;

      setStats((prev) => ({
        ...(prev || {}),
        ...(bootstrapData?.stats || {}),
        mrr: mrrInr,
        dailySeries,
        featureUsage,
        avgSessionMinutes,
      }));

      setLiveMetrics(
        computeLiveMetrics(
          normalizedUsers,
          normalizedEvents,
          bootstrapData?.liveMetrics as Record<string, any> | undefined
        )
      );
    } catch (err) {
      console.error("Failed to fetch admin console data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [adminSession]);

  useEffect(() => {
    if (!adminSession) return;
    fetchAdminData();
    const pollInterval = setInterval(fetchAdminData, 4000);
    return () => clearInterval(pollInterval);
  }, [adminSession, fetchAdminData]);

  if (!adminSession) {
    return <AdminLoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  const selectedUser = users.find((u) => u.id === selectedUserId) ?? null;

  const handlePatchUser = async (id: string, patch: Partial<User>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
    try {
      await fetch(`${API_BASE}/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...patch,
          adminName: adminSession.name,
          adminRole: ROLES[role]?.label,
        }),
      });
      fetchAdminData();
    } catch (err) {
      console.error("Failed to persist user patch:", err);
    }
  };

  const handleSimulateFlag = async () => {
    try {
      await fetch(`${API_BASE}/activity/safety/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      await fetchAdminData();
    } catch (err) {
      console.error("Failed to simulate safety flag:", err);
    }
  };

  const handleClaimFlag = async (flagId: string) => {
    const assigneeLabel = adminSession.name || ROLES[role].label;
    setFlags((prev) =>
      prev.map((f) =>
        f.id === flagId ? { ...f, status: "Reviewing", assignee: assigneeLabel } : f
      )
    );
    try {
      await Promise.all([
        fetch(`${API_BASE}/activity/safety/${flagId}/claim`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assignee: assigneeLabel }),
        }).catch(() => null),
        fetch(`${API_BASE}/admin/flags/${flagId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "Reviewing",
            assignee: assigneeLabel,
            adminRole: ROLES[role]?.label,
          }),
        }).catch(() => null),
      ]);
      fetchAdminData();
    } catch (err) {
      console.error("Failed to claim flag:", err);
    }
  };

  const handleResolveFlag = async (flagId: string) => {
    const assigneeLabel = adminSession.name || ROLES[role].label;
    setFlags((prev) =>
      prev.map((f) =>
        f.id === flagId
          ? { ...f, status: "Resolved", assignee: f.assignee || assigneeLabel }
          : f
      )
    );
    try {
      await Promise.all([
        fetch(`${API_BASE}/activity/safety/${flagId}/resolve`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolvedBy: assigneeLabel }),
        }).catch(() => null),
        fetch(`${API_BASE}/admin/flags/${flagId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "Resolved",
            assignee: assigneeLabel,
            adminRole: ROLES[role]?.label,
          }),
        }).catch(() => null),
      ]);
      fetchAdminData();
    } catch (err) {
      console.error("Failed to resolve flag:", err);
    }
  };

  const handleInviteAdmin = async (payload: { name: string; email: string; role: string }) => {
    const res = await fetch(`${API_BASE}/admin/team/invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data?.success && data.admin) {
      setAdmins((prev) => [data.admin, ...prev]);
      fetchAdminData();
    }
  };

  const openFlagsCount = flags.filter((f) => f.status !== "Resolved").length;

  return (
    <AdminLayout
      currentView={currentView}
      onNavigate={setCurrentView}
      activeRole={role}
      onRoleChange={() => {}}
      openFlagsCount={openFlagsCount}
      can={can}
      users={users}
      onOpenUser={(id) => setSelectedUserId(id)}
      currentAdmin={{ name: adminSession.name, email: adminSession.email }}
    >
      {currentView === "overview" && (
        <DashboardPage
          users={users}
          flags={flags}
          stats={stats}
          onNavigateToUsers={() => setCurrentView("users")}
          onOpenUser={(id) => setSelectedUserId(id)}
        />
      )}

      {currentView === "users" && (
        <UsersPage
          users={users}
          onOpenUser={(id) => setSelectedUserId(id)}
        />
      )}

      {currentView === "safety" && (
        <SafetyPage
          flags={flags}
          users={users}
          onOpenUser={(id) => setSelectedUserId(id)}
          onClaimFlag={handleClaimFlag}
          onResolveFlag={handleResolveFlag}
          onSimulateFlag={handleSimulateFlag}
        />
      )}

      {currentView === "revenue" && can("revenue") && (
        <BillingPage
          users={users}
          billing={billing}
          onOpenUser={(id) => setSelectedUserId(id)}
        />
      )}

      {currentView === "team" && can("team") && (
        <TeamRolesPage
          admins={admins}
          onInviteAdmin={handleInviteAdmin}
        />
      )}

      {currentView === "audit" && (
        <AuditLogsPage
          logs={auditLogs}
          isLoading={isLoading}
          onOpenUser={(id) => setSelectedUserId(id)}
        />
      )}

      {currentView === "live" && (
        <LiveActivityPage
          events={liveEvents}
          metrics={liveMetrics}
          onOpenUser={(id) => setSelectedUserId(id)}
        />
      )}

      <AnimatePresence>
        {selectedUser && (
          <UserDrawer
            user={selectedUser}
            events={liveEvents.filter((ev) => (ev as any).userId === selectedUser.id)}
            flags={flags.filter((f) => f.userId === selectedUser.id)}
            onClose={() => setSelectedUserId(null)}
            onPatchUser={handlePatchUser}
          />
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}