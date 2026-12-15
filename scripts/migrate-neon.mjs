// Applies every file in neon/ to the Neon database, in name order.
// Each file is idempotent (create ... if not exists, add column if not exists),
// so running this again is safe, and each runs in its own transaction.
//
// Usage: node --env-file=.env.local scripts/migrate-neon.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("Set NEON_DATABASE_URL (or DATABASE_URL).");
  process.exit(1);
}

const dir = new URL("../neon/", import.meta.url);
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  for (const file of files) {
    const sql = readFileSync(join(dir.pathname.replace(/^\/([A-Za-z]:)/, "$1"), file), "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("commit");
      console.log(`applied  ${file}`);
    } catch (err) {
      await client.query("rollback").catch(() => undefined);
      console.error(`FAILED   ${file}: ${err.message}`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}
