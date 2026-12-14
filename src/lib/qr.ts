import crypto from 'crypto';

export interface KioskQrPayload {
  token: string;
  code6: string;
  bucket: number;
  stepSeconds: number;
  expiresAtMs: number;
  remainingSeconds: number;
}

export function getTimeBucket(nowMs: number, stepSeconds = 30): number {
  const stepMs = Math.max(10, stepSeconds) * 1000;
  return Math.floor(nowMs / stepMs);
}

function computeDigest(secret: string, bucket: number): Buffer {
  return crypto.createHmac('sha256', secret).update(`CAFEQR:v1:${bucket}`).digest();
}

function digestToCode6(digest: Buffer): string {
  const num = digest.readUInt32BE(0) % 1_000_000;
  return String(num).padStart(6, '0');
}

function digestToSig(digest: Buffer): string {
  return digest.subarray(0, 8).toString('hex');
}

export function generateKioskToken(
  secret: string,
  nowMs: number = Date.now(),
  stepSeconds = 30
): KioskQrPayload {
  const safeStep = Math.max(10, stepSeconds);
  const bucket = getTimeBucket(nowMs, safeStep);
  const digest = computeDigest(secret, bucket);
  const sig = digestToSig(digest);
  const code6 = digestToCode6(digest);
  const expiresAtMs = (bucket + 1) * safeStep * 1000;
  const remainingSeconds = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));

  return {
    token: `CAFEQR.v1.${bucket}.${sig}`,
    code6,
    bucket,
    stepSeconds: safeStep,
    expiresAtMs,
    remainingSeconds,
  };
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies either the full rotating QR token (`CAFEQR.v1.<bucket>.<sig>`)
 * OR the 6-digit rotating kiosk code within +/- windowBuckets (default +/- 1 step).
 */
export function verifyKioskInput(
  secret: string,
  rawInput: string,
  nowMs: number = Date.now(),
  stepSeconds = 30,
  windowBuckets = 1
): { valid: boolean; reason?: string } {
  const input = rawInput.trim();
  if (!input) {
    return { valid: false, reason: 'Thiếu mã QR hoặc mã Kiosk.' };
  }

  const safeStep = Math.max(10, stepSeconds);
  const currentBucket = getTimeBucket(nowMs, safeStep);

  // Case 1: Full QR payload
  if (input.startsWith('CAFEQR.v1.')) {
    const parts = input.split('.');
    if (parts.length !== 4) {
      return { valid: false, reason: 'Định dạng mã QR không hợp lệ.' };
    }
    const bucket = Number(parts[2]);
    const sig = parts[3];
    if (!Number.isInteger(bucket) || Math.abs(currentBucket - bucket) > windowBuckets) {
      return {
        valid: false,
        reason: 'Mã QR đã hết hạn. Vui lòng quét lại mã QR mới nhất trên quầy.',
      };
    }
    const expectedSig = digestToSig(computeDigest(secret, bucket));
    if (!safeEqualString(sig, expectedSig)) {
      return { valid: false, reason: 'Chữ ký mã QR không hợp lệ.' };
    }
    return { valid: true };
  }

  // Case 2: 6-digit numeric fallback code shown on Kiosk
  const digits = input.replace(/\s+/g, '');
  if (/^\d{6}$/.test(digits)) {
    for (let offset = -windowBuckets; offset <= windowBuckets; offset++) {
      const b = currentBucket + offset;
      const expectedCode = digestToCode6(computeDigest(secret, b));
      if (safeEqualString(digits, expectedCode)) {
        return { valid: true };
      }
    }
    return {
      valid: false,
      reason: 'Mã 6 số đã hết hạn hoặc không đúng. Vui lòng xem mã mới trên màn hình quầy.',
    };
  }

  return { valid: false, reason: 'Mã QR không thuộc hệ thống quán.' };
}
