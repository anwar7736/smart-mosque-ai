import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = randomBytes(20);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let secret = '';
  for (let offset = 0; offset < bits.length; offset += 5) {
    secret += BASE32[Number.parseInt(bits.slice(offset, offset + 5).padEnd(5, '0'), 2)];
  }
  return secret;
}

export function verifyTotp(secret: string, code: string, timestamp = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = decodeBase32(secret);
  if (!key.length) return false;
  const counter = Math.floor(timestamp / 30_000);
  const supplied = Buffer.from(code);

  for (let drift = -1; drift <= 1; drift += 1) {
    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(BigInt(counter + drift));
    const digest = createHmac('sha1', key).update(message).digest();
    const offset = digest[digest.length - 1] & 0x0f;
    const binary = digest.readUInt32BE(offset) & 0x7fffffff;
    const expected = Buffer.from(String(binary % 1_000_000).padStart(6, '0'));
    if (timingSafeEqual(expected, supplied)) return true;
  }
  return false;
}

function decodeBase32(value: string): Buffer {
  const normalized = value.toUpperCase().replace(/=+$/, '');
  if (!/^[A-Z2-7]+$/.test(normalized)) return Buffer.alloc(0);
  let bits = '';
  for (const character of normalized) {
    bits += BASE32.indexOf(character).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}
