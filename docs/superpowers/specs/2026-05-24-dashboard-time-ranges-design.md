# Dashboard time-range selector — design spec

**Date:** 2026-05-24
**Scope:** `/dashboard` page only. Admin view (`/dashboard` when viewing another user) reuses the same component.

## Goal

Give the dashboard a stocks-style time-range selector so a user can scope every number and chart on the page to a window — 7D, 1M, 6M, YTD, 1Y, or All — with mobile-first ergonomics.

## User-facing contract

| Decision | Value |
|---|---|
| Range presets | `7D · 1M · 6M · YTD · 1Y · All` |
| Default on first load | `1M` |
| Persistence | `localStorage` (key: `weight-to-macro-track:dashboard-range`) |
| Selector position | Top of page, above the stat cards (full-width pill bar on mobile) |
| Aggregation | Auto per range (no manual toggle). `7D`/`1M` → daily, `6M`/`YTD`/`1Y` → weekly, `All` → monthly |
| Weight Δ | Signed start→end change. Subtitle: min–max range |
| Stat cards | All six cards recompute over the selected range |
| Empty state | "No logs in this range" + a "View all time" link that switches to `All` |
| Admin view | Same range selector applies when an admin views another user's data |

### Range definitions (relative to `today`, local timezone)

- `7D` — last 7 days inclusive (date >= today − 6)
- `1M` — last 30 days inclusive (date >= today − 29)
- `6M` — last 180 days inclusive (date >= today − 179)
- `YTD` — Jan 1 of current year through today (date >= `${currentYear}-01-01`)
- `1Y` — last 365 days inclusive (date >= today − 364)
- `All` — no filter

### Bucket label conventions

- Daily — `M/D` (e.g. `4/12`), as today
- Weekly — `W# 'YY` (e.g. `W17 '26`), as today (`isoWeekLabel` is reused unchanged)
- Monthly — `MMM 'YY` (e.g. `Mar '26`), new helper

### Weight Δ semantics

Over a window of logs sorted ascending by date:
- `weightDelta = lastNonNullWeight − firstNonNullWeight`
- Display with sign: `−3.2 lbs` (loss), `+1.5 lbs` (gain), `±0.0 lbs` if zero, `—` if <2 non-null weight entries
- Subtitle: `${min.toFixed(1)}–${max.toFixed(1)} ${unit} range`

## Architecture

### Approach 2 (approved): extract aggregation to a pure-function util + small components

```
src/
├── app/
│   ├── (app)/dashboard/page.tsx         ← MODIFIED: ~120 lines, orchestrator only
│   └── lib/utils/
│       ├── aggregation.ts               ← NEW: pure functions for range/bucket/stats
│       └── aggregation.test.ts          ← NEW: Vitest, covers all six ranges + edges
└── components/dashboard/
    ├── range-selector.tsx               ← NEW: six-pill bar + useLocalStorage
    ├── stats-view.tsx                   ← NEW: composes range selector + cards + chart
    ├── stat-card.tsx                    ← NEW: lifted from page.tsx
    ├── chart-controls.tsx               ← NEW: metric chips + kg/lbs toggle (drops Daily/Weekly)
    └── charts.tsx                       ← NEW: lifted from page.tsx
```

### Untouched

- `useLogCache()` provider — already syncs all-time logs; no change needed
- `/api/admin/logs` — still returns all-time logs
- Recharts integration — same `LineChart` shape, just plots whatever buckets aggregation returns
- `macrosToCalories` util — reused
- `metric` chips and kg/lbs slider — reused

## Aggregation module API (`src/app/lib/utils/aggregation.ts`)

