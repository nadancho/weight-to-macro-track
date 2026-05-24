"use client";

import { useMemo, useState } from "react";
import { useAuth, AuthLoadingSkeleton } from "@/components/auth-provider";
import { useLogCache, type LogEntry } from "@/components/log-cache-provider";
import { useUserPrefs } from "@/components/user-prefs-provider";
import { macrosToCalories } from "@/app/lib/utils/calories";
import { linearRegression, type LinearFit } from "@/app/lib/utils/regression";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { LogIn } from "lucide-react";
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceDot,
  type ReferenceLineSegment,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

type WeightUnit = "kg" | "lbs";
const LBS_TO_KG = 0.453592;

// DB stores weight in lbs; convert to kg when requested
const toDisplay = (lbs: number, unit: WeightUnit): number =>
  unit === "kg" ? Math.round(lbs * LBS_TO_KG * 10) / 10 : lbs;

type MaintenancePoint = {
  x: number;
  y: number;
  label: string;
  weekKey: string;
};

type MaintenanceChartDatum = MaintenancePoint & {
  yLbs: number;
};

type WeekBucket = {
  label: string;
  weekKey: string;
  calories: number[];
  weights: { date: string; weight: number }[];
};

type EstimateResult = {
  points: MaintenancePoint[];
  fit: LinearFit | null;
  tdee: number | null;
  isValid: boolean;
  invalidSubtitle: string;
};

/** ISO week label: "W8 '26" */
function isoWeekLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const jan4 = new Date(d.getFullYear(), 0, 4);
  const weekNum =
    Math.ceil(
      ((d.getTime() - jan4.getTime()) / 86400000 + jan4.getDay() + 1) / 7
    );
  return `W${weekNum} '${String(d.getFullYear()).slice(2)}`;
}

function hasMacro(log: LogEntry): boolean {
  return log.carbs_g != null || log.protein_g != null || log.fat_g != null;
}

function mean(values: number[]): number | undefined {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : undefined;
}

function buildMaintenancePoints(logs: LogEntry[]): MaintenancePoint[] {
  const buckets = new Map<string, WeekBucket>();

  for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    const label = isoWeekLabel(log.date);
    const weekKey = label;
    const bucket =
      buckets.get(weekKey) ??
      {
        label,
        weekKey,
        calories: [],
        weights: [],
      };

    if (hasMacro(log)) {
      bucket.calories.push(
        macrosToCalories(log.carbs_g, log.protein_g, log.fat_g)
      );
    }

    if (log.weight != null) {
      bucket.weights.push({ date: log.date, weight: log.weight });
    }

    buckets.set(weekKey, bucket);
  }

  return Array.from(buckets.values()).flatMap((bucket) => {
    const avgCalories = mean(bucket.calories);
    const weightChange =
      bucket.weights.length >= 2
        ? bucket.weights[bucket.weights.length - 1].weight -
          bucket.weights[0].weight
        : undefined;

    if (avgCalories == null || weightChange == null) return [];

    return [
      {
        x: avgCalories,
        y: weightChange,
        label: bucket.label,
        weekKey: bucket.weekKey,
      },
    ];
  });
}

function roundToNearestTen(value: number): number {
  return Math.round(value / 10) * 10;
}

function buildEstimate(logs: LogEntry[]): EstimateResult {
  const points = buildMaintenancePoints(logs);
  const fit = linearRegression(points.map((point) => ({ x: point.x, y: point.y })));
  const hasEnoughData = points.length >= 3;
  const hasPositiveSlope = fit !== null && fit.slope > 0;
  // -intercept/slope can land at a negative or absurd value when every logged
  // week is on the same side of maintenance. Treat those as "too noisy" too.
  const rawTdee = fit && fit.slope !== 0 ? -fit.intercept / fit.slope : null;
  const hasPlausibleTdee =
    rawTdee !== null && Number.isFinite(rawTdee) && rawTdee > 0;
  const isValid = hasEnoughData && hasPositiveSlope && hasPlausibleTdee;
  const tdee = isValid && rawTdee !== null ? roundToNearestTen(rawTdee) : null;
  const invalidSubtitle =
    hasEnoughData && fit !== null && !(hasPositiveSlope && hasPlausibleTdee)
      ? "Data is too noisy to estimate; keep logging for a clearer trend"
      : "Need at least 3 weeks of paired calorie + weight data";

  return { points, fit, tdee, isValid, invalidSubtitle };
}

