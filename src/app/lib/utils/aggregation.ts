import { macrosToCalories } from "@/app/lib/utils/calories";
import {
  formatWeekRange,
  isoWeekStart,
} from "@/app/lib/utils/week-format";

export const RANGE_IDS = ["7D", "1M", "6M", "YTD", "1Y", "ALL"] as const;
export type Range = (typeof RANGE_IDS)[number];

export const RANGE_LABELS: Record<Range, string> = {
  "7D": "7 days",
  "1M": "1 month",
  "6M": "6 months",
  YTD: "YTD",
  "1Y": "1 year",
  ALL: "all-time",
};

export type Granularity = "daily" | "weekly" | "monthly";

export const RANGE_TO_GRANULARITY: Record<Range, Granularity> = {
  "7D": "daily",
  "1M": "daily",
  "6M": "weekly",
  YTD: "weekly",
  "1Y": "weekly",
  ALL: "monthly",
};

export type LogShape = {
  date: string;
  weight: number | null;
  carbs_g: number | null;
  protein_g: number | null;
  fat_g: number | null;
};

export type BucketRow = {
  label: string;
  date: string;
  weekStart?: string;
  weight: number | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
};

export type WindowStats = {
  count: number;
  avgWeight: number | null;
  weightDelta: number | null;
  weightMin: number | null;
  weightMax: number | null;
  avgProtein: number | null;
  avgCarbs: number | null;
  avgFat: number | null;
  avgCalories: number | null;
};

type BucketAccumulator = {
  label: string;
  date: string;
  weekStart?: string;
  weights: (number | null)[];
  carbs: (number | null)[];
  protein: (number | null)[];
  fat: (number | null)[];
  calories: (number | null)[];
};

const MS_PER_DAY = 86400000;
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function fmtDay(date: string): string {
  const [, month, day] = date.split("-");
  return `${parseInt(month, 10)}/${parseInt(day, 10)}`;
}

function avgNum(values: (number | null)[]): number | null {
  const nums = values.filter((value): value is number => value != null);
  return nums.length
    ? nums.reduce((total, value) => total + value, 0) / nums.length
    : null;
}

function logCalories(log: LogShape): number | null {
  return log.carbs_g != null || log.protein_g != null || log.fat_g != null
    ? macrosToCalories(log.carbs_g, log.protein_g, log.fat_g)
    : null;
}

/** ISO week label: "W8 '26" */
export function isoWeekLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const jan4 = new Date(d.getFullYear(), 0, 4);
  const weekNum =
    Math.ceil(
      ((d.getTime() - jan4.getTime()) / MS_PER_DAY + jan4.getDay() + 1) / 7
    );
  return `W${weekNum} '${String(d.getFullYear()).slice(2)}`;
}

/** Weekly date range label helper, e.g. "Mar 30 – Apr 5". */
export function weeklyDateLabel(dateStr: string, today?: Date): string {
  return formatWeekRange(isoWeekStart(dateStr), today);
}

/** Monthly label helper, e.g. "Mar '26". */
export function isoMonthLabel(dateStr: string): string {
  const [year, month] = dateStr.split("-");
  const monthIndex = Number(month) - 1;
  return `${MONTH_LABELS[monthIndex]} '${year.slice(2)}`;
}

/** YYYY-MM-DD start date for a range, or null for ALL. */
export function rangeStartDate(range: Range, today: Date): string | null {
  switch (range) {
    case "7D":
      return formatLocalDate(addLocalDays(today, -6));
    case "1M":
      return formatLocalDate(addLocalDays(today, -29));
    case "6M":
      return formatLocalDate(addLocalDays(today, -179));
    case "YTD":
      return `${today.getFullYear()}-01-01`;
    case "1Y":
      return formatLocalDate(addLocalDays(today, -364));
    case "ALL":
      return null;
  }
}

/** Logs with start <= date <= today for non-ALL ranges. ALL returns unchanged. */
export function filterByRange<T extends { date: string }>(
  logs: T[],
  range: Range,
  today: Date = new Date(),
): T[] {
  const start = rangeStartDate(range, today);
  if (start == null) return logs;

  const end = formatLocalDate(today);
  return logs.filter((log) => log.date >= start && log.date <= end);
}

/** Group logs into daily/weekly/monthly buckets; each bucket value = average of members. */
export function bucketByGranularity(
  logs: LogShape[],
  granularity: Granularity,
): BucketRow[] {
  const buckets = new Map<string, BucketAccumulator>();

  for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    const weekStart =
      granularity === "weekly" ? isoWeekStart(log.date) : undefined;
    const key =
      granularity === "daily"
        ? log.date
        : granularity === "weekly"
          ? (weekStart ?? log.date)
          : log.date.slice(0, 7);
    const label =
      granularity === "daily"
        ? fmtDay(log.date)
        : granularity === "weekly"
          ? formatWeekRange(weekStart ?? log.date)
          : isoMonthLabel(log.date);
    const existing = buckets.get(key);
    const bucket =
      existing ??
      {
        label,
        date: log.date,
        weekStart,
        weights: [],
        carbs: [],
        protein: [],
        fat: [],
        calories: [],
      };

    bucket.weights.push(log.weight);
    bucket.carbs.push(log.carbs_g);
    bucket.protein.push(log.protein_g);
    bucket.fat.push(log.fat_g);
    bucket.calories.push(logCalories(log));
    buckets.set(key, bucket);
  }

  return Array.from(buckets.values()).map((bucket) => ({
    label: bucket.label,
    date: bucket.date,
    ...(bucket.weekStart != null ? { weekStart: bucket.weekStart } : {}),
    weight: avgNum(bucket.weights),
    carbs: avgNum(bucket.carbs),
    protein: avgNum(bucket.protein),
    fat: avgNum(bucket.fat),
    calories: avgNum(bucket.calories),
  }));
}

/** Aggregate stats over a window of logs. Ignores nulls for averages. */
export function computeWindowStats(logs: LogShape[]): WindowStats {
  const sortedLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const weights = sortedLogs
    .map((log) => log.weight)
    .filter((value): value is number => value != null);
  const calories = sortedLogs.map(logCalories);

  return {
    count: sortedLogs.length,
    avgWeight: avgNum(sortedLogs.map((log) => log.weight)),
    weightDelta:
      weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null,
    weightMin: weights.length ? Math.min(...weights) : null,
    weightMax: weights.length ? Math.max(...weights) : null,
    avgProtein: avgNum(sortedLogs.map((log) => log.protein_g)),
    avgCarbs: avgNum(sortedLogs.map((log) => log.carbs_g)),
    avgFat: avgNum(sortedLogs.map((log) => log.fat_g)),
    avgCalories: avgNum(calories),
  };
}
