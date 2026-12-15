/**
 * Shared by the proxy and the server, so it holds nothing but plain values.
 * The cookie carries a random session token; what it unlocks is decided by a
 * row in the database, not by anything in the cookie itself.
 */
export const SESSION_COOKIE = "rmi_session";

/** How long a sign-in lasts without being used again. */
export const SESSION_DAYS = 30;

/** Failed passwords in a row before an account is locked, and for how long. */
export const MAX_FAILED_SIGN_INS = 5;
export const LOCK_MINUTES = 15;

/** An invitation or reset link works once and expires after this long. */
export const TOKEN_HOURS = 72;