```ts
export const RANGE_IDS = ["7D", "1M", "6M", "YTD", "1Y", "ALL"] as const;
export type Range = (typeof RANGE_IDS)[number];

export const RANGE_LABELS: Record<Range, string> = {
  "7D": "7 days",
  "1M": "1 month",
  "6M": "6 months",
  "YTD": "YTD",
  "1Y": "1 year",
  "ALL": "all-time",
};

export type Granularity = "daily" | "weekly" | "monthly";

export const RANGE_TO_GRANULARITY: Record<Range, Granularity> = {
  "7D": "daily",
  "1M": "daily",
  "6M": "weekly",
  "YTD": "weekly",
  "1Y": "weekly",
  "ALL": "monthly",
};

export type LogShape = {
  date: string; // YYYY-MM-DD
  weight: number | null;
  carbs_g: number | null;
  protein_g: number | null;
  fat_g: number | null;
};

export type BucketRow = {
  label: string;
  date: string; // earliest date in the bucket (used for chart x-axis sort)
  weight: number | null;
  carbs: number | null;
  protein: number | null;
  fat: number | null;
  calories: number | null;
};

export type WindowStats = {
  count: number;
  avgWeight: number | null;
  weightDelta: number | null;   // signed: end − start
  weightMin: number | null;
  weightMax: number | null;
  avgProtein: number | null;
  avgCarbs: number | null;
  avgFat: number | null;
  avgCalories: number | null;
};

/** YYYY-MM-DD start date for a range, or null for ALL. */
export function rangeStartDate(range: Range, today: Date): string | null;

/** Logs with date >= start (inclusive). ALL returns unchanged. */
export function filterByRange<T extends { date: string }>(
  logs: T[],
  range: Range,
  today?: Date,
): T[];

/** Group logs into daily/weekly/monthly buckets; each bucket value = average of members. */
export function bucketByGranularity(
  logs: LogShape[],
  granularity: Granularity,
): BucketRow[];

/** Aggregate stats over a window of logs. Ignores nulls for averages. */
export function computeWindowStats(logs: LogShape[]): WindowStats;

/** Monthly label helper, e.g. "Mar '26". */
export function isoMonthLabel(dateStr: string): string;
```

**Notes for the implementer:**
- Reuse the existing `isoWeekLabel` function (today defined in `dashboard/page.tsx`) — move it into `aggregation.ts` and import it back into the page if needed elsewhere.
- `computeWindowStats` derives `calories` per-day via existing `macrosToCalories` before averaging; do not store the calorie computation in `aggregation.ts` — import from `@/app/lib/utils/calories`.
- `bucketByGranularity` expects already-filtered logs sorted ascending by date.

## Component sketches

### `range-selector.tsx`

```tsx
type Props = { value: Range; onChange: (r: Range) => void };

export function RangeSelector({ value, onChange }: Props) {
  // Pill bar: 6 buttons, full width on mobile, flex-row, rounded-full pill background like today's Daily/Weekly toggle.
  // Active pill: bg-primary, primary-foreground text. Inactive: text-muted-foreground.
  // 44px minimum touch target per CLAUDE.md.
}

// Local hook (no shared util — keep it co-located until a second consumer exists)
export function usePersistedRange(defaultRange: Range = "1M"): [Range, (r: Range) => void] {
  // Reads localStorage on mount (SSR-safe with useEffect),
  // writes on change. Key = "weight-to-macro-track:dashboard-range".
}
```

### `stats-view.tsx`

Owns the range state, calls aggregation, renders `<RangeSelector>` + 6 `<StatCard>` + chart card.

```tsx
type Props = { logs: LogEntry[]; fetching: boolean; title?: string };

export function StatsView({ logs, fetching, title }: Props) {
  const [range, setRange] = usePersistedRange("1M");
  const filtered = useMemo(() => filterByRange(logs, range), [logs, range]);
  const stats = useMemo(() => computeWindowStats(filtered), [filtered]);
  const granularity = RANGE_TO_GRANULARITY[range];
  const bucketed = useMemo(() => bucketByGranularity(filtered, granularity), [filtered, granularity]);
  // ...renders title + subtitle (`${stats.count} entries · last ${RANGE_LABELS[range]}`),
  // range selector, 6 stat cards, chart card.
}
```

### Empty state

When `filtered.length === 0`:

```tsx
<div className="flex flex-col items-center justify-center h-64 gap-2 text-muted-foreground text-sm">
  <p>No logs in this range.</p>
  {range !== "ALL" && (
    <button
      onClick={() => setRange("ALL")}
      className="text-primary underline-offset-4 hover:underline"
    >
      View all time →
    </button>
  )}
</div>
```

Empty state replaces the chart card's body. Stat cards still render as `—`.

## Implementation phases (commit per phase)

