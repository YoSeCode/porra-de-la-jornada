"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { User, Phone, Save, Trophy, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import { toast } from "sonner";

const schema = z.object({
  display_name: z.string().min(2, "Mínimo 2 caracteres").max(40),
  username:     z.string().min(3, "Mínimo 3 caracteres").max(20)
                  .regex(/^[a-zA-Z0-9_]+$/, "Solo letras, números y _"),
  bio:          z.string().max(200).optional(),
  phone_number: z.string().optional().refine(
    (v) => !v || /^\+?[\d\s\-()]{6,20}$/.test(v),
    "Número inválido"
  ),
});
type FormValues = z.infer<typeof schema>;

export default function ProfilePage() {
  const { profile } = useAuthStore();
  const qc = useQueryClient();
  const supabase = createClient();

  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      display_name: profile?.display_name ?? "",
      username:     profile?.username ?? "",
      bio:          profile?.bio ?? "",
      phone_number: profile?.phone_number ?? "",
    },
  });

  const updateProfile = useMutation({
    mutationFn: async (data: FormValues) => {
      const { error } = await supabase.from("profiles").update(data).eq("id", profile!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Perfil actualizado");
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (err: Error) => toast.error("Error: " + err.message),
  });

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-white">Mi perfil</h1>

      {/* Avatar + stats */}
      <Card>
        <CardContent className="p-6 flex items-start gap-6">
          <div className="flex flex-col items-center gap-3">
            <Avatar
              src={profile?.avatar_url}
              name={profile?.display_name ?? profile?.username ?? ""}
              size="xl"
            />
            {profile?.subscription_tier === "premium" && (
              <Badge variant="premium">Premium</Badge>
            )}
          </div>
          <div className="flex-1 space-y-4">
            <div>
              <h2 className="font-bold text-white text-xl">{profile?.display_name}</h2>
              <p className="text-gray-500 text-sm">@{profile?.username}</p>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Coronas", value: (profile?.points_balance ?? 0).toLocaleString(), icon: Trophy },
                { label: "Victorias", value: profile?.total_wins ?? 0, icon: Star },
                { label: "Porras", value: profile?.total_pools_played ?? 0, icon: User },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="text-center">
                    <p className="text-xl font-bold text-white">{stat.value}</p>
                    <p className="text-xs text-gray-500">{stat.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit form */}
      <Card>
        <CardHeader>
          <CardTitle>Editar perfil</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((data) => updateProfile.mutate(data))} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Nombre público"
                error={errors.display_name?.message}
                {...register("display_name")}
              />
              <Input
                label="Nombre de usuario"
                leftIcon={<span className="text-gray-400 text-sm">@</span>}
                error={errors.username?.message}
                {...register("username")}
              />
            </div>
            <Input
              label="Teléfono (opcional)"
              type="tel"
              placeholder="+34 600 000 000"
              leftIcon={<Phone className="h-4 w-4" />}
              hint="Solo visible para creadores y admins de tus porras"
              error={errors.phone_number?.message}
              {...register("phone_number")}
            />
            <Input
              label="Bio (opcional)"
              placeholder="Cuéntanos algo sobre ti..."
              error={errors.bio?.message}
              {...register("bio")}
            />
            <Button
              type="submit"
              loading={updateProfile.isPending || isSubmitting}
              disabled={!isDirty}
            >
              <Save className="h-4 w-4" />
              Guardar cambios
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
