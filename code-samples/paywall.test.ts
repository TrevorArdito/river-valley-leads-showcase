import { describe, expect, it } from "vitest";
import type { InvestorLead } from "../src/lib/investor";
import { blockPoint, enforcePaywall } from "../src/lib/paywall";
import seed from "../supabase/seed/dev-leads.json";

const leads = (seed as unknown as InvestorLead[]).map((l) => ({ ...l, published_at: "2026-11-01T00:00:00Z" }));
const NOW = Date.parse("2026-11-23T12:00:00Z");
const SECRET_FIELDS = ["address", "owner_of_record", "owner_mailing", "decision_maker", "personal_rep", "probate_case", "situation", "next_step", "motivation_signals", "source_url", "parcel_outline", "parcel_facts", "assessed_value", "amount_owed", "sheet_lead_id"] as const;

describe("server-side paywall", () => {
  it("free viewers get no address, APN, owner or full plan in the page data", () => {
    const out = enforcePaywall(leads, { plan: "none" }, NOW);
    expect(out).toHaveLength(leads.length);
    for (const p of out) {
      expect(p.unlocked).toBe(false);
      expect(p.apn).toBe("");
      for (const k of SECRET_FIELDS) expect(p[k], k).toBeNull();
      // Labels, score, city and strategy title stay.
      expect(p.city).toBe(leads.find((l) => l.id === p.id)!.city);
      expect(p.motivation_score).toBe(leads.find((l) => l.id === p.id)!.motivation_score);
    }
    expect(JSON.stringify(out)).not.toContain("SAMPLE OWNER");
  });
  it("snaps locked pins to the block", () => {
    const out = enforcePaywall(leads, { plan: "free" }, NOW);
    const src = leads[0];
    expect(out[0].lat).toBe(blockPoint(src.lat));
    expect(Math.abs((out[0].lat ?? 0) - (src.lat ?? 0))).toBeLessThanOrEqual(0.001);
  });
  it("County Pass unlocks its county only; All Counties unlocks all", () => {
    const county = enforcePaywall(leads, { plan: "county_pass", planCounties: ["Yuba"] }, NOW);
    for (const p of county) expect(p.unlocked).toBe(p.county === "Yuba");
    expect(enforcePaywall(leads, { plan: "all_counties" }, NOW).every((p) => p.unlocked)).toBe(true);
  });
  it("respects a database row marked locked even for a paid plan", () => {
    const out = enforcePaywall([{ ...leads[0], unlocked: false }], { plan: "all_counties" }, NOW);
    expect(out[0].address).toBeNull();
  });
  it("hides leads published in the last 48 hours from viewers without the first look", () => {
    const fresh = [{ ...leads[0], published_at: "2026-11-23T00:00:00Z" }];
    expect(enforcePaywall(fresh, { plan: "county_pass", planCounties: ["Yuba"] }, NOW)).toHaveLength(0);
    expect(enforcePaywall(fresh, { plan: "founding" }, NOW)).toHaveLength(1);
  });
});
