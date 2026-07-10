"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Crown, Shield, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { formatDate } from "@/utils/date";

export default function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const supabase = createClient();

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users", search],
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url,role,subscription_tier,created_at,points_balance")
        .order("created_at", { ascending: false })
        .limit(50);

      if (search.trim()) {
        q = q.or(`username.ilike.%${search}%,display_name.ilike.%${search}%`);
      }

      const { data } = await q;
      return data ?? [];
    },
    staleTime: 60 * 1000,
  });

  const promoteAdmin = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Rol actualizado");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Usuarios</h1>
        <span className="text-sm text-gray-500">{users.length} resultados</span>
      </div>

      <Input
        placeholder="Buscar por nombre o @usuario..."
        leftIcon={<Search className="h-4 w-4" />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : (
        <div className="space-y-2">
          {users.map((user: Record<string, unknown>) => (
            <div
              key={user.id as string}
              className="flex items-center gap-3 rounded-xl border border-surface-border bg-surface-hover p-4"
            >
              <Avatar
                src={user.avatar_url as string}
                name={(user.display_name ?? user.username ?? "") as string}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm text-white">
                    {(user.display_name ?? user.username) as string}
                  </span>
                  <span className="text-xs text-gray-500">@{user.username as string}</span>
                  {user.role === "admin" && <Badge variant="premium">Admin</Badge>}
                  {user.subscription_tier === "premium" && <Badge variant="premium">Premium</Badge>}
                </div>
                <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-500">
                  <span>Registrado {formatDate(user.created_at as string)}</span>
                  <span>{(user.points_balance as number)?.toLocaleString() ?? 0} CR</span>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                {user.role !== "admin" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => promoteAdmin.mutate({ id: user.id as string, role: "admin" })}
                  >
                    <Crown className="h-3.5 w-3.5 mr-1" />
                    Hacer admin
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => promoteAdmin.mutate({ id: user.id as string, role: "user" })}
                  >
                    <User className="h-3.5 w-3.5 mr-1" />
                    Quitar admin
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
