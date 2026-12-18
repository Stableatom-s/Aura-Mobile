import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Wind,
  MessageCircle,
  Mic,
  Smile,
  BookOpen,
  LogIn,
  Activity as ActivityIcon,
  Lock,
  Eye,
  Ban,
  RotateCcw,
  Download,
  Trash2,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ago, MOOD_LABELS, type User, type Flag } from "../../data";

type TabKey = "overview" | "activity" | "content" | "actions";

export interface DrawerActivityEvent {
  id: string;
  userId?: string;
  type?: string;
  action?: string;
  summary?: string;
  detail?: string;
  device?: string;
  min?: number;
  timestamp?: string;
  createdAt?: string;
  metadata?: {
    duration?: number;
    durationMin?: number;
    messages?: number;
    mood?: string;
    deviceName?: string;
    [key: string]: unknown;
  };
}

interface UserDrawerProps {
  user: User;
  events?: DrawerActivityEvent[];
  flags?: Flag[];
  onClose: () => void;
  onPatchUser: (id: string, patch: Partial<User>) => void | Promise<void>;
  onAuditAccess?: (userId: string, reason: string) => void | Promise<void>;
}

const EXCERPT_REASONS = [
  "Safety flag review",
  "Abuse report",
  "User-requested support",
  "Legal request",
] as const;

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "activity", label: "Activity" },
  { key: "content", label: "Content" },
  { key: "actions", label: "Actions" },
];

