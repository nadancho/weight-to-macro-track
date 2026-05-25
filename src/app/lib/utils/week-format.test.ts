import { describe, expect, it } from "vitest";

import { formatWeekRange, isoWeekStart } from "./week-format";

const TODAY = new Date(2026, 4, 24);

describe("formatWeekRange", () => {
  it("formats a same-month week without a year suffix in the current year", () => {
    expect(formatWeekRange("2026-02-02", TODAY)).toBe("Feb 2 – 8");
  });

  it("formats cross-month weeks", () => {
    expect(formatWeekRange("2026-03-30", TODAY)).toBe("Mar 30 – Apr 5");
    expect(formatWeekRange("2026-01-26", TODAY)).toBe("Jan 26 – Feb 1");
  });

  it("formats cross-year weeks with the year suffix on the end month", () => {
    expect(formatWeekRange("2025-12-29", TODAY)).toBe("Dec 29 – Jan 4 '26");
  });

  it("formats past-year same-month weeks with one year suffix", () => {
    expect(formatWeekRange("2025-02-03", TODAY)).toBe("Feb 3 – 9 '25");
  });
});

describe("isoWeekStart", () => {
  it("returns the Monday for a date in the middle of a week", () => {
    expect(isoWeekStart("2026-02-05")).toBe("2026-02-02");
  });

  it("returns the prior Monday for a Sunday", () => {
    expect(isoWeekStart("2026-02-08")).toBe("2026-02-02");
  });
});
