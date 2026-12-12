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
import { ROLES, type RoleKey, type Perm, type User, type Flag } from "./data";

const API_BASE = (
  (import.meta as any).env?.VITE_API_URL || "https://aura-mobile-pi.vercel.app/api"
).replace(/\/$/, "");
const SESSION_KEY = "aura_admin_session";

interface AdminSession {
  name: string;
  email: string;
  role: RoleKey;
}

function formatRelativeAgo(iso?: string): string {
  if (!iso) return "Just now";
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return iso;
  const diffMin = Math.max(0, Math.floor((Date.now() - parsed) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  return `${Math.floor(diffHr / 24)} days ago`;
}

function formatJoinedDays(iso?: string): string {
  if (!iso) return "-";
  const parsed = new Date(iso).getTime();
  if (Number.isNaN(parsed)) return iso;
  const days = Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
  return `${days} days ago`;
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
  const [role, setRole] = useState<RoleKey>(() => adminSession?.role || "super");

  // Live MongoDB Atlas state
  const [users, setUsers] = useState<User[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [stats, setStats] = useState<DashboardStats | undefined>(undefined);
  const [billing, setBilling] = useState<BillingMetrics | undefined>(undefined);
  const [liveMetrics, setLiveMetrics] = useState<LiveMetrics | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const handleLoginSuccess = (session: AdminSession) => {
    setAdminSession(session);
    setRole(session.role);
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

  // Immediate redirect if current page is unauthorized for the selected role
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

      // 1. Merge users with real phone names (never hardcoded "Mobile")
      const rawUsers: any[] =
        (Array.isArray(usersData?.users) && usersData.users.length > 0
          ? usersData.users
          : bootstrapData?.users) || [];

      const normalizedUsers = rawUsers.map((u: any) => {
        const uid = String(u.id || u._id || "");
        const rawDev = String(u.deviceName || u.device || "").trim();
        const phoneName =
          rawDev && rawDev.toLowerCase() !== "mobile" ? rawDev : "Unknown phone";

        return {
          ...u,
          id: uid,
          _id: uid,
          name: u.fullName || u.name || "Aura Member",
          fullName: u.fullName || u.name || "Aura Member",
          email: u.email || "",
          status: u.status || "Active",
          plan: u.plan || (u.isPro ? "Pro" : "Free"),
          provider: u.signInMethod || u.provider || "Google",
          signInMethod: u.signInMethod || u.provider || "Google",
          country: u.country || "IN",
          joined: u.joined || formatJoinedDays(u.createdAt),
          lastActive: formatRelativeAgo(u.lastActiveAt || u.lastActive),
          lastActiveAt: u.lastActiveAt || u.lastActive,
          device: phoneName,
          deviceName: phoneName,
          appVersion: u.appVersion && u.appVersion !== "-" ? u.appVersion : "-",
          moodHistory: Array.isArray(u.moodHistory) ? u.moodHistory : [],
        };
      });

      if (normalizedUsers.length > 0) {
        setUsers(normalizedUsers as unknown as User[]);
      }

      // 2. Merge live event stream from /activity/live
      const rawEvents: any[] =
        (Array.isArray(liveData?.activities) && liveData.activities.length > 0
          ? liveData.activities
          : bootstrapData?.liveEvents) || [];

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
          timestamp: ev.createdAt || ev.timestamp || new Date().toISOString(),
          createdAt: ev.createdAt || ev.timestamp || new Date().toISOString(),
        };
      });

      if (normalizedEvents.length > 0) {
        setLiveEvents(normalizedEvents as unknown as LiveEvent[]);
      }

      // 3. Merge safety queue flags from /activity/safety
      const rawFlags: any[] =
        (Array.isArray(safetyData?.flags) && safetyData.flags.length > 0
          ? safetyData.flags
          : bootstrapData?.flags) || [];

      const normalizedFlags = rawFlags.map((f: any) => ({
        ...f,
        id: String(f._id || f.id || ""),
        userId: String(f.userId || ""),
        userName: f.userName || "Aura Member",
        userEmail: f.userEmail || "",
        source: f.source || "chat",
        severity: f.severity === "high" ? "High" : f.severity === "medium" ? "Medium" : (f.severity || "Medium"),
        reason: f.reason || "Distress signal detected",
        snippet: f.excerpt || f.snippet || "",
        excerpt: f.excerpt || f.snippet || "",
        status:
          String(f.status || "").toLowerCase() === "resolved"
            ? "Resolved"
            : String(f.status || "").toLowerCase() === "reviewing"
              ? "Reviewing"
              : "Open",
        assignee: f.resolvedBy || f.assignee || "",
        time: formatRelativeAgo(f.createdAt),
        createdAt: f.createdAt || new Date().toISOString(),
      }));

      setFlags(normalizedFlags as unknown as Flag[]);

      // 4. Preserve bootstrap stats/billing/admins/logs and enrich liveMetrics
      if (bootstrapData?.admins) setAdmins(bootstrapData.admins);
      if (bootstrapData?.logs) setAuditLogs(bootstrapData.logs);
      if (bootstrapData?.billing) setBilling(bootstrapData.billing);
      if (bootstrapData?.stats) setStats(bootstrapData.stats);

      const onlineCount = normalizedUsers.filter((u: any) => {
        if (!u.lastActiveAt) return false;
        return Date.now() - new Date(u.lastActiveAt).getTime() < 15 * 60 * 1000;
      }).length;

      setLiveMetrics((prev) => ({
        ...(bootstrapData?.liveMetrics || prev || {}),
        activeNow: Math.max(onlineCount, (bootstrapData?.liveMetrics as any)?.activeNow || 0),
        eventsToday: normalizedEvents.length,
        totalUsers: normalizedUsers.length,
      } as LiveMetrics));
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

  // Show LoginPage until authenticated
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

  const handleClaimFlag = async (flagId: string) => {
    const assigneeLabel = adminSession.name || ROLES[role].label;
    setFlags((prev) =>
      prev.map((f) =>
        f.id === flagId ? { ...f, status: "Reviewing", assignee: assigneeLabel } : f
      )
    );
    try {
      await fetch(`${API_BASE}/admin/flags/${flagId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Reviewing",
          assignee: assigneeLabel,
          adminRole: ROLES[role]?.label,
        }),
      });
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
      onRoleChange={setRole}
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

      {/* Slide-over User Inspection Drawer */}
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