import { verifyTotp } from './totp';

describe('verifyTotp', () => {
  it('accepts the RFC 6238 SHA-1 test vector', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    expect(verifyTotp(secret, '287082', 59_000)).toBe(true);
  });

  it('rejects malformed or incorrect codes', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    expect(verifyTotp(secret, '12345', 59_000)).toBe(false);
    expect(verifyTotp(secret, '287083', 59_000)).toBe(false);
  });
});
