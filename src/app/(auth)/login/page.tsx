import { LoginForm } from "@/components/auth/login-form";
import { Trophy } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <Link href="/" className="inline-flex items-center gap-2 font-bold text-white text-xl mb-6">
          <Trophy className="h-7 w-7 text-brand-500" />
          Porra de la Jornada
        </Link>
      </div>
      <LoginForm />
    </div>
  );
}
