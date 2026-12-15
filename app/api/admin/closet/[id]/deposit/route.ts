import { captureDeposit, releaseDeposit } from "@/lib/closet-payments";
import { HttpError, handle } from "@/lib/api";
import { getViewer } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";

/** Admins decide damage reports: keep some or all of the deposit, or release it. */
export async function POST(request: Request, { params }: RouteContext<"/api/admin/closet/[id]/deposit">) {
  return handle(async () => {
    const viewer = await getViewer();
    if (viewer?.role !== "admin") throw new HttpError(403, "Admins only.");
    const { id } = await params;
    const { action, amountCents } = (await request.json()) as { action?: "capture" | "release"; amountCents?: number };
    const db = createAdminClient();
    const { data: co } = await db.from("closet_orders").select("*").eq("id", id).maybeSingle();
    if (!co || co.deposit_status !== "held") throw new HttpError(400, "There's no deposit hold to decide on.");
    if (action === "release") {
      await releaseDeposit(co);
      return { ok: true };
    }
    const amount = Math.round(Number(amountCents));
    if (action !== "capture" || !Number.isInteger(amount) || amount < 50 || amount > co.deposit_cents) {
      throw new HttpError(400, "Enter an amount between $0.50 and the deposit.");
    }
    await captureDeposit(co, amount);
    return { ok: true };
  });
}