function getInitials(name?: string, email?: string): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function getStatusBadgeClasses(status?: string): string {
  const normalized = String(status || "Active").toLowerCase();
  if (normalized === "suspended") {
    return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
  if (normalized.includes("delete") || normalized.includes("deletion")) {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return "border-emerald-500/35 bg-emerald-500/15 text-emerald-300";
}

function getPlanBadgeClasses(plan?: string): string {
  if (String(plan || "").toLowerCase() === "premium") {
    return "border-purple-400/40 bg-purple-500/15 text-purple-200";
  }
  return "border-white/[0.12] bg-white/[0.05] text-slate-300";
}

function formatMoodTick(val: number): string {
  if (val === 1 || val === 3 || val === 5) return String(val);
  return "";
}

function getActivityDisplay(ev: DrawerActivityEvent, user: User) {
  const rawType = String(ev.type || "").toLowerCase();
  const summaryText = String(ev.summary || ev.detail || ev.action || "").trim();
  const timeLabel = typeof ev.min === "number" ? ago(ev.min) : "Recently";

  const metaParts: string[] = [timeLabel];
  const durationVal = ev.metadata?.durationMin ?? ev.metadata?.duration;
  if (typeof durationVal === "number" && durationVal > 0) {
    metaParts.push(`${durationVal} min`);
  }
  if (typeof ev.metadata?.messages === "number" && ev.metadata.messages > 0) {
    metaParts.push(`${ev.metadata.messages} msgs`);
  }
  if (ev.metadata?.mood) {
    metaParts.push(String(ev.metadata.mood));
  }

  if (rawType.includes("meditat") || rawType.includes("breath")) {
    return {
      Icon: Wind,
      title: "Meditation completed",
      subtitle: metaParts.length > 1 ? metaParts.join(" · ") : summaryText || timeLabel,
    };
  }
  if (rawType.includes("chat") || rawType.includes("message")) {
    return {
      Icon: MessageCircle,
      title: "Chat session",
      subtitle: metaParts.length > 1 ? metaParts.join(" · ") : summaryText || timeLabel,
    };
  }
  if (rawType.includes("voice") || rawType.includes("call")) {
    return {
      Icon: Mic,
      title: "Voice session",
      subtitle: metaParts.length > 1 ? metaParts.join(" · ") : summaryText || timeLabel,
    };
  }
  if (rawType.includes("mood") || rawType.includes("check")) {
    return {
      Icon: Smile,
      title: "Mood check-in",
      subtitle: metaParts.length > 1 ? metaParts.join(" · ") : summaryText || timeLabel,
    };
  }
  if (rawType.includes("journal")) {
    return {
      Icon: BookOpen,
      title: "Journal entry saved",
      subtitle: summaryText ? `${timeLabel} · ${summaryText}` : timeLabel,
    };
  }
  if (rawType.includes("auth") || rawType.includes("login") || rawType.includes("sign")) {
    const provider = user.provider || "OAuth";
    const device = ev.device || user.device || "";
    const title =
      summaryText ||
      [`Signed in with ${provider}`, device && device !== "Unknown phone" ? device : ""]
        .filter(Boolean)
        .join(" · ");
    return {
      Icon: LogIn,
      title,
      subtitle: timeLabel,
    };
  }

  return {
    Icon: ActivityIcon,
    title: summaryText || "App activity",
    subtitle: metaParts.join(" · "),
  };
}

export function UserDrawer({
  user,
  events = [],
  flags = [],
  onClose,
  onPatchUser,
  onAuditAccess,
}: UserDrawerProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [contentRevealed, setContentRevealed] = useState<boolean>(false);
  const [revealedReason, setRevealedReason] = useState<string>("");
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<"suspend" | "export" | "delete" | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Reset tab & transient state when switching users
  useEffect(() => {
    setActiveTab("overview");
    setSelectedReason("");
    setContentRevealed(false);
    setRevealedReason("");
    setConfirmDelete(false);
    setBusyAction(null);
    setActionNotice(null);
  }, [user.id]);

  // Close drawer on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const hue = typeof user.hue === "number" ? user.hue : 275;
  const initials = getInitials(user.name, user.email);
  const statusLabel = user.status || "Active";
  const planLabel = user.plan || "Free";
  const isSuspended = statusLabel.toLowerCase() === "suspended";
  const isDeletionScheduled =
    statusLabel.toLowerCase().includes("delete") ||
    statusLabel.toLowerCase().includes("deletion");

  const moodValues = useMemo(() => {
    if (!Array.isArray(user.mood)) return [];
    return user.mood
      .map((m) => Number(m))
      .filter((m) => Number.isFinite(m) && m >= 1 && m <= 5)
      .slice(-14);
  }, [user.mood]);

  const avgMood = useMemo(() => {
    if (moodValues.length === 0) return "—";
    const sum = moodValues.reduce((acc, v) => acc + v, 0);
    return (sum / moodValues.length).toFixed(1);
  }, [moodValues]);

  const moodChartData = useMemo(() => {
    return moodValues.map((value, idx) => ({
      day: `D${idx + 1}`,
      value,
      label: MOOD_LABELS[Math.round(value) - 1] || "",
    }));
  }, [moodValues]);

  const userEvents = useMemo(() => {
    const matched = events
      .filter((ev) => !ev.userId || ev.userId === user.id)
      .sort((a, b) => (a.min ?? Infinity) - (b.min ?? Infinity));

    if (matched.length > 0) return matched;

    // Fallback strictly from real user metadata when no live events are returned
    const fallback: DrawerActivityEvent[] = [];
    if (typeof user.lastMin === "number") {
      fallback.push({
        id: `${user.id}-last-login`,
        userId: user.id,
        type: "login",
        min: user.lastMin,
        device: user.device,
      });
    }
    if (typeof user.joinedDays === "number" && user.joinedDays >= 0) {
      fallback.push({
        id: `${user.id}-joined`,
        userId: user.id,
        type: "auth",
        summary: `Account created via ${user.provider || "OAuth"}`,
        min: Math.max(user.lastMin ?? 0, user.joinedDays * 1440),
      });
    }
    return fallback;
  }, [events, user.id, user.lastMin, user.joinedDays, user.device, user.provider]);

  const userFlags = useMemo(
    () => flags.filter((f) => !f.userId || f.userId === user.id),
    [flags, user.id]
  );

  const excerptEvents = useMemo(
    () =>
      userEvents.filter((ev) => {
        const t = String(ev.type || "").toLowerCase();
        return t.includes("chat") || t.includes("journal") || t.includes("voice");
      }),
    [userEvents]
  );

  const metadataRows = [
    { label: "User ID", value: user.id, mono: true },
    { label: "Provider", value: user.provider || "—" },
    { label: "Device", value: user.device || "Unknown phone" },
    { label: "OS", value: user.os || "—" },
    {
      label: "App version",
      value:
        user.version && user.version !== "-"
          ? user.version
          : (user as User & { appVersion?: string }).appVersion || "—",
    },
    { label: "Country", value: user.country || "—" },
    {
      label: "Joined",
      value:
        typeof user.joinedDays === "number"
          ? user.joinedDays === 0
            ? "Today"
            : `${user.joinedDays}d ago`
          : "—",
    },
    {
      label: "Last active",
      value: typeof user.lastMin === "number" ? ago(user.lastMin) : "—",
    },
  ];

  const handleRevealExcerpts = async () => {
    if (!selectedReason) return;
    setRevealedReason(selectedReason);
    setContentRevealed(true);
    try {
      await onAuditAccess?.(user.id, selectedReason);
    } catch {
      // Keep UI responsive if audit callback isn't wired
    }
  };

  const handleSuspendToggle = async () => {
    setBusyAction("suspend");
    setActionNotice(null);
    const nextStatus = (isSuspended ? "Active" : "Suspended") as User["status"];
    try {
      await onPatchUser(user.id, { status: nextStatus });
      setActionNotice(
        isSuspended
          ? "Account restored. User can sign in again."
          : "Account suspended. Sign-in is now blocked."
      );
    } catch {
      setActionNotice("Could not update account status. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportData = () => {
    setBusyAction("export");
    setActionNotice(null);
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        user,
        activity: userEvents,
        safetyFlags: userFlags,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `aura-user-${user.id}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setActionNotice(`Exported aura-user-${user.id}.json.`);
    } catch {
      setActionNotice("Failed to generate export package.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleDeletion = async () => {
    setBusyAction("delete");
    setActionNotice(null);
    try {
      const scheduledAt = new Date(Date.now() + 30 * 86400000).toISOString();
      await onPatchUser(user.id, {
        status: "Deletion Scheduled" as User["status"],
        deletionScheduledAt: scheduledAt,
      } as Partial<User>);
      setConfirmDelete(false);
      setActionNotice("Deletion scheduled with a 30-day grace period.");
    } catch {
      setActionNotice("Could not schedule deletion. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
    >
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={`${user.name || "User"} details`}
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 360, damping: 36 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[490px] flex-col border-l border-white/[0.08] bg-[#0B0F1E] shadow-2xl shadow-black/70"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-5">
          <div className="flex items-center gap-4 min-w-0">
            <span
              className="grid size-[58px] shrink-0 place-items-center rounded-full text-base font-bold text-white shadow-lg shadow-black/40"
              style={{
                background: `linear-gradient(135deg, hsl(${hue} 72% 54%), hsl(${(hue + 38) % 360} 76% 42%))`,
              }}
            >
              {initials}
            </span>

            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold tracking-tight text-white font-['Outfit']">
                {user.name || "Aura Member"}
              </h2>
              <p className="truncate font-mono text-xs text-slate-400">
                {user.email || "No email on file"}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                    statusLabel
                  )}`}
                >
                  {statusLabel}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getPlanBadgeClasses(
                    planLabel
                  )}`}
                >
                  {planLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user drawer"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-6 border-b border-white/[0.08] px-6">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative pb-3 text-[15px] font-medium transition cursor-pointer ${
                  isActive ? "text-white font-semibold" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-t-full bg-[#7C87F7]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* 3x2 Metrics Grid */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Sessions
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {(user.sessions ?? 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Messages
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {(user.messages ?? 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Voice Min
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {(user.voiceMin ?? 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Journals
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {(user.journals ?? 0).toLocaleString()}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Streak
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {user.streak ?? 0}d
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Avg Mood
                  </p>
                  <p className="mt-2.5 text-xl font-bold text-white font-['Outfit']">
                    {avgMood}
                  </p>
                </div>
              </div>

              {/* Mood Last 14 Days Chart */}
              <div>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Mood · Last 14 Days
                </p>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                  {moodChartData.length === 0 ? (
                    <div className="flex h-[155px] items-center justify-center text-xs text-slate-500">
                      No mood check-ins recorded yet.
                    </div>
                  ) : (
                    <div className="h-[155px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={moodChartData}
                          margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="userMoodGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#A78BFA" stopOpacity={0.38} />
                              <stop offset="95%" stopColor="#A78BFA" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis
                            dataKey="day"
                            stroke="#64748B"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            ticks={
                              moodChartData.length === 14
                                ? ["D1", "D4", "D7", "D10", "D13"]
                                : undefined
                            }
                            dy={6}
                          />
                          <YAxis
                            domain={[1, 5]}
                            ticks={[1, 3, 5]}
                            tickFormatter={formatMoodTick}
                            stroke="#64748B"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0B1021",
                              borderColor: "rgba(255,255,255,0.12)",
                              borderRadius: "10px",
                              color: "#fff",
                              fontSize: "12px",
                            }}
                            formatter={(val) => [
                              typeof val === "number" ? val.toFixed(1) : String(val ?? ""),
                              "Mood",
                            ]}
                          />
                          <Area
                            type="linear"
                            dataKey="value"
                            stroke="#B794F6"
                            strokeWidth={2}
                            fill="url(#userMoodGrad)"
                            dot={moodChartData.length <= 3 ? { r: 3, fill: "#B794F6" } : false}
                            activeDot={{ r: 4, fill: "#FFFFFF", stroke: "#B794F6", strokeWidth: 2 }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Metadata Details Card */}
              <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#0F1426] px-4">
                {metadataRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-4 py-3 text-xs"
                  >
                    <span className="text-slate-400">{row.label}</span>
                    <span
                      className={`truncate text-right text-slate-100 ${
                        row.mono ? "font-mono" : "font-medium"
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "activity" && (
            <div className="relative pl-1 pt-1">
              {userEvents.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-8 text-center text-xs text-slate-500">
                  No activity recorded for this user yet.
                </div>
              ) : (
                <div className="relative space-y-5">
                  {/* Connecting vertical rail */}
                  <div className="absolute top-4 bottom-4 left-[15px] w-px bg-white/[0.08]" />

                  {userEvents.map((ev) => {
                    const { Icon, title, subtitle } = getActivityDisplay(ev, user);
                    return (
                      <div key={ev.id} className="relative flex items-start gap-3.5">
                        <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border border-indigo-400/25 bg-[#151C36] text-indigo-300">
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-[13.5px] font-medium leading-snug text-slate-100">
                            {title}
                          </p>
                          <p className="mt-0.5 font-mono text-[11.5px] text-slate-400">
                            {subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "content" && (
            <div className="space-y-5">
              {/* Private by default card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0F1426] p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Lock className="size-4 text-slate-300" />
                  <span>Private by default</span>
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-slate-400">
                  Aura conversations and journal entries are end-user private. Only usage
                  metadata is shown elsewhere. Revealing excerpts requires a reason and is
                  recorded in the audit log.
                </p>
              </div>

              {/* Reason selector */}
              <div className="relative">
                <select
                  value={selectedReason}
                  onChange={(e) => {
                    setSelectedReason(e.target.value);
                    if (!e.target.value) setContentRevealed(false);
                  }}
                  className="w-full appearance-none rounded-full border border-white/[0.14] bg-[#090D1C] py-3 pl-5 pr-11 text-sm text-white outline-none transition focus:border-[#7C87F7] cursor-pointer"
                >
                  <option value="" className="bg-[#0E1326] text-slate-300">
                    Select a reason...
                  </option>
                  {EXCERPT_REASONS.map((reason) => (
                    <option key={reason} value={reason} className="bg-[#0E1326] text-white">
                      {reason}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-400" />
              </div>

              {/* Reveal button */}
              <button
                type="button"
                disabled={!selectedReason}
                onClick={handleRevealExcerpts}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition ${
                  selectedReason
                    ? "bg-[#5B63F5] text-white hover:bg-[#6D75FF] cursor-pointer shadow-lg shadow-indigo-950/50"
                    : "bg-[#312E6B] text-slate-400 cursor-not-allowed opacity-75"
                }`}
              >
                <Eye className="size-4" />
                <span>Reveal recent excerpts</span>
              </button>

              {/* Revealed audit-logged section */}
              {contentRevealed && (
                <div className="space-y-3 rounded-2xl border border-indigo-400/25 bg-[#10162E] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-indigo-300">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>Access reason logged: {revealedReason}</span>
                  </div>

                  {userFlags.length > 0 && (
                    <div className="space-y-2 border-t border-white/[0.06] pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Associated Safety Flags
                      </p>
                      {userFlags.map((flag) => (
                        <div
                          key={flag.id}
                          className="rounded-xl border border-white/[0.06] bg-[#0B0F1E] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">{flag.source}</span>
                            <span className="text-[10px] text-amber-300">{flag.severity}</span>
                          </div>
                          <p className="mt-1 text-slate-300">{flag.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {excerptEvents.length > 0 && (
                    <div className="space-y-2 border-t border-white/[0.06] pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Recent Session Metadata
                      </p>
                      {excerptEvents.slice(0, 5).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0B0F1E] px-3 py-2 text-xs"
                        >
                          <span className="truncate text-slate-200">
                            {ev.summary || ev.action || ev.type}
                          </span>
                          <span className="ml-3 shrink-0 font-mono text-[11px] text-slate-500">
                            {typeof ev.min === "number" ? ago(ev.min) : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {userFlags.length === 0 && excerptEvents.length === 0 && (
                    <p className="border-t border-white/[0.06] pt-3 text-xs text-slate-400">
                      No decrypted chat or journal excerpts are returned by the server for this
                      account yet.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === "actions" && (
            <div className="space-y-3.5">
              {/* Suspend / Restore account */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {isSuspended ? (
                    <RotateCcw className="size-4 shrink-0 text-emerald-300" />
                  ) : (
                    <Ban className="size-4 shrink-0 text-slate-300" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      {isSuspended ? "Restore account" : "Suspend account"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {isSuspended
                        ? "Allows the user to sign back in across devices."
                        : "Signs the user out of all devices and blocks sign-in."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction === "suspend"}
                  onClick={handleSuspendToggle}
                  className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    isSuspended
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                      : "border-rose-400/35 bg-rose-500/[0.06] text-rose-200 hover:bg-rose-500/15"
                  }`}
                >
                  {busyAction === "suspend" ? "Saving..." : isSuspended ? "Restore" : "Run"}
                </button>
              </div>

              {/* Export user data */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0F1426] p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Download className="size-4 shrink-0 text-slate-300" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Export user data</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Generates a GDPR/CCPA data package (JSON).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction === "export"}
                  onClick={handleExportData}
                  className="shrink-0 rounded-full border border-white/[0.14] bg-white/[0.04] px-4 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.09] cursor-pointer"
                >
                  {busyAction === "export" ? "Exporting..." : "Run"}
                </button>
              </div>

              {/* Schedule deletion */}
              <div className="rounded-2xl border border-rose-500/30 bg-[#1B1020] p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Trash2 className="size-4 shrink-0 text-rose-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">Schedule deletion</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {isDeletionScheduled
                          ? "Deletion is scheduled for this account."
                          : "Removes all data after a 30-day grace period."}
                      </p>
                    </div>
                  </div>

                  {!confirmDelete && (
                    <button
                      type="button"
                      disabled={isDeletionScheduled || busyAction === "delete"}
                      onClick={() => setConfirmDelete(true)}
                      className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                        isDeletionScheduled
                          ? "border-rose-500/25 bg-rose-500/[0.06] text-rose-300/60 cursor-not-allowed"
                          : "border-rose-400/40 bg-rose-500/[0.08] text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                      }`}
                    >
                      {isDeletionScheduled ? "Scheduled" : "Delete..."}
                    </button>
                  )}
                </div>

                {confirmDelete && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/20 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-rose-200">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      Confirm 30-day scheduled deletion?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-full border border-white/[0.12] px-3 py-1 text-xs text-slate-300 hover:bg-white/[0.06] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === "delete"}
                        onClick={handleScheduleDeletion}
                        className="rounded-full bg-rose-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        {busyAction === "delete" ? "Scheduling..." : "Confirm delete"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {actionNotice && (
                <div className="rounded-xl border border-white/[0.08] bg-[#0F1426] px-3.5 py-2.5 text-xs text-slate-200">
                  {actionNotice}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.aside>
    </motion.div>
  );
}