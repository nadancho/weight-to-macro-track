"use client";

export type Metric = "weight" | "carbs" | "protein" | "fat" | "calories";
export type WeightUnit = "kg" | "lbs";

export const METRICS: {
  id: Metric;
  label: string;
  color: string;
  unit: string;
  axis: "left" | "right";
}[] = [
  { id: "weight", label: "Weight", color: "hsl(var(--primary))", unit: "kg", axis: "left" },
  { id: "carbs", label: "Carbs", color: "#60a5fa", unit: "g", axis: "right" },
  { id: "protein", label: "Protein", color: "#34d399", unit: "g", axis: "right" },
  { id: "fat", label: "Fat", color: "#fbbf24", unit: "g", axis: "right" },
  { id: "calories", label: "Calories", color: "#f472b6", unit: "kcal", axis: "right" },
];

type ChartControlsProps = {
  active: Set<Metric>;
  toggle: (metric: Metric) => void;
  weightUnit: WeightUnit;
  setWeightUnit: (unit: WeightUnit) => void;
};

export function ChartControls({
  active,
  toggle,
  weightUnit,
  setWeightUnit,
}: ChartControlsProps) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-3">
      {/* Metric toggles */}
      <div className="flex flex-wrap gap-2">
        {METRICS.map((metric) => {
          const on = active.has(metric.id);
          return (
            <button
              key={metric.id}
              onClick={() => toggle(metric.id)}
              style={
                on
                  ? {
                      borderColor: metric.color,
                      color: metric.color,
                      backgroundColor: `${metric.color}18`,
                    }
                  : {}
              }
              className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium transition-colors ${
                on
                  ? "border-current"
                  : "border-border text-muted-foreground hover:text-foreground hover:border-foreground"
              }`}
              type="button"
            >
              <span
                className="inline-block w-2 h-2 rounded-full"
                style={{
                  backgroundColor: on ? metric.color : "currentColor",
                  opacity: on ? 1 : 0.4,
                }}
              />
              {metric.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        {/* kg / lbs slider */}
        <div className="flex items-center gap-2">
          <span
            className={`text-sm font-medium transition-colors ${
              weightUnit === "kg" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            kg
          </span>
          <button
            role="switch"
            aria-checked={weightUnit === "lbs"}
            onClick={() => setWeightUnit(weightUnit === "kg" ? "lbs" : "kg")}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            type="button"
          >
            <span
              className={`pointer-events-none inline-flex h-5 w-9 rounded-full border-2 border-transparent transition-colors ${
                weightUnit === "lbs" ? "bg-primary" : "bg-muted-foreground/30"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-lg transition-transform ${
                  weightUnit === "lbs" ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </span>
          </button>
          <span
            className={`text-sm font-medium transition-colors ${
              weightUnit === "lbs" ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            lbs
          </span>
        </div>

      </div>
    </div>
  );
}
