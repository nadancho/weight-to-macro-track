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

function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function yearSuffix(year: number): string {
  return ` '${String(year).slice(2)}`;
}

/**
 * Returns the Monday (ISO week start) of the week containing the given date,
 * as a YYYY-MM-DD string in LOCAL time. Uses local-date arithmetic only;
 * does NOT pass YYYY-MM-DD through `new Date()` (UTC trap).
 */
export function isoWeekStart(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  const dayOfWeek = date.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return formatLocalDate(addLocalDays(date, mondayOffset));
}

/**
 * Human-readable label for a 7-day week starting on weekStartDateStr.
 *
 * Examples (today's year = 2026):
 *   isoWeekStart "2026-02-02" -> "Feb 2 – 8"            (same month)
 *   isoWeekStart "2026-03-30" -> "Mar 30 – Apr 5"       (cross month)
 *   isoWeekStart "2025-12-29" -> "Dec 29 – Jan 4 '26"   (cross year)
 *   isoWeekStart "2025-02-03" -> "Feb 3 – 9 '25"        (different year)
 *
 * @param weekStartDateStr - Monday of the ISO week, YYYY-MM-DD (use isoWeekStart() to derive)
 * @param today - Optional reference for "current year" comparison; defaults to new Date()
 */
export function formatWeekRange(
  weekStartDateStr: string,
  today: Date = new Date(),
): string {
  const start = parseLocalDate(weekStartDateStr);
  const end = addLocalDays(start, 6);
  const startMonth = MONTH_LABELS[start.getMonth()];
  const endMonth = MONTH_LABELS[end.getMonth()];
  const startDay = start.getDate();
  const endDay = end.getDate();
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  const currentYear = today.getFullYear();
  const suffix =
    startYear !== endYear
      ? yearSuffix(endYear)
      : startYear !== currentYear
        ? yearSuffix(startYear)
        : "";

  if (start.getMonth() === end.getMonth() && startYear === endYear) {
    return `${startMonth} ${startDay} – ${endDay}${suffix}`;
  }

  return `${startMonth} ${startDay} – ${endMonth} ${endDay}${suffix}`;
}
