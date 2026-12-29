"use client";

const DEVICE_STORAGE_KEY = "eaziattend_bound_device_id";

/**
 * Generates or retrieves a stable device fingerprint ID for anti-proxy attendance.
 * Combines a persisted random UUID with stable browser/device signals.
 */
export async function getOrCreateDeviceId(): Promise<string> {
  if (typeof window === "undefined") return "server-unknown";

  let stored = localStorage.getItem(DEVICE_STORAGE_KEY);
  if (stored && stored.startsWith("EA-DEV-")) {
    return stored;
  }

  const signals = [
    navigator.userAgent,
    navigator.language,
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    String(navigator.hardwareConcurrency || 4),
  ].join("|");

  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(signals + "|" + crypto.randomUUID())
  );
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16)
    .toUpperCase();

  stored = `EA-DEV-${hashHex}`;
  localStorage.setItem(DEVICE_STORAGE_KEY, stored);
  return stored;
}

/**
 * Compresses a webcam/selfie image dataURL into a tiny JPEG (<30KB) for low-cost DB storage.
 */
export function compressImageToDataUrl(
  videoOrCanvas: HTMLVideoElement,
  maxWidth = 240
): string {
  const canvas = document.createElement("canvas");
  const ratio = videoOrCanvas.videoHeight / (videoOrCanvas.videoWidth || 1);
  canvas.width = maxWidth;
  canvas.height = Math.round(maxWidth * (ratio || 0.75));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(videoOrCanvas, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.55);
}
