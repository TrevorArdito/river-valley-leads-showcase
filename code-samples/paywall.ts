/**
 * The server-side paywall, second layer. The database (public.investor_properties()) already
 * blanks locked columns; this runs on the server before any row reaches the browser, so a
 * free viewer's page data never holds an address, APN, owner or full game plan even if the
 * database function is older than the app. Hiding things with CSS is not a paywall.
 */
import type { InvestorLead } from "./investor";
import { FIRST_LOOK_HOURS, can, unlocks, type Viewer } from "./plans";

const NO = /^\s*(n|no|none|n\/a|false|-)\s*$/i;

/** Pins for locked rows snap to a ~200 m grid: the block, not the parcel. Same rounding as the database. */
export const blockPoint = (v: number | null) => (v === null ? null : Math.round(v * 500) / 500);

/** A lead as a free viewer may see it: labels, score, city, zip, dates and the strategy title. */
export function lockLead(p: InvestorLead): InvestorLead {
  const quiet = p.quiet_title && p.quiet_title.trim() && !NO.test(p.quiet_title) ? "Yes" : null;
  return {
    ...p,
    unlocked: false,
    sheet_lead_id: null,
    apn: "",
    address: null,
    situation: null,
    decision_maker: null,
    owner_of_record: null,
    owner_mailing: null,
    personal_rep: null,
    probate_case: null,
    quiet_title: quiet,
    next_step: null,
    motivation_signals: null,
    assessed_value: null,
    amount_owed: null,
    source_url: null,
    lat: blockPoint(p.lat),
    lng: blockPoint(p.lng),
    parcel_outline: null,
    parcel_facts: null,
  };
}

/**
 * Applies the viewer's plan to rows from public.investor_properties(): a row is shown in full only
 * when both the database (unlocked) and the app (unlocks) agree; new leads stay hidden from viewers
 * without the first look for FIRST_LOOK_HOURS.
 */
export function enforcePaywall(rows: InvestorLead[], viewer: Viewer, now = Date.now()): InvestorLead[] {
  const firstLook = can(viewer.plan, "early_access", viewer.isAdmin);
  const cutoff = now - FIRST_LOOK_HOURS * 3_600_000;
  return rows
    .filter((p) => firstLook || !p.published_at || Date.parse(p.published_at) <= cutoff)
    .map((p) => (p.unlocked !== false && unlocks(viewer, p.county, p.id) ? { ...p, unlocked: true } : lockLead(p)));
}
