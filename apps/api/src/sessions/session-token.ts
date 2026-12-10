import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

/** 32 random bytes (256 bits) as base64url: 43 URL- and header-safe characters. */
export function generateSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/**
 * SHA-256 (hex) of the token, the only form stored. No salt or slow hash: the token has 256 bits
 * of entropy, so there is nothing to brute-force or look up in a rainbow table.
 */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
