"use client";

import { useMemo, useState } from "react";

import { macrosToCalories } from "@/app/lib/utils/calories";
import {
  huberLinearRegression,
  type RobustLinearFit,
} from "@/app/lib/utils/regression";
import {
  formatWeekRange,
  isoWeekStart,
} from "@/app/lib/utils/week-format";
import type { LogEntry } from "@/components/dashboard/stats-view";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type {
  NameType,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

type WeightUnit = "kg" | "lbs";
const LBS_TO_KG = 0.453592;

// DB stores weight in lbs; convert to kg when requested
const toDisplay = (lbs: number, unit: WeightUnit): number =>
  unit === "kg" ? Math.round(lbs * LBS_TO_KG * 10) / 10 : lbs;

const toDisplayDelta = (lbs: number, unit: WeightUnit): number =>
  unit === "kg" ? lbs * LBS_TO_KG : lbs;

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
  weekStart: string;
  calories: number[];
  weights: number[];
};

type EstimateResult = {
  points: MaintenancePoint[];
  fit: RobustLinearFit | null;
  tdee: number | null;
  isValid: boolean;
  invalidSubtitle: string;
};

type ConfidenceBandDatum = {
  x: number;
  y: number;
  band: [number, number];
};

type MaintenanceViewProps = {
  logs: LogEntry[];
  fetching: boolean;
};

function hasMacro(log: LogEntry): boolean {
  return log.carbs_g != null || log.protein_g != null || log.fat_g != null;
}

function mean(values: number[]): number | undefined {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : undefined;
}

function shiftLocalDate(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, month - 1, day + days);
  const shiftedYear = date.getFullYear();
  const shiftedMonth = String(date.getMonth() + 1).padStart(2, "0");
  const shiftedDay = String(date.getDate()).padStart(2, "0");
  return `${shiftedYear}-${shiftedMonth}-${shiftedDay}`;
}

function buildTimeDecayWeights(count: number): number[] {
  const halfLifeWeeks = 8;
  const mostRecentIndex = count - 1;

  return Array.from({ length: count }, (_, index) =>
    Math.exp(-((mostRecentIndex - index) / halfLifeWeeks) * Math.log(2)),
  );
}

function buildMaintenancePoints(logs: LogEntry[]): MaintenancePoint[] {
  const buckets = new Map<string, WeekBucket>();

  for (const log of [...logs].sort((a, b) => a.date.localeCompare(b.date))) {
    const weekStart = isoWeekStart(log.date);
    const label = formatWeekRange(weekStart);
    const weekKey = weekStart;
    const bucket =
      buckets.get(weekKey) ??
      {
        label,
        weekKey,
        weekStart,
        calories: [],
        weights: [],
      };

    if (hasMacro(log)) {
      bucket.calories.push(
        macrosToCalories(log.carbs_g, log.protein_g, log.fat_g),
      );
    }

    if (log.weight != null) {
      bucket.weights.push(log.weight);
    }

    buckets.set(weekKey, bucket);
  }

  const sortedBuckets = Array.from(buckets.values()).sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart),
  );
  const averageWeightsByWeek = new Map(
    sortedBuckets.flatMap((bucket) => {
      const avgWeight = mean(bucket.weights);
      return avgWeight == null ? [] : [[bucket.weekKey, avgWeight] as const];
    }),
  );

  return sortedBuckets.flatMap((bucket) => {
    const avgCalories = mean(bucket.calories);
    const avgWeight = averageWeightsByWeek.get(bucket.weekKey);
    const previousAvgWeight = averageWeightsByWeek.get(
      shiftLocalDate(bucket.weekStart, -7),
    );
    const weightChange =
      avgWeight != null && previousAvgWeight != null
        ? avgWeight - previousAvgWeight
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
  const regressionPoints = points.map((point) => ({ x: point.x, y: point.y }));
  const fit = huberLinearRegression(regressionPoints, {
    pointWeights: buildTimeDecayWeights(points.length),
  });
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

  const datum = payload
    .map((item) => item.payload)
    .find(isMaintenanceChartDatum);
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
      <span
        className={`text-sm font-medium transition-colors ${
          weightUnit === "kg" ? "text-foreground" : "text-muted-foreground"
        }`}
      >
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
      <span
        className={`text-sm font-medium transition-colors ${
          weightUnit === "lbs" ? "text-foreground" : "text-muted-foreground"
        }`}
      >
        lbs
      </span>
    </div>
  );
}

