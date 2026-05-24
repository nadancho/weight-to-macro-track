import { describe, expect, it } from "vitest";
import { bucketMacrosByWeek } from "./macro-quality";

describe("bucketMacrosByWeek", () => {
  it("returns an empty array for empty input", () => {
    expect(bucketMacrosByWeek([])).toEqual([]);
  });

  it("summarizes a single week when all macros are logged across multiple days", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-04-29", protein_g: 100, carbs_g: 200, fat_g: 50 },
      { date: "2026-04-28", protein_g: 120, carbs_g: 220, fat_g: 60 },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].weekLabel).toBe("W17 '26");
    expect(result[0].weekStart).toBe("2026-04-28");
    expect(result[0].proteinG).toBe(110);
    expect(result[0].proteinKcal).toBe(440);
    expect(result[0].carbsKcal).toBe(840);
    expect(result[0].fatKcal).toBe(495);
    expect(result[0].totalKcal).toBe(1775);
  });

  it("averages each macro only over non-null days within a week", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-04-28", protein_g: 90, carbs_g: null, fat_g: null },
      { date: "2026-04-29", protein_g: null, carbs_g: 150, fat_g: 40 },
      { date: "2026-04-30", protein_g: 110, carbs_g: null, fat_g: null },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].proteinG).toBe(100);
    expect(result[0].proteinKcal).toBe(400);
    expect(result[0].carbsKcal).toBe(600);
    expect(result[0].fatKcal).toBe(360);
    expect(result[0].totalKcal).toBe(1360);
  });

  it("includes a sparse week with zeros for macros that were never logged", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-04-28", protein_g: 125, carbs_g: null, fat_g: null },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].proteinG).toBe(125);
    expect(result[0].proteinKcal).toBe(500);
    expect(result[0].carbsKcal).toBe(0);
    expect(result[0].fatKcal).toBe(0);
    expect(result[0].totalKcal).toBe(500);
  });

  it("sorts multiple weeks ascending by weekStart", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-05-06", protein_g: 110, carbs_g: 200, fat_g: 55 },
      { date: "2026-04-29", protein_g: 100, carbs_g: 180, fat_g: 45 },
      { date: "2026-05-05", protein_g: 120, carbs_g: 220, fat_g: 65 },
      { date: "2026-04-28", protein_g: 90, carbs_g: 160, fat_g: 35 },
    ]);

    expect(result).toHaveLength(2);
    expect(result.map((week) => week.weekStart)).toEqual([
      "2026-04-28",
      "2026-05-05",
    ]);
  });

  it("buckets a fixed set of boundary dates with the copied dashboard week logic", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-04-26", protein_g: 100, carbs_g: 100, fat_g: 10 },
      { date: "2026-04-27", protein_g: 120, carbs_g: 120, fat_g: 20 },
      { date: "2026-05-03", protein_g: 140, carbs_g: 140, fat_g: 30 },
      { date: "2026-05-04", protein_g: 160, carbs_g: 160, fat_g: 40 },
    ]);

    expect(result).toHaveLength(2);
    expect(result.map((week) => week.weekLabel)).toEqual(["W17 '26", "W18 '26"]);
    expect(result.map((week) => week.weekStart)).toEqual([
      "2026-04-26",
      "2026-05-03",
    ]);
    expect(result.map((week) => week.proteinG)).toEqual([110, 150]);
  });

  it("includes weeks that have logs but no non-null macro entries", () => {
    const result = bucketMacrosByWeek([
      { date: "2026-04-28", protein_g: null, carbs_g: null, fat_g: null },
    ]);

    expect(result).toEqual([
      {
        weekLabel: "W17 '26",
        weekStart: "2026-04-28",
        proteinKcal: 0,
        carbsKcal: 0,
        fatKcal: 0,
        totalKcal: 0,
        proteinG: 0,
      },
    ]);
  });
});
