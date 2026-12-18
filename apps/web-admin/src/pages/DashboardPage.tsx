import { useState } from "react";
import { ArrowUp, ExternalLink } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { ago, type User, type Flag } from "../data";

export interface DashboardStats {
  totalUsers?: number;
  dailyActive?: number;
  newSignups?: number;
  activeNow?: number;
  mrr?: number;
  avgSessionMinutes?: number;
  dailySeries?: Array<{ day: string; dau: number; signups?: number }>;
  featureUsage?: Array<{ name: string; v: number }>;
}

interface DashboardPageProps {
  users?: User[];
  flags?: Flag[];
  stats?: DashboardStats;
  onNavigateToUsers?: () => void;
  onOpenUser?: (userId: string) => void;
}

const FEATURE_ORDER = ["Chat", "Journal", "Voice", "Insights", "Meditate"] as const;

const MOOD_BUCKETS = [
  { label: "Rough", color: "#F472B6" },
  { label: "Low", color: "#FBBF24" },
  { label: "Okay", color: "#67E8F9" },
  { label: "Good", color: "#8B93FF" },
  { label: "Great", color: "#34D399" },
] as const;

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

function extractLatestMoodScore(user: User): number | null {
  if (Array.isArray(user.mood) && user.mood.length > 0) {
    for (let i = user.mood.length - 1; i >= 0; i--) {
      const score = parseMoodScore(user.mood[i]);
      if (score !== null) return score;
    }
  }
  const extended = user as User & {
    latestMood?: unknown;
    lastMood?: unknown;
    currentMood?: unknown;
    selectedEmotion?: unknown;
    emotion?: unknown;
  };
  return (
    parseMoodScore(user.mood) ??
    parseMoodScore(extended.latestMood) ??
    parseMoodScore(extended.lastMood) ??
    parseMoodScore(extended.currentMood) ??
    parseMoodScore(extended.selectedEmotion) ??
    parseMoodScore(extended.emotion) ??
    null
  );
}

