"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import {
  Trophy, Users, Lock, Globe, ChevronRight, ChevronLeft,
  Zap, Star, Calendar, List, Phone, Crown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const step1Schema = z.object({
  name: z.string().min(3, "Mínimo 3 caracteres").max(60, "Máximo 60 caracteres"),
  description: z.string().max(500).optional(),
  type: z.enum(["SURVIVOR", "EXACT_SCORE"]),
  visibility: z.enum(["PUBLIC", "PRIVATE", "INVITE_ONLY"]),
  competition_id: z.string().min(1, "Selecciona una competición"),
});

const step2SurvivorSchema = z.object({
  round_mode: z.enum(["SEQUENTIAL", "PREDEFINED"]),
  max_survivors_to_split: z.number().int().min(1).max(10).default(1),
  allow_continue_if_single: z.boolean().default(false),
  reveal_picks_after_lock: z.boolean().default(true),
  pick_deadline_hours: z.number().min(1).max(72).default(24),
  max_accounts_per_user: z.number().int().min(1).max(10).default(1),
  require_phone_to_join: z.boolean().default(false),
  prize_points: z.number().int().min(0).default(0),
});

const step2ExactSchema = z.object({
  round_mode: z.enum(["SEQUENTIAL", "PREDEFINED"]),
  points_1x2: z.number().int().min(0).default(1),
  points_exact: z.number().int().min(1).default(3),
  exact_includes_1x2: z.boolean().default(true),
  pick_deadline_hours: z.number().min(1).max(72).default(24),
  max_accounts_per_user: z.number().int().min(1).max(10).default(1),
  require_phone_to_join: z.boolean().default(false),
  prize_points: z.number().int().min(0).default(0),
});

type Step1Values = z.infer<typeof step1Schema>;
type Step2SurvivorValues = z.infer<typeof step2SurvivorSchema>;
type Step2ExactValues = z.infer<typeof step2ExactSchema>;

const STEPS = ["Tipo y nombre", "Configuración", "Confirmar"];

