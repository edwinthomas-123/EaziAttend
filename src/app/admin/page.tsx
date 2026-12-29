"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BrandShell } from "@/components/BrandShell";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: "FREE" | "STARTER" | "PRO";
  status: "ACTIVE" | "TRIAL" | "SUSPENDED";
  monthlyFee: number;
  _count: { users: number; branches: number };
}

export default function SuperAdminPage() {
  const [user, setUser] = useState<{
    name: string;
    role: string;
    employeeCode: string;
  } | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  const loadTenants = useCallback(async () => {
    const [meRes, tRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/admin/tenants"),
    ]);
    if (meRes.ok) setUser((await meRes.json()).user);
    if (tRes.ok) setTenants((await tRes.json()).businesses || []);
  }, []);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  async function updateTenant(
    id: string,
    patch: { plan?: string; status?: string; monthlyFee?: number }
  ) {
    await fetch("/api/admin/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    await loadTenants();
  }

  const totalMrr = tenants
    .filter((t) => t.status === "ACTIVE")
    .reduce((sum, t) => sum + t.monthlyFee, 0);

  return (
    <BrandShell
      user={user ? { ...user, businessName: "EaziBusiness SaaS" } : null}
      activePath="/admin"
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#64748b]">Businesses</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#0f172a]">
            {tenants.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#64748b]">Active MRR</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#1d4ed8]">
            ₹{totalMrr.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
        <h1 className="font-heading mb-4 text-base font-bold text-[#0f172a]">
          Tenant Businesses
        </h1>
        <div className="divide-y divide-[#e2e8f0] text-xs">
          {tenants.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <div className="font-semibold text-[#0f172a]">{t.name}</div>
                <div className="font-mono-num text-[11px] text-[#64748b]">
                  {t._count.users} staff • {t._count.branches} branch(es)
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={t.plan}
                  onChange={(e) => {
                    const plan = e.target.value;
                    const fee =
                      plan === "PRO" ? 999 : plan === "STARTER" ? 499 : 0;
                    updateTenant(t.id, { plan, monthlyFee: fee });
                  }}
                  className="rounded-xl border border-[#cbd5e1] px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="FREE">FREE (₹0)</option>
                  <option value="STARTER">STARTER (₹499)</option>
                  <option value="PRO">PRO (₹999)</option>
                </select>
                <select
                  value={t.status}
                  onChange={(e) =>
                    updateTenant(t.id, { status: e.target.value })
                  }
                  className={`rounded-xl border px-2.5 py-1 text-xs font-semibold ${
                    t.status === "ACTIVE"
                      ? "border-[#cbd5e1] bg-[#dbeafe] text-[#1e40af]"
                      : t.status === "SUSPENDED"
                      ? "border-red-200 bg-[#fee2e2] text-[#dc2626]"
                      : "border-[#cbd5e1] bg-[#fff7ed] text-[#c2410c]"
                  }`}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIAL">TRIAL</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </BrandShell>
  );
}
