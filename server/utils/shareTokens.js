import crypto from 'node:crypto';

export const MIN_EXPIRES_IN_DAYS = 1;
export const MAX_EXPIRES_IN_DAYS = 90;
export const DEFAULT_EXPIRES_IN_DAYS = 14;

const TOKEN_FORMAT_RE = /^[A-Za-z0-9_-]{32,64}$/;

/**
 * Generates a cryptographically strong 256-bit base64url share token.
 * Raw tokens must be returned ONLY once on creation and never logged or stored.
 */
export function generateShareToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Computes the SHA-256 hex digest stored in `public.share_links.token_hash`.
 */
export function hashShareToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken), 'utf8').digest('hex');
}

/**
 * Validates token format before hashing or querying the database.
 */
export function isValidTokenFormat(rawToken) {
  return typeof rawToken === 'string' && TOKEN_FORMAT_RE.test(rawToken);
}

/**
 * Computes a mandatory finite UTC expiration timestamp from `expiresInDays`.
 * Strictly rejects null, non-numeric, fractional, <=0, or >90 values (never clamps).
 * Missing (`undefined`) input defaults to `DEFAULT_EXPIRES_IN_DAYS` (14 days).
 */
export function computeExpiresAt(expiresInDays = DEFAULT_EXPIRES_IN_DAYS, nowMs = Date.now()) {
  if (
    expiresInDays === null ||
    typeof expiresInDays !== 'number' ||
    !Number.isFinite(expiresInDays) ||
    !Number.isInteger(expiresInDays)
  ) {
    throw new RangeError(
      `expiresInDays must be an integer between ${MIN_EXPIRES_IN_DAYS} and ${MAX_EXPIRES_IN_DAYS}.`
    );
  }
  if (expiresInDays < MIN_EXPIRES_IN_DAYS || expiresInDays > MAX_EXPIRES_IN_DAYS) {
    throw new RangeError(
      `expiresInDays must be between ${MIN_EXPIRES_IN_DAYS} and ${MAX_EXPIRES_IN_DAYS}.`
    );
  }
  return new Date(nowMs + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
}