function buildConfidenceBand(
  points: MaintenancePoint[],
  fit: RobustLinearFit,
  xDomain: [number, number],
  weightUnit: WeightUnit,
): ConfidenceBandDatum[] {
  const sumWeights = fit.weights.reduce((total, weight) => total + weight, 0);
  if (sumWeights <= 0) return [];

  const weightedMeanX =
    points.reduce(
      (total, point, index) => total + fit.weights[index] * point.x,
      0,
    ) / sumWeights;
  const weightedSxx = points.reduce((total, point, index) => {
    const xDelta = point.x - weightedMeanX;
    return total + fit.weights[index] * xDelta * xDelta;
  }, 0);

  if (weightedSxx <= 0) return [];

  const sampleCount = 25;
  const xSpan = xDomain[1] - xDomain[0];

  return Array.from({ length: sampleCount }, (_, index) => {
    const x = xDomain[0] + (xSpan * index) / (sampleCount - 1);
    const predictedLbs = fit.slope * x + fit.intercept;
    const halfWidthLbs =
      1.96 *
      fit.residualSd *
      Math.sqrt(
        1 / sumWeights + ((x - weightedMeanX) * (x - weightedMeanX)) / weightedSxx,
      );
    const lower = toDisplayDelta(predictedLbs - halfWidthLbs, weightUnit);
    const upper = toDisplayDelta(predictedLbs + halfWidthLbs, weightUnit);

    return {
      x,
      y: toDisplayDelta(predictedLbs, weightUnit),
      band: [lower, upper],
    };
  });
}

function MaintenanceChart({
  points,
  fit,
  tdee,
  weightUnit,
}: {
  points: MaintenancePoint[];
  fit: RobustLinearFit;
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
  const xDomain = paddedDomain([...chartPoints.map((point) => point.x), tdee]);
  const confidenceBand = buildConfidenceBand(points, fit, xDomain, weightUnit);
  const yDomain = paddedDomain(
    [
      ...chartPoints.map((point) => point.y),
      ...confidenceBand.map((point) => point.y),
      ...confidenceBand.flatMap((point) => point.band),
    ],
    true,
  );

  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart
        data={chartPoints}
        margin={{ top: 24, right: 24, left: 4, bottom: 42 }}
      >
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
        <Area
          data={confidenceBand}
          dataKey="band"
          type="linear"
          fill="hsl(var(--primary))"
          fillOpacity={0.12}
          stroke="none"
          isAnimationActive={false}
          tooltipType="none"
          legendType="none"
        />
        <Line
          data={confidenceBand}
          dataKey="y"
          type="linear"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          dot={false}
          activeDot={false}
          isAnimationActive={false}
          tooltipType="none"
          legendType="none"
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
      </ComposedChart>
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
  const ciHalfWidth =
    estimate.fit != null && Number.isFinite(estimate.fit.seXIntercept)
      ? roundToNearestTen(1.96 * estimate.fit.seXIntercept)
      : null;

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
            {estimate.isValid &&
            estimate.tdee != null &&
            estimate.fit != null &&
            ciHalfWidth != null ? (
              <>
                <p className="text-4xl font-bold">
                  ~{estimate.tdee.toLocaleString()} ±{" "}
                  {ciHalfWidth.toLocaleString()}{" "}
                  <span className="text-base font-normal text-muted-foreground">
                    kcal (95% CI)
                  </span>
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Based on {estimate.points.length} weeks · R² ={" "}
                  {estimate.fit.r2.toFixed(2)} · Weekly noise: ±
                  {estimate.fit.residualSd.toFixed(1)} lbs
                </p>
                {ciHalfWidth > 600 ? (
                  <p className="text-sm text-amber-500 mt-1">
                    Estimate is uncertain — keep logging for a sharper read.
                  </p>
                ) : null}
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

export function MaintenanceView({ logs, fetching }: MaintenanceViewProps) {
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("lbs");
  const estimate = useMemo(() => buildEstimate(logs), [logs]);

  return (
    <div className="space-y-6">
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
