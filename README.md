# River Valley Leads (showcase)

A web app that finds off-market, distressed properties in Yuba, Sutter and Butte counties, California, and gives real estate investors a plain-English game plan for each one.

The full source code is in a private repository because the app is a paid product in beta. This repo shows what it does, how it's built, and a few representative files.

**Built by:** Trevor Ardito, owner of River Valley Property Care LLC. I designed the product, the data pipeline and the rules, and built the app with AI coding agents (Claude Code), which I directed, reviewed and tested.

| Map view | Property card |
|---|---|
| ![Houses map](screenshots/tab-houses-map.png) | ![Estate property card](screenshots/property-card-estate.png) |

*Screenshots use sample data, not real properties.*

## The problem

Distressed properties (unpaid taxes, estates with no probate case, abandoned houses, unclear title) are scattered across county tax rolls, court calendars and code-enforcement files. Investors in small counties have no single place to see them, and the raw records don't say what to *do* next.

## What it does

- **Five tabs:** Houses, Vacant lots, Estates & limbo, Quiet title, Tax sale, each with a list view and a clustered map (street, satellite and terrain layers, parcel outlines).
- **One label per property**, assigned by fixed, ordered rules from public records ([label guide](LABELS.md)).
- **Opportunity score (0–100)** that lists the facts behind it, strongest first, e.g. *"Taxes unpaid 6 yrs · Owner has passed away · No probate case found."*
- **Game plan per property:** who can legally sign, the strategy, the next step, typical timeline and which professionals are needed. Beta testers called this the most useful feature.
- **Tiered access enforced in the database**, not just the UI: free users see the map, labels and scores; paid plans unlock addresses, owner of record and full plans.
- **Privacy by design:** owner and heir details never appear on public cards, deceased-owner labels are worded respectfully, no tier exports owner contact lists, and there is a remove-my-name page.

## How it's built

```
Google Sheet (research tracker) ──Apps Script, twice weekly──┐
CSV export ──npm run import───────────────────────────────────┼─> sync-leads edge function ─> Supabase (Postgres + PostGIS)
Google Sheet ──GitHub Actions, approved rows only─────────────┘                                   │
                                                                         Next.js app: admin dashboard + investor view
```

| Layer | Tech |
|---|---|
| Front end | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Maps | Leaflet / react-leaflet, marker clustering, OpenStreetMap tiles |
| Database | Supabase Postgres + PostGIS, row-level security, 12 versioned migrations |
| Back end | Supabase Edge Functions (sync + classification), Postgres functions for the paywall |
| Data | Google Sheets + Apps Script, GitHub Actions schedule, free US Census geocoder |
| Testing | Vitest: 9 suites (parsing, geocoding, map points, parcels, deal types, sheet sync, plans, paywall, row-level security) |
| Hosting | Netlify (preview deploy for every pull request) |

Runs on free tiers end to end. About 50 source files and ~5,900 lines of TypeScript across the app, scripts and tests.

## Code samples

Representative files copied from the private repo:

| File | What it shows |
|---|---|
| [`leadType.ts`](code-samples/leadType.ts) | Separating houses from vacant lots, independent of the deal label |
| [`paywall.ts`](code-samples/paywall.ts) | Which plan sees which fields |
| [`paywall_and_privacy.sql`](code-samples/paywall_and_privacy.sql) | The real paywall: a Postgres function that nulls restricted fields by plan |
| [`paywall.test.ts`](code-samples/paywall.test.ts) | Tests that free users never receive restricted fields |
| [`rls.test.ts`](code-samples/rls.test.ts) | Tests that a signed-out client gets nothing from the database |

## Status

Private beta with a small group of local investors (Nov–Dec 2026). Their feedback drove the split into five tabs, the quiet-title and estate categories, and the per-property game plans.

![Quiet title card on desktop](screenshots/desktop-quiet-title-card.png)

---
Labels and plans are general information, not legal advice.
