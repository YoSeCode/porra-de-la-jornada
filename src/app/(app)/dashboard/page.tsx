"use client";

import { useQuery } from "@tanstack/react-query";
import { Trophy, TrendingUp, Star, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PoolCard } from "@/components/pools/pool-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import Link from "next/link";

export default function DashboardPage() {
  const { user, profile } = useAuthStore();
  const supabase = createClient();

  const { data: myPools = [], isLoading } = useQuery({
    queryKey: ["my-pools", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("pool_participants")
        .select("pools(*, pool_participants(count))")
        .eq("user_id", user.id)
        .in("status", ["ACTIVE", "WINNER"])
        .order("created_at", { ascending: false })
        .limit(6);
      return (data ?? []).map((r: Record<string, unknown>) => r.pools).filter(Boolean);
    },
    enabled: !!user,
  });

  const { data: stats } = useQuery({
    queryKey: ["my-stats", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("profiles")
        .select("points_balance, total_wins, total_pools_played")
        .eq("id", user.id)
        .single();
      return data;
    },
    enabled: !!user,
  });

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-white">
          Hola, {profile?.display_name ?? profile?.username ?? "campeón"} 👋
        </h1>
        <p className="text-gray-400 mt-1">Aquí tienes un resumen de tu actividad</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: Trophy, label: "Coronas", value: (stats?.points_balance ?? 0).toLocaleString(), color: "text-yellow-400" },
          { icon: Star,   label: "Victorias", value: stats?.total_wins ?? 0, color: "text-pitch-400" },
          { icon: TrendingUp, label: "Porras jugadas", value: stats?.total_pools_played ?? 0, color: "text-brand-400" },
          { icon: Users,  label: "Porras activas", value: myPools.length, color: "text-blue-400" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <CardContent className="p-5 flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-hover border border-surface-border">
                  <Icon className={`h-5 w-5 ${stat.color}`} />
                </div>
                <div>
                  <p className="text-xs text-gray-500">{stat.label}</p>
                  <p className="text-xl font-bold text-white">{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* My active pools */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="section-title">Mis porras activas</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/mis-porras">Ver todas</Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
          </div>
        ) : !myPools.length ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Trophy className="h-12 w-12 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-500 mb-4">Aún no participas en ninguna porra</p>
              <div className="flex justify-center gap-3">
                <Button asChild size="sm">
                  <Link href="/crear-porra">Crear porra</Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link href="/porras">Explorar porras</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {myPools.map((pool: Record<string, unknown>) => (
              <PoolCard
                key={pool.id as string}
                pool={pool as never}
                participantCount={(pool.pool_participants as Array<Record<string, number>>)?.[0]?.count ?? 0}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
