"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { type BucketRow } from "@/app/lib/utils/aggregation";
import { METRICS, type Metric, type WeightUnit } from "@/components/dashboard/chart-controls";

const LBS_TO_KG = 0.453592;

// DB stores weight in lbs; convert to kg when requested
export const toDisplay = (
  lbs: number | null,
  unit: WeightUnit,
): number | null =>
  lbs == null ? null : unit === "kg" ? Math.round(lbs * LBS_TO_KG * 10) / 10 : lbs;

/** Normalise a value to 0–100 given the series min/max. Flat series → 50. */
function norm(val: number | null, min: number, max: number): number | null {
  if (val == null) return null;
  if (max === min) return 50;
  return ((val - min) / (max - min)) * 100;
}

type ChartsProps = {
  active: Set<Metric>;
  rows: BucketRow[];
  weightUnit: WeightUnit;
};

export function Charts({
  active,
  rows: rawRows,
  weightUnit,
}: ChartsProps) {
  if (rawRows.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        No data for this range.
      </div>
    );
  }

  if (active.size === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        Select a metric above to display.
      </div>
    );
  }

  // Compute per-metric min/max for normalisation
  const metricKeys: Metric[] = ["weight", "carbs", "protein", "fat", "calories"];
  const ranges = Object.fromEntries(
    metricKeys.map((key) => {
      const vals = rawRows
        .map((row) =>
          (key === "weight"
            ? toDisplay(row.weight, weightUnit)
            : row[key as keyof typeof row]) as number | null
        )
        .filter((value): value is number => value != null);
      return [
        key,
        {
          min: vals.length ? Math.min(...vals) : 0,
          max: vals.length ? Math.max(...vals) : 0,
          vals,
        },
      ];
    }),
  ) as Record<Metric, { min: number; max: number; vals: number[] }>;

  // Build rows with both original values (for tooltip) and normalised values (for chart)
  const rows = rawRows.map((row) => {
    const weight = toDisplay(row.weight, weightUnit);
    return {
      label: row.label,
      // originals
      _weight: weight,
      _carbs: row.carbs,
      _protein: row.protein,
      _fat: row.fat,
      _calories: row.calories,
      // normalised
      weight: norm(weight, ranges.weight.min, ranges.weight.max),
      carbs: norm(row.carbs, ranges.carbs.min, ranges.carbs.max),
      protein: norm(row.protein, ranges.protein.min, ranges.protein.max),
      fat: norm(row.fat, ranges.fat.min, ranges.fat.max),
      calories: norm(row.calories, ranges.calories.min, ranges.calories.max),
    };
  });

  const weightColor = "hsl(var(--primary))";
  const hasWeeklyLabels = rows.some((row) => row.label.includes(" – "));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart
        data={rows}
        margin={{ top: 5, right: 10, left: -20, bottom: hasWeeklyLabels ? 28 : 0 }}
      >
        <CartesianGrid strokeDasharray="4 4" className="stroke-border" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          angle={hasWeeklyLabels ? -30 : 0}
          dx={hasWeeklyLabels ? 10 : 0}
          height={hasWeeklyLabels ? 54 : undefined}
          interval="preserveStartEnd"
          minTickGap={hasWeeklyLabels ? 18 : 5}
          textAnchor={hasWeeklyLabels ? "end" : "middle"}
        />
        <YAxis domain={[0, 100]} hide />

        <Tooltip
          content={({ active: isActive, payload, label }) => {
            if (!isActive || !payload?.length) return null;
            return (
              <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-md space-y-1">
                <p className="font-medium text-foreground mb-1">{label}</p>
                {payload.map((item) => {
                  const key = item.dataKey as Metric;
                  const orig = item.payload[`_${key}`] as number | null;
                  const meta =
                    key === "weight"
                      ? {
                          label: "Weight",
                          color: weightColor,
                          fmt: (value: number) => `${value.toFixed(1)} ${weightUnit}`,
                        }
                      : METRICS.find((metric) => metric.id === key);
                  if (!meta || orig == null) return null;
                  const display =
                    key === "weight"
                      ? (orig as number).toFixed(1) + ` ${weightUnit}`
                      : key === "calories"
                        ? `${Math.round(orig)} kcal`
                        : `${orig.toFixed(1)} g`;
                  return (
                    <div key={key} className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5" style={{ color: item.color }}>
                        <span
                          className="inline-block w-2 h-2 rounded-full"
                          style={{ backgroundColor: item.color as string }}
                        />
                        {meta.label}
                      </span>
                      <span className="font-medium text-foreground">{display}</span>
                    </div>
                  );
                })}
              </div>
            );
          }}
        />
        <Legend
          formatter={(value) => {
            const metric = METRICS.find((item) => item.id === value);
            return metric ? metric.label : value;
          }}
          wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
        />

        {active.has("weight") && (
          <Line
            type="monotone"
            dataKey="weight"
            name="weight"
            stroke={weightColor}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls
          />
        )}

        {METRICS.filter((metric) => metric.axis === "right").map((metric) =>
          active.has(metric.id) ? (
            <Line
              key={metric.id}
              type="monotone"
              dataKey={metric.id}
              name={metric.id}
              stroke={metric.color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
            />
          ) : null,
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}
