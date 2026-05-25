import { describe, expect, it } from "vitest";
import {
  buildEstimateFromPoints,
  computeTrust,
  type MaintenancePoint,
} from "./maintenance-stats";
import type { RobustLinearFit } from "./regression";

function point(index: number, x: number, y: number): MaintenancePoint {
  return {
    x,
    y,
    label: `Week ${index}`,
    weekKey: `2026-01-${String(index).padStart(2, "0")}`,
  };
}

function fit(overrides: Partial<RobustLinearFit>): RobustLinearFit {
  return {
    slope: 0.002,
    intercept: -4,
    r2: 0.9,
    weights: [1, 1, 1],
    iterations: 1,
    seSlope: 0.0001,
    seIntercept: 0.1,
    seXIntercept: 100,
    residualSd: 0.1,
    ...overrides,
  };
}

describe("maintenance trust gates", () => {
  it("passes all gates for clear low-noise linear data", () => {
    const estimate = buildEstimateFromPoints([
      point(1, 1600, -0.8),
      point(2, 1800, -0.4),
      point(3, 2000, 0),
      point(4, 2200, 0.4),
      point(5, 2400, 0.8),
    ]);

    expect(estimate.isValid).toBe(true);
    expect(estimate.tdee).toBe(2000);
    expect(estimate.trust.passes).toBe(true);
    expect(estimate.trust.failures).toEqual([]);
    expect(estimate.trust.ciRatio).toBeCloseTo(0, 6);
    expect(
      estimate.huberWeights.every((weight) => Math.abs(weight - 1) < 1e-6),
    ).toBe(true);
  });

  it("fails slope significance for a nearly flat fit", () => {
    const trust = computeTrust(
      fit({
        slope: 0.001,
        intercept: -2,
        seSlope: 0.0006,
      }),
      [point(1, 1600, -0.1), point(2, 2000, 0), point(3, 2400, 0.1)],
    );

    expect(trust.passes).toBe(false);
    expect(trust.failures).toEqual(["slope_significance"]);
    expect(trust.tStatistic).toBeCloseTo(1.67, 2);
  });

  it("fails the CI ratio gate when the x-intercept confidence interval is too wide", () => {
    const trust = computeTrust(
      fit({
        seXIntercept: 600,
      }),
      [point(1, 1600, -0.8), point(2, 2000, 0), point(3, 2400, 0.8)],
    );

    expect(trust.passes).toBe(false);
    expect(trust.failures).toEqual(["ci_ratio"]);
    expect(trust.ciHalfWidth).toBeCloseTo(1176, 6);
    expect(trust.ciRatio).toBeCloseTo(0.588, 3);
  });

  it("fails the range gate when the x-intercept is far outside observed calories", () => {
    const trust = computeTrust(
      fit({
        intercept: -6,
      }),
      [point(1, 1600, -2.8), point(2, 1800, -2.4), point(3, 2000, -2)],
    );

    expect(trust.passes).toBe(false);
    expect(trust.failures).toEqual(["range"]);
  });

  it("returns not-enough-data state for empty input without trust failures", () => {
    const estimate = buildEstimateFromPoints([]);

    expect(estimate.isValid).toBe(false);
    expect(estimate.fit).toBeNull();
    expect(estimate.trust.passes).toBe(false);
    expect(estimate.trust.failures).toEqual([]);
    expect(estimate.trust.tStatistic).toBeNull();
    expect(estimate.invalidSubtitle).toBe(
      "Need at least 3 weeks of paired calorie + weight data",
    );
  });
});
