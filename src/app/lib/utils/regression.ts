export type LinearFit = { slope: number; intercept: number; r2: number };

/**
 * Computes an ordinary least squares linear regression fit for the given points.
 *
 * Returns null when there are fewer than two points or when all x values are
 * identical, because the slope is undefined in those cases.
 */
export function linearRegression(
  points: { x: number; y: number }[]
): LinearFit | null {
  if (points.length < 2) {
    return null;
  }

  const count = points.length;
  const sumX = points.reduce((sum, point) => sum + point.x, 0);
  const sumY = points.reduce((sum, point) => sum + point.y, 0);
  const meanX = sumX / count;
  const meanY = sumY / count;

  const { sxx, sxy } = points.reduce(
    (accumulator, point) => {
      const xDelta = point.x - meanX;
      const yDelta = point.y - meanY;
      return {
        sxx: accumulator.sxx + xDelta * xDelta,
        sxy: accumulator.sxy + xDelta * yDelta,
      };
    },
    { sxx: 0, sxy: 0 }
  );

  if (sxx === 0) {
    return null;
  }

  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;

  const { ssResid, ssTot } = points.reduce(
    (accumulator, point) => {
      const predictedY = slope * point.x + intercept;
      const residual = point.y - predictedY;
      const yDelta = point.y - meanY;
      return {
        ssResid: accumulator.ssResid + residual * residual,
        ssTot: accumulator.ssTot + yDelta * yDelta,
      };
    },
    { ssResid: 0, ssTot: 0 }
  );

  const r2 = ssTot === 0 ? 1 : 1 - ssResid / ssTot;

  return { slope, intercept, r2 };
}
