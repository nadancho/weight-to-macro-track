export type LinearFit = { slope: number; intercept: number; r2: number };

export type RobustLinearFit = LinearFit & {
  weights: number[];
  iterations: number;
  /** Standard error of the slope */
  seSlope: number;
  /** Standard error of the y-intercept */
  seIntercept: number;
  /** Standard error of the x-intercept (i.e. point where line crosses y=0) */
  seXIntercept: number;
  /** Standard deviation of residuals (sigma_hat) */
  residualSd: number;
};

export type RobustOptions = {
  /** Huber threshold k * sigma_hat; default = 1.345 (95% efficiency under normal noise) */
  huberK?: number;
  /** Max IRLS iterations; default = 30 */
  maxIterations?: number;
  /** Convergence threshold on slope+intercept changes; default = 1e-6 */
  tolerance?: number;
  /** Per-point pre-weights (e.g. exponential time-decay). Must match points.length. Default = all 1. */
  pointWeights?: number[];
};

type WeightedFit = LinearFit & {
  meanX: number;
  meanY: number;
  sumWeights: number;
  sxx: number;
};

const DEFAULT_HUBER_K = 1.345;
const DEFAULT_MAX_ITERATIONS = 30;
const DEFAULT_TOLERANCE = 1e-6;
const MIN_SIGMA = 1e-9;
const MIN_WEIGHT = 1e-12;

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

function median(values: number[]): number {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const midpoint = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[midpoint - 1] + sorted[midpoint]) / 2
    : sorted[midpoint];
}

function weightedLinearRegression(
  points: { x: number; y: number }[],
  weights: number[],
): WeightedFit | null {
  const sumWeights = weights.reduce((total, weight) => total + weight, 0);

  if (sumWeights <= MIN_WEIGHT) return null;

  const meanX =
    points.reduce((total, point, index) => total + weights[index] * point.x, 0) /
    sumWeights;
  const meanY =
    points.reduce((total, point, index) => total + weights[index] * point.y, 0) /
    sumWeights;

  const { sxx, sxy } = points.reduce(
    (accumulator, point, index) => {
      const weight = weights[index];
      const xDelta = point.x - meanX;
      const yDelta = point.y - meanY;
      return {
        sxx: accumulator.sxx + weight * xDelta * xDelta,
        sxy: accumulator.sxy + weight * xDelta * yDelta,
      };
    },
    { sxx: 0, sxy: 0 },
  );

  if (sxx <= MIN_WEIGHT) return null;

  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const { ssResid, ssTot } = points.reduce(
    (accumulator, point, index) => {
      const weight = weights[index];
      const predictedY = slope * point.x + intercept;
      const residual = point.y - predictedY;
      const yDelta = point.y - meanY;
      return {
        ssResid: accumulator.ssResid + weight * residual * residual,
        ssTot: accumulator.ssTot + weight * yDelta * yDelta,
      };
    },
    { ssResid: 0, ssTot: 0 },
  );
  const r2 = ssTot === 0 ? 1 : 1 - ssResid / ssTot;

  return { slope, intercept, r2, meanX, meanY, sumWeights, sxx };
}

function madSigma(residuals: number[]): number {
  const residualMedian = median(residuals);
  const deviations = residuals.map((residual) =>
    Math.abs(residual - residualMedian),
  );
  return Math.max(1.4826 * median(deviations), MIN_SIGMA);
}

/**
 * Iteratively Reweighted Least Squares with Huber loss.
 * Combines optional per-point pre-weights (e.g. time decay) with residual-based
 * Huber weights so outlier weeks get downweighted automatically.
 *
 * Returns null when there are fewer than 3 points or zero x-variance.
 */
export function huberLinearRegression(
  points: { x: number; y: number }[],
  options: RobustOptions = {},
): RobustLinearFit | null {
  if (points.length < 3) return null;

  const initialFit = linearRegression(points);
  if (initialFit === null) return null;

  const {
    huberK = DEFAULT_HUBER_K,
    maxIterations = DEFAULT_MAX_ITERATIONS,
    tolerance = DEFAULT_TOLERANCE,
  } = options;
  const preWeights = options.pointWeights ?? points.map(() => 1);

  if (preWeights.length !== points.length) {
    throw new RangeError("pointWeights must match points.length");
  }

  let slope = initialFit.slope;
  let intercept = initialFit.intercept;
  let finalWeights = preWeights;
  let iterations = 0;

  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const residuals = points.map(
      (point) => point.y - (slope * point.x + intercept),
    );
    const sigma = madSigma(residuals);
    const threshold = huberK * sigma;
    const nextWeights = residuals.map((residual, index) => {
      const absResidual = Math.abs(residual);
      const huberWeight =
        absResidual <= threshold ? 1 : threshold / absResidual;
      return preWeights[index] * huberWeight;
    });
    const nextFit = weightedLinearRegression(points, nextWeights);

    if (nextFit === null) return null;

    iterations = iteration;
    finalWeights = nextWeights;

    const delta =
      Math.abs(nextFit.slope - slope) +
      Math.abs(nextFit.intercept - intercept);
    slope = nextFit.slope;
    intercept = nextFit.intercept;

    if (delta < tolerance) break;
  }

  const finalFit = weightedLinearRegression(points, finalWeights);
  if (finalFit === null) return null;

  const weightedResidualSum = points.reduce((total, point, index) => {
    const residual = point.y - (finalFit.slope * point.x + finalFit.intercept);
    return total + finalWeights[index] * residual * residual;
  }, 0);
  const residualDoF = Math.max(finalFit.sumWeights - 2, MIN_WEIGHT);
  const residualSd = Math.sqrt(weightedResidualSum / residualDoF);
  const seSlope = residualSd / Math.sqrt(finalFit.sxx);
  const seIntercept =
    residualSd *
    Math.sqrt(1 / finalFit.sumWeights + (finalFit.meanX * finalFit.meanX) / finalFit.sxx);
  const seXIntercept =
    Math.abs(finalFit.slope) <= MIN_WEIGHT
      ? Number.POSITIVE_INFINITY
      : Math.sqrt(
          (seIntercept / finalFit.slope) ** 2 +
            ((finalFit.intercept * seSlope) / (finalFit.slope * finalFit.slope)) ** 2,
        );

  return {
    slope: finalFit.slope,
    intercept: finalFit.intercept,
    r2: finalFit.r2,
    weights: finalWeights,
    iterations,
    seSlope,
    seIntercept,
    seXIntercept,
    residualSd,
  };
}
