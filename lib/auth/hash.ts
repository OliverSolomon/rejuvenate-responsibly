import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Password hashing for dashboard accounts: salted scrypt, in a format that
 * records its own cost so it can be raised later without breaking old hashes.
 * Kept free of anything framework specific so scripts can use it too.
 */

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password, salt, SCRYPT.keylen, options, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

/** `s1$N$r$p$salt$hash`, so the cost can be raised later without breaking old hashes. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["s1", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  // Always do the same work, so a missing account takes as long as a wrong password.
  const parts = (stored ?? "").split("$");
  const valid = parts.length === 6 && parts[0] === "s1";
  const [, n, r, p, saltB64, hashB64] = valid ? parts : ["", "", "", "", "", ""];
  const salt = valid ? Buffer.from(saltB64, "base64") : randomBytes(16);
  const expected = valid ? Buffer.from(hashB64, "base64") : randomBytes(SCRYPT.keylen);

  const key = await scrypt(password, salt, {
    N: valid ? Number(n) : SCRYPT.N,
    r: valid ? Number(r) : SCRYPT.r,
    p: valid ? Number(p) : SCRYPT.p,
  });
  return valid && key.length === expected.length && timingSafeEqual(key, expected);
}
