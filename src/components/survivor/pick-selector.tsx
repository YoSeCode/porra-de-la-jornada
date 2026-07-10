"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, AlertTriangle, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface Team {
  id: number;
  name: string;
  short_name: string;
  crest_url: string | null;
  tla: string;
}

interface SurvivorPickSelectorProps {
  poolId: string;
  poolRoundId: string;
  participantId: number;
  isMakeupPick?: boolean;
  currentPickTeamId?: number | null;
  isLocked: boolean;
}

export function SurvivorPickSelector({
  poolId,
  poolRoundId,
  participantId,
  isMakeupPick = false,
  currentPickTeamId,
  isLocked,
}: SurvivorPickSelectorProps) {
  const qc = useQueryClient();
  const supabase = createClient();
  const [selected, setSelected] = useState<number | null>(currentPickTeamId ?? null);

  // Get available teams for this round (those with a match in this round)
  const { data: availableTeams = [], isLoading } = useQuery({
    queryKey: ["round-teams", poolRoundId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pool_round_matches")
        .select("matches(home_team_id, away_team_id, home_team:teams!matches_home_team_id_fkey(id,name,short_name,crest_url,tla), away_team:teams!matches_away_team_id_fkey(id,name,short_name,crest_url,tla))")
        .eq("pool_round_id", poolRoundId);
      if (error) throw error;

      const teams: Team[] = [];
      const seen = new Set<number>();
      for (const row of data ?? []) {
        const m = (row as Record<string, unknown>).matches as Record<string, unknown> | null;
        if (!m) continue;
        for (const key of ["home_team", "away_team"]) {
          const t = m[key] as Team | null;
          if (t && !seen.has(t.id)) {
            seen.add(t.id);
            teams.push(t);
          }
        }
      }
      return teams.sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  // Get already used teams by this participant
  const { data: usedTeamIds = [] } = useQuery({
    queryKey: ["used-teams", participantId],
    queryFn: async () => {
      const { data } = await supabase
        .from("survivor_used_teams")
        .select("team_id")
        .eq("pool_participant_id", participantId);
      return (data ?? []).map((r) => r.team_id as number);
    },
  });

  const pickMutation = useMutation({
    mutationFn: async (teamId: number) => {
      const { error } = await supabase.from("survivor_picks").upsert(
        {
          pool_participant_id: participantId,
          pool_round_id: poolRoundId,
          team_id: teamId,
          is_makeup_pick: isMakeupPick,
        },
        { onConflict: "pool_participant_id,pool_round_id,is_makeup_pick" }
      );
      if (error) throw error;
    },
    onSuccess: (_, teamId) => {
      setSelected(teamId);
      toast.success(isMakeupPick ? "Elección de recuperación guardada" : "Elección guardada");
      qc.invalidateQueries({ queryKey: ["survivor-pick", participantId, poolRoundId] });
    },
    onError: (err: Error) => toast.error("Error al guardar: " + err.message),
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isMakeupPick && (
        <div className="flex items-start gap-2 rounded-lg bg-blue-500/10 border border-blue-500/20 p-3 text-sm text-blue-300">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Elección de recuperación: tu equipo no jugó la jornada anterior. Puedes volver a elegirlo.</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {availableTeams.map((team) => {
          const isUsed = usedTeamIds.includes(team.id) && team.id !== currentPickTeamId;
          const isSelected = selected === team.id;
          const isDisabled = isLocked || isUsed;

          return (
            <button
              key={team.id}
              type="button"
              disabled={isDisabled}
              onClick={() => !isDisabled && pickMutation.mutate(team.id)}
              className={cn(
                "relative flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all",
                isSelected
                  ? "border-brand-500 bg-brand-500/15 shadow-md shadow-brand-500/20"
                  : isUsed
                  ? "border-surface-border bg-surface/50 opacity-40 cursor-not-allowed"
                  : isDisabled
                  ? "border-surface-border bg-surface-hover cursor-not-allowed opacity-60"
                  : "border-surface-border bg-surface-hover hover:border-brand-500/50 hover:bg-brand-500/5 cursor-pointer"
              )}
            >
              {isSelected && (
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand-500">
                  <Check className="h-3 w-3 text-white" />
                </span>
              )}
              {isUsed && (
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500/80">
                  <Shield className="h-3 w-3 text-white" />
                </span>
              )}
              <div className="h-10 w-10 flex items-center justify-center">
                {team.crest_url ? (
                  <Image
                    src={team.crest_url}
                    alt={team.name}
                    width={40}
                    height={40}
                    className="object-contain"
                  />
                ) : (
                  <span className="text-sm font-bold text-gray-400">{team.tla}</span>
                )}
              </div>
              <span className={cn(
                "text-xs font-medium leading-tight",
                isSelected ? "text-brand-300" : "text-gray-300"
              )}>
                {team.short_name || team.name}
              </span>
            </button>
          );
        })}
      </div>

      {selected && !isLocked && (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Check className="h-4 w-4 text-brand-400" />
          Elección guardada. Puedes cambiarla hasta que cierre la jornada.
        </div>
      )}
    </div>
  );
}
