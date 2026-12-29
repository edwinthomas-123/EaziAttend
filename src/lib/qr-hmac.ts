import crypto from "crypto";

export interface QrTokenPayload {
  v: 1;
  mode: "ROTATING" | "STATIC";
  businessId: string;
  branchId: string;
  bucket?: number;
  nonce?: string;
  sig: string;
}

/**
 * Generates an expiring HMAC-SHA256 signed QR payload for a branch.
 * Bucket = Math.floor(nowMs / (refreshSeconds * 1000)).
 */
export function generateRotatingQrToken(params: {
  businessId: string;
  branchId: string;
  hmacSecret: string;
  refreshSeconds?: number;
  nowMs?: number;
}): { tokenString: string; payload: QrTokenPayload; expiresInSeconds: number } {
  const refreshSeconds = Math.max(15, Math.min(120, params.refreshSeconds ?? 30));
  const nowMs = params.nowMs ?? Date.now();
  const bucketMs = refreshSeconds * 1000;
  const bucket = Math.floor(nowMs / bucketMs);
  const nonce = crypto.randomBytes(4).toString("hex");

  const data = `ROTATING:${params.businessId}:${params.branchId}:${bucket}:${nonce}`;
  const sig = crypto
    .createHmac("sha256", params.hmacSecret)
    .update(data)
    .digest("hex")
    .slice(0, 24);

  const payload: QrTokenPayload = {
    v: 1,
    mode: "ROTATING",
    businessId: params.businessId,
    branchId: params.branchId,
    bucket,
    nonce,
    sig,
  };

  const elapsedInBucketMs = nowMs % bucketMs;
  const expiresInSeconds = Math.max(
    1,
    Math.ceil((bucketMs - elapsedInBucketMs) / 1000)
  );

  return {
    tokenString: JSON.stringify(payload),
    payload,
    expiresInSeconds,
  };
}

/**
 * Generates a static shop QR payload (signed with HMAC so it cannot be forged,
 * and requires strict GPS geofencing when scanned).
 */
export function generateStaticQrToken(params: {
  businessId: string;
  branchId: string;
  hmacSecret: string;
}): string {
  const data = `STATIC:${params.businessId}:${params.branchId}`;
  const sig = crypto
    .createHmac("sha256", params.hmacSecret)
    .update(data)
    .digest("hex")
    .slice(0, 24);

  const payload: QrTokenPayload = {
    v: 1,
    mode: "STATIC",
    businessId: params.businessId,
    branchId: params.branchId,
    sig,
  };

  return JSON.stringify(payload);
}

export interface VerifyQrResult {
  valid: boolean;
  reason?: string;
  mode?: "ROTATING" | "STATIC";
  branchId?: string;
}

/**
 * Verifies a scanned QR token string against the branch's business HMAC secret.
 * Allows +/- 1 time bucket tolerance for rotating tokens to handle minor scan/network lag.
 */
export function verifyQrToken(params: {
  tokenString: string;
  expectedBusinessId: string;
  hmacSecret: string;
  refreshSeconds?: number;
  allowStaticQr?: boolean;
  nowMs?: number;
}): VerifyQrResult {
  let parsed: QrTokenPayload;
  try {
    parsed = JSON.parse(params.tokenString) as QrTokenPayload;
  } catch {
    return { valid: false, reason: "Invalid QR format. Please scan an EaziAttend QR code." };
  }

  if (!parsed || parsed.v !== 1 || !parsed.branchId || !parsed.sig) {
    return { valid: false, reason: "Unrecognized QR payload." };
  }

  if (parsed.businessId !== params.expectedBusinessId) {
    return { valid: false, reason: "QR code belongs to a different business." };
  }

  if (parsed.mode === "STATIC") {
    if (!params.allowStaticQr) {
      return { valid: false, reason: "Static shop QR is disabled for this branch." };
    }
    const data = `STATIC:${parsed.businessId}:${parsed.branchId}`;
    const expectedSig = crypto
      .createHmac("sha256", params.hmacSecret)
      .update(data)
      .digest("hex")
      .slice(0, 24);

    if (!timingSafeEqualHex(parsed.sig, expectedSig)) {
      return { valid: false, reason: "Invalid static QR signature." };
    }
    return { valid: true, mode: "STATIC", branchId: parsed.branchId };
  }

  if (parsed.mode === "ROTATING") {
    if (typeof parsed.bucket !== "number" || !parsed.nonce) {
      return { valid: false, reason: "Missing rotating QR timestamp." };
    }

    const refreshSeconds = Math.max(15, Math.min(120, params.refreshSeconds ?? 30));
    const nowMs = params.nowMs ?? Date.now();
    const currentBucket = Math.floor(nowMs / (refreshSeconds * 1000));

    if (Math.abs(currentBucket - parsed.bucket) > 1) {
      return {
        valid: false,
        reason: "QR code expired. Please scan the fresh code on the kiosk screen.",
      };
    }

    const data = `ROTATING:${parsed.businessId}:${parsed.branchId}:${parsed.bucket}:${parsed.nonce}`;
    const expectedSig = crypto
      .createHmac("sha256", params.hmacSecret)
      .update(data)
      .digest("hex")
      .slice(0, 24);

    if (!timingSafeEqualHex(parsed.sig, expectedSig)) {
      return { valid: false, reason: "Invalid QR signature." };
    }

    return { valid: true, mode: "ROTATING", branchId: parsed.branchId };
  }

  return { valid: false, reason: "Unsupported QR mode." };
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}
