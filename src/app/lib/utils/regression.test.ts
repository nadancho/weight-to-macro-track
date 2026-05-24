import { describe, expect, it } from "vitest";
import { linearRegression } from "./regression";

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
