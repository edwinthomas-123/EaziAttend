"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/BrandShell";

const DEMO_ACCOUNTS = [
  { label: "Owner", email: "owner@sharmaelectronics.in", pass: "Demo@123" },
  { label: "Manager", email: "manager@sharmaelectronics.in", pass: "Demo@123" },
  { label: "Employee", email: "amit@sharmaelectronics.in", pass: "Demo@123" },
  { label: "Super Admin", email: "superadmin@eaziattend.in", pass: "Admin@123" },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [branchName, setBranchName] = useState("Main Shop");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function doLogin(loginEmail: string, loginPass: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        setLoading(false);
        return;
      }
      const role = data.user?.role;
      if (role === "SUPER_ADMIN") router.push("/admin");
      else if (role === "EMPLOYEE") router.push("/employee");
      else router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "LOGIN") {
      await doLogin(email, password);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          ownerName,
          email,
          password,
          phone,
          branchName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error during registration.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fb] px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <p className="mt-2 text-xs text-[#64748b]">
            Staff Attendance, Leave &amp; Auto-Salary
          </p>
        </div>

        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[#f1f5f9] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("LOGIN");
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === "LOGIN"
                  ? "bg-white text-[#0f172a]"
                  : "text-[#64748b] hover:text-[#0f172a]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("REGISTER");
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === "REGISTER"
                  ? "bg-white text-[#0f172a]"
                  : "text-[#64748b] hover:text-[#0f172a]"
              }`}
            >
              New Business
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "REGISTER" && (
              <>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Business / Shop Name"
                  className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your Name"
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Main Branch"
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
                  />
                </div>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
                />
              </>
            )}

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
            />

            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm focus:border-[#1d4ed8] focus:outline-none"
            />

            {error && (
              <div className="rounded-xl bg-[#fee2e2] px-3 py-2 text-xs font-medium text-[#dc2626]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#1d4ed8] py-2.5 text-sm font-semibold text-white transition hover:bg-[#2563eb] disabled:opacity-60"
            >
              {loading
                ? "Signing in..."
                : mode === "LOGIN"
                ? "Sign In"
                : "Create Workspace"}
            </button>
          </form>

          <div className="mt-4 border-t border-[#e2e8f0] pt-4">
            <a
              href={`${process.env.NEXT_PUBLIC_EAZIHUB_URL || "http://localhost:3014"}/?app=eaziattend`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B5374] py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5374]/90"
            >
              Sign in with WhatsApp (Reverse OTP)
            </a>
            <p className="mt-2 text-center text-[11px] text-[#64748b]">
              Own a business?{" "}
              <a href={`${process.env.NEXT_PUBLIC_EAZIHUB_URL || "http://localhost:3014"}/onboarding`} className="underline">
                Create owner account
              </a>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
          <p className="mb-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
            Quick Demo Login
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => {
                  setMode("LOGIN");
                  setEmail(acc.email);
                  setPassword(acc.pass);
                  doLogin(acc.email, acc.pass);
                }}
                className="rounded-xl border border-[#e2e8f0] bg-[#f8f9fb] py-2 text-xs font-semibold text-[#0f172a] transition hover:border-[#1d4ed8] hover:bg-[#dbeafe] hover:text-[#1e40af]"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-[11px] text-[#64748b]">
          EaziAttend • <span className="font-medium text-[#1e40af]">by EaziBusiness</span>
        </p>
      </div>
    </div>
  );
}