function paddedDomain(values: number[], includeZero = false): [number, number] {
  const finiteValues = values.filter(Number.isFinite);

  if (finiteValues.length === 0) return includeZero ? [-1, 1] : [0, 1];

  const valuesForDomain = includeZero ? [...finiteValues, 0] : finiteValues;
  const min = Math.min(...valuesForDomain);
  const max = Math.max(...valuesForDomain);

  if (min === max) {
    const pad = Math.max(Math.abs(min) * 0.1, includeZero ? 1 : 50);
    return [min - pad, max + pad];
  }

  const pad = Math.max((max - min) * 0.08, includeZero ? 0.2 : 50);
  return [min - pad, max + pad];
}

function formatSigned(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function isMaintenanceChartDatum(value: unknown): value is MaintenanceChartDatum {
  if (typeof value !== "object" || value == null) return false;
  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.yLbs === "number" &&
    typeof candidate.label === "string" &&
    typeof candidate.weekKey === "string"
  );
}

function MaintenanceTooltip({
  active,
  payload,
  unit,
}: TooltipContentProps<ValueType, NameType> & { unit: WeightUnit }) {
  if (!active || !payload || payload.length === 0) return null;

  const datum: unknown = payload[0]?.payload;
  if (!isMaintenanceChartDatum(datum)) return null;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-md space-y-1">
      <p className="font-medium text-foreground">{datum.label}</p>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Daily calories</span>
        <span className="font-medium text-foreground">
          {Math.round(datum.x).toLocaleString()} kcal
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Weight change</span>
        <span className="font-medium text-foreground">
          {formatSigned(datum.y)} {unit}
        </span>
      </div>
    </div>
  );
}