export default function CreatePoolPage() {
  const router = useRouter();
  const { user, profile } = useAuthStore();
  const supabase = createClient();
  const [step, setStep] = useState(0);
  const [step1Data, setStep1Data] = useState<Step1Values | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const step1Form = useForm<Step1Values>({
    resolver: zodResolver(step1Schema),
    defaultValues: { type: "SURVIVOR", visibility: "PRIVATE" },
  });

  const survivorForm = useForm<Step2SurvivorValues>({
    resolver: zodResolver(step2SurvivorSchema),
    defaultValues: {
      round_mode: "SEQUENTIAL", max_survivors_to_split: 1,
      allow_continue_if_single: false, reveal_picks_after_lock: true,
      pick_deadline_hours: 24, max_accounts_per_user: 1,
      require_phone_to_join: false, prize_points: 0,
    },
  });

  const exactForm = useForm<Step2ExactValues>({
    resolver: zodResolver(step2ExactSchema),
    defaultValues: {
      round_mode: "SEQUENTIAL", points_1x2: 1, points_exact: 3,
      exact_includes_1x2: true, pick_deadline_hours: 24,
      max_accounts_per_user: 1, require_phone_to_join: false, prize_points: 0,
    },
  });

  const { data: competitions } = useQuery_inline();

  const onStep1Submit = (data: Step1Values) => {
    setStep1Data(data);
    setStep(1);
  };

  const onFinalSubmit = async () => {
    if (!step1Data || !user) return;
    setIsSubmitting(true);

    let settings: Record<string, unknown>;
    if (step1Data.type === "SURVIVOR") {
      settings = survivorForm.getValues();
    } else {
      settings = exactForm.getValues();
    }

    const { data: comp } = await supabase
      .from("competitions")
      .select("id")
      .eq("id", step1Data.competition_id)
      .single();

    const { data: pool, error } = await supabase
      .from("pools")
      .insert({
        name: step1Data.name,
        description: step1Data.description ?? null,
        type: step1Data.type,
        visibility: step1Data.visibility,
        competition_id: step1Data.competition_id,
        creator_id: user.id,
        settings: {
          ...settings,
          prize_points: settings.prize_points ?? 0,
        },
        status: "ACTIVE",
      })
      .select("id, slug")
      .single();

    if (error) {
      if (error.message.includes("active_pools_limit")) {
        toast.error("Has alcanzado el límite de porras activas del plan gratuito (1). Actualiza a Premium.");
      } else {
        toast.error("Error al crear la porra: " + error.message);
      }
      setIsSubmitting(false);
      return;
    }

    toast.success("¡Porra creada con éxito!");
    router.push(`/porras/${pool.slug ?? pool.id}`);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">Crear nueva porra</h1>
        <p className="text-gray-400">Configura tu porra en 3 sencillos pasos</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((label, i) => (
          <div key={label} className="flex items-center gap-2">
            <div className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition-colors",
              i < step ? "bg-brand-500 text-white" :
              i === step ? "bg-brand-500/20 text-brand-400 border border-brand-500" :
              "bg-surface-hover text-gray-500 border border-surface-border"
            )}>
              {i < step ? "✓" : i + 1}
            </div>
            <span className={cn("text-sm", i === step ? "text-white font-medium" : "text-gray-500")}>
              {label}
            </span>
            {i < STEPS.length - 1 && <ChevronRight className="h-4 w-4 text-gray-600 mx-1" />}
          </div>
        ))}
      </div>

      {/* Step 0: type & name */}
      {step === 0 && (
        <form onSubmit={step1Form.handleSubmit(onStep1Submit)} className="space-y-6">
          <Input
            label="Nombre de la porra"
            placeholder="Ej: La Liga 2024-25 con los del trabajo"
            error={step1Form.formState.errors.name?.message}
            required
            {...step1Form.register("name")}
          />

          <Textarea
            label="Descripción (opcional)"
            placeholder="Cuéntale a los participantes de qué va esta porra..."
            {...step1Form.register("description")}
          />

          {/* Type selector */}
          <div>
            <label className="text-sm font-medium text-gray-200 mb-2 block">Modalidad</label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: "SURVIVOR", icon: Zap, label: "Supervivencia", desc: "Elige un equipo ganador cada jornada" },
                { value: "EXACT_SCORE", icon: Star, label: "Marcador Exacto", desc: "Predice el resultado de cada partido" },
              ].map((opt) => {
                const Icon = opt.icon;
                const selected = step1Form.watch("type") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => step1Form.setValue("type", opt.value as "SURVIVOR" | "EXACT_SCORE")}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
                      selected
                        ? "border-brand-500 bg-brand-500/10"
                        : "border-surface-border bg-surface-hover hover:border-brand-500/40"
                    )}
                  >
                    <Icon className={cn("h-5 w-5", selected ? "text-brand-400" : "text-gray-400")} />
                    <div>
                      <p className={cn("font-semibold text-sm", selected ? "text-white" : "text-gray-300")}>
                        {opt.label}
                      </p>
                      <p className="text-xs text-gray-500">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visibility */}
          <div>
            <label className="text-sm font-medium text-gray-200 mb-2 block">Visibilidad</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: "PUBLIC", icon: Globe, label: "Pública" },
                { value: "PRIVATE", icon: Lock, label: "Privada" },
                { value: "INVITE_ONLY", icon: Users, label: "Solo invitación" },
              ].map((opt) => {
                const Icon = opt.icon;
                const selected = step1Form.watch("visibility") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => step1Form.setValue("visibility", opt.value as "PUBLIC" | "PRIVATE" | "INVITE_ONLY")}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all",
                      selected
                        ? "border-brand-500 bg-brand-500/10"
                        : "border-surface-border bg-surface-hover hover:border-brand-500/40"
                    )}
                  >
                    <Icon className={cn("h-4 w-4", selected ? "text-brand-400" : "text-gray-400")} />
                    <span className={cn("text-xs font-medium", selected ? "text-white" : "text-gray-400")}>
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Competition */}
          <div>
            <label className="text-sm font-medium text-gray-200 mb-1.5 block">Competición</label>
            <Select onValueChange={(v) => step1Form.setValue("competition_id", v)}>
              <SelectTrigger error={step1Form.formState.errors.competition_id?.message}>
                <SelectValue placeholder="Selecciona una competición" />
              </SelectTrigger>
              <SelectContent>
                {(competitions ?? []).map((c: { id: string; name: string; country: string }) => (
                  <SelectItem key={c.id} value={c.id}>{c.name} ({c.country})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button type="submit" className="w-full">
            Siguiente <ChevronRight className="h-4 w-4" />
          </Button>
        </form>
      )}

      {/* Step 1: settings */}
      {step === 1 && step1Data && (
        <div className="space-y-4">
          {step1Data.type === "SURVIVOR" ? (
            <SurvivorSettings form={survivorForm} />
          ) : (
            <ExactScoreSettings form={exactForm} />
          )}
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setStep(0)}>
              <ChevronLeft className="h-4 w-4" /> Atrás
            </Button>
            <Button
              className="flex-1"
              onClick={async () => {
                const isValid = await (step1Data.type === "SURVIVOR"
                  ? survivorForm.trigger()
                  : exactForm.trigger());
                if (isValid) setStep(2);
              }}
            >
              Continuar <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: confirm */}
      {step === 2 && step1Data && (
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-3 pt-5">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-brand-400" />
                <span className="font-bold text-white">{step1Data.name}</span>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-gray-500">Tipo</dt>
                  <dd className="text-white">{step1Data.type === "SURVIVOR" ? "Supervivencia" : "Marcador Exacto"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Visibilidad</dt>
                  <dd className="text-white">{step1Data.visibility}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Modo jornadas</dt>
                  <dd className="text-white">
                    {(step1Data.type === "SURVIVOR" ? survivorForm.getValues("round_mode") : exactForm.getValues("round_mode")) === "SEQUENTIAL"
                      ? "Jornada a jornada" : "Todas predefinidas"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ChevronLeft className="h-4 w-4" /> Atrás
            </Button>
            <Button className="flex-1" onClick={onFinalSubmit} loading={isSubmitting}>
              Crear porra
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline hook (avoids circular import)
function useQuery_inline() {
  const { useQuery } = require("@tanstack/react-query");
  const supabase = createClient();
  return useQuery({
    queryKey: ["competitions-list"],
    queryFn: async () => {
      const { data } = await supabase.from("competitions").select("id,name,country").order("name");
      return data ?? [];
    },
  });
}

function SurvivorSettings({ form }: { form: ReturnType<typeof useForm<Step2SurvivorValues>> }) {
  return (
    <div className="space-y-5">
      <h3 className="font-semibold text-white">Configuración de Supervivencia</h3>

      <div>
        <label className="text-sm font-medium text-gray-200 mb-2 block">Modo de jornadas</label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { value: "SEQUENTIAL", icon: Calendar, label: "Jornada a jornada", desc: "Se añaden automáticamente cada semana" },
            { value: "PREDEFINED", icon: List, label: "Todas predefinidas", desc: "Define todas las jornadas al crear" },
          ].map((opt) => {
            const Icon = opt.icon;
            const selected = form.watch("round_mode") === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => form.setValue("round_mode", opt.value as "SEQUENTIAL" | "PREDEFINED")}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-4 text-left transition-all",
                  selected ? "border-brand-500 bg-brand-500/10" : "border-surface-border bg-surface-hover hover:border-brand-500/40"
                )}
              >
                <Icon className={cn("h-4 w-4", selected ? "text-brand-400" : "text-gray-400")} />
                <div>
                  <p className={cn("text-sm font-medium", selected ? "text-white" : "text-gray-300")}>{opt.label}</p>
                  <p className="text-xs text-gray-500">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <Input
        label="Supervivientes para repartir premio"
        type="number"
        min={1}
        max={10}
        hint="Si quedan ≤ N supervivientes, el premio se reparte entre ellos"
        error={form.formState.errors.max_survivors_to_split?.message}
        {...form.register("max_survivors_to_split", { valueAsNumber: true })}
      />

      <Input
        label="Premio en Coronas (CR)"
        type="number"
        min={0}
        leftIcon={<Crown className="h-4 w-4" />}
        hint="0 = sin premio monetario"
        {...form.register("prize_points", { valueAsNumber: true })}
      />

      <Input
        label="Cuentas máximas por usuario"
        type="number"
        min={1}
        max={10}
        hint="Cada cuenta participa de forma independiente"
        {...form.register("max_accounts_per_user", { valueAsNumber: true })}
      />

      <Input
        label="Horas de antelación para cerrar elecciones"
        type="number"
        min={1}
        max={72}
        hint="Las elecciones se cierran N horas antes del primer partido"
        {...form.register("pick_deadline_hours", { valueAsNumber: true })}
      />

      <Switch
        label="Revelar elecciones tras cierre"
        description="Los participantes podrán ver las elecciones de los demás una vez cerrada la jornada"
        checked={form.watch("reveal_picks_after_lock")}
        onCheckedChange={(v) => form.setValue("reveal_picks_after_lock", v)}
      />

      <Switch
        label="Requerir teléfono para unirse"
        description="Los participantes deben proporcionar un número de teléfono en su solicitud"
        checked={form.watch("require_phone_to_join")}
        onCheckedChange={(v) => form.setValue("require_phone_to_join", v)}
      />
    </div>
  );
}

function ExactScoreSettings({ form }: { form: ReturnType<typeof useForm<Step2ExactValues>> }) {
  return (
    <div className="space-y-5">
      <h3 className="font-semibold text-white">Configuración de Marcador Exacto</h3>

      <div>
        <label className="text-sm font-medium text-gray-200 mb-2 block">Modo de jornadas</label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { value: "SEQUENTIAL", icon: Calendar, label: "Jornada a jornada" },
            { value: "PREDEFINED", icon: List, label: "Todas predefinidas" },
          ].map((opt) => {
            const Icon = opt.icon;
            const selected = form.watch("round_mode") === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => form.setValue("round_mode", opt.value as "SEQUENTIAL" | "PREDEFINED")}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 transition-all",
                  selected ? "border-brand-500 bg-brand-500/10" : "border-surface-border bg-surface-hover"
                )}
              >
                <Icon className={cn("h-4 w-4", selected ? "text-brand-400" : "text-gray-400")} />
                <span className={cn("text-sm font-medium", selected ? "text-white" : "text-gray-400")}>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Input
          label="Puntos por 1X2 correcto"
          type="number"
          min={0}
          error={form.formState.errors.points_1x2?.message}
          {...form.register("points_1x2", { valueAsNumber: true })}
        />
        <Input
          label="Puntos por marcador exacto"
          type="number"
          min={1}
          error={form.formState.errors.points_exact?.message}
          {...form.register("points_exact", { valueAsNumber: true })}
        />
      </div>

      <Switch
        label="El marcador exacto incluye los puntos de 1X2"
        description="Si está activo, acertar el marcador exacto ya suma los puntos de 1X2"
        checked={form.watch("exact_includes_1x2")}
        onCheckedChange={(v) => form.setValue("exact_includes_1x2", v)}
      />

      <Input
        label="Premio en Coronas (CR)"
        type="number"
        min={0}
        leftIcon={<Crown className="h-4 w-4" />}
        {...form.register("prize_points", { valueAsNumber: true })}
      />

      <Input
        label="Horas de antelación para cerrar predicciones"
        type="number"
        min={1}
        max={72}
        {...form.register("pick_deadline_hours", { valueAsNumber: true })}
      />

      <Input
        label="Cuentas máximas por usuario"
        type="number"
        min={1}
        max={10}
        {...form.register("max_accounts_per_user", { valueAsNumber: true })}
      />

      <Switch
        label="Requerir teléfono para unirse"
        checked={form.watch("require_phone_to_join")}
        onCheckedChange={(v) => form.setValue("require_phone_to_join", v)}
      />
    </div>
  );
}