Each phase must pass `pnpm lint && pnpm build && pnpm test:run` before the next begins. Commit message format: `dashboard: <phase verb> — <one-line summary>`.

### Phase A — Aggregation util + tests (no UI change)

Create `src/app/lib/utils/aggregation.ts` and `aggregation.test.ts`. Implement and test:
- `rangeStartDate` for each preset (use a fixed `today` in tests)
- `filterByRange` — inclusion at boundaries, `ALL` pass-through, empty input
- `bucketByGranularity` — daily pass-through; weekly groups by ISO week; monthly groups by `YYYY-MM`; nulls skipped in averages; empty bucket returns `null` for that metric
- `computeWindowStats` — averages skip nulls; `weightDelta` is signed start→end; `weightDelta = null` when <2 non-null weights; `weightMin`/`weightMax` over non-null only

Verify nothing else moves. Commit.

### Phase B — RangeSelector component + persistence hook

Create `src/components/dashboard/range-selector.tsx`. Co-locate `usePersistedRange` inside the same file (no separate hooks file). SSR-safe: read localStorage in a `useEffect`, fall back to default on first render.

Not yet wired into the dashboard. Commit.

### Phase C — Lift-and-shift existing dashboard internals (no behavior change)

Move out of `src/app/(app)/dashboard/page.tsx`:
- `StatCard` → `src/components/dashboard/stat-card.tsx`
- `ChartControls` (renamed file `chart-controls.tsx`) — keep Daily/Weekly toggle here for now; this phase is pure refactor
- `Charts` → `src/components/dashboard/charts.tsx`
- `StatsView` → `src/components/dashboard/stats-view.tsx`
- `isoWeekLabel`, `buildWeekRows`, `fmt`, `avgNum`, `fmtAvg`, `norm`, `toDisplay` → keep colocated with their consumer for now; we'll cull in Phase D

Page still renders identically. Commit.

### Phase D — Wire range selector + auto-bucket; replace Daily/Weekly

In `stats-view.tsx`:
1. Replace local `view` (Daily/Weekly) state with `range` from `usePersistedRange("1M")`.
2. Compute `filtered`, `stats`, `bucketed` via aggregation util.
3. Remove `Daily/Weekly` segmented control from `chart-controls.tsx`.
4. Pass `bucketed` (BucketRow[]) into `<Charts>`; remove `dayData`/`weekData` prop split.
5. Replace the inline 6 `<StatCard>` calls with values from `stats` (note: `weightDelta` is now signed; `Weight Δ` card formats with sign; subtitle becomes `${min}–${max} ${unit} range`).
6. Update subtitle: `${stats.count} entries · last ${RANGE_LABELS[range]}`.
7. Render `<RangeSelector>` above the stat cards.

Empty-state branch handles `stats.count === 0`. Commit.

### Phase E — Polish & verify

- Confirm `/dashboard` admin view (selecting another user) still works and the range applies.
- Confirm kg/lbs slider still flips weight numbers in cards + chart.
- Confirm tap targets on pills are ≥44px high on mobile.
- Run `pnpm lint && pnpm build && pnpm test:run`.
- Open browser at `pnpm dev` and confirm:
  - Default load shows `1M` selected
  - Tapping each pill updates cards + chart
  - After reload, last-selected pill is restored
  - Empty user (no logs in last 7 days) sees the empty state with "View all time" link

Commit any polish fixes.

## Pre-PR checklist

- [ ] All five commits land on `dashboard-time-ranges` branch
- [ ] `pnpm lint` clean
- [ ] `pnpm build` clean
- [ ] `pnpm test:run` clean (new `aggregation.test.ts` passes; no existing tests broken)
- [ ] No regressions in admin view
- [ ] Branch pushed to `origin`
- [ ] Draft PR opened against `main` with title `Dashboard: stocks-style time-range selector` and a description summarising the user-facing contract + listing each commit

## Out of scope (explicitly NOT in this PR)

- Drill-down on stat cards (tap card → chart filters to that metric)
- Per-card sparklines
- Pan/zoom gestures on the chart
- Custom date-range picker (only the six presets)
- URL query parameter for range (localStorage only)
- Server-side range filtering (all filtering is client-side over the cache)
- Changes to `useLogCache` provider, log API, or data model
