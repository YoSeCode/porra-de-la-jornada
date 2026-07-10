import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNotificationsStore } from "@/store/notifications.store";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Notification } from "@/types/pool.types";

export function useRealtimeNotifications(userId: string | undefined) {
  const { incrementUnread, addRecentNotification } = useNotificationsStore();
  const queryClient = useQueryClient();
  const supabase = createClient();

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as Notification;
          incrementUnread();
          addRecentNotification(notification);
          // Invalidar query de notificaciones
          queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
          // Toast visual
          toast(notification.title, { description: notification.body });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, supabase, incrementUnread, addRecentNotification, queryClient]);
}
