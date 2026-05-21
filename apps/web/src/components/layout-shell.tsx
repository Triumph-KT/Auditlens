"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  ScanLine,
  LayoutDashboard,
  Settings,
  Package,
  Calendar,
  LineChart,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "./ui";
import { config } from "@/lib/config";

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const { session, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  if (!session) return <>{children}</>;

  const { user } = session;
  const isAssistant = user.tier === "assistant";
  const canDashboard = user.tier === "supervisor" || user.tier === "it_admin";

  const nav = [
    { href: "/desk", label: "Audit Desk", icon: ScanLine, show: true },
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      show: canDashboard,
    },
    {
      href: "/supervisor/inventory",
      label: "Inventory",
      icon: Package,
      show: canDashboard,
    },
    {
      href: "/supervisor/reservations",
      label: "Reservations",
      icon: Calendar,
      show: canDashboard,
    },
    {
      href: "/supervisor/timeline",
      label: "Timeline",
      icon: LineChart,
      show: canDashboard,
    },
    {
      href: "/supervisor/staff",
      label: "Staff",
      icon: Settings,
      show: canDashboard,
    },
    {
      href: "/supervisor/patron-requests",
      label: "Patron request",
      icon: Settings,
      show: canDashboard,
    },
    {
      href: "/admin",
      label: "Admin",
      icon: Settings,
      show: user.tier === "it_admin",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href={isAssistant ? "/desk" : "/dashboard"} className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white font-bold">
                AL
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{config.appName}</div>
                <div className="text-xs text-slate-500">{user.clientName}</div>
              </div>
            </Link>
            <nav className="hidden items-center gap-1 md:flex">
              {nav
                .filter((n) => n.show)
                .map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                        active
                          ? "bg-brand-50 text-brand-700"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <Icon size={16} />
                      {item.label}
                    </Link>
                  );
                })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-sm">
              <div className="font-medium text-slate-900">{user.displayName}</div>
              <div className="text-xs capitalize text-slate-500">{user.tier.replace("_", " ")}</div>
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              aria-label="Sign out"
            >
              <LogOut size={18} />
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
