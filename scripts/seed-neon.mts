/**
 * Seeds the Neon database: the first dashboard account and, optionally, the
 * sample assessments the dashboard's demo view shows.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' \
 *   NODE_OPTIONS=--conditions=react-server \
 *   npx tsx --env-file=.env.local scripts/seed-neon.mts [--samples]
 *
 * The password is optional: leave ADMIN_PASSWORD out and one is generated and
 * printed once. Safe to run again. The account is updated in place, and samples
 * are replaced rather than added to, so nothing is duplicated.
 *
 * The first account is a super admin: it sees every company, and can add the
 * rest of the team from Settings > Team.
 */
import { randomBytes } from "node:crypto";
import { hashPassword } from "../lib/auth/hash";
import { query } from "../lib/rmi/pg";
import { buildSamples } from "../lib/rmi/samples";
import { listCompanies, replaceSamples } from "../lib/rmi/store-neon";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error("Set ADMIN_EMAIL to the address the first account should use.");
  process.exit(1);
}

const generated = !process.env.ADMIN_PASSWORD;
const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString("base64url");
if (password.length < 10) {
  console.error("ADMIN_PASSWORD needs at least 10 characters.");
  process.exit(1);
}

const hash = await hashPassword(password);
const { rows } = await query<{ id: string }>(
  `insert into rmi_admins (email, full_name, role, company_id, password_hash, email_confirmed_at)
   values ($1, $2, 'super', 'default', $3, now())
   on conflict (lower(email)) do update
     set password_hash = excluded.password_hash, role = 'super',
         email_confirmed_at = coalesce(rmi_admins.email_confirmed_at, now()),
         failed_sign_ins = 0, locked_until = null
   returning id`,
  [email, process.env.ADMIN_NAME?.trim() || null, hash],
);
console.log(`Account ready: ${email} (super admin, id ${rows[0].id})`);
if (generated) console.log(`Password (shown once): ${password}`);

if (process.argv.includes("--samples")) {
  const companies = await listCompanies();
  const { assessments, responses } = buildSamples(new Date(), companies.map((c) => c.id));
  await replaceSamples(assessments, responses, companies.map((c) => c.id));
  console.log(`Samples loaded: ${assessments.length} assessments, ${responses.length} responses.`);
}
process.exit(0);
