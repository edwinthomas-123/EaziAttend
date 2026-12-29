"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, LogOut } from "lucide-react";

interface BrandShellProps {
  user?: {
    name: string;
    role: string;
    employeeCode?: string;
    businessName?: string | null;
  } | null;
  activePath?: string;
  children: React.ReactNode;
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1d4ed8] text-white">
        <CheckCircle2 className="h-4.5 w-4.5" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="font-heading text-base font-bold tracking-tight text-[#0f172a]">
          EaziAttend
        </span>
        {!compact && (
          <span className="rounded-md bg-[#dbeafe] px-1.5 py-0.5 text-[10px] font-semibold text-[#1e40af]">
            by EaziBusiness
          </span>
        )}
      </div>
    </div>
  );
}

export function BrandShell({ user, activePath, children }: BrandShellProps) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fb] text-[#0f172a]">
      <header className="sticky top-0 z-30 border-b border-[#e2e8f0] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href={user?.role === "EMPLOYEE" ? "/employee" : "/dashboard"}>
              <BrandLogo />
            </Link>
            {user?.businessName && (
              <span className="hidden text-xs font-medium text-[#64748b] md:inline">
                / {user.businessName}
              </span>
            )}
          </div>

          {user && (
            <div className="flex items-center gap-3">
              <nav className="hidden items-center gap-1 md:flex">
                {(user.role === "OWNER" || user.role === "MANAGER") && (
                  <>
                    <Link
                      href="/dashboard"
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activePath === "/dashboard"
                          ? "bg-[#dbeafe] text-[#1e40af]"
                          : "text-[#475569] hover:bg-[#f1f5f9]"
                      }`}
                    >
                      Dashboard
                    </Link>
                    <Link
                      href="/kiosk"
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activePath === "/kiosk"
                          ? "bg-[#dbeafe] text-[#1e40af]"
                          : "text-[#475569] hover:bg-[#f1f5f9]"
                      }`}
                    >
                      QR Kiosk
                    </Link>
                  </>
                )}
                {user.role !== "SUPER_ADMIN" && (
                  <Link
                    href="/employee"
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activePath === "/employee"
                        ? "bg-[#dbeafe] text-[#1e40af]"
                        : "text-[#475569] hover:bg-[#f1f5f9]"
                    }`}
                  >
                    My Attendance
                  </Link>
                )}
                {user.role === "SUPER_ADMIN" && (
                  <Link
                    href="/admin"
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activePath === "/admin"
                        ? "bg-[#dbeafe] text-[#1e40af]"
                        : "text-[#475569] hover:bg-[#f1f5f9]"
                    }`}
                  >
                    Tenants
                  </Link>
                )}
              </nav>

              <div className="flex items-center gap-2.5 border-l border-[#e2e8f0] pl-3">
                <span className="hidden text-xs font-medium text-[#475569] sm:inline">
                  {user.name}
                </span>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#64748b] transition hover:bg-[#f1f5f9] hover:text-[#0f172a]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-[#e2e8f0] bg-white py-3 text-center text-[11px] text-[#64748b]">
        EaziAttend <span className="text-[#1e40af] font-medium">by EaziBusiness</span>
      </footer>
    </div>
  );
}
