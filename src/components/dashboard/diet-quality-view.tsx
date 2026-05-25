"use client";

import { useMemo } from "react";

import {
  bucketMacrosByWeek,
  type WeekMacroSummary,
} from "@/app/lib/utils/macro-quality";
import type { LogEntry } from "@/components/dashboard/stats-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SERIES = [
  { key: "proteinKcal", label: "Protein", color: "#34d399" },
  { key: "carbsKcal", label: "Carbs", color: "#60a5fa" },
  { key: "fatKcal", label: "Fat", color: "#fbbf24" },
] as const;

const CHART_DESCRIPTION_ID = "diet-quality-chart-description";

type TooltipPayload = ReadonlyArray<{
  payload?: WeekMacroSummary;
}>;

type DietQualityViewProps = {
  logs: LogEntry[];
  fetching: boolean;
};

function formatKcal(value: number): string {
  return `${Math.round(value).toLocaleString()} kcal`;
}

function formatGrams(value: number): string {
  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)} g`;
}

function DietQualityLegend() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-2 pt-3 text-xs text-muted-foreground">
      {SERIES.map((series) => (
        <li key={series.key} className="flex items-center gap-2">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: series.color }}
            aria-hidden
          />
          <span>{series.label}</span>
        </li>
      ))}
    </ul>
  );
}

function DietQualityTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayload;
}) {
  const week = payload?.find((item) => item.payload != null)?.payload;

  if (!active || week == null) return null;

  return (
    <div className="min-w-48 rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground shadow-md">
      <p className="mb-2 font-medium">{week.weekLabel}</p>
      <div className="space-y-1 text-muted-foreground">
        <p>
          Protein: {formatKcal(week.proteinKcal)} &middot;{" "}
          {formatGrams(week.proteinG)}
        </p>
        <p>
          Carbs: {formatKcal(week.carbsKcal)} &middot;{" "}
          {formatGrams(week.carbsG)}
        </p>
        <p>
          Fat: {formatKcal(week.fatKcal)} &middot; {formatGrams(week.fatG)}
        </p>
        <p className="border-t border-border pt-2 text-foreground">
          Total: {formatKcal(week.totalKcal)}
        </p>
      </div>
    </div>
  );
}

export function DietQualityView({ logs, fetching }: DietQualityViewProps) {
  const chartData = useMemo(
    () => bucketMacrosByWeek(logs).filter((week) => week.totalKcal > 0),
    [logs],
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Weekly macro balance</CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-5 sm:px-6">
        {fetching ? (
          <Skeleton className="h-[360px] w-full" />
        ) : chartData.length < 2 ? (
          <div className="flex min-h-[260px] items-center justify-center rounded-md border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            Log macros for at least 2 weeks to see your diet quality.
          </div>
        ) : (
          <div
            className="h-[380px] w-full min-w-0"
            role="img"
            aria-label="Weekly diet quality chart"
            aria-describedby={CHART_DESCRIPTION_ID}
          >
            <p id={CHART_DESCRIPTION_ID} className="sr-only">
              Stacked bars compare average daily calories from protein, carbs,
              and fat by week. Hover details include average daily grams for
              each macro.
            </p>
            <table className="sr-only">
              <caption>Weekly diet quality data</caption>
              <thead>
                <tr>
                  <th scope="col">Week</th>
                  <th scope="col">Protein calories</th>
                  <th scope="col">Carbs calories</th>
                  <th scope="col">Fat calories</th>
                  <th scope="col">Total calories</th>
                  <th scope="col">Protein grams</th>
                  <th scope="col">Carbs grams</th>
                  <th scope="col">Fat grams</th>
                </tr>
              </thead>
              <tbody>
                {chartData.map((week) => (
                  <tr key={week.weekStart}>
                    <td>{week.weekLabel}</td>
                    <td>{formatKcal(week.proteinKcal)}</td>
                    <td>{formatKcal(week.carbsKcal)}</td>
                    <td>{formatKcal(week.fatKcal)}</td>
                    <td>{formatKcal(week.totalKcal)}</td>
                    <td>{formatGrams(week.proteinG)}</td>
                    <td>{formatGrams(week.carbsG)}</td>
                    <td>{formatGrams(week.fatG)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer
                data={chartData}
                margin={{ top: 12, right: 4, bottom: 30, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="weekLabel"
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={18}
                  angle={-30}
                  dx={10}
                  height={58}
                  textAnchor="end"
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  tickMargin={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={(value: number) =>
                    Math.round(value).toLocaleString()
                  }
                  width={52}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted))", opacity: 0.35 }}
                  content={<DietQualityTooltip />}
                />
                <Legend content={<DietQualityLegend />} />
                <Bar
                  dataKey="proteinKcal"
                  name="Protein"
                  stackId="macroKcal"
                  fill="#34d399"
                  radius={[0, 0, 4, 4]}
                  maxBarSize={48}
                />
                <Bar
                  dataKey="carbsKcal"
                  name="Carbs"
                  stackId="macroKcal"
                  fill="#60a5fa"
                  maxBarSize={48}
                />
                <Bar
                  dataKey="fatKcal"
                  name="Fat"
                  stackId="macroKcal"
                  fill="#fbbf24"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
