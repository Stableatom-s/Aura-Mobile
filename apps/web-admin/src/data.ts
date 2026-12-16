export type Plan = "Free" | "Plus" | "Premium";
export type Status = "Active" | "Suspended" | "Pending deletion";
export type Provider = "Google" | "Apple";
export type Perm = "view_users" | "suspend" | "delete" | "reveal" | "export" | "resolve" | "revenue" | "team";
export type RoleKey = "super" | "safety" | "support" | "analyst";

export interface User {
  id: string;
  name: string;
  email: string;
  provider: Provider;
  country: string;
  plan: Plan;
  status: Status;
  joinedDays: number;
  lastMin: number;
  sessions: number;
  messages: number;
  voiceMin: number;
  journals: number;
  streak: number;
  mood: number[];
  device: string;
  os: string;
  version: string;
  risk: "None" | "Watch" | "High";
  hue: number;
}

export interface Flag {
  id: string;
  userId: string;
  severity: "High" | "Medium" | "Low";
  reason: string;
  status: "Open" | "Reviewing" | "Resolved";
  min: number;
  assignee: string | null;
  source: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  detail: string;
  min: number;
}

export const ROLES: Record<RoleKey, { label: string; blurb: string; perms: Perm[] }> = {
  super: {
    label: "Super Admin",
    blurb: "Full access, including team and billing.",
    perms: ["view_users", "suspend", "delete", "reveal", "export", "resolve", "revenue", "team"],
  },
  safety: {
    label: "Trust & Safety",
    blurb: "Reviews crisis flags and sensitive content.",
    perms: ["view_users", "suspend", "reveal", "resolve"],
  },
  support: {
    label: "Support Agent",
    blurb: "Helps users with accounts and data requests.",
    perms: ["view_users", "export"],
  },
  analyst: {
    label: "Product Analyst",
    blurb: "Aggregate usage and revenue, read-only.",
    perms: ["view_users", "revenue"],
  },
};

export const PERM_LABELS: Record<Perm, string> = {
  view_users: "View user profiles & activity",
  suspend: "Suspend / restore accounts",
  delete: "Schedule account deletion",
  reveal: "Reveal conversation excerpts",
  export: "Export user data",
  resolve: "Resolve safety flags",
  revenue: "View revenue",
  team: "Manage admins & roles",
};

// Populated dynamically from live backend
export const USERS: User[] = [];

// Populated dynamically from live backend
export const FLAGS: Flag[] = [];

// Single admin testing account
export const ADMINS = [
  {
    name: "Super Admin",
    email: "admin@aura.ai",
    role: "super" as RoleKey,
    twoFactor: true,
    lastSignIn: "Just now",
  },
];

// Populated dynamically from live backend
export const SEED_AUDIT: AuditEntry[] = [];

export const DAILY: { day: string; dau: number; signups: number }[] = [];

export const MRR: { m: string; v: number }[] = [];

export const FEATURES: { name: string; v: number }[] = [];

export const MOOD_LABELS = ["Rough", "Low", "Okay", "Good", "Great"];
export const MOOD_COLORS = ["#F472B6", "#FBBF24", "#67E8F9", "#818CF8", "#34D399"];

export const EXCERPTS: { who: string; text: string }[] = [];

export function makeTimeline(_u?: User) {
  return [] as { id: number; kind: string; label: string; min: number }[];
}

export function ago(min: number) {
  if (min < 1) return "just now";
  if (min < 60) return `${Math.round(min)}m ago`;
  if (min < 1440) return `${Math.round(min / 60)}h ago`;
  return `${Math.round(min / 1440)}d ago`;
}