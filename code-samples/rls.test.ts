/**
 * Signed out, with only the public (anon) key, the database must give up nothing.
 * Runs against the project in .env.local; skipped when that file is not set up.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!url || !anonKey)("row-level security, signed out", () => {
  const anon = () => createClient(url!, anonKey!, { auth: { persistSession: false } });

  for (const table of ["properties", "property_private", "property_events", "sync_runs", "profiles", "deal_packets", "removal_requests"]) {
    it(`${table}: reads return 0 rows or a permission error`, async () => {
      const { data, error } = await anon().from(table).select("*").limit(5);
      // A database refusal carries an error code. A network failure does not,
      // and must not count as "protected".
      if (error) expect(error.code, `could not reach the database: ${error.message}`).toBeTruthy();
      else expect(data).toEqual([]);
    });
  }

  it("properties: writes are refused", async () => {
    const { data, error } = await anon()
      .from("properties")
      .insert({ lead_id: "RLS-TEST", county: "Yuba", apn: "000-000-000-000" })
      .select();
    expect(error?.code, "expected the database to refuse the write").toBeTruthy();
    expect(data).toBeNull();
  });

  it("schema_report is not callable", async () => {
    const { error } = await anon().rpc("schema_report");
    expect(error?.code, "expected the database to refuse the call").toBeTruthy();
  });
});
