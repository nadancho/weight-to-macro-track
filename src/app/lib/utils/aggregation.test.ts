import { describe, expect, it } from "vitest";

import {
  bucketByGranularity,
  computeWindowStats,
  filterByRange,
  isoMonthLabel,
  isoWeekLabel,
  type LogShape,
  rangeStartDate,
  weeklyDateLabel,
} from "@/app/lib/utils/aggregation";

const TODAY = new Date(2026, 4, 24);

function log(
  date: string,
  overrides: Partial<Omit<LogShape, "date">> = {},
): LogShape {
  return {
    date,
    weight: null,
    carbs_g: null,
    protein_g: null,
    fat_g: null,
    ...overrides,
  };
}

describe("rangeStartDate", () => {
  it("returns inclusive start dates for each preset", () => {
    expect(rangeStartDate("7D", TODAY)).toBe("2026-05-18");
    expect(rangeStartDate("1M", TODAY)).toBe("2026-04-25");
    expect(rangeStartDate("6M", TODAY)).toBe("2025-11-26");
    expect(rangeStartDate("YTD", TODAY)).toBe("2026-01-01");
    expect(rangeStartDate("1Y", TODAY)).toBe("2025-05-25");
    expect(rangeStartDate("ALL", TODAY)).toBeNull();
  });
});

describe("filterByRange", () => {
  it("includes range boundaries and excludes future logs for non-ALL ranges", () => {
    const logs = [
      { date: "2026-05-17", label: "before" },
      { date: "2026-05-18", label: "start" },
      { date: "2026-05-24", label: "today" },
      { date: "2026-05-25", label: "future" },
    ];

    expect(filterByRange(logs, "7D", TODAY)).toEqual([
      { date: "2026-05-18", label: "start" },
      { date: "2026-05-24", label: "today" },
    ]);
  });

  it("returns ALL logs unchanged", () => {
    const logs = [
      { date: "2026-05-24", label: "today" },
      { date: "2026-05-25", label: "future" },
    ];

    expect(filterByRange(logs, "ALL", TODAY)).toBe(logs);
  });

  it("handles empty input", () => {
    expect(filterByRange([], "1M", TODAY)).toEqual([]);
  });
});

describe("bucketByGranularity", () => {
  it("returns daily rows with display labels and calorie values", () => {
    expect(
      bucketByGranularity(
        [
          log("2026-05-02", { weight: 201, carbs_g: null }),
          log("2026-05-01", { weight: 200, carbs_g: 20, protein_g: 10, fat_g: 5 }),
        ],
        "daily",
      ),
    ).toEqual([
      {
        label: "5/1",
        date: "2026-05-01",
        weight: 200,
        carbs: 20,
        protein: 10,
        fat: 5,
        calories: 165,
      },
      {
        label: "5/2",
        date: "2026-05-02",
        weight: 201,
        carbs: null,
        protein: null,
        fat: null,
        calories: null,
      },
    ]);
  });

  it("groups weekly rows by ISO week start and labels them as date ranges", () => {
    const rows = bucketByGranularity(
      [
        log("2026-04-28", { weight: null, carbs_g: 70, protein_g: 30, fat_g: null }),
        log("2026-04-27", { weight: 200, carbs_g: 50, protein_g: null, fat_g: null }),
        log("2026-05-03", { weight: null, carbs_g: null, protein_g: null, fat_g: null }),
        log("2026-05-04", { weight: 202, carbs_g: 80, protein_g: 40, fat_g: 10 }),
      ],
      "weekly",
    );

    expect(rows).toEqual([
      {
        label: "Apr 27 – May 3",
        date: "2026-04-27",
        weekStart: "2026-04-27",
        weight: 200,
        carbs: 60,
        protein: 30,
        fat: null,
        calories: 300,
      },
      {
        label: "May 4 – 10",
        date: "2026-05-04",
        weekStart: "2026-05-04",
        weight: 202,
        carbs: 80,
        protein: 40,
        fat: 10,
        calories: 570,
      },
    ]);
  });

  it("uses weekly bucket labels that are date ranges, not W-number strings", () => {
    const rows = bucketByGranularity([log("2026-04-20")], "weekly");

    expect(rows[0].label).toBe("Apr 20 – 26");
    expect(rows[0].label).not.toMatch(/^W\d+/);
    expect(weeklyDateLabel("2026-04-22", TODAY)).toBe("Apr 20 – 26");
  });

  it("groups monthly rows by YYYY-MM and averages non-null values", () => {
    expect(
      bucketByGranularity(
        [
          log("2026-05-02", { weight: 205, protein_g: 90 }),
          log("2026-04-30", { weight: 200, protein_g: 100 }),
          log("2026-05-01", { weight: 203, protein_g: null }),
        ],
        "monthly",
      ),
    ).toEqual([
      {
        label: "Apr '26",
        date: "2026-04-30",
        weight: 200,
        carbs: null,
        protein: 100,
        fat: null,
        calories: 400,
      },
      {
        label: "May '26",
        date: "2026-05-01",
        weight: 204,
        carbs: null,
        protein: 90,
        fat: null,
        calories: 360,
      },
    ]);
  });

  it("labels months and preserves year-boundary week behavior", () => {
    expect(isoMonthLabel("2026-03-12")).toBe("Mar '26");
    expect(isoWeekLabel("2026-01-01")).toBe("W53 '25");
  });
});

describe("computeWindowStats", () => {
  it("averages non-null values and computes signed start-to-end weight delta", () => {
    expect(
      computeWindowStats([
        log("2026-05-03", { weight: 103, carbs_g: 40, protein_g: null, fat_g: 10 }),
        log("2026-05-01", { weight: 100, carbs_g: null, protein_g: 100, fat_g: null }),
        log("2026-05-02", { weight: null, carbs_g: 60, protein_g: 120, fat_g: null }),
      ]),
    ).toEqual({
      count: 3,
      avgWeight: 101.5,
      weightDelta: 3,
      weightMin: 100,
      weightMax: 103,
      avgProtein: 110,
      avgCarbs: 50,
      avgFat: 10,
      avgCalories: (250 + 400 + 720) / 3,
    });
  });

  it("returns null delta with fewer than two non-null weights", () => {
    expect(
      computeWindowStats([
        log("2026-05-01", { weight: null, protein_g: 100 }),
        log("2026-05-02", { weight: 101, protein_g: null }),
      ]),
    ).toMatchObject({
      count: 2,
      weightDelta: null,
      weightMin: 101,
      weightMax: 101,
    });
  });
});
