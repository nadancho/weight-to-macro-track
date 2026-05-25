"use client";

import { useMemo, useState } from "react";

import {
  buildMaintenanceEstimate,
  roundToNearestTen,
  type EstimateResult,
  type MaintenancePoint,
} from "@/app/lib/utils/maintenance-stats";
import type { RobustLinearFit } from "@/app/lib/utils/regression";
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
import type { ScatterShapeProps } from "recharts/types/util/ScatterUtils";

type WeightUnit = "kg" | "lbs";
const LBS_TO_KG = 0.453592;

// DB stores weight in lbs; convert to kg when requested
const toDisplay = (lbs: number, unit: WeightUnit): number =>
  unit === "kg" ? Math.round(lbs * LBS_TO_KG * 10) / 10 : lbs;

const toDisplayDelta = (lbs: number, unit: WeightUnit): number =>
  unit === "kg" ? lbs * LBS_TO_KG : lbs;

type MaintenanceChartDatum = MaintenancePoint & {
  yLbs: number;
  huberWeight: number;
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

const OUTLIER_WEIGHT_THRESHOLD = 0.7;
const POINT_FILL = "hsl(var(--primary))";
const OUTLIER_STROKE = "hsl(var(--amber-500, 38 92% 50%))";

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

function canRenderEstimateChart(
  estimate: EstimateResult,
): estimate is EstimateResult & { fit: RobustLinearFit } {
  const rawTdee =
    estimate.fit != null && estimate.fit.slope !== 0
      ? -estimate.fit.intercept / estimate.fit.slope
      : null;

  return (
    estimate.points.length >= 3 &&
    estimate.fit != null &&
    estimate.fit.slope > 0 &&
    rawTdee != null &&
    Number.isFinite(rawTdee) &&
    rawTdee > 0
  );
}

function NormalPointShape({ cx, cy }: ScatterShapeProps) {
  if (typeof cx !== "number" || typeof cy !== "number") return null;

  return <circle cx={cx} cy={cy} r={4} fill={POINT_FILL} />;
}

function OutlierPointShape({ cx, cy }: ScatterShapeProps) {
  if (typeof cx !== "number" || typeof cy !== "number") return null;

  return (
    <circle
      cx={cx}
      cy={cy}
      r={6}
      fill={POINT_FILL}
      stroke={OUTLIER_STROKE}
      strokeWidth={2}
    />
  );
}

function isMaintenanceChartDatum(value: unknown): value is MaintenanceChartDatum {
  if (typeof value !== "object" || value == null) return false;
  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.yLbs === "number" &&
    typeof candidate.huberWeight === "number" &&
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
      {datum.huberWeight < OUTLIER_WEIGHT_THRESHOLD ? (
        <p className="text-amber-500">
          Outlier week — downweighted in fit (Huber weight:{" "}
          {datum.huberWeight.toFixed(2)})
        </p>
      ) : null}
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
  huberWeights,
  tdee,
  trustPasses,
  weightUnit,
}: {
  points: MaintenancePoint[];
  fit: RobustLinearFit;
  huberWeights: number[];
  tdee: number | null;
  trustPasses: boolean;
  weightUnit: WeightUnit;
}) {
  const chartPoints: MaintenanceChartDatum[] = points.map((point, index) => ({
    ...point,
    y: toDisplay(point.y, weightUnit),
    yLbs: point.y,
    huberWeight: huberWeights[index] ?? 1,
  }));
  const normalPoints = chartPoints.filter(
    (point) => point.huberWeight >= OUTLIER_WEIGHT_THRESHOLD,
  );
  const outlierPoints = chartPoints.filter(
    (point) => point.huberWeight < OUTLIER_WEIGHT_THRESHOLD,
  );
  // Include trusted TDEE in x-domain so the marker stays visible when the
  // intercept falls slightly outside the observed calorie range.
  const xDomain = paddedDomain([
    ...chartPoints.map((point) => point.x),
    ...(trustPasses && tdee != null ? [tdee] : []),
  ]);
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
          strokeOpacity={trustPasses ? 1 : 0.4}
          dot={false}
          activeDot={false}
          isAnimationActive={false}
          tooltipType="none"
          legendType="none"
        />
        {trustPasses && tdee != null ? (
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
        ) : null}
        <Scatter
          data={normalPoints}
          dataKey="y"
          fill={POINT_FILL}
          shape={NormalPointShape}
          isAnimationActive={false}
        />
        <Scatter
          data={outlierPoints}
          dataKey="y"
          fill={POINT_FILL}
          shape={OutlierPointShape}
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
    estimate.trust.ciHalfWidth != null
      ? roundToNearestTen(estimate.trust.ciHalfWidth)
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
        ) : canRenderEstimateChart(estimate) ? (
          <MaintenanceChart
            points={estimate.points}
            fit={estimate.fit}
            huberWeights={estimate.huberWeights}
            tdee={estimate.tdee}
            trustPasses={estimate.trust.passes}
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
  const estimate = useMemo(() => buildMaintenanceEstimate(logs), [logs]);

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
