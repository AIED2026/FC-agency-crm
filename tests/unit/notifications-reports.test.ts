import { describe, expect, it } from "vitest";
import { absoluteLink, renderEmail, toWhatsAppNumber, whatsappTemplateParams } from "@/modules/notifications/render";
import { signPayload, verifyPayload } from "@/lib/encryption/signing";
import { csvCell, toCsv } from "@/lib/utilities/csv";
import { resolvePeriod } from "@/modules/reports/period";
import { NOTIFICATION_TYPES } from "@/modules/notifications/catalog";

const n = { type: "mention", title: "Asha mentioned you on <Launch>", body: "Can you check \"this\"?", link: "/projects/p/tasks/t", recipientName: "Ravi", organizationName: "Acme & Co" };

describe("notification rendering", () => {
  it("escapes HTML and builds absolute links", () => {
    const email = renderEmail(n, "https://crm.example.com/");
    expect(email.html).toContain("Asha mentioned you on &lt;Launch&gt;");
    expect(email.html).toContain("Acme &amp; Co");
    expect(email.html).not.toContain("<Launch>");
    expect(email.text).toContain("Open: https://crm.example.com/projects/p/tasks/t");
  });

  it("never links off-site", () => {
    expect(absoluteLink("https://crm.example.com", "https://evil.example")).toBe("https://crm.example.com/notifications");
    expect(absoluteLink("https://crm.example.com", null)).toBe("https://crm.example.com/notifications");
  });

  it("builds WhatsApp template params", () => {
    expect(whatsappTemplateParams({ ...n, title: "Line\nbreak" }, "https://x.io")).toEqual(["Line break", "https://x.io/projects/p/tasks/t"]);
    expect(toWhatsAppNumber("+91 98000 00001")).toBe("919800000001");
  });

  it("catalog covers every database notification type", () => {
    expect(NOTIFICATION_TYPES.map((t) => t.type).sort()).toEqual([
      "added_to_project", "deadline_changed", "integration_error", "mention", "milestone_due_soon", "review_completed",
      "review_requested", "task_assigned", "task_blocked", "task_comment", "task_completed", "task_due_soon", "task_overdue",
    ]);
  });
});

describe("signed OAuth state", () => {
  it("round-trips and rejects tampering or expiry", () => {
    const token = signPayload({ org: "o", uid: "u" }, "secret");
    expect(verifyPayload(token, "secret", 60)).toMatchObject({ org: "o", uid: "u" });
    expect(verifyPayload(token, "wrong", 60)).toBeNull();
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ org: "other", uid: "u", iat: Math.floor(Date.now() / 1000) })).toString("base64url");
    expect(verifyPayload(`${forged}.${sig}`, "secret", 60)).toBeNull();
    expect(verifyPayload(`${body}.${sig}`, "secret", -1)).toBeNull();
    expect(verifyPayload("garbage", "secret", 60)).toBeNull();
  });
});

describe("CSV", () => {
  it("quotes and neutralises formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["A", "B"], [[1, "x\ny"]])).toBe('A,B\r\n1,"x\ny"\r\n');
  });
});

describe("report periods", () => {
  const now = new Date("2026-12-21T10:00:00Z");
  it("resolves presets in the org timezone", () => {
    expect(resolvePeriod({}, "UTC", now)).toEqual({ key: "30d", from: "2026-11-22", to: "2026-12-21" });
    expect(resolvePeriod({ period: "7d" }, "UTC", now)).toMatchObject({ from: "2026-12-15", to: "2026-12-21" });
    expect(resolvePeriod({ period: "mtd" }, "UTC", now)).toMatchObject({ from: "2026-12-01" });
    expect(resolvePeriod({ period: "7d" }, "Pacific/Kiritimati", new Date("2026-12-31T12:00:00Z")).to).toBe("2027-01-01");
  });
  it("orders, clamps and validates custom ranges", () => {
    expect(resolvePeriod({ period: "custom", from: "2026-12-10", to: "2026-12-01" }, "UTC", now)).toMatchObject({ from: "2026-12-01", to: "2026-12-10" });
    expect(resolvePeriod({ period: "custom", from: "2026-12-01", to: "2027-06-01" }, "UTC", now).to).toBe("2026-12-21");
    expect(resolvePeriod({ period: "custom", from: "2020-01-01", to: "2026-12-21" }, "UTC", now).from).toBe("2025-12-20");
    expect(resolvePeriod({ period: "custom", from: "bad" }, "UTC", now).key).toBe("30d");
  });
});
