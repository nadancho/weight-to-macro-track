## Plan Assessment
The plan is solid and feasible. The component split fits the project conventions, the utility belongs in `src/app/lib/utils`, and the admin view should reuse the same `StatsView` cleanly.

## Suggested Changes

**Phase A: Local Date Handling** — Avoid `new Date("YYYY-MM-DD")` and `toISOString()` for log dates. Those parse/format through UTC and can mislabel dates in US timezones. Add small helpers that split/format `YYYY-MM-DD` using local date parts. Use them for `rangeStartDate`, `isoWeekLabel`, and `isoMonthLabel`.

**Phase A: Clarify Upper Bound** — The range definitions say “through today,” but the proposed `filterByRange` only checks `date >= start`. Decide whether future-dated logs should be excluded with `date <= today`. If yes, update the API comment and tests.

**Phase A: Don’t Trust Input Order** — `bucketByGranularity` says it expects sorted logs, but `computeWindowStats` needs sorted logs for weight delta and admin API ordering may not be guaranteed. Sort internally by `date` in both functions to avoid subtle regressions.

**Phase A: Preserve Calorie Null Semantics** — Existing dashboard treats calories as `null` when all macro fields are null. Keep that behavior in both buckets and stats, otherwise empty macro logs become `0 kcal` and pull averages down incorrectly.

**Phase A: Validate Weekly Behavior** — The existing `isoWeekLabel` should be tested around year boundaries. If the exact old behavior is required, test that. If true ISO weeks are required, fix intentionally and note it as a small behavior correction.

**Phase B: Harden Persistence Hook** — Validate stored values against `RANGE_IDS`. Also avoid a write effect that can briefly overwrite a saved range with the default `1M` during hydration. Prefer reading once in an effect, then writing only from the setter.

**Phase B/E: Touch Targets** — Apply the 44px rule to the range pills, but also consider the existing metric chips, kg/lbs switch, and “View all time” button while you’re already touching dashboard controls.

**Phase C: Component Boundaries** — Add `"use client"` to files using hooks or Recharts, especially `stats-view.tsx`, `range-selector.tsx`, `chart-controls.tsx`, and `charts.tsx`. The page is already client-side, but explicit boundaries make future reuse safer.

**Phase D: Fix Empty Numeric Displays** — Remove the current `?? 0` fallback for average weight. Empty or all-null stats should display `—`, not `0.0`.

**Phase D: Weight Delta Formatting** — Convert delta from stored lbs to kg/lbs at render time, then format signs explicitly: `+1.5`, `-3.2`, `±0.0`, or `—`. Watch for JavaScript `-0`.

**Phase D: Subtitle Copy** — `${stats.count} entries · last ${RANGE_LABELS[range]}` gives “last all-time” for `ALL`. Use a special case like `${count} entries · all time`.

**Phase D: Recharts Shape** — `BucketRow` is compatible with the existing chart logic, but update `Charts` to accept a single `rows: BucketRow[]` prop and remove all `dayData/weekData/view` naming so the old manual daily/weekly model is fully gone.

## Questions

1. Should non-`ALL` ranges exclude future-dated logs?
2. For weekly labels, do you want exact preservation of today’s helper behavior, or should this change correct ISO/week-boundary timezone issues?
3. When there is only one non-null weight entry, should the Weight Δ card show `—` with a `min–max` subtitle, or hide the subtitle too?