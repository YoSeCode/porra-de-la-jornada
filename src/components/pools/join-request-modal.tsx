"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Users, Phone } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import { toast } from "sonner";
import type { Pool, PoolSettings } from "@/types/pool.types";

const schema = z.object({
  accounts_requested: z.number().int().min(1).max(10),
  message:            z.string().max(300).optional(),
  phone_number:       z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

interface JoinRequestModalProps {
  pool: Pool<PoolSettings>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function JoinRequestModal({ pool, open, onOpenChange, onSuccess }: JoinRequestModalProps) {
  const { user, profile } = useAuthStore();
  const supabase = createClient();
  const requiresPhone = pool.settings.require_phone_to_join;

  const schema2 = requiresPhone
    ? schema.extend({
        phone_number: z.string().min(6, "Teléfono obligatorio para esta porra")
          .regex(/^\+?[\d\s\-()]{6,20}$/, "Número inválido"),
      })
    : schema;

  const {
    register, handleSubmit, formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema2),
    defaultValues: {
      accounts_requested: 1,
      phone_number: profile?.phone_number ?? "",
    },
  });

  const onSubmit = async ({ accounts_requested, message, phone_number }: FormValues) => {
    if (!user) return;

    const { error } = await supabase.from("pool_join_requests").insert({
      pool_id: pool.id,
      user_id: user.id,
      accounts_requested,
      message: message ?? null,
      phone_number: phone_number ?? null,
    });

    if (error) {
      if (error.code === "23505") {
        toast.error("Ya tienes una solicitud pendiente para esta porra");
      } else {
        toast.error("Error al enviar la solicitud: " + error.message);
      }
      return;
    }

    toast.success("Solicitud enviada. El creador recibirá una notificación.");
    onOpenChange(false);
    onSuccess?.();
  };

  const maxAccounts = pool.settings.max_accounts_per_user ?? 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Solicitar unión a "{pool.name}"</DialogTitle>
          <DialogDescription>
            El creador o un administrador revisará tu solicitud y te notificará cuando sea procesada.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-6">
          <div>
            <label className="text-sm font-medium text-gray-200">
              Número de cuentas que solicitas
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Puedes solicitar hasta {maxAccounts} cuentas (el creador decide cuántas aprueba)
            </p>
            <div className="flex items-center gap-2">
              {Array.from({ length: maxAccounts }, (_, i) => i + 1).map((n) => (
                <label key={n} className="flex flex-col items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    value={n}
                    {...register("accounts_requested", { valueAsNumber: true })}
                    className="sr-only peer"
                  />
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-surface-border bg-surface-hover text-sm font-semibold text-gray-400 peer-checked:border-brand-500 peer-checked:bg-brand-500/15 peer-checked:text-brand-400 transition-colors">
                    {n}
                  </span>
                </label>
              ))}
            </div>
            {errors.accounts_requested && (
              <p className="text-xs text-red-400 mt-1">{errors.accounts_requested.message}</p>
            )}
          </div>

          {requiresPhone && (
            <Input
              label="Teléfono de contacto"
              type="tel"
              placeholder="+34 600 000 000"
              leftIcon={<Phone className="h-4 w-4" />}
              hint="Requerido por el creador de esta porra"
              error={errors.phone_number?.message}
              required
              {...register("phone_number")}
            />
          )}

          <Textarea
            label="Mensaje para el creador (opcional)"
            placeholder="Preséntate brevemente..."
            hint="Máximo 300 caracteres"
            {...register("message")}
          />
        </form>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            Enviar solicitud
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
