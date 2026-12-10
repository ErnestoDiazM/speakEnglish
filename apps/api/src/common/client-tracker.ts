import { createHmac } from 'node:crypto';
import { isIPv6 } from 'node:net';

const IPV6_HEXTETS = 8;
const IPV4_MAPPED_PREFIX_HEXTETS = 5;
const IPV4_MAPPED_MARKER = 0xffff;
const PREFIX_HEXTETS = 4; // /64

/** Expands an IPv6 literal to 8 numeric groups, or null when it is not a valid IPv6. */
function toHextets(ip: string): number[] | null {
  const address = ip.split('%')[0] ?? ip; // drop the zone id (fe80::1%eth0)
  if (!isIPv6(address)) {
    return null;
  }
  const [head = '', tail] = address.split('::');
  const parse = (part: string): number[] =>
    part === '' ? [] : part.split(':').flatMap(parseGroup);
  const left = parse(head);
  const right = tail === undefined ? [] : parse(tail);
  const gap =
    tail === undefined ? [] : Array<number>(IPV6_HEXTETS - left.length - right.length).fill(0);
  return [...left, ...gap, ...right];
}

/** A group is hex ("ffff") or an embedded dotted IPv4 ("1.2.3.4" = two groups). */
function parseGroup(group: string): number[] {
  if (!group.includes('.')) {
    return [parseInt(group, 16)];
  }
  const [a = 0, b = 0, c = 0, d = 0] = group.split('.').map(Number);
  return [(a << 8) | b, (c << 8) | d];
}

function toIpv4(high: number, low: number): string {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
}

/**
 * Key that identifies "one client" for rate limiting and concurrency: IPv4 as is, IPv4-mapped
 * IPv6 (::ffff:a.b.c.d) as IPv4, and any other IPv6 grouped by its /64 prefix (a single
 * subscriber owns a whole /64, so per-address keys would be trivially bypassed).
 */
export function normalizeClientIp(ip: string | undefined): string {
  if (!ip) {
    return 'unknown';
  }
  const hextets = toHextets(ip);
  if (!hextets) {
    return ip;
  }
  const mapped =
    hextets.slice(0, IPV4_MAPPED_PREFIX_HEXTETS).every((h) => h === 0) &&
    hextets[IPV4_MAPPED_PREFIX_HEXTETS] === IPV4_MAPPED_MARKER;
  if (mapped) {
    return toIpv4(hextets[6] ?? 0, hextets[7] ?? 0);
  }
  return `${hextets
    .slice(0, PREFIX_HEXTETS)
    .map((h) => h.toString(16))
    .join(':')}::/64`;
}

const CLIENT_HASH_HEX_CHARS = 16;

/**
 * Id of a client key (see normalizeClientIp) for storage: the database never holds the IP in
 * clear. HMAC-SHA256 with a server secret (so a leaked table cannot be reversed by brute-forcing
 * the IPv4 space), truncated to 16 hex characters.
 */
export function hashClientKey(clientKey: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(clientKey)
    .digest('hex')
    .slice(0, CLIENT_HASH_HEX_CHARS);
}
