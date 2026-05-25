import type { LogShape } from "@/app/lib/utils/aggregation";
import { macrosToCalories } from "@/app/lib/utils/calories";
import {
  huberLinearRegression,
  type RobustLinearFit,
} from "@/app/lib/utils/regression";
import {
  formatWeekRange,
  isoWeekStart,
} from "@/app/lib/utils/week-format";

export type MaintenancePoint = {
  x: number;
  y: number;
  label: string;
  weekKey: string;
};

type WeekBucket = {
  label: string;
  weekKey: string;
  weekStart: string;
  calories: number[];
  weights: number[];
};

export type TrustFailure = "slope_significance" | "ci_ratio" | "range";

export type TrustResult = {
  passes: boolean;
  failures: TrustFailure[];
  tStatistic: number | null;
  ciHalfWidth: number | null;
  ciRatio: number | null;
};

export type EstimateResult = {
  points: MaintenancePoint[];
  fit: RobustLinearFit | null;
  huberWeights: number[];
  tdee: number | null;
  isValid: boolean;
  invalidSubtitle: string;
  trust: TrustResult;
};

export const TRUST_GATE_SUBTITLE =
  "Trend not detected yet — log varied calorie weeks for a sharper read.";

const NOT_ENOUGH_DATA_SUBTITLE =
  "Need at least 3 weeks of paired calorie + weight data";
const NOISY_DATA_SUBTITLE =
  "Data is too noisy to estimate; keep logging for a clearer trend";

const UNKNOWN_TRUST: TrustResult = {
  passes: false,
  failures: [],
  tStatistic: null,
  ciHalfWidth: null,
  ciRatio: null,
};

function hasMacro(log: LogShape): boolean {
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

export function buildMaintenancePoints(logs: LogShape[]): MaintenancePoint[] {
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

export function roundToNearestTen(value: number): number {
  return Math.round(value / 10) * 10;
}

function trustUnavailable(): TrustResult {
  return { ...UNKNOWN_TRUST, failures: [] };
}

export function computeTrust(
  fit: RobustLinearFit | null,
  points: MaintenancePoint[],
): TrustResult {
  if (fit === null || points.length < 3 || fit.slope <= 0) {
    return trustUnavailable();
  }

  const xIntercept = -fit.intercept / fit.slope;
  if (!Number.isFinite(xIntercept) || xIntercept <= 0) {
    return trustUnavailable();
  }

  const tStatistic = Number.isFinite(fit.seSlope)
    ? fit.seSlope > 0
      ? Math.abs(fit.slope) / fit.seSlope
      : Math.abs(fit.slope) > 0
        ? Number.POSITIVE_INFINITY
        : 0
    : null;
  const ciHalfWidth = Number.isFinite(fit.seXIntercept)
    ? 1.96 * fit.seXIntercept
    : null;
  const ciRatio =
    ciHalfWidth != null && Math.abs(xIntercept) > 0
      ? ciHalfWidth / Math.abs(xIntercept)
      : null;
  const xValues = points.map((point) => point.x);
  const xMin = Math.min(...xValues);
  const xMax = Math.max(...xValues);
  const xRange = xMax - xMin;
  const rangeMin = xMin - 0.5 * xRange;
  const rangeMax = xMax + 0.5 * xRange;

  const failures: TrustFailure[] = [];

  if (tStatistic == null || !(tStatistic > 2)) {
    failures.push("slope_significance");
  }

  if (ciHalfWidth == null || !(ciHalfWidth < 0.5 * Math.abs(xIntercept))) {
    failures.push("ci_ratio");
  }

  if (!(xIntercept >= rangeMin && xIntercept <= rangeMax)) {
    failures.push("range");
  }

  return {
    passes: failures.length === 0,
    failures,
    tStatistic,
    ciHalfWidth,
    ciRatio,
  };
}

export function buildEstimateFromPoints(
  points: MaintenancePoint[],
): EstimateResult {
  const regressionPoints = points.map((point) => ({ x: point.x, y: point.y }));
  const pointWeights = buildTimeDecayWeights(points.length);
  const fit = huberLinearRegression(regressionPoints, {
    pointWeights,
  });
  const huberWeights =
    fit?.weights.map((weight, index) => {
      const pointWeight = pointWeights[index] ?? 1;
      return pointWeight > 0 ? weight / pointWeight : weight;
    }) ?? [];
  const hasEnoughData = points.length >= 3;
  const hasPositiveSlope = fit !== null && fit.slope > 0;
  const rawTdee = fit && fit.slope !== 0 ? -fit.intercept / fit.slope : null;
  const hasPlausibleTdee =
    rawTdee !== null && Number.isFinite(rawTdee) && rawTdee > 0;
  const trust = computeTrust(fit, points);
  const isValid =
    hasEnoughData && hasPositiveSlope && hasPlausibleTdee && trust.passes;
  const tdee = isValid && rawTdee !== null ? roundToNearestTen(rawTdee) : null;
  const invalidSubtitle =
    hasEnoughData && fit !== null && hasPositiveSlope && hasPlausibleTdee
      ? TRUST_GATE_SUBTITLE
      : hasEnoughData && fit !== null
        ? NOISY_DATA_SUBTITLE
        : NOT_ENOUGH_DATA_SUBTITLE;

  return { points, fit, huberWeights, tdee, isValid, invalidSubtitle, trust };
}

export function buildMaintenanceEstimate(logs: LogShape[]): EstimateResult {
  return buildEstimateFromPoints(buildMaintenancePoints(logs));
}
