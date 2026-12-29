/**
 * [Aegis SecVault — Offline RFC 6238 TOTP 2FA Engine (Web Crypto HMAC-SHA1)]
 * - Zero external dependencies, 100% client-side offline
 * - Compatible with Google Authenticator, Microsoft Authenticator, Authy
 * - Supports 6-digit TOTP generation, 30s countdown, and +/-1 step clock-skew verification
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLen = 20): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLen));
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function decodeBase32(rawSecret: string): Uint8Array {
  const clean = rawSecret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function generateTotpCode(
  base32Secret: string,
  timestampMs = Date.now(),
  stepSeconds = 30,
): Promise<string> {
  const keyBytes = decodeBase32(base32Secret);
  if (keyBytes.length === 0) throw new Error('Khóa bí mật 2FA (Base32) không hợp lệ.');

  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binCode =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  base32Secret: string,
  userCode: string,
  timestampMs = Date.now(),
  windowSteps = 1,
): Promise<boolean> {
  const cleanCode = userCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = await generateTotpCode(base32Secret, timestampMs + delta * 30_000);
    if (expected === cleanCode) return true;
  }
  return false;
}

export function getTotpRemainingSeconds(timestampMs = Date.now(), stepSeconds = 30): number {
  return stepSeconds - (Math.floor(timestampMs / 1000) % stepSeconds);
}

export function buildOtpAuthUri(secret: string, accountLabel = 'SecVault', issuer = 'AegisXOffice'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountLabel)}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}
