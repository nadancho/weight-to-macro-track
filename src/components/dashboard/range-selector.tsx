"use client";

import { useCallback, useEffect, useState } from "react";

import { RANGE_IDS, type Range } from "@/app/lib/utils/aggregation";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "weight-to-macro-track:dashboard-range";
const RANGE_SHORT_LABELS: Record<Range, string> = {
  "7D": "7D",
  "1M": "1M",
  "6M": "6M",
  YTD: "YTD",
  "1Y": "1Y",
  ALL: "All",
};

type RangeSelectorProps = {
  value: Range;
  onChange: (range: Range) => void;
};

function isRange(value: string | null): value is Range {
  return RANGE_IDS.some((range) => range === value);
}

export function usePersistedRange(
  defaultRange: Range = "1M",
): [Range, (range: Range) => void] {
  const [range, setRangeState] = useState<Range>(defaultRange);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isRange(stored)) {
        setRangeState(stored);
      }
    } catch {
      setRangeState(defaultRange);
    }
  }, [defaultRange]);

  const setRange = useCallback((nextRange: Range) => {
    setRangeState(nextRange);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, nextRange);
      } catch {
        // Keep the in-memory selection when browser storage is unavailable.
      }
    }
  }, []);

  return [range, setRange];
}

export function RangeSelector({ value, onChange }: RangeSelectorProps) {
  return (
    <div
      aria-label="Dashboard time range"
      className="flex w-full gap-1 rounded-full bg-muted p-1"
      role="group"
    >
      {RANGE_IDS.map((range) => {
        const active = value === range;
        return (
          <button
            key={range}
            aria-pressed={active}
            className={cn(
              "min-h-11 flex-1 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onChange(range)}
            type="button"
          >
            {RANGE_SHORT_LABELS[range]}
          </button>
        );
      })}
    </div>
  );
}
