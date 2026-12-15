import { NextResponse } from "next/server";
import { requirePayment, tiers } from "@/lib/rmi/settings";

export const runtime = "nodejs";
// Read per request: an admin can flip the switch at any time.
export const dynamic = "force-dynamic";

/** What the public pricing cards need to know. Nothing secret lives here. */
export async function GET() {
  const { value } = await requirePayment();
  const plans = (await tiers()).map((t) => ({
    id: t.id,
    name: t.name,
    price: t.price,
    amount: t.amount,
    currency: t.currency,
    cadence: t.cadence,
    summary: t.summary,
    featured: Boolean(t.featured),
  }));
  return NextResponse.json(
    { paymentRequired: value, tiers: plans },
    { headers: { "cache-control": "no-store" } },
  );
}
