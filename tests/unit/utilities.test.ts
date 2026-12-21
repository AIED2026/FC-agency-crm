import { describe, expect, it } from "vitest";
import { addDays, formatDate, formatMinutes, isOverdue, todayIn } from "@/lib/utilities/format";
import { extractMentions } from "@/modules/tasks/mentions";
import { summarizeMetrics } from "@/modules/analytics/ad-metrics";
import { canContributeToProject, canManageProject, hasAgencyAccess, isOrgAdmin } from "@/lib/permissions";

describe("dates", () => {
  it("computes today in the agency timezone, not UTC", () => {
    const instant = new Date("2026-12-21T20:30:00Z");
    expect(todayIn("UTC", instant)).toBe("2026-12-21");
    expect(todayIn("Asia/Kolkata", instant)).toBe("2026-12-22");
    expect(todayIn("America/Los_Angeles", instant)).toBe("2026-12-21");
  });
  it("adds calendar days across month and DST boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("formats DATE columns without timezone shifts", () => {
    expect(formatDate("2026-12-01")).toBe("1 Dec 2026");
    expect(formatDate(null)).toBe("—");
  });
  it("flags overdue only for open work", () => {
    expect(isOverdue("2026-12-01", "in_progress", "2026-12-02")).toBe(true);
    expect(isOverdue("2026-12-01", "completed", "2026-12-02")).toBe(false);
    expect(isOverdue("2026-12-02", "todo", "2026-12-02")).toBe(false);
  });
  it("formats minutes", () => {
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(135)).toBe("2h 15m");
  });
});

describe("extractMentions", () => {
  it("finds unique handles and ignores emails", () => {
    expect(extractMentions("@Priya can you check? cc @john-smith and @priya. Mail me at a@b.com")).toEqual(["priya", "john-smith"]);
  });
});

describe("summarizeMetrics", () => {
  it("sums rows and derives ratios", () => {
    const t = summarizeMetrics([
      { ad_account_id: "a", impressions: 1000, clicks: 50, spend: 100, conversions: 5, conversion_value: 400 },
      { ad_account_id: "a", impressions: 1000, clicks: 50, spend: 100, conversions: 5, conversion_value: 400 },
    ]);
    expect(t).toMatchObject({ impressions: 2000, clicks: 100, spend: 200, ctr: 0.05, cpc: 2, cpa: 20, roas: 4 });
  });
  it("returns null ratios instead of dividing by zero", () => {
    expect(summarizeMetrics([])).toMatchObject({ ctr: null, cpc: null, cpa: null, roas: null });
  });
});

describe("UI permission mirror", () => {
  it("matches the database model", () => {
    expect(hasAgencyAccess("operations_manager")).toBe(true);
    expect(hasAgencyAccess("member")).toBe(false);
    expect(isOrgAdmin("operations_manager")).toBe(false);
    expect(canManageProject("member", "project_manager")).toBe(true);
    expect(canManageProject("member", "specialist")).toBe(false);
    expect(canContributeToProject("member", "viewer")).toBe(false);
    expect(canContributeToProject("member", null)).toBe(false);
  });
});
