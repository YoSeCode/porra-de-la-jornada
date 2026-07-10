"use client";

import { useMutation } from "@tanstack/react-query";
import { RefreshCw, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";

export default function AdminCompetitionsPage() {
  const syncCompetitions = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/cron/sync-matches", {
        headers: { "x-cron-secret": process.env.NEXT_PUBLIC_CRON_SECRET ?? "" },
      });
      if (!res.ok) throw new Error("Error al sincronizar");
      return res.json();
    },
    onSuccess: (data) => toast.success(`Sincronización completada`),
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  const syncResults = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/cron/sync-results", {
        headers: { "x-cron-secret": process.env.NEXT_PUBLIC_CRON_SECRET ?? "" },
      });
      if (!res.ok) throw new Error("Error al sincronizar");
      return res.json();
    },
    onSuccess: () => toast.success("Resultados sincronizados"),
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  const closeRounds = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/cron/close-rounds", {
        headers: { "x-cron-secret": process.env.NEXT_PUBLIC_CRON_SECRET ?? "" },
      });
      if (!res.ok) throw new Error("Error");
      return res.json();
    },
    onSuccess: (data) => toast.success("Jornadas procesadas"),
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  const actions = [
    {
      title: "Sincronizar partidos",
      description: "Descarga y actualiza todos los partidos de football-data.org para la temporada actual.",
      icon: RefreshCw,
      mutation: syncCompetitions,
      label: "Sincronizar partidos",
    },
    {
      title: "Sincronizar resultados",
      description: "Actualiza los resultados de partidos en curso y recién terminados (últimas 3 horas).",
      icon: RefreshCw,
      mutation: syncResults,
      label: "Sincronizar resultados",
    },
    {
      title: "Cerrar jornadas",
      description: "Cierra las jornadas cuyo plazo de elección ha pasado y procesa las notificaciones.",
      icon: Database,
      mutation: closeRounds,
      label: "Procesar jornadas",
    },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Competiciones y sincronización</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <Card key={action.title}>
              <CardHeader>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 border border-brand-500/20 mb-3">
                  <Icon className="h-5 w-5 text-brand-400" />
                </div>
                <CardTitle className="text-base">{action.title}</CardTitle>
                <CardDescription>{action.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="w-full"
                  variant="secondary"
                  onClick={() => action.mutation.mutate()}
                  loading={action.mutation.isPending}
                >
                  {action.label}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
