"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Trophy, Users, MessageSquare, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import { useNotificationsStore } from "@/store/notifications.store";
import { timeAgo } from "@/utils/date";
import { cn } from "@/lib/utils";
import Link from "next/link";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
  action_url: string | null;
  pool_id: string | null;
}

const notifIcons: Record<string, JSX.Element> = {
  pool_join_request:  <Users className="h-4 w-4" />,
  pool_join_approved: <Trophy className="h-4 w-4 text-pitch-400" />,
  pool_join_rejected: <AlertCircle className="h-4 w-4 text-red-400" />,
  pool_update:        <Trophy className="h-4 w-4 text-brand-400" />,
  new_message:        <MessageSquare className="h-4 w-4 text-blue-400" />,
  makeup_required:    <AlertCircle className="h-4 w-4 text-yellow-400" />,
  round_started:      <Bell className="h-4 w-4 text-brand-400" />,
  achievement:        <Trophy className="h-4 w-4 text-yellow-400" />,
};

export function NotificationsPanel({ limit = 20 }: { limit?: number }) {
  const { user } = useAuthStore();
  const { setUnreadCount } = useNotificationsStore();
  const qc = useQueryClient();
  const supabase = createClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data ?? []) as Notification[];
    },
    enabled: !!user,
    staleTime: 30 * 1000,
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      if (!user) return;
      await supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("is_read", false);
    },
    onSuccess: () => {
      setUnreadCount(0);
      qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
    },
  });

  const markOneRead = useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("id", id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
    },
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {unreadCount > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-400">
            {unreadCount} sin leer
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => markAllRead.mutate()}
            loading={markAllRead.isPending}
            className="text-xs"
          >
            <Check className="h-3.5 w-3.5 mr-1" />
            Marcar todo como leído
          </Button>
        </div>
      )}

      {!notifications.length && (
        <div className="text-center py-12">
          <Bell className="h-12 w-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-500">No tienes notificaciones</p>
        </div>
      )}

      {notifications.map((notif) => {
        const icon = notifIcons[notif.type] ?? <Bell className="h-4 w-4" />;
        const content = (
          <div
            className={cn(
              "flex items-start gap-3 rounded-xl border p-4 transition-colors cursor-pointer",
              notif.is_read
                ? "border-surface-border bg-surface-hover/50"
                : "border-brand-500/30 bg-brand-500/5"
            )}
            onClick={() => !notif.is_read && markOneRead.mutate(notif.id)}
          >
            <div className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              notif.is_read ? "bg-surface-hover" : "bg-brand-500/15"
            )}>
              {icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-white">{notif.title}</p>
                {!notif.is_read && (
                  <span className="h-2 w-2 rounded-full bg-brand-500 shrink-0" />
                )}
              </div>
              {notif.body && (
                <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{notif.body}</p>
              )}
              <span className="text-[11px] text-gray-600 mt-1 block">
                {timeAgo(notif.created_at)}
              </span>
            </div>
          </div>
        );

        return notif.action_url ? (
          <Link key={notif.id} href={notif.action_url} className="block">
            {content}
          </Link>
        ) : (
          <div key={notif.id}>{content}</div>
        );
      })}
    </div>
  );
}
