"use client";

import { bucketMacrosByWeek, type WeekMacroSummary } from "@/app/lib/utils/macro-quality";
import { AuthLoadingSkeleton, useAuth } from "@/components/auth-provider";
import { useLogCache } from "@/components/log-cache-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SERIES = [
  { key: "proteinKcal", label: "Protein kcal", color: "#34d399" },
  { key: "carbsKcal", label: "Carbs kcal", color: "#60a5fa" },
  { key: "fatKcal", label: "Fat kcal", color: "#fbbf24" },
  { key: "proteinG", label: "Protein g", color: "#f472b6" },
] as const;

const CHART_DESCRIPTION_ID = "diet-quality-chart-description";

type TooltipPayload = ReadonlyArray<{
  payload?: WeekMacroSummary;
}>;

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
        <p>Protein: {formatKcal(week.proteinKcal)}</p>
        <p>Carbs: {formatKcal(week.carbsKcal)}</p>
        <p>Fat: {formatKcal(week.fatKcal)}</p>
        <p className="pt-1 text-foreground">Total: {formatKcal(week.totalKcal)}</p>
        <p className="text-foreground">Protein: {formatGrams(week.proteinG)}</p>
      </div>
    </div>
  );
}

export default function DietQualityPage() {
  const router = useRouter();
  const { authResolved, isAuthenticated } = useAuth();
  const { initialized, logs } = useLogCache();

  useEffect(() => {
    if (authResolved && !isAuthenticated) {
      router.replace("/auth");
    }
  }, [authResolved, isAuthenticated, router]);

  const chartData = useMemo(
    () => bucketMacrosByWeek(logs).filter((week) => week.totalKcal > 0),
    [logs]
  );

  if (!authResolved || !isAuthenticated) return <AuthLoadingSkeleton />;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Diet quality</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Each bar shows the calories from your average daily protein, carbs, and
          fat for that ISO week. The protein line tracks average daily protein grams
          so weekly balance is easier to scan.
        </p>
      </header>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Weekly macro balance</CardTitle>
        </CardHeader>
        <CardContent className="px-2 pb-5 sm:px-6">
          {!initialized ? (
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
                and fat by week. A pink line overlays average daily protein grams.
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
                    </tr>
                  ))}
                </tbody>
              </table>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  accessibilityLayer
                  data={chartData}
                  margin={{ top: 12, right: 4, bottom: 8, left: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="weekLabel"
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={14}
                    tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                    tickMargin={8}
                  />
                  <YAxis
                    yAxisId="kcal"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={(value: number) => Math.round(value).toLocaleString()}
                    width={52}
                  />
                  <YAxis
                    yAxisId="protein"
                    orientation="right"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={(value: number) => `${Math.round(value)}g`}
                    width={44}
                  />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.35 }} content={<DietQualityTooltip />} />
                  <Legend content={<DietQualityLegend />} />
                  <Bar
                    yAxisId="kcal"
                    dataKey="proteinKcal"
                    name="Protein kcal"
                    stackId="macroKcal"
                    fill="#34d399"
                    radius={[0, 0, 4, 4]}
                    maxBarSize={48}
                  />
                  <Bar
                    yAxisId="kcal"
                    dataKey="carbsKcal"
                    name="Carbs kcal"
                    stackId="macroKcal"
                    fill="#60a5fa"
                    maxBarSize={48}
                  />
                  <Bar
                    yAxisId="kcal"
                    dataKey="fatKcal"
                    name="Fat kcal"
                    stackId="macroKcal"
                    fill="#fbbf24"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                  <Line
                    yAxisId="protein"
                    type="monotone"
                    dataKey="proteinG"
                    name="Protein g"
                    stroke="#f472b6"
                    strokeWidth={2.5}
                    dot={{ r: 3, strokeWidth: 2, fill: "hsl(var(--background))" }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
