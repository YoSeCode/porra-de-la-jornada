"use client";

import { Menu, Bell, Search } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { useUIStore } from "@/store/ui.store";
import { useAuthStore } from "@/store/auth.store";
import { useNotificationsStore } from "@/store/notifications.store";

export function AppTopbar() {
  const { toggleSidebar } = useUIStore();
  const { profile } = useAuthStore();
  const { unreadCount } = useNotificationsStore();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-surface-border bg-surface/80 backdrop-blur-md px-4 lg:px-6">
      {/* Mobile menu toggle */}
      <button
        onClick={toggleSidebar}
        className="lg:hidden text-gray-400 hover:text-white transition-colors"
        aria-label="Abrir menú"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Search (placeholder) */}
      <div className="flex-1 max-w-md">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
          <input
            type="search"
            placeholder="Buscar porras, amigos..."
            className="w-full rounded-lg bg-surface-hover border border-surface-border pl-9 pr-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="ml-auto flex items-center gap-3">
        {/* Notifications bell */}
        <Link
          href="/notificaciones"
          className="relative text-gray-400 hover:text-white transition-colors"
          aria-label="Notificaciones"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-[9px] font-bold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>

        {/* Profile avatar */}
        <Link href="/perfil">
          <Avatar
            src={profile?.avatar_url}
            name={profile?.display_name ?? profile?.username ?? ""}
            size="sm"
          />
        </Link>
      </div>
    </header>
  );
}
