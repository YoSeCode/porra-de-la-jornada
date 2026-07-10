"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Users, Trophy, Flag,
  Calendar, BarChart2, Settings, ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";

const adminNavItems = [
  { href: "/admin",             icon: LayoutDashboard, label: "Dashboard",      exact: true },
  { href: "/admin/usuarios",    icon: Users,           label: "Usuarios" },
  { href: "/admin/porras",      icon: Trophy,          label: "Porras" },
  { href: "/admin/competiciones",icon: Flag,           label: "Competiciones" },
  { href: "/admin/jornadas",    icon: Calendar,        label: "Jornadas" },
  { href: "/admin/estadisticas",icon: BarChart2,       label: "Estadísticas" },
  { href: "/admin/ajustes",     icon: Settings,        label: "Ajustes" },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-full w-60 flex-col bg-surface-card border-r border-surface-border">
      {/* Header */}
      <div className="flex h-16 items-center gap-2 px-5 border-b border-surface-border">
        <span className="text-sm font-bold text-yellow-400">Panel de Admin</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {adminNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-yellow-500/15 text-yellow-400 font-medium"
                  : "text-gray-400 hover:bg-surface-hover hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Back to app */}
      <div className="border-t border-surface-border p-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-400 hover:bg-surface-hover hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Volver a la app
        </Link>
      </div>
    </aside>
  );
}
