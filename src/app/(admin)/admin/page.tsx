import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Trophy, Calendar, Zap } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin Dashboard" };

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [
    { count: totalUsers },
    { count: activePools },
    { count: totalMatches },
    { count: pendingRequests },
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }),
    supabase.from("pools").select("*", { count: "exact", head: true }).eq("status", "ACTIVE"),
    supabase.from("matches").select("*", { count: "exact", head: true }),
    supabase.from("pool_join_requests").select("*", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  const stats = [
    { label: "Usuarios registrados", value: totalUsers ?? 0,    icon: Users,    color: "text-brand-400" },
    { label: "Porras activas",        value: activePools ?? 0,  icon: Trophy,   color: "text-pitch-400" },
    { label: "Partidos en BD",        value: totalMatches ?? 0, icon: Calendar, color: "text-blue-400" },
    { label: "Solicitudes pendientes",value: pendingRequests ?? 0, icon: Zap,   color: "text-yellow-400" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Panel de administración</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <CardContent className="p-5 flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-hover border border-surface-border">
                  <Icon className={`h-5 w-5 ${stat.color}`} />
                </div>
                <div>
                  <p className="text-xs text-gray-500">{stat.label}</p>
                  <p className="text-2xl font-bold text-white">{stat.value.toLocaleString()}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { href: "/admin/usuarios",     label: "Gestionar usuarios",    desc: "Ver, buscar y moderar cuentas" },
          { href: "/admin/porras",       label: "Gestionar porras",      desc: "Ver todas las porras y solicitudes" },
          { href: "/admin/competiciones",label: "Sincronizar datos",     desc: "Forzar sync de partidos y resultados" },
        ].map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="card-hover rounded-xl p-5 block"
          >
            <p className="font-semibold text-white">{link.label}</p>
            <p className="text-sm text-gray-500 mt-1">{link.desc}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
