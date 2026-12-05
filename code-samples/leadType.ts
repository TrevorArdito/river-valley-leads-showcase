import type { Property } from "./types";

type Typed = Pick<Property, "lead_type" | "layers" | "probate_case">;

/** Estate / probate: titled to an estate, an open probate case, or on the estate layer. */
export const isEstate = (p: Partial<Typed>) =>
  /titled to estate|probate/i.test(p.lead_type ?? "") || !!p.probate_case || !!p.layers?.includes("estate_abandoned");

/** A successor trustee or executor is named on the roll. */
export const isDecedentTrust = (p: Partial<Typed>) => /decedent trust|executor|trustee/i.test(p.lead_type ?? "");

/** Extra map layers built from the lead type (they sit on top of the status layers, like flags). */
export const TYPE_FILTERS = [
  { slug: "estate", label: "Estate / probate", color: "#059669", test: isEstate },
  { slug: "trust", label: "Decedent trust", color: "#db2777", test: isDecedentTrust },
] as const;
export type TypeFilter = (typeof TYPE_FILTERS)[number]["slug"];
export const TYPE_FILTER_SLUGS = TYPE_FILTERS.map((t) => t.slug) as TypeFilter[];

/** Lead type split into its parts, each with a badge color. */
export function leadTypeParts(leadType: string | null): { label: string; className: string }[] {
  if (!leadType) return [];
  return leadType
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((label) => ({
      label,
      className: /estate|probate/i.test(label)
        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
        : /trust|executor/i.test(label)
          ? "border-purple-300 bg-purple-50 text-purple-800"
          : /vacant|absentee/i.test(label)
            ? "border-sky-300 bg-sky-50 text-sky-800"
            : "border-slate-200 bg-slate-50 text-slate-700",
    }));
}

/** Opportunity score 0-100 (column motivation_score) -> a background color for the score chip. */
export const motivationClass = (n: number | null) =>
  n === null ? "bg-slate-100 text-slate-500" : n >= 70 ? "bg-red-600 text-white" : n >= 45 ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-800";
