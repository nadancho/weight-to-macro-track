/** ISO week label: "W8 '26" */
function isoWeekLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const jan4 = new Date(d.getFullYear(), 0, 4);
  const weekNum =
    Math.ceil(
      ((d.getTime() - jan4.getTime()) / 86400000 + jan4.getDay() + 1) / 7
    );
  return `W${weekNum} '${String(d.getFullYear()).slice(2)}`;
}

const PROTEIN_KCAL_PER_GRAM = 4;
const CARBS_KCAL_PER_GRAM = 4;
const FAT_KCAL_PER_GRAM = 9;

export type WeekMacroSummary = {
  weekLabel: string;       // e.g. "W17 '26"
  weekStart: string;       // YYYY-MM-DD, for sorting
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  totalKcal: number;       // sum of the three
  proteinG: number;        // avg daily protein in grams
};

type WeekBucket = {
  weekLabel: string;
  weekStart: string;
  proteinSum: number;
  proteinCount: number;
  carbsSum: number;
  carbsCount: number;
  fatSum: number;
  fatCount: number;
};

export function bucketMacrosByWeek(
  logs: Array<{ date: string; carbs_g: number | null; protein_g: number | null; fat_g: number | null }>
): WeekMacroSummary[] {
  const buckets = new Map<string, WeekBucket>();

  for (const log of logs) {
    const weekLabel = isoWeekLabel(log.date);
    let bucket = buckets.get(weekLabel);

    if (bucket == null) {
      bucket = {
        weekLabel,
        weekStart: log.date,
        proteinSum: 0,
        proteinCount: 0,
        carbsSum: 0,
        carbsCount: 0,
        fatSum: 0,
        fatCount: 0,
      };
      buckets.set(weekLabel, bucket);
    }

    if (log.date < bucket.weekStart) {
      bucket.weekStart = log.date;
    }

    if (log.protein_g != null) {
      bucket.proteinSum += log.protein_g;
      bucket.proteinCount += 1;
    }

    if (log.carbs_g != null) {
      bucket.carbsSum += log.carbs_g;
      bucket.carbsCount += 1;
    }

    if (log.fat_g != null) {
      bucket.fatSum += log.fat_g;
      bucket.fatCount += 1;
    }
  }

  return Array.from(buckets.values())
    .map((bucket): WeekMacroSummary => {
      const proteinG =
        bucket.proteinCount > 0 ? bucket.proteinSum / bucket.proteinCount : 0;
      const carbsG =
        bucket.carbsCount > 0 ? bucket.carbsSum / bucket.carbsCount : 0;
      const fatG = bucket.fatCount > 0 ? bucket.fatSum / bucket.fatCount : 0;
      const proteinKcal = proteinG * PROTEIN_KCAL_PER_GRAM;
      const carbsKcal = carbsG * CARBS_KCAL_PER_GRAM;
      const fatKcal = fatG * FAT_KCAL_PER_GRAM;

      return {
        weekLabel: bucket.weekLabel,
        weekStart: bucket.weekStart,
        proteinKcal,
        carbsKcal,
        fatKcal,
        totalKcal: proteinKcal + carbsKcal + fatKcal,
        proteinG,
      };
    })
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}
