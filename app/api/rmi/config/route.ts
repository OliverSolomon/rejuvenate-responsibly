import { NextResponse } from "next/server";
import { companyBySlug } from "@/lib/rmi/store";
import { requirePayment, scoringFor, tiers } from "@/lib/rmi/settings";

export const runtime = "nodejs";
// Read per request: an admin can flip the switch at any time.
export const dynamic = "force-dynamic";

/** What the public pricing cards need to know. Nothing secret lives here. */
export async function GET(request: Request) {
  // The scoring rules are per company, so the form scores with the ones that will be kept.
  const slug = new URL(request.url).searchParams.get("c")?.trim().toLowerCase();
  const company = slug ? await companyBySlug(slug).catch(() => null) : null;
  const scoring = await scoringFor(company?.active ? company.id : "default");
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
    { paymentRequired: value, tiers: plans, scoring },
    { headers: { "cache-control": "no-store" } },
  );
}
