"use client";

import { cn } from "@/lib/utils";

export const DASHBOARD_TABS = [
  "overview",
  "maintenance",
  "diet-quality",
] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

export const TAB_LABELS: Record<DashboardTab, string> = {
  overview: "Overview",
  maintenance: "Maintenance",
  "diet-quality": "Diet quality",
};

export function isDashboardTab(value: string | null): value is DashboardTab {
  return DASHBOARD_TABS.includes(value as DashboardTab);
}

export function getDashboardTabId(tab: DashboardTab): string {
  return `dashboard-tab-${tab}`;
}

export function getDashboardTabPanelId(tab: DashboardTab): string {
  return `dashboard-tab-panel-${tab}`;
}

type Props = {
  value: DashboardTab;
  onChange: (t: DashboardTab) => void;
};

export function DashboardTabs({ value, onChange }: Props) {
  return (
    <div
      aria-label="Dashboard sections"
      className="flex w-full gap-1 rounded-full bg-muted p-1 sm:inline-flex sm:w-auto"
      role="tablist"
    >
      {DASHBOARD_TABS.map((tab) => {
        const active = value === tab;
        return (
          <button
            key={tab}
            id={getDashboardTabId(tab)}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={getDashboardTabPanelId(tab)}
            className={cn(
              "min-h-11 flex-1 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:flex-none",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onChange(tab)}
          >
            {TAB_LABELS[tab]}
          </button>
        );
      })}
    </div>
  );
}
