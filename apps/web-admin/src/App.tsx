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
          mood: Array.isArray(u.mood) ? u.mood : [],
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

      setStats((prev) => ({
        ...(prev || {}),
        ...(bootstrapData?.stats || {}),
        dailySeries,
      }));

      const onlineCount = normalizedUsers.filter((u) => u.lastMin < 15).length;
      setLiveMetrics(
        (prev) =>
          ({
            ...(bootstrapData?.liveMetrics || prev || {}),
            activeNow: Math.max(
              onlineCount,
              (bootstrapData?.liveMetrics as any)?.activeNow || 0
            ),
            eventsToday: normalizedEvents.length,
            totalUsers: normalizedUsers.length,
          }) as LiveMetrics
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
            onClose={() => setSelectedUserId(null)}
            onPatchUser={handlePatchUser}
          />
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}