import { NextResponse } from "next/server";
import { sendReminders } from "@/lib/notify";

/** Vercel Cron calls this once a day (see vercel.json) to send tomorrow's reminders. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await sendReminders());
}
