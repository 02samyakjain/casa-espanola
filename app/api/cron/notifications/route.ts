import { NextResponse } from "next/server";
import { dispatchPending } from "@/lib/notify-dispatch";
/** Retry sweep for queued WhatsApp/email. Run as often as your plan allows (messages are also sent right after they are queued). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET; if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await dispatchPending(100));
}
