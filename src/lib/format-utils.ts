import crypto from "node:crypto";

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60) || "tournament";
}

export function randomSuffix(length = 4): string {
  return crypto.randomBytes(8).toString("hex").slice(0, length);
}

export function formatNaira(amount: number | null | undefined): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(amount ?? 0));
}

export function formatNumber(value: number | string | null | undefined): string {
  return new Intl.NumberFormat("en-NG").format(Number(value ?? 0));
}

function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
): string {
  const date = parseDate(value);
  if (!date) return "TBC";
  return new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", ...options }).format(date);
}

export function formatKickoff(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "Kickoff TBC";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function dateInputValue(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

export function timeInputValue(value: string | Date | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "16:00";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function kickoffFor(date: string, time: string): string {
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : "16:00";
  return `${date}T${safeTime}:00+01:00`;
}

export function isMinor(dob: string | null | undefined): boolean {  if (!dob) return false;
  const birth = new Date(`${dob}T12:00:00Z`);
  if (Number.isNaN(birth.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const month = now.getUTCMonth() - birth.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age < 18;
}

export function publicName(name: string | null | undefined): string {
  if (!name) return "Fan";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "—";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function statusLabel(status: string): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "published":
      return "Published";
    case "live":
      return "Live";
    case "completed":
      return "Completed";
    case "archived":
      return "Archived";
    case "scheduled":
      return "Scheduled";
    case "postponed":
      return "Postponed";
    case "abandoned":
      return "Abandoned";
    case "awarded":
      return "Awarded";
    case "bye":
      return "Bye";
    default:
      return status;
  }
}
