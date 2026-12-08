const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });
const integerFormat = new Intl.NumberFormat("en");
const compactFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const timeFormat = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const dayFormat = new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" });
const shortDayFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium" });

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

export const relativeTime = (iso: string | null, now = Date.now()): string => {
  if (!iso) return "—";
  const deltaSec = Math.round((new Date(iso).getTime() - now) / 1000);
  if (Math.abs(deltaSec) < 5) return "now";
  for (const [unit, size] of UNITS) {
    if (Math.abs(deltaSec) >= size) return relativeFormat.format(Math.round(deltaSec / size), unit);
  }
  return "now";
};

export const clockTime = (iso: string): string => timeFormat.format(new Date(iso));

export const fullDateTime = (iso: string): string => dateTimeFormat.format(new Date(iso));

export const dayLabel = (iso: string, now = new Date()): string => {
  const date = new Date(iso);
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return dayFormat.format(date);
};

export const shortDay = (day: string): string => shortDayFormat.format(new Date(`${day}T00:00:00`));

export const integer = (value: number): string => integerFormat.format(Math.round(value));

export const compact = (value: number): string => (Math.abs(value) < 10_000 ? integer(value) : compactFormat.format(value));

export const usd = (value: number): string => {
  if (value === 0) return "$0.00";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
};

export const percent = (value: number, digits = 1): string => {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0%";
  if (value > 0 && value < 0.001) return "<0.1%";
  return `${(value * 100).toFixed(value >= 0.995 || value < 0.1 ? digits : 0)}%`;
};

export const duration = (seconds: number | null): string => {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  if (seconds < 90) return `${Math.round(seconds)}s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)}m`;
  if (seconds < 172_800) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86_400)}d`;
};

export interface UrlParts {
  host: string;
  path: string;
}

export const urlParts = (url: string): UrlParts => {
  try {
    const parsed = new URL(url);
    const path = `${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
    return { host: parsed.host, path };
  } catch {
    return { host: url, path: "" };
  }
};
