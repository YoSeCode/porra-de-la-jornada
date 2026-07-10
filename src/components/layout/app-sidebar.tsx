"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Trophy, LayoutDashboard, Users, Bell, User,
  LogOut, Settings, Crown, ChevronLeft, Plus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui.store";
import { useNotificationsStore } from "@/store/notifications.store";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

const navItems = [
  { href: "/dashboard",     icon: LayoutDashboard, label: "Dashboard" },
  { href: "/mis-porras",    icon: Trophy,           label: "Mis Porras" },
  { href: "/amigos",        icon: Users,            label: "Amigos" },
  { href: "/notificaciones",icon: Bell,             label: "Notificaciones", showBadge: true },
  { href: "/perfil",        icon: User,             label: "Mi Perfil" },
  { href: "/ajustes",       icon: Settings,         label: "Ajustes" },
];

export function AppSidebar() {
  const pathname = usePathname();
  const { profile, signOut } = useAuthStore();
  const { sidebarOpen, setSidebarOpen } = useUIStore();
  const { unreadCount } = useNotificationsStore();
  const router = useRouter();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    signOut();
    router.push("/");
  };

  return (
    <>
      {/* Overlay (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 z-40 flex h-full w-64 flex-col bg-surface-card border-r border-surface-border transition-transform duration-300",
          "lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Logo */}
        <div className="flex h-16 items-center gap-2 px-5 border-b border-surface-border">
          <Trophy className="h-6 w-6 text-brand-500 shrink-0" />
          <span className="font-bold text-white text-sm">Porra de la Jornada</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto lg:hidden text-gray-400 hover:text-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>

        {/* Create pool CTA */}
        <div className="p-3 border-b border-surface-border">
          <Button asChild size="sm" className="w-full gap-2">
            <Link href="/crear-porra">
              <Plus className="h-4 w-4" />
              Nueva porra
            </Link>
          </Button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-brand-500/15 text-brand-400 font-medium"
                    : "text-gray-400 hover:bg-surface-hover hover:text-white"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
                {item.showBadge && unreadCount > 0 && (
                  <Badge variant="brand" className="ml-auto text-[10px] px-1.5 py-0">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </Badge>
                )}
              </Link>
            );
          })}

          {profile?.role === "admin" && (
            <Link
              href="/admin"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-yellow-400 hover:bg-yellow-500/10 transition-colors"
            >
              <Crown className="h-4 w-4 shrink-0" />
              Admin
            </Link>
          )}
        </nav>

        {/* User footer */}
        <div className="border-t border-surface-border p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <Avatar
              src={profile?.avatar_url}
              name={profile?.display_name ?? profile?.username ?? ""}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {profile?.display_name ?? profile?.username ?? "Usuario"}
              </p>
              {profile?.subscription_tier === "premium" && (
                <span className="text-[10px] text-yellow-400 font-semibold">PREMIUM</span>
              )}
            </div>
            <button
              onClick={handleSignOut}
              className="text-gray-500 hover:text-red-400 transition-colors"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
