import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

const EXPORTS = {
  events: { table: "events", columns: "id,title,status,organizer_name,category_id,tradition_id,event_date,start_time,venue_name,city,price,ticketing,source_url,checked_on,is_sample,created_at" },
  vendors: { table: "vendors", columns: "id,business_name,category,status,base_city,service_areas,instagram_url,website_url,created_at" },
  closet: { table: "closet_listings", columns: "id,title,garment_type,mode,status,sold,size_label,rent_price_cents,rental_days,deposit_cents,sale_price_cents,city,created_at" },
  bookings: { table: "bookings", columns: "id,vendor_id,customer_name,service_name,event_date,event_city,price_cents,status,created_at,responded_at,completed_at,cancelled_at" },
  orders: { table: "orders", columns: "id,kind,description,buyer_name,subtotal_cents,fee_cents,total_cents,refunded_cents,status,stripe_payment_intent_id,created_at,paid_at,refunded_at" },
  closet_orders: { table: "closet_orders", columns: "id,listing_title,kind,buyer_name,start_date,end_date,handoff,price_cents,shipping_cents,deposit_cents,status,deposit_status,created_at" },
  people: { table: "profiles", columns: "id,display_name,email,city,role,organization_name,accepted_terms_at,created_at" },
  messages: { table: "contact_messages", columns: "id,name,email,topic,message,handled,created_at" },
} as const;
type Kind = keyof typeof EXPORTS;

function csvCell(value: unknown) {
  if (value === null || value === undefined) return "";
  let s = Array.isArray(value) ? value.join("; ") : String(value);
  // Don't let a spreadsheet run a cell as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Admins download any table as a CSV file. */
export async function GET(_request: Request, { params }: RouteContext<"/api/admin/export/[kind]">) {
  const viewer = await getViewer();
  if (viewer?.role !== "admin") return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const { kind } = await params;
  if (!(kind in EXPORTS)) return NextResponse.json({ error: "Unknown export." }, { status: 404 });
  const { table, columns } = EXPORTS[kind as Kind];
  // The table name is chosen at runtime, so use the untyped client here.
  const db = createAdminClient() as unknown as SupabaseClient;
  const { data, error } = await db.from(table as string).select(columns as string).order("created_at", { ascending: false }).limit(10000);
  if (error) return NextResponse.json({ error: "Export failed." }, { status: 500 });
  const cols = columns.split(",");
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="milan-${kind}-${stamp}.csv"`, "cache-control": "no-store" },
  });
}
