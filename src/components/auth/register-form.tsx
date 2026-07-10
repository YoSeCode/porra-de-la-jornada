"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, User, Phone, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

const schema = z.object({
  email:        z.string().email("Email inválido"),
  username:     z.string().min(3, "Mínimo 3 caracteres").max(20, "Máximo 20 caracteres")
                  .regex(/^[a-zA-Z0-9_]+$/, "Solo letras, números y guión bajo"),
  display_name: z.string().min(2, "Mínimo 2 caracteres").max(40, "Máximo 40 caracteres"),
  phone_number: z.string().optional().refine(
    (v) => !v || /^\+?[\d\s\-()]{6,20}$/.test(v),
    "Número de teléfono inválido"
  ),
  password:     z.string().min(8, "Mínimo 8 caracteres"),
  terms:        z.boolean().refine((v) => v, "Debes aceptar los términos"),
});
type FormValues = z.infer<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const supabase = createClient();

  const {
    register, handleSubmit, formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async ({ email, password, username, display_name, phone_number }: FormValues) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          display_name,
          phone_number: phone_number ?? null,
        },
        emailRedirectTo: `${location.origin}/auth/callback`,
      },
    });

    if (error) {
      if (error.message.includes("already registered")) {
        toast.error("Este email ya está registrado. ¿Quieres iniciar sesión?");
      } else {
        toast.error(error.message);
      }
      return;
    }

    toast.success("Revisa tu email para confirmar tu cuenta");
    router.push("/login?registered=true");
  };

  const handleGoogleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Crear cuenta</CardTitle>
        <CardDescription>Únete gratis y empieza a competir</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={handleGoogleLogin}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Continuar con Google
        </Button>

        <div className="relative flex items-center gap-2">
          <div className="flex-1 border-t border-surface-border" />
          <span className="text-xs text-gray-500">o con email</span>
          <div className="flex-1 border-t border-surface-border" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Email"
            type="email"
            placeholder="tu@email.com"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            required
            {...register("email")}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Nombre de usuario"
              placeholder="usuario123"
              leftIcon={<User className="h-4 w-4" />}
              error={errors.username?.message}
              required
              {...register("username")}
            />
            <Input
              label="Nombre público"
              placeholder="Tu nombre"
              error={errors.display_name?.message}
              required
              {...register("display_name")}
            />
          </div>
          <Input
            label="Teléfono (opcional)"
            type="tel"
            placeholder="+34 600 000 000"
            leftIcon={<Phone className="h-4 w-4" />}
            hint="Solo visible para creadores y admins de porras"
            error={errors.phone_number?.message}
            {...register("phone_number")}
          />
          <Input
            label="Contraseña"
            type={showPassword ? "text" : "password"}
            placeholder="Mínimo 8 caracteres"
            leftIcon={<Lock className="h-4 w-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            error={errors.password?.message}
            required
            {...register("password")}
          />

          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              id="terms"
              className="mt-1 h-4 w-4 rounded border-surface-border bg-surface-hover text-brand-500"
              {...register("terms")}
            />
            <label htmlFor="terms" className="text-xs text-gray-400">
              Acepto los{" "}
              <Link href="/terminos" className="text-brand-400 hover:underline">términos de uso</Link>
              {" "}y la{" "}
              <Link href="/privacidad" className="text-brand-400 hover:underline">política de privacidad</Link>
            </label>
          </div>
          {errors.terms && <p className="text-xs text-red-400">{errors.terms.message}</p>}

          <Button type="submit" className="w-full" loading={isSubmitting}>
            Crear cuenta gratis
          </Button>
        </form>

        <p className="text-center text-sm text-gray-500">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="text-brand-400 hover:underline">
            Inicia sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
