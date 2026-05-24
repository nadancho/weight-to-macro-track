import { describe, expect, it } from "vitest";
import { huberLinearRegression, linearRegression } from "./regression";

describe("linearRegression", () => {
  it("returns an exact fit for two points", () => {
    const fit = linearRegression([
      { x: 0, y: 0 },
      { x: 10, y: 20 },
    ]);

    expect(fit).not.toBeNull();
    expect(fit?.slope).toBeCloseTo(2, 6);
    expect(fit?.intercept).toBeCloseTo(0, 6);
    expect(fit?.r2).toBeCloseTo(1, 6);
  });

  it("returns a perfect fit for many points on a line", () => {
    const fit = linearRegression([
      { x: -2, y: -1 },
      { x: -1, y: 2 },
      { x: 0, y: 5 },
      { x: 1, y: 8 },
      { x: 2, y: 11 },
    ]);

    expect(fit).not.toBeNull();
    expect(fit?.slope).toBeCloseTo(3, 6);
    expect(fit?.intercept).toBeCloseTo(5, 6);
    expect(fit?.r2).toBeCloseTo(1, 6);
  });

  it("returns a non-perfect fit for noisy data with the correct slope sign", () => {
    const fit = linearRegression([
      { x: 1, y: 120 },
      { x: 2, y: 121 },
      { x: 3, y: 125 },
      { x: 4, y: 124 },
      { x: 5, y: 130 },
    ]);

    expect(fit).not.toBeNull();
    expect(fit?.slope).toBeGreaterThan(0);
    expect(fit?.r2).toBeGreaterThan(0);
    expect(fit?.r2).toBeLessThan(1);
  });

  it("returns null when x is constant", () => {
    const fit = linearRegression([
      { x: 5, y: 1 },
      { x: 5, y: 2 },
      { x: 5, y: 3 },
    ]);

    expect(fit).toBeNull();
  });

  it("returns null for empty input", () => {
    expect(linearRegression([])).toBeNull();
  });

  it("returns null for a single point", () => {
    expect(linearRegression([{ x: 1, y: 2 }])).toBeNull();
  });

  it("returns a negative-slope fit", () => {
    const fit = linearRegression([
      { x: 0, y: 10 },
      { x: 5, y: 5 },
      { x: 10, y: 0 },
    ]);

    expect(fit).not.toBeNull();
    expect(fit?.slope).toBeLessThan(0);
    expect(fit?.intercept).toBeCloseTo(10, 6);
    expect(fit?.r2).toBeCloseTo(1, 6);
  });
});

describe("huberLinearRegression", () => {
  it("matches OLS for clean linear data with equal weights", () => {
    const points = [
      { x: -2, y: -1 },
      { x: -1, y: 2 },
      { x: 0, y: 5 },
      { x: 1, y: 8 },
      { x: 2, y: 11 },
    ];
    const ols = linearRegression(points);
    const robust = huberLinearRegression(points, {
      pointWeights: points.map(() => 1),
    });

    expect(robust).not.toBeNull();
    expect(robust?.slope).toBeCloseTo(ols?.slope ?? 0, 6);
    expect(robust?.intercept).toBeCloseTo(ols?.intercept ?? 0, 6);
    expect(robust?.r2).toBeCloseTo(ols?.r2 ?? 0, 6);
    expect(robust?.weights.every((weight) => weight === 1)).toBe(true);
  });

  it("downweights one severe outlier and keeps the slope close to the clean fit", () => {
    const cleanPoints = [
      { x: 0, y: 1 },
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 3, y: 7 },
      { x: 4, y: 9 },
      { x: 5, y: 11 },
    ];
    const points = [...cleanPoints, { x: 6, y: -80 }];
    const cleanFit = linearRegression(cleanPoints);
    const ols = linearRegression(points);
    const robust = huberLinearRegression(points);

    expect(cleanFit).not.toBeNull();
    expect(ols).not.toBeNull();
    expect(robust).not.toBeNull();
    expect(robust?.slope).toBeCloseTo(cleanFit?.slope ?? 0, 0);
    expect(Math.abs((ols?.slope ?? 0) - (cleanFit?.slope ?? 0))).toBeGreaterThan(
      2 * Math.abs((robust?.slope ?? 0) - (cleanFit?.slope ?? 0)),
    );
    expect(robust?.weights[robust.weights.length - 1]).toBeLessThan(0.5);
  });

  it("uses per-point time-decay weights to pull the fit toward heavier points", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 0, y: 10 },
      { x: 1, y: 11 },
      { x: 2, y: 12 },
    ];
    const equalWeightFit = huberLinearRegression(points);
    const recentHeavyFit = huberLinearRegression(points, {
      pointWeights: [1, 1, 1, 10, 10, 10],
    });

    expect(equalWeightFit).not.toBeNull();
    expect(recentHeavyFit).not.toBeNull();
    expect(recentHeavyFit?.intercept).toBeGreaterThan(
      equalWeightFit?.intercept ?? 0,
    );
    expect(recentHeavyFit?.intercept).toBeGreaterThan(8);
  });

  it("returns null for degenerate inputs", () => {
    expect(
      huberLinearRegression([
        { x: 0, y: 1 },
        { x: 1, y: 2 },
      ]),
    ).toBeNull();
    expect(
      huberLinearRegression([
        { x: 5, y: 1 },
        { x: 5, y: 2 },
        { x: 5, y: 3 },
      ]),
    ).toBeNull();
  });

  it("returns finite non-negative uncertainty fields when the fit succeeds", () => {
    const fit = huberLinearRegression([
      { x: 0, y: 1 },
      { x: 1, y: 2.2 },
      { x: 2, y: 2.8 },
      { x: 3, y: 4.1 },
      { x: 4, y: 5 },
    ]);

    expect(fit).not.toBeNull();
    expect(fit?.seSlope).toBeGreaterThanOrEqual(0);
    expect(fit?.seIntercept).toBeGreaterThanOrEqual(0);
    expect(fit?.seXIntercept).toBeGreaterThanOrEqual(0);
    expect(fit?.residualSd).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(fit?.seSlope)).toBe(true);
    expect(Number.isFinite(fit?.seIntercept)).toBe(true);
    expect(Number.isFinite(fit?.seXIntercept)).toBe(true);
    expect(Number.isFinite(fit?.residualSd)).toBe(true);
  });
});
