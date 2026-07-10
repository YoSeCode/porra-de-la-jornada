"use client";

import Link from "next/link";
import { Trophy, Users, Lock, Globe, Crown, Calendar } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Pool, PoolSettings } from "@/types/pool.types";
import { formatDate } from "@/utils/date";
import { cn } from "@/lib/utils";

interface PoolCardProps {
  pool: Pool<PoolSettings>;
  participantCount?: number;
  myStatus?: "ACTIVE" | "ELIMINATED" | "WINNER" | null;
  showJoinButton?: boolean;
}

const poolTypeLabel = {
  SURVIVOR:    "Supervivencia",
  EXACT_SCORE: "Marcador Exacto",
};

const poolTypeColor = {
  SURVIVOR:    "bg-pitch-500/20 text-pitch-400 border-pitch-500/30",
  EXACT_SCORE: "bg-brand-500/20 text-brand-400 border-brand-500/30",
};

const statusColor = {
  ACTIVE:     "badge-active",
  ELIMINATED: "badge-eliminated",
  WINNER:     "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
};

export function PoolCard({ pool, participantCount = 0, myStatus, showJoinButton }: PoolCardProps) {
  const href = `/porras/${pool.slug ?? pool.id}`;

  return (
    <Link href={href} className="block group">
      <Card className="card-hover h-full flex flex-col p-5 gap-4 transition-all duration-200 group-hover:scale-[1.01]">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 border border-brand-500/20">
            <Trophy className="h-5 w-5 text-brand-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-white truncate leading-tight group-hover:text-brand-400 transition-colors">
              {pool.name}
            </h3>
            {pool.description && (
              <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{pool.description}</p>
            )}
          </div>
          {myStatus && (
            <span className={cn("shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border", statusColor[myStatus])}>
              {myStatus === "ACTIVE" ? "Activo" : myStatus === "ELIMINATED" ? "Eliminado" : "Ganador"}
            </span>
          )}
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5">
          <span className={cn("inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full border", poolTypeColor[pool.type])}>
            {poolTypeLabel[pool.type]}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-surface-hover border border-surface-border text-gray-400">
            {pool.visibility === "PRIVATE" ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
            {pool.visibility === "PRIVATE" ? "Privada" : "Pública"}
          </span>
          {pool.status === "ACTIVE" && (
            <span className="badge-active text-[11px] px-2 py-0.5 rounded-full">En curso</span>
          )}
          {pool.status === "FINISHED" && (
            <span className="inline-flex text-[11px] px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-400 border border-gray-500/30">
              Finalizada
            </span>
          )}
        </div>

        {/* Stats */}
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5" />
            {participantCount} participantes
          </span>
          {pool.settings.prize_points && (
            <span className="flex items-center gap-1">
              <Crown className="h-3.5 w-3.5 text-yellow-500" />
              {pool.settings.prize_points.toLocaleString()} CR
            </span>
          )}
          <span className="flex items-center gap-1 ml-auto">
            <Calendar className="h-3.5 w-3.5" />
            {formatDate(pool.created_at)}
          </span>
        </div>

        {showJoinButton && pool.status === "ACTIVE" && (
          <Button size="sm" variant="secondary" className="w-full mt-auto" onClick={(e) => e.preventDefault()}>
            {pool.visibility === "PRIVATE" ? "Solicitar unión" : "Unirse"}
          </Button>
        )}
      </Card>
    </Link>
  );
}
