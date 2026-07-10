"use client";

import { useQuery } from "@tanstack/react-query";
import { Medal, Trophy, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface RankingTableProps {
  poolId: string;
  poolRoundId?: string;
  myParticipantIds?: number[];
  compact?: boolean;
}

interface RankingRow {
  position: number;
  pool_participant_id: number;
  total_points?: number;
  points?: number;
  pool_participants: {
    display_name: string;
    account_number: number;
    status: string;
    profiles: { username: string; avatar_url: string | null };
  };
}

const positionColors: Record<number, string> = {
  1: "text-yellow-400",
  2: "text-gray-300",
  3: "text-amber-600",
};

const positionIcons: Record<number, JSX.Element> = {
  1: <Trophy className="h-4 w-4 text-yellow-400" />,
  2: <Medal className="h-4 w-4 text-gray-300" />,
  3: <Medal className="h-4 w-4 text-amber-600" />,
};

export function RankingTable({ poolId, poolRoundId, myParticipantIds = [], compact = false }: RankingTableProps) {
  const supabase = createClient();

  const { data: rows = [], isLoading } = useQuery({
    queryKey: poolRoundId
      ? ["round-ranking", poolRoundId]
      : ["pool-ranking", poolId],
    queryFn: async () => {
      if (poolRoundId) {
        const { data, error } = await supabase
          .from("round_rankings")
          .select("position,pool_participant_id,points,pool_participants(display_name,account_number,status,profiles(username,avatar_url))")
          .eq("pool_round_id", poolRoundId)
          .order("position");
        if (error) throw error;
        return (data ?? []) as unknown as RankingRow[];
      } else {
        const { data, error } = await supabase
          .from("pool_rankings")
          .select("position,pool_participant_id,total_points,pool_participants(display_name,account_number,status,profiles(username,avatar_url))")
          .eq("pool_id", poolId)
          .order("position");
        if (error) throw error;
        return (data ?? []) as unknown as RankingRow[];
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: compact ? 5 : 10 }).map((_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!rows.length) {
    return <p className="text-center text-sm text-gray-500 py-8">No hay clasificación disponible aún</p>;
  }

  const displayRows = compact ? rows.slice(0, 10) : rows;

  return (
    <div className="space-y-1.5">
      {displayRows.map((row) => {
        const participant = row.pool_participants;
        const profile = participant?.profiles;
        const isMe = myParticipantIds.includes(row.pool_participant_id);
        const points = row.total_points ?? row.points ?? 0;
        const isEliminated = participant?.status === "ELIMINATED";

        return (
          <div
            key={row.pool_participant_id}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 transition-colors",
              isMe ? "bg-brand-500/10 border border-brand-500/30" : "bg-surface-hover border border-surface-border",
              isEliminated && "opacity-50"
            )}
          >
            {/* Position */}
            <div className="w-7 flex items-center justify-center">
              {positionIcons[row.position] ?? (
                <span className={cn("text-sm font-bold", positionColors[row.position] ?? "text-gray-500")}>
                  {row.position}
                </span>
              )}
            </div>

            {/* Avatar */}
            <Avatar
              src={profile?.avatar_url}
              name={participant?.display_name ?? ""}
              size="sm"
            />

            {/* Name */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={cn(
                  "text-sm font-medium truncate",
                  isMe ? "text-brand-300" : "text-white"
                )}>
                  {participant?.display_name}
                </span>
                {isMe && <Badge variant="brand" className="text-[10px] px-1.5 py-0">Tú</Badge>}
                {isEliminated && (
                  <Badge variant="eliminated" className="text-[10px] px-1.5 py-0">Eliminado</Badge>
                )}
              </div>
              <span className="text-xs text-gray-500">@{profile?.username}</span>
            </div>

            {/* Points */}
            <div className="text-right shrink-0">
              <span className={cn(
                "font-bold tabular-nums",
                row.position === 1 ? "text-yellow-400" : "text-white"
              )}>
                {points.toLocaleString()}
              </span>
              <span className="text-xs text-gray-500 ml-1">CR</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
