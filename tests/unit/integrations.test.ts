import { describe, expect, it } from "vitest";
import { collectAccounts, formatCustomerId, GAQL, mapMetricRows, mapObjects } from "@/modules/integrations/google-ads/mappers";
import { mapAccounts, mapInsights, mapMetaObjects, metaAccountStatus, sumActions } from "@/modules/integrations/meta-ads/mappers";
import { parseWhatsAppWebhook, verifyMetaSignature } from "@/modules/integrations/whatsapp/webhook";
import { hmacSha256Hex } from "@/lib/encryption/signing";

describe("Google Ads mappers", () => {
  it("formats customer ids", () => {
    expect(formatCustomerId("1234567890")).toBe("123-456-7890");
  });

  it("refuses malformed dates in GAQL", () => {
    expect(() => GAQL.metrics("campaign", "2026-01-01' OR 1=1", "2026-01-02")).toThrow();
    expect(GAQL.metrics("customer", "2026-01-01", "2026-01-07")).toContain("BETWEEN '2026-01-01' AND '2026-01-07'");
  });

  it("collects client accounts under managers, preferring direct access and skipping managers", () => {
    const accounts = collectAccounts([
      { accessibleId: "111", customer: [{ customer: { id: "111", manager: true, descriptiveName: "MCC" } }], clients: [
        { customerClient: { id: "111", manager: true } },
        { customerClient: { id: "222", descriptiveName: "Client A", currencyCode: "INR", timeZone: "Asia/Kolkata" } },
        { customerClient: { id: "333", descriptiveName: "Client B via MCC" } },
      ] },
      { accessibleId: "333", customer: [{ customer: { id: "333", descriptiveName: "Client B", currencyCode: "USD" } }], clients: [] },
    ]);
    expect(accounts.map((a) => a.externalAccountId).sort()).toEqual(["222", "333"].map(formatCustomerId).sort());
    expect(accounts.find((a) => a.metadata.customer_id === "222")?.metadata.login_customer_id).toBe("111");
    expect(accounts.find((a) => a.metadata.customer_id === "333")).toMatchObject({ name: "Client B", metadata: { login_customer_id: null } });
  });

  it("maps the object hierarchy with parents", () => {
    const objects = mapObjects(
      [{ campaign: { id: "1", name: "Brand", status: "ENABLED", advertisingChannelType: "SEARCH" } }],
      [{ adGroup: { id: "10", name: "Exact" }, campaign: { id: "1" } }],
      [{ adGroupAd: { status: "ENABLED", ad: { id: "100", type: "RESPONSIVE_SEARCH_AD" } }, adGroup: { id: "10" } }],
    );
    expect(objects).toEqual([
      expect.objectContaining({ type: "campaign", external_id: "1", objective: "SEARCH", parent_type: null }),
      expect.objectContaining({ type: "ad_group", external_id: "10", parent_type: "campaign", parent_external_id: "1" }),
      expect.objectContaining({ type: "ad", external_id: "100", name: "RESPONSIVE_SEARCH_AD", parent_external_id: "10" }),
    ]);
  });

  it("converts micros and int64 strings", () => {
    const [row] = mapMetricRows(
      [{ campaign: { id: "1" }, segments: { date: "2026-12-01" }, metrics: { impressions: "1000", clicks: "50", costMicros: "12345678", conversions: 2.5, conversionsValue: 99.5 } }],
      "campaign",
      "INR",
    );
    expect(row).toMatchObject({ date: "2026-12-01", external_id: "1", impressions: 1000, clicks: 50, spend: 12.345678, conversions: 2.5, conversion_value: 99.5, reach: null });
  });
});

describe("Meta mappers", () => {
  it("maps accounts and status codes", () => {
    const [a] = mapAccounts([{ id: "act_42", account_id: "42", name: "Shop", currency: "INR", timezone_name: "Asia/Kolkata", account_status: 1 }, { id: "act_42" }]);
    expect(a).toMatchObject({ externalAccountId: "42", status: "ACTIVE", metadata: { act_id: "act_42" } });
    expect(metaAccountStatus(101)).toBe("CLOSED");
    expect(metaAccountStatus(999)).toBe("999");
  });

  it("names ad sets ad_set and links parents", () => {
    const objs = mapMetaObjects([{ id: "c1", objective: "OUTCOME_SALES" }], [{ id: "s1", campaign_id: "c1" }], [{ id: "a1", adset_id: "s1" }]);
    expect(objs.map((o) => [o.type, o.parent_external_id])).toEqual([["campaign", null], ["ad_set", "c1"], ["ad", "s1"]]);
  });

  it("counts only the configured conversion action types, exactly", () => {
    const actions = [
      { action_type: "purchase", value: "3" },
      { action_type: "offsite_conversion.fb_pixel_purchase", value: "3" },
      { action_type: "lead", value: "2" },
      { action_type: "link_click", value: "40" },
    ];
    expect(sumActions(actions, ["purchase", "lead"])).toBe(5);
    const [row] = mapInsights([{ date_start: "2026-12-01", adset_id: "s1", impressions: "10", reach: "8", clicks: "1", spend: "4.20", actions }], "ad_set", "INR", ["purchase"]);
    expect(row).toMatchObject({ external_id: "s1", reach: 8, spend: 4.2, conversions: 3, conversion_value: 0 });
  });
});

describe("WhatsApp webhook", () => {
  it("verifies the Meta signature over the raw body", () => {
    const body = '{"entry":[]}';
    const sig = `sha256=${hmacSha256Hex("app-secret", body)}`;
    expect(verifyMetaSignature(body, sig, "app-secret")).toBe(true);
    expect(verifyMetaSignature(body + " ", sig, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, null, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, sig, "other")).toBe(false);
  });

  it("extracts failed deliveries and STOP replies", () => {
    const events = parseWhatsAppWebhook({
      entry: [{ changes: [{ field: "messages", value: {
        statuses: [{ id: "wamid.1", status: "failed", errors: [{ code: 131026, title: "Message undeliverable" }] }, { id: "wamid.2", status: "delivered" }],
        messages: [{ from: "919800000001", type: "text", text: { body: " Stop " } }, { from: "919800000002", text: { body: "thanks" } }],
      } }] }],
    });
    expect(events.failures).toEqual([{ messageId: "wamid.1", error: "WhatsApp 131026 Message undeliverable" }]);
    expect(events.optOuts).toEqual(["919800000001"]);
    expect(parseWhatsAppWebhook(null)).toEqual({ failures: [], optOuts: [] });
  });
});
