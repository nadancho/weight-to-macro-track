"use client";

import { useMemo, useState } from "react";

import {
  bucketByGranularity,
  computeWindowStats,
  filterByRange,
  RANGE_LABELS,
  RANGE_TO_GRANULARITY,
  type LogShape,
} from "@/app/lib/utils/aggregation";
import { ChartControls, type Metric, type WeightUnit } from "@/components/dashboard/chart-controls";
import { Charts, toDisplay } from "@/components/dashboard/charts";
import { RangeSelector, usePersistedRange } from "@/components/dashboard/range-selector";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export type LogEntry = LogShape & {
  id: string;
};

type StatsViewProps = {
  logs: LogEntry[];
  fetching: boolean;
  title?: string;
};

function formatDecimal(value: number | null): string {
  return value != null ? value.toFixed(1) : "—";
}

function formatSignedDecimal(value: number | null): string {
  if (value == null) return "—";
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0 || Object.is(rounded, -0)) return "±0.0";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}`;
}

function valueUnit(value: number | null, unit: string): string | undefined {
  return value != null ? unit : undefined;
}

function formatWeightRange(
  delta: number | null,
  min: number | null,
  max: number | null,
  unit: WeightUnit,
): string | undefined {
  if (delta == null || min == null || max == null) return undefined;
  const displayMin = toDisplay(min, unit);
  const displayMax = toDisplay(max, unit);
  if (displayMin == null || displayMax == null) return undefined;
  return `${displayMin.toFixed(1)}–${displayMax.toFixed(1)} ${unit} range`;
}

export function StatsView({ logs, fetching, title }: StatsViewProps) {
  const [active, setActive] = useState<Set<Metric>>(
    new Set<Metric>(["weight", "calories"]),
  );
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("lbs");
  const [range, setRange] = usePersistedRange("1M");

  const toggle = (metric: Metric) =>
    setActive((prev) => {
      const next = new Set(prev);
      next.has(metric) ? next.delete(metric) : next.add(metric);
      return next;
    });

  const filtered = useMemo(() => filterByRange(logs, range), [logs, range]);
  const stats = useMemo(() => computeWindowStats(filtered), [filtered]);
  const granularity = RANGE_TO_GRANULARITY[range];
  const bucketed = useMemo(
    () => bucketByGranularity(filtered, granularity),
    [filtered, granularity],
  );

  const avgWeight = toDisplay(stats.avgWeight, weightUnit);
  const weightDelta = toDisplay(stats.weightDelta, weightUnit);
  const weightRange = formatWeightRange(
    stats.weightDelta,
    stats.weightMin,
    stats.weightMax,
    weightUnit,
  );
  const rangeDescription =
    range === "ALL" ? "all time" : `last ${RANGE_LABELS[range]}`;

  return (
    <div className="space-y-6">
      {title && (
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {stats.count} entries · {rangeDescription}
          </p>
        </div>
      )}

      <RangeSelector value={range} onChange={setRange} />

      {fetching ? (
        <div className="flex flex-wrap gap-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index} className="flex-1 min-w-[130px]">
              <CardContent className="pt-4 pb-4 space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-7 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <StatCard
            label="Avg Weight"
            value={formatDecimal(avgWeight)}
            unit={valueUnit(avgWeight, weightUnit)}
          />
          <StatCard
            label="Weight Δ"
            value={formatSignedDecimal(weightDelta)}
            unit={valueUnit(weightDelta, weightUnit)}
            sub={weightRange}
          />
          <StatCard
            label="Avg Protein"
            value={formatDecimal(stats.avgProtein)}
            unit={valueUnit(stats.avgProtein, "g")}
          />
          <StatCard
            label="Avg Carbs"
            value={formatDecimal(stats.avgCarbs)}
            unit={valueUnit(stats.avgCarbs, "g")}
          />
          <StatCard
            label="Avg Fat"
            value={formatDecimal(stats.avgFat)}
            unit={valueUnit(stats.avgFat, "g")}
          />
          <StatCard
            label="Avg Calories"
            value={formatDecimal(stats.avgCalories)}
            unit={valueUnit(stats.avgCalories, "kcal")}
          />
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <ChartControls
            active={active}
            toggle={toggle}
            weightUnit={weightUnit}
            setWeightUnit={setWeightUnit}
          />
        </CardHeader>
        <CardContent>
          {fetching ? (
            <Skeleton className="h-[300px] w-full" />
          ) : stats.count === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <p>No logs in this range.</p>
              {range !== "ALL" && (
                <button
                  className="min-h-11 px-3 text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setRange("ALL")}
                  type="button"
                >
                  View all time →
                </button>
              )}
            </div>
          ) : (
            <Charts active={active} rows={bucketed} weightUnit={weightUnit} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
