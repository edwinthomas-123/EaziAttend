"use client";

import React, { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { BrandShell } from "@/components/BrandShell";
import { Copy, RefreshCw, Check } from "lucide-react";

interface KioskData {
  branch: {
    id: string;
    name: string;
    geofenceRadiusMeters: number;
    qrRefreshSeconds: number;
    allowStaticQr: boolean;
  };
  branches: Array<{ id: string; name: string }>;
  tokenString: string;
  expiresInSeconds: number;
  refreshSeconds: number;
  staticToken: string | null;
  recentPunches: Array<{
    id: string;
    punchInAt: string | null;
    punchOutAt: string | null;
    lateMinutes: number;
    user: { name: string; employeeCode: string };
  }>;
}

export default function KioskPage() {
  const [user, setUser] = useState<{
    name: string;
    role: string;
    employeeCode: string;
    businessName: string | null;
  } | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [kiosk, setKiosk] = useState<KioskData | null>(null);
  const [qrMode, setQrMode] = useState<"ROTATING" | "STATIC">("ROTATING");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [countdown, setCountdown] = useState<number>(30);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) {
          setUser({
            name: d.user.name,
            role: d.user.role,
            employeeCode: d.user.employeeCode,
            businessName: d.user.business?.name ?? null,
          });
        }
      });
  }, []);

  const fetchQr = useCallback(async () => {
    const url = selectedBranchId
      ? `/api/kiosk/qr?branchId=${selectedBranchId}`
      : "/api/kiosk/qr";
    const res = await fetch(url);
    if (!res.ok) return;
    const data: KioskData = await res.json();
    setKiosk(data);
    setCountdown(data.expiresInSeconds);

    const activeToken =
      qrMode === "STATIC" && data.staticToken
        ? data.staticToken
        : data.tokenString;
    const dataUrl = await QRCode.toDataURL(activeToken, {
      width: 300,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    setQrDataUrl(dataUrl);
  }, [selectedBranchId, qrMode]);

  useEffect(() => {
    fetchQr();
  }, [fetchQr]);

  useEffect(() => {
    if (qrMode === "STATIC") return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchQr();
          return kiosk?.refreshSeconds ?? 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [qrMode, fetchQr, kiosk?.refreshSeconds]);

  function copyPayload() {
    if (!kiosk) return;
    const payload =
      qrMode === "STATIC" && kiosk.staticToken
        ? kiosk.staticToken
        : kiosk.tokenString;
    navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <BrandShell user={user} activePath="/kiosk">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col items-center rounded-2xl border border-[#e2e8f0] bg-white p-8 lg:col-span-7">
          <div className="mb-6 flex w-full items-center justify-between">
            <div>
              <h1 className="font-heading text-lg font-bold text-[#0f172a]">
                Scan to Punch In / Out
              </h1>
              <p className="text-xs text-[#64748b]">
                {kiosk
                  ? `GPS Radius: ${kiosk.branch.geofenceRadiusMeters}m`
                  : "Loading branch..."}
              </p>
            </div>
            {kiosk && kiosk.branches.length > 0 && (
              <select
                value={kiosk.branch.id}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] bg-[#f8f9fb] px-3 py-1.5 text-xs font-semibold text-[#0f172a]"
              >
                {kiosk.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {qrDataUrl ? (
            <div className="rounded-2xl border-2 border-[#1d4ed8] bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="Attendance QR"
                className="h-64 w-64"
              />
            </div>
          ) : (
            <div className="flex h-64 w-64 items-center justify-center rounded-2xl bg-[#f1f5f9] text-xs text-[#64748b]">
              Generating QR...
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {qrMode === "ROTATING" && (
              <span className="font-mono-num rounded-full bg-[#dbeafe] px-3.5 py-1.5 text-xs font-semibold text-[#1e40af]">
                Refreshes in {countdown}s
              </span>
            )}
            <button
              onClick={fetchQr}
              className="flex items-center gap-1 rounded-full border border-[#cbd5e1] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
            {kiosk?.branch.allowStaticQr && (
              <button
                onClick={() =>
                  setQrMode((m) => (m === "ROTATING" ? "STATIC" : "ROTATING"))
                }
                className="rounded-full border border-[#cbd5e1] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#f1f5f9]"
              >
                {qrMode === "ROTATING" ? "Use Static QR" : "Use Rotating QR"}
              </button>
            )}
            <button
              onClick={copyPayload}
              className="flex items-center gap-1 rounded-full bg-[#f1f5f9] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#e2e8f0]"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy JSON"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 lg:col-span-5">
          <h2 className="font-heading mb-4 text-base font-bold text-[#0f172a]">
            Today&apos;s Check-Ins
          </h2>
          <div className="divide-y divide-[#e2e8f0]">
            {kiosk?.recentPunches.length === 0 && (
              <p className="py-8 text-center text-xs text-[#64748b]">
                No punches yet today.
              </p>
            )}
            {kiosk?.recentPunches.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0f172a]">
                    {p.user.name}
                  </div>
                  <div className="font-mono-num text-[11px] text-[#64748b]">
                    {p.user.employeeCode}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-num font-medium text-[#0f172a]">
                    {p.punchInAt
                      ? new Date(p.punchInAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "--"}
                    {p.punchOutAt
                      ? ` → ${new Date(p.punchOutAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : ""}
                  </div>
                  {p.lateMinutes > 0 && (
                    <span className="text-[11px] font-semibold text-[#c2410c]">
                      Late {p.lateMinutes}m
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BrandShell>
  );
}