function WeightUnitToggle({
  weightUnit,
  setWeightUnit,
}: {
  weightUnit: WeightUnit;
  setWeightUnit: (u: WeightUnit) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={`text-sm font-medium transition-colors ${weightUnit === "kg" ? "text-foreground" : "text-muted-foreground"}`}>
        kg
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={weightUnit === "lbs"}
        aria-label="Toggle weight unit between kilograms and pounds"
        onClick={() => setWeightUnit(weightUnit === "kg" ? "lbs" : "kg")}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          weightUnit === "lbs" ? "bg-primary" : "bg-muted-foreground/30"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg transition-transform ${
            weightUnit === "lbs" ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </button>
      <span className={`text-sm font-medium transition-colors ${weightUnit === "lbs" ? "text-foreground" : "text-muted-foreground"}`}>
        lbs
      </span>
    </div>
  );
}

function MaintenanceChart({
  points,
  fit,
  tdee,
  weightUnit,
}: {
  points: MaintenancePoint[];
  fit: LinearFit;
  tdee: number;
  weightUnit: WeightUnit;
}) {
  const chartPoints: MaintenanceChartDatum[] = points.map((point) => ({
    ...point,
    y: toDisplay(point.y, weightUnit),
    yLbs: point.y,
  }));
  // Include TDEE in x-domain so the marker is always visible even when the
  // intercept falls slightly outside the observed calorie range.
  const xDomain = paddedDomain([
    ...chartPoints.map((point) => point.x),
    tdee,
  ]);
  const trendlineSegment: ReferenceLineSegment = [
    {
      x: xDomain[0],
      y: toDisplay(fit.slope * xDomain[0] + fit.intercept, weightUnit),
    },
    {
      x: xDomain[1],
      y: toDisplay(fit.slope * xDomain[1] + fit.intercept, weightUnit),
    },
  ];
  const yDomain = paddedDomain(
    [
      ...chartPoints.map((point) => point.y),
      ...trendlineSegment.map((point) => Number(point.y)),
    ],
    true
  );

  return (
    <ResponsiveContainer width="100%" height={320}>
      <ScatterChart margin={{ top: 24, right: 24, left: 4, bottom: 42 }}>
        <CartesianGrid strokeDasharray="4 4" className="stroke-border" />
        <XAxis
          dataKey="x"
          type="number"
          domain={xDomain}
          tick={{ fontSize: 11 }}
          tickFormatter={(value: number) => Math.round(value).toLocaleString()}
          label={{
            value: "Daily calories (kcal)",
            position: "insideBottom",
            offset: -28,
          }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          dataKey="y"
          type="number"
          domain={yDomain}
          tick={{ fontSize: 11 }}
          tickFormatter={(value: number) => formatSigned(value)}
          label={{
            value: `Weekly weight change (${weightUnit})`,
            angle: -90,
            position: "insideLeft",
            style: { textAnchor: "middle" },
          }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          content={(props) => (
            <MaintenanceTooltip {...props} unit={weightUnit} />
          )}
          cursor={{ strokeDasharray: "4 4" }}
        />
        <ReferenceLine
          y={0}
          stroke="hsl(var(--muted-foreground))"
          strokeOpacity={0.5}
          strokeDasharray="4 4"
        />
        <ReferenceLine
          segment={trendlineSegment}
          stroke="hsl(var(--primary))"
          strokeWidth={2}
        />
        <ReferenceDot
          x={tdee}
          y={0}
          r={6}
          fill="hsl(var(--primary))"
          stroke="hsl(var(--background))"
          strokeWidth={2}
          label={{
            value: `${tdee.toLocaleString()} kcal`,
            position: "top",
            fill: "hsl(var(--foreground))",
            fontSize: 12,
          }}
        />
        <Scatter
          data={chartPoints}
          dataKey="y"
          fill="hsl(var(--primary))"
          isAnimationActive={false}
        />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

function TdeeCard({
  fetching,
  estimate,
}: {
  fetching: boolean;
  estimate: EstimateResult;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        {fetching ? (
          <div className="space-y-3">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-10 w-56" />
            <Skeleton className="h-4 w-44" />
          </div>
        ) : (
          <>
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
              Estimated maintenance
            </p>
            {estimate.isValid && estimate.tdee != null ? (
              <>
                <p className="text-4xl font-bold">
                  ~{estimate.tdee.toLocaleString()}{" "}
                  <span className="text-base font-normal text-muted-foreground">
                    kcal/day
                  </span>
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Based on {estimate.points.length} weeks · R² ={" "}
                  {estimate.fit?.r2.toFixed(2)}
                </p>
              </>
            ) : (
              <>
                <p className="text-4xl font-bold">—</p>
                <p className="text-sm text-muted-foreground mt-2">
                  {estimate.invalidSubtitle}
                </p>
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ChartCard({
  fetching,
  estimate,
  weightUnit,
  setWeightUnit,
}: {
  fetching: boolean;
  estimate: EstimateResult;
  weightUnit: WeightUnit;
  setWeightUnit: (unit: WeightUnit) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-end">
          <WeightUnitToggle
            weightUnit={weightUnit}
            setWeightUnit={setWeightUnit}
          />
        </div>
      </CardHeader>
      <CardContent>
        {fetching ? (
          <Skeleton className="h-[320px] w-full" />
        ) : estimate.isValid && estimate.fit !== null && estimate.tdee !== null ? (
          <MaintenanceChart
            points={estimate.points}
            fit={estimate.fit}
            tdee={estimate.tdee}
            weightUnit={weightUnit}
          />
        ) : (
          <div className="flex items-center justify-center h-64 px-6 text-center text-muted-foreground text-sm">
            {estimate.points.length >= 3
              ? "Data is too noisy to estimate maintenance right now. Keep logging for a clearer trend."
              : "Need at least 3 weeks of paired calorie + weight data to estimate maintenance. Keep logging."}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function MaintenancePage() {
  const { isAuthenticated, authResolved } = useAuth();
  const { logs, initialized } = useLogCache();
  const { weekStartsOn } = useUserPrefs();
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("lbs");
  const fetching = !initialized;
  const estimate = useMemo(() => buildEstimate(logs), [logs]);

  void weekStartsOn;

  if (!authResolved) return <AuthLoadingSkeleton />;

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
        <p className="text-muted-foreground">
          Sign in to estimate your maintenance calories.
        </p>
        <Link
          href="/auth"
          className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          <LogIn className="h-4 w-4" />
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Maintenance calories
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Estimates the calorie level where your weight stays stable, using a
          linear fit through your weekly data.
        </p>
      </div>

      <TdeeCard fetching={fetching} estimate={estimate} />

      <ChartCard
        fetching={fetching}
        estimate={estimate}
        weightUnit={weightUnit}
        setWeightUnit={setWeightUnit}
      />
    </div>
  );
}