export function DashboardPage({
  users = [],
  flags = [],
  stats,
  onNavigateToUsers,
  onOpenUser,
}: DashboardPageProps) {
  const [range, setRange] = useState<7 | 30>(30);

  const openFlagsCount = flags.filter((f) => f.status !== "Resolved").length;

  const latestMoodScores = users
    .map((u) => extractLatestMoodScore(u))
    .filter((score): score is number => score !== null);

  const moodDistribution = MOOD_BUCKETS.map((bucket, idx) => ({
    label: bucket.label,
    count: latestMoodScores.filter((score) => score - 1 === idx).length,
    color: bucket.color,
  }));

  const hasMoodData = moodDistribution.some((b) => b.count > 0);

  const recentLogins = [...users]
    .sort((a, b) => (a.lastMin ?? Infinity) - (b.lastMin ?? Infinity))
    .slice(0, 7);

  const totalUsers = stats?.totalUsers ?? users.length;
  const dailyActive =
    stats?.dailyActive ?? users.filter((u) => (u.lastMin ?? Infinity) <= 1440).length;
  const newSignups = stats?.newSignups ?? 0;
  const activeNow =
    stats?.activeNow ?? users.filter((u) => (u.lastMin ?? Infinity) <= 15).length;
  const mrr = stats?.mrr ?? 0;

  // Dynamic OAuth provider breakdown from actual user records
  const googleCount = users.filter((u) => String(u.provider || "").toLowerCase() === "google").length;
  const appleCount = users.filter((u) => String(u.provider || "").toLowerCase() === "apple").length;
  const providerTotal = googleCount + appleCount;
  const googlePct = providerTotal > 0 ? Math.round((googleCount / providerTotal) * 100) : 0;
  const applePct = providerTotal > 0 ? 100 - googlePct : 0;

  const chartData = (stats?.dailySeries ?? []).slice(-range);
  const hasChartData = chartData.some((d) => d.dau > 0 || (d.signups ?? 0) > 0);

  const incomingFeatures = stats?.featureUsage ?? [];
  const featureLookup = new Map<string, number>();
  for (const item of incomingFeatures) {
    featureLookup.set(String(item.name || "").toLowerCase(), Math.max(0, Math.min(100, Math.round(item.v || 0))));
  }

  const features = FEATURE_ORDER.map((name) => ({
    name,
    v: featureLookup.get(name.toLowerCase()) ?? 0,
  }));
  const hasFeatureActivity = features.some((item) => item.v > 0);

  return (
    <div className="space-y-6 pb-12">
      {/* 6 Top KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Users
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            {totalUsers.toLocaleString()}
          </p>
          <div className="mt-2.5 flex items-center text-xs font-normal text-slate-500">
            <span>registered accounts</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Daily Active
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            {dailyActive.toLocaleString()}
          </p>
          <div className="mt-2.5 flex items-center text-xs font-normal text-slate-500">
            <span>last 24h</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            New Sign-ups
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            {newSignups.toLocaleString()}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <ArrowUp className="size-3.5 stroke-[2.5]" />
            <span className="text-slate-500 font-normal">this week</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Active Now
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            {activeNow.toLocaleString()}
          </p>
          <div className="mt-2.5 flex items-center text-xs font-normal text-slate-500">
            <span>in app</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Open Safety Flags
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            {openFlagsCount}
          </p>
          <div className="mt-2.5 flex items-center text-xs font-normal text-slate-500">
            <span>awaiting review</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-5 shadow-lg shadow-black/30">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            MRR
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-white font-['Outfit']">
            ₹{mrr.toLocaleString("en-IN")}
          </p>
          <div className="mt-2.5 flex items-center text-xs font-normal text-slate-500">
            <span>monthly recurring</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Area Chart + Feature Usage Distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.8fr_1fr]">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <h3 className="text-sm font-semibold tracking-wide text-white">
              Daily active users & sign-ups
            </h3>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#34D399]" />
                  DAU
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#818CF8]" />
                  Sign-ups
                </span>
              </div>

              <div className="flex rounded-xl bg-[#090D1C] p-1 border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setRange(7)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    range === 7
                      ? "bg-[#545CEB] text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  7d
                </button>
                <button
                  type="button"
                  onClick={() => setRange(30)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    range === 30
                      ? "bg-[#545CEB] text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  30d
                </button>
              </div>
            </div>
          </div>

          {!hasChartData ? (
            <div className="flex h-[280px] items-center justify-center text-xs text-slate-500">
              No daily activity time-series recorded yet.
            </div>
          ) : (
            <div className="h-[280px] w-full pt-3">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  key={range}
                  data={chartData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="dauGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#46E3B7" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#46E3B7" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="signupsGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818CF8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#818CF8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="day"
                    stroke="#475569"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                    dy={8}
                  />
                  <YAxis
                    stroke="#475569"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1021",
                      borderColor: "rgba(255,255,255,0.1)",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                    itemStyle={{ paddingTop: 2, paddingBottom: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="dau"
                    name="Daily active"
                    stroke="#34D399"
                    strokeWidth={2.5}
                    fill="url(#dauGradient)"
                    isAnimationActive={true}
                    animationDuration={350}
                  />
                  <Area
                    type="monotone"
                    dataKey="signups"
                    name="Sign-ups"
                    stroke="#818CF8"
                    strokeWidth={2}
                    fill="url(#signupsGradient)"
                    isAnimationActive={true}
                    animationDuration={350}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right: Feature Usage Progress */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E1326] p-6 shadow-xl">
          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white">
              Feature usage · % of DAU
            </h3>
            <div className="mt-6 space-y-4">
              {features.map((item) => (
                <div key={item.name}>
                  <div className="flex justify-between text-xs font-medium text-slate-200">
                    <span>{item.name}</span>
                    <span className="font-mono text-slate-400">{item.v}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#18203E]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#6366F1] via-[#8B7CFF] to-[#A78BFA] transition-all duration-300"
                      style={{ width: `${item.v}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {!hasFeatureActivity && (
              <p className="mt-4 text-[11px] text-slate-500">
                Waiting for Chat, Journal, Voice, Insights, or Meditate activity events.
              </p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Google
              </p>
              <p className="mt-1 text-lg font-bold text-white font-['Outfit']">{googlePct}%</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Apple
              </p>
              <p className="mt-1 text-lg font-bold text-white font-['Outfit']">{applePct}%</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Avg Session
              </p>
              <p className="mt-1 text-lg font-bold text-white font-['Outfit']">
                {stats?.avgSessionMinutes && stats.avgSessionMinutes > 0
                  ? `${stats.avgSessionMinutes}m`
                  : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Mood Check-in Histogram + Recent Logins Table */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1.9fr]">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-6 shadow-xl">
          <h3 className="text-sm font-semibold tracking-wide text-white">
            Latest mood check-in · all users
          </h3>
          <div className="relative h-[250px] w-full pt-4">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={moodDistribution}
                margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
              >
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  dy={6}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  domain={hasMoodData ? [0, "auto"] : [0, 4]}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  contentStyle={{
                    backgroundColor: "#0B1021",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderRadius: "12px",
                    color: "#fff",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Users" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {moodDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            {!hasMoodData && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-6 text-xs text-slate-500">
                No mood check-ins recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Most Recent Logins Feed */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1326] p-6 shadow-xl">
          <div className="flex items-center justify-between pb-3">
            <h3 className="text-sm font-semibold tracking-wide text-white">
              Most recent logins
            </h3>
            <button
              onClick={onNavigateToUsers}
              className="flex items-center gap-1 text-xs font-medium text-[#7C87F7] hover:text-[#9AA3FF] transition cursor-pointer"
            >
              All users <ExternalLink className="size-3" />
            </button>
          </div>

          {recentLogins.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No user logins recorded in database yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {recentLogins.map((user) => {
                const displayName = user.name || user.email || "Unknown User";
                const initials =
                  displayName
                    .split(" ")
                    .filter(Boolean)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2) || "U";
                const hue = typeof user.hue === "number" ? user.hue : 240;

                return (
                  <div
                    key={user.id}
                    onClick={() => onOpenUser?.(user.id)}
                    className="flex items-center justify-between py-2.5 transition hover:bg-white/[0.04] cursor-pointer rounded-lg px-2 -mx-2"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white shadow-sm"
                        style={{
                          background: `linear-gradient(135deg, hsl(${hue} 70% 50%), hsl(${(hue + 40) % 360} 70% 35%))`,
                        }}
                      >
                        {initials}
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-100">{displayName}</p>
                        <p className="text-[11px] text-slate-500">
                          {[user.device, user.provider, user.country].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-400">
                      {typeof user.lastMin === "number" ? ago(user.lastMin) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}