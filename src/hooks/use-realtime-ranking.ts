import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export function useRealtimeRanking(poolId: string) {
  const queryClient = useQueryClient();
  const supabase = createClient();

  useEffect(() => {
    const channel = supabase
      .channel(`pool-ranking:${poolId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pool_rankings",
          filter: `pool_id=eq.${poolId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["pool-ranking", poolId] });
          queryClient.invalidateQueries({ queryKey: ["round-ranking", poolId] });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "pool_rounds",
          filter: `pool_id=eq.${poolId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["pool-rounds", poolId] });
          queryClient.invalidateQueries({ queryKey: ["pool", poolId] });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [poolId, queryClient, supabase]);
}
