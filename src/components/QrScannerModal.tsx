"use client";

import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  Camera,
  MapPin,
  ShieldCheck,
  Smartphone,
  X,
  AlertTriangle,
} from "lucide-react";
import {
  compressImageToDataUrl,
  getOrCreateDeviceId,
} from "@/lib/device-fingerprint";

interface QrScannerModalProps {
  action: "PUNCH_IN" | "PUNCH_OUT";
  requireSelfie?: boolean;
  onClose: () => void;
  onSuccess: (result: { distanceMeters?: number }) => void;
}

export function QrScannerModal({
  action,
  requireSelfie = false,
  onClose,
  onSuccess,
}: QrScannerModalProps) {
  const [status, setStatus] = useState<string>("Initializing camera & GPS...");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deviceId, setDeviceId] = useState<string>("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [manualToken, setManualToken] = useState("");
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [showSelfieStep, setShowSelfieStep] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const selfieVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let mounted = true;

    async function init() {
      const devId = await getOrCreateDeviceId();
      if (mounted) setDeviceId(devId);

      // Acquire GPS
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (mounted) {
              setCoords({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              });
              setStatus("GPS locked. Point camera at Kiosk QR code.");
            }
          },
          () => {
            if (mounted) {
              setError(
                "Location permission denied. Enable GPS to verify shop geofence."
              );
            }
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      } else {
        setError("Geolocation is not supported on this device.");
      }

      // Start QR scanner
      try {
        const scanner = new Html5Qrcode("ea-qr-reader");
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            handleScannedToken(decodedText, devId);
          },
          () => {}
        );
      } catch {
        if (mounted) {
          setStatus(
            "Camera unavailable on this device. You can paste a QR payload below to test."
          );
        }
      }
    }

    init();

    return () => {
      mounted = false;
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .then(() => scannerRef.current?.clear())
          .catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitPunch(
    token: string,
    devId: string,
    lat: number,
    lng: number,
    selfie?: string | null
  ) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/attendance/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          qrToken: token,
          latitude: lat,
          longitude: lng,
          deviceId: devId,
          selfieDataUrl: selfie ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Punch failed.");
        setSubmitting(false);
        return;
      }
      onSuccess({ distanceMeters: data.distanceMeters });
    } catch {
      setError("Network error while recording punch.");
      setSubmitting(false);
    }
  }

  async function handleScannedToken(token: string, devId: string) {
    if (submitting) return;
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
    }

    if (!coords) {
      setError("Waiting for GPS coordinates... Please allow location access.");
      return;
    }

    if (requireSelfie && action === "PUNCH_IN" && !selfieDataUrl) {
      setManualToken(token);
      setShowSelfieStep(true);
      startSelfieCamera();
      return;
    }

    await submitPunch(token, devId, coords.lat, coords.lng, selfieDataUrl);
  }

  async function startSelfieCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      if (selfieVideoRef.current) {
        selfieVideoRef.current.srcObject = stream;
      }
    } catch {
      setError("Front camera unavailable for selfie verification.");
    }
  }

  function captureSelfieAndSubmit() {
    if (!selfieVideoRef.current || !coords) return;
    const compressed = compressImageToDataUrl(selfieVideoRef.current);
    setSelfieDataUrl(compressed);
    const stream = selfieVideoRef.current.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    submitPunch(manualToken, deviceId, coords.lat, coords.lng, compressed);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3">
          <div>
            <h3 className="font-heading text-base font-bold text-[#0f172a]">
              {action === "PUNCH_IN" ? "Scan QR to Punch In" : "Scan QR to Punch Out"}
            </h3>
            <p className="text-xs text-[#64748b]">
              Anti-Proxy: HMAC QR + GPS Geofence + Bound Device
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748b] hover:bg-white hover:text-[#0f172a]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {/* Security status pills */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                coords
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b]"
              }`}
            >
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-mono-num">
                {coords
                  ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                  : "Locating GPS..."}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] px-2.5 py-1.5 text-[#475569]">
              <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1d4ed8]" />
              <span className="truncate font-mono-num">
                {deviceId || "Binding..."}
              </span>
            </div>
          </div>

          {!showSelfieStep ? (
            <>
              <div
                id="ea-qr-reader"
                className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-slate-950"
              />
              <p className="text-center text-xs text-[#475569]">{status}</p>
            </>
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-black">
                <video
                  ref={selfieVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-56 w-full object-cover"
                />
              </div>
              <button
                onClick={captureSelfieAndSubmit}
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1d4ed8] py-2.5 text-sm font-semibold text-white hover:bg-[#2563eb] disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                {submitting ? "Verifying..." : "Capture Selfie & Punch In"}
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-[#fee2e2] p-3 text-xs text-[#dc2626]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Fallback manual QR payload input for desktop/testing */}
          {!showSelfieStep && (
            <div className="border-t border-[#e2e8f0] pt-3">
              <label className="mb-1 block text-[11px] font-medium text-[#64748b]">
                Desktop / Demo Testing: Paste Kiosk QR JSON
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder='{"v":1,"mode":"ROTATING",...}'
                  className="flex-1 rounded-lg border border-[#cbd5e1] px-2.5 py-1.5 font-mono-num text-xs focus:border-[#1d4ed8] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!manualToken || !coords || submitting}
                  onClick={() =>
                    coords &&
                    handleScannedToken(manualToken, deviceId)
                  }
                  className="flex items-center gap-1 rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563eb] disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verify
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
