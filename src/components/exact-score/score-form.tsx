"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateTime, isDeadlinePassed } from "@/utils/date";
import Image from "next/image";

interface Match {
  id: number;
  home_team: { id: number; name: string; short_name: string; crest_url: string | null };
  away_team: { id: number; name: string; short_name: string; crest_url: string | null };
  match_date: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
}

interface PredictionWithPoints {
  match_id: number;
  predicted_home: number;
  predicted_away: number;
  points_earned: number | null;
  is_exact: boolean | null;
  is_1x2_correct: boolean | null;
}

interface ExactScoreFormProps {
  poolId: string;
  poolRoundId: string;
  participantId: number;
  closesAt: string;
}

function ScoreInput({
  value, onChange, disabled,
}: { value: number; onChange: (v: number) => void; disabled: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={disabled || value <= 0}
        onClick={() => onChange(Math.max(0, value - 1))}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-surface-hover text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-8 text-center text-xl font-bold text-white tabular-nums">{value}</span>
      <button
        type="button"
        disabled={disabled || value >= 20}
        onClick={() => onChange(Math.min(20, value + 1))}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-surface-hover text-gray-400 hover:text-white disabled:opacity-40 transition-colors"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ExactScoreForm({ poolId, poolRoundId, participantId, closesAt }: ExactScoreFormProps) {
  const qc = useQueryClient();
  const supabase = createClient();
  const locked = isDeadlinePassed(closesAt);

  const { data: matches = [], isLoading: loadingMatches } = useQuery({
    queryKey: ["round-matches-full", poolRoundId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pool_round_matches")
        .select(
          "matches(id,match_date,status,home_score,away_score,home_team:teams!matches_home_team_id_fkey(id,name,short_name,crest_url),away_team:teams!matches_away_team_id_fkey(id,name,short_name,crest_url))"
        )
        .eq("pool_round_id", poolRoundId)
        .order("matches(match_date)", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => (r as Record<string, unknown>).matches as Match).filter(Boolean);
    },
  });

  const { data: existingPredictions = [] } = useQuery({
    queryKey: ["my-predictions", participantId, poolRoundId],
    queryFn: async () => {
      const { data } = await supabase
        .from("exact_score_predictions")
        .select("match_id,predicted_home,predicted_away,points_earned,is_exact,is_1x2_correct")
        .eq("pool_participant_id", participantId)
        .eq("pool_round_id", poolRoundId);
      return (data ?? []) as PredictionWithPoints[];
    },
  });

  const predMap = new Map(existingPredictions.map((p) => [p.match_id, p]));

  const saveMutation = useMutation({
    mutationFn: async ({ matchId, home, away }: { matchId: number; home: number; away: number }) => {
      const { error } = await supabase.from("exact_score_predictions").upsert(
        {
          pool_participant_id: participantId,
          pool_round_id: poolRoundId,
          match_id: matchId,
          predicted_home: home,
          predicted_away: away,
        },
        { onConflict: "pool_participant_id,match_id" }
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-predictions", participantId, poolRoundId] });
    },
    onError: (err: Error) => toast.error("Error al guardar: " + err.message),
  });

  const [scores, setScores] = useState<Record<number, { home: number; away: number }>>({});
  const { useState } = require("react");

  // Initialize from existing predictions
  const getScore = (matchId: number) => {
    if (scores[matchId]) return scores[matchId];
    const existing = predMap.get(matchId);
    return { home: existing?.predicted_home ?? 0, away: existing?.predicted_away ?? 0 };
  };

  const updateScore = (matchId: number, side: "home" | "away", value: number) => {
    setScores((prev) => ({
      ...prev,
      [matchId]: { ...getScore(matchId), [side]: value },
    }));
    const score = getScore(matchId);
    const newScore = { ...score, [side]: value };
    saveMutation.mutate({ matchId, home: newScore.home, away: newScore.away });
  };

  if (loadingMatches) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {locked && (
        <div className="rounded-lg bg-surface-hover border border-surface-border px-4 py-3 text-sm text-gray-400">
          Las predicciones están cerradas para esta jornada.
        </div>
      )}
      {matches.map((match) => {
        const score = getScore(match.id);
        const pred = predMap.get(match.id);
        const isFinished = match.status === "FINISHED";
        const hasPred = pred !== undefined;

        return (
          <div
            key={match.id}
            className={cn(
              "rounded-xl border p-4 transition-colors",
              pred?.is_exact ? "border-pitch-500/40 bg-pitch-500/5" :
              pred?.is_1x2_correct ? "border-brand-500/30 bg-brand-500/5" :
              isFinished && hasPred ? "border-red-500/30 bg-red-500/5" :
              "border-surface-border bg-surface-hover"
            )}
          >
            <div className="text-xs text-gray-500 mb-3 text-center">
              {formatDateTime(match.match_date)}
              {match.status === "IN_PLAY" && (
                <span className="ml-2 inline-flex items-center gap-1 text-pitch-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 animate-pulse" />
                  En juego
                </span>
              )}
            </div>

            <div className="flex items-center gap-4">
              {/* Home team */}
              <div className="flex flex-1 flex-col items-center gap-2">
                {match.home_team.crest_url ? (
                  <Image src={match.home_team.crest_url} alt={match.home_team.name} width={36} height={36} className="object-contain" />
                ) : (
                  <div className="h-9 w-9 rounded-full bg-surface-border" />
                )}
                <span className="text-xs font-medium text-gray-300 text-center">
                  {match.home_team.short_name || match.home_team.name}
                </span>
              </div>

              {/* Score selector / result */}
              <div className="flex items-center gap-3 shrink-0">
                <ScoreInput
                  value={score.home}
                  onChange={(v) => updateScore(match.id, "home", v)}
                  disabled={locked || isFinished}
                />
                <span className="text-lg font-bold text-gray-500">-</span>
                <ScoreInput
                  value={score.away}
                  onChange={(v) => updateScore(match.id, "away", v)}
                  disabled={locked || isFinished}
                />
              </div>

              {/* Away team */}
              <div className="flex flex-1 flex-col items-center gap-2">
                {match.away_team.crest_url ? (
                  <Image src={match.away_team.crest_url} alt={match.away_team.name} width={36} height={36} className="object-contain" />
                ) : (
                  <div className="h-9 w-9 rounded-full bg-surface-border" />
                )}
                <span className="text-xs font-medium text-gray-300 text-center">
                  {match.away_team.short_name || match.away_team.name}
                </span>
              </div>
            </div>

            {/* Result & points */}
            {isFinished && (
              <div className="mt-3 text-center text-xs">
                <span className="text-gray-400">
                  Resultado: <strong className="text-white">{match.home_score} - {match.away_score}</strong>
                </span>
                {pred?.points_earned !== undefined && pred?.points_earned !== null && (
                  <span className={cn(
                    "ml-3 font-semibold",
                    pred.is_exact ? "text-pitch-400" : pred.is_1x2_correct ? "text-brand-400" : "text-gray-500"
                  )}>
                    {pred.is_exact ? "Exacto! " : pred.is_1x2_correct ? "1X2 " : ""}
                    +{pred.points_earned} CR
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
