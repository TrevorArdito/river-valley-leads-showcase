-- Paywall, new plan tiers and privacy requests (Monetization doc: minimum fixes before the first charge).
-- Additive and safe to replay. Nothing is dropped except the old investor_properties() signature,
-- which is recreated in place with two extra columns (deal_type, unlocked).
--
-- Who sees what (mirrors src/lib/plans.ts unlocks()):
--   Free (plan 'none' or 'free'): every published row, but only teaser columns; pins snapped to
--     a ~200 m grid; rows published in the last 48 hours are hidden.
--   County Pass ('starter' or 'county_pass'): full rows in profiles.plan_counties, teaser elsewhere.
--   All Counties ('pro' or 'all_counties') and Founding Member ('beta' or 'founding'): everything.
--   Deal Packet: one property in full for one person (public.deal_packets).
--   Admin: everything.

-- 1. Plan tiers. Old values stay valid.
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('none','free','beta','starter','pro','founding','county_pass','all_counties'));
alter table public.profiles add column if not exists plan_counties text[] not null default '{}';

-- 2. Deal Packets ($19 one-time per property). Written by the admin (by hand until Stripe is wired).
create table if not exists public.deal_packets (
  user_id     uuid not null references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, property_id)
);
create index if not exists deal_packets_property_idx on public.deal_packets (property_id);
alter table public.deal_packets enable row level security;
drop policy if exists "read own deal packets" on public.deal_packets;
create policy "read own deal packets" on public.deal_packets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "admin writes deal packets" on public.deal_packets;
create policy "admin writes deal packets" on public.deal_packets for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- 3. The investor read path, now for every signed-in user, with locked columns blanked here in
--    the database so the browser can never fetch them directly.
drop function if exists public.investor_properties();
create function public.investor_properties()
returns table (
  id uuid, sheet_lead_id text, lead_id text, county text, apn text, address text, city text, zip text,
  property_class text, property_type text, lead_type text, situation text,
  decision_maker text, owner_of_record text, owner_mailing text, personal_rep text, probate_case text,
  estate_limbo text, quiet_title text, strategy text, next_step text, strategy_source_url text,
  auction_date date, probate_hearing date, sale_status text, next_sale_date date, layers text[],
  motivation_score integer, motivation_signals text, homeowner_exempt boolean, last_transfer_year integer,
  acres numeric, sq_ft integer, year_built integer, assessed_value numeric, amount_owed numeric, default_year integer,
  zoning text, flood_zone text, source_url text, last_checked date,
  lat double precision, lng double precision, parcel_outline jsonb, parcel_facts jsonb, published_at timestamptz,
  deal_type text, unlocked boolean
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select
      coalesce((select pr.role = 'admin' or pr.plan in ('pro','all_counties','beta','founding')
                from public.profiles pr where pr.user_id = (select auth.uid())), false) as all_access,
      coalesce((select pr.plan_counties from public.profiles pr
                where pr.user_id = (select auth.uid()) and pr.plan in ('starter','county_pass')), '{}') as counties
  ),
  r as (
    select p.*, me.all_access,
      (me.all_access
        or p.county = any(me.counties)
        or exists (select 1 from public.deal_packets d where d.user_id = (select auth.uid()) and d.property_id = p.id)) as ok
    from public.properties p cross join me
    where p.published and (select auth.uid()) is not null
  )
  select
    r.id, case when r.ok then r.sheet_lead_id end, r.lead_id, r.county,
    case when r.ok then r.apn else '' end, case when r.ok then r.address end, r.city, r.zip,
    r.property_class, r.property_type, r.lead_type, case when r.ok then r.situation end,
    case when r.ok then r.decision_maker end, case when r.ok then r.owner_of_record end,
    case when r.ok then r.owner_mailing end, case when r.ok then r.personal_rep end, case when r.ok then r.probate_case end,
    r.estate_limbo,
    case when r.ok then r.quiet_title
         when nullif(btrim(r.quiet_title), '') is not null and r.quiet_title !~* '^\s*(n|no|none|n/a|false|-)\s*$' then 'Yes' end,
    r.strategy, case when r.ok then r.next_step end, r.strategy_source_url,
    r.auction_date, r.probate_hearing, r.sale_status, r.next_sale_date, r.layers,
    r.motivation_score, case when r.ok then r.motivation_signals end, r.homeowner_exempt, r.last_transfer_year,
    r.acres, r.sq_ft, r.year_built, case when r.ok then r.assessed_value end, case when r.ok then r.amount_owed end, r.default_year,
    r.zoning, r.flood_zone, case when r.ok then r.source_url end, r.last_checked,
    case when r.ok then r.lat else (round((r.lat * 500)::numeric) / 500)::double precision end,
    case when r.ok then r.lng else (round((r.lng * 500)::numeric) / 500)::double precision end,
    case when r.ok then r.parcel_outline end, case when r.ok then r.parcel_facts end, r.published_at,
    r.deal_type, r.ok
  from r
  -- 48-hour first look for All Counties and Founding Members.
  where r.all_access or r.published_at is null or r.published_at <= now() - interval '48 hours'
  order by r.motivation_score desc nulls last, r.lead_id;
$$;
revoke execute on function public.investor_properties() from public, anon;
grant execute on function public.investor_properties() to authenticated, service_role;

-- 4. "Remove my name" requests. Anyone may send one (signed in or not); only the admin reads them.
--    Policy: honored within 30 days by blanking the owner fields or unpublishing the parcel.
create table if not exists public.removal_requests (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null check (char_length(name) between 1 and 200),
  property   text check (char_length(property) <= 300),
  contact    text not null check (char_length(contact) between 3 and 200),
  message    text check (char_length(message) <= 2000),
  status     text not null default 'new' check (status in ('new','done','declined')),
  handled_at timestamptz
);
create index if not exists removal_requests_created_idx on public.removal_requests (created_at desc);
alter table public.removal_requests enable row level security;
drop policy if exists "anyone can ask to be removed" on public.removal_requests;
create policy "anyone can ask to be removed" on public.removal_requests for insert to anon, authenticated
  with check (status = 'new' and handled_at is null);
drop policy if exists "admin reads removal requests" on public.removal_requests;
create policy "admin reads removal requests" on public.removal_requests for select to authenticated
  using ((select public.is_admin()));
drop policy if exists "admin updates removal requests" on public.removal_requests;
create policy "admin updates removal requests" on public.removal_requests for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant insert on public.removal_requests to anon, authenticated;
