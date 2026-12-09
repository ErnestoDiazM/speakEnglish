import { normalizeClientIp } from './client-tracker';

describe('normalizeClientIp', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::ffff:cb00:7107', '203.0.113.7'],
    ['0:0:0:0:0:ffff:1.2.3.4', '1.2.3.4'],
  ])('keeps IPv4 (%s) as %s', (input, expected) => {
    expect(normalizeClientIp(input)).toBe(expected);
  });

  it('groups IPv6 addresses of the same /64 together', () => {
    const a = normalizeClientIp('2001:db8:abcd:12::1');
    const b = normalizeClientIp('2001:db8:abcd:12:ffff:ffff:ffff:ffff');
    expect(a).toBe('2001:db8:abcd:12::/64');
    expect(b).toBe(a);
  });

  it('separates different /64 prefixes', () => {
    expect(normalizeClientIp('2001:db8:abcd:12::1')).not.toBe(
      normalizeClientIp('2001:db8:abcd:13::1'),
    );
  });

  it('handles compressed and zone-scoped IPv6', () => {
    expect(normalizeClientIp('::1')).toBe('0:0:0:0::/64');
    expect(normalizeClientIp('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  });

  it('falls back for missing or unparseable values', () => {
    expect(normalizeClientIp(undefined)).toBe('unknown');
    expect(normalizeClientIp('not-an-ip')).toBe('not-an-ip');
  });
});
