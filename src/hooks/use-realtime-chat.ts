import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PoolMessage } from "@/types/pool.types";

interface UseRealtimeChatOptions {
  poolId: string;
  userId: string;
  initialMessages?: PoolMessage[];
}

export function useRealtimeChat({
  poolId,
  userId,
  initialMessages = [],
}: UseRealtimeChatOptions) {
  const [messages, setMessages] = useState<PoolMessage[]>(initialMessages);
  const [isConnected, setIsConnected] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    const channel = supabase
      .channel(`pool-chat:${poolId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "pool_messages",
          filter: `pool_id=eq.${poolId}`,
        },
        async (payload) => {
          const msg = payload.new as PoolMessage;
          // Fetch author data
          const { data: author } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .eq("id", msg.user_id)
            .single();

          setMessages((prev) => [
            ...prev,
            { ...msg, author: author ?? undefined },
          ]);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "pool_messages",
          filter: `pool_id=eq.${poolId}`,
        },
        (payload) => {
          const updated = payload.new as PoolMessage;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          );
        }
      )
      .subscribe((status) => {
        setIsConnected(status === "SUBSCRIBED");
      });

    return () => { supabase.removeChannel(channel); };
  }, [poolId, supabase]);

  const sendMessage = useCallback(
    async (content: string, replyToId?: string) => {
      if (!content.trim()) return;
      const { error } = await supabase.from("pool_messages").insert({
        pool_id: poolId,
        user_id: userId,
        content: content.trim(),
        reply_to_id: replyToId ?? null,
      });
      if (error) throw error;
    },
    [poolId, userId, supabase]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      const { error } = await supabase
        .from("pool_messages")
        .update({ is_deleted: true, deleted_by: userId })
        .eq("id", messageId);
      if (error) throw error;
    },
    [userId, supabase]
  );

  return { messages, isConnected, sendMessage, deleteMessage };
}
