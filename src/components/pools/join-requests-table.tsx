"use client";

import { useState } from "react";
import { Check, X, ChevronDown, Phone, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { timeAgo } from "@/utils/date";

interface Props {
  poolId: string;
  maxAccountsPerUser?: number;
}

export function JoinRequestsTable({ poolId, maxAccountsPerUser = 3 }: Props) {
  const qc = useQueryClient();
  const supabase = createClient();
  const [approveModal, setApproveModal] = useState<{
    requestId: string;
    username: string;
    accountsRequested: number;
  } | null>(null);
  const [accountsToGrant, setAccountsToGrant] = useState(1);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["join-requests", poolId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pool_join_requests")
        .select("*, profiles(username, display_name, avatar_url, phone_number)")
        .eq("pool_id", poolId)
        .eq("status", "pending")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const approveMutation = useMutation({
    mutationFn: async ({ requestId, accountsGranted }: { requestId: string; accountsGranted: number }) => {
      const { data, error } = await supabase.rpc("approve_join_request", {
        p_request_id: requestId,
        p_accounts_granted: accountsGranted,
        p_reviewer_id: (await supabase.auth.getUser()).data.user!.id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Solicitud aprobada");
      qc.invalidateQueries({ queryKey: ["join-requests", poolId] });
      qc.invalidateQueries({ queryKey: ["pool-participants", poolId] });
      setApproveModal(null);
    },
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase.rpc("reject_join_request", {
        p_request_id: requestId,
        p_reviewer_id: (await supabase.auth.getUser()).data.user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Solicitud rechazada");
      qc.invalidateQueries({ queryKey: ["join-requests", poolId] });
    },
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  if (isLoading) return <div className="text-sm text-gray-500 p-4">Cargando solicitudes...</div>;
  if (!requests.length) return (
    <div className="text-center py-8 text-gray-500 text-sm">No hay solicitudes pendientes</div>
  );

  return (
    <>
      <div className="space-y-2">
        {requests.map((req: Record<string, unknown>) => {
          const profile = req.profiles as Record<string, unknown> | null;
          return (
            <div
              key={req.id as string}
              className="flex items-center gap-3 rounded-lg border border-surface-border bg-surface-hover p-4"
            >
              <Avatar
                src={profile?.avatar_url as string}
                name={(profile?.display_name ?? profile?.username ?? "") as string}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm text-white">
                    {profile?.display_name as string ?? profile?.username as string}
                  </span>
                  <span className="text-xs text-gray-500">@{profile?.username as string}</span>
                  <Badge variant="pending" className="text-[10px]">
                    <Users className="h-2.5 w-2.5 mr-0.5" />
                    {req.accounts_requested as number} cuenta{(req.accounts_requested as number) > 1 ? "s" : ""}
                  </Badge>
                </div>
                {profile?.phone_number && (
                  <div className="flex items-center gap-1 mt-1">
                    <Phone className="h-3 w-3 text-gray-500" />
                    <span className="text-xs text-gray-400">{profile.phone_number as string}</span>
                  </div>
                )}
                {req.message && (
                  <p className="text-xs text-gray-500 mt-1 line-clamp-1">"{req.message as string}"</p>
                )}
                <span className="text-[11px] text-gray-600">{timeAgo(req.created_at as string)}</span>
              </div>

              <div className="flex gap-2 shrink-0">
                <Button
                  size="icon-sm"
                  variant="destructive"
                  onClick={() => rejectMutation.mutate(req.id as string)}
                  disabled={rejectMutation.isPending}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => {
                    setAccountsToGrant(req.accounts_requested as number);
                    setApproveModal({
                      requestId: req.id as string,
                      username: (profile?.username ?? "") as string,
                      accountsRequested: req.accounts_requested as number,
                    });
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Aprobar
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Approve modal */}
      <Dialog open={!!approveModal} onOpenChange={() => setApproveModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprobar solicitud</DialogTitle>
            <DialogDescription>
              @{approveModal?.username} solicitó {approveModal?.accountsRequested} cuenta
              {(approveModal?.accountsRequested ?? 1) > 1 ? "s" : ""}.
              Puedes aprobar esa cantidad o menos.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6">
            <label className="text-sm font-medium text-gray-200">Cuentas a conceder</label>
            <div className="flex items-center gap-2 mt-2">
              {Array.from({ length: approveModal?.accountsRequested ?? 1 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAccountsToGrant(n)}
                  className={`h-10 w-10 rounded-lg border text-sm font-semibold transition-colors ${
                    accountsToGrant === n
                      ? "border-brand-500 bg-brand-500/15 text-brand-400"
                      : "border-surface-border bg-surface-hover text-gray-400"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setApproveModal(null)}>Cancelar</Button>
            <Button
              onClick={() => approveMutation.mutate({
                requestId: approveModal!.requestId,
                accountsGranted: accountsToGrant,
              })}
              loading={approveMutation.isPending}
            >
              Aprobar con {accountsToGrant} cuenta{accountsToGrant > 1 ? "s" : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
