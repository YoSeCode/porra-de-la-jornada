import Link from "next/link";
import { Trophy, Zap, Users, Shield, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Porra de la Jornada — Predicciones deportivas en tiempo real",
  description: "Crea y únete a porras deportivas privadas o públicas. Supervivencia y marcador exacto.",
};

const features = [
  {
    icon: Zap,
    title: "Supervivencia",
    description: "Elige un equipo ganador cada jornada. Un fallo y quedas eliminado. ¡El último en pie gana el premio!",
    color: "text-pitch-400 bg-pitch-500/15 border-pitch-500/20",
  },
  {
    icon: Star,
    title: "Marcador Exacto",
    description: "Predice el marcador exacto de los partidos. Puntos extra por acertar el resultado completo.",
    color: "text-brand-400 bg-brand-500/15 border-brand-500/20",
  },
  {
    icon: Users,
    title: "Porras privadas",
    description: "Crea tu propia porra con tus amigos, compañeros de trabajo o familia. Tú controlas quién entra.",
    color: "text-blue-400 bg-blue-500/15 border-blue-500/20",
  },
  {
    icon: Shield,
    title: "Tiempo real",
    description: "Clasificaciones, resultados y chat actualizados en tiempo real. Sin necesidad de recargar.",
    color: "text-purple-400 bg-purple-500/15 border-purple-500/20",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-surface">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-500/5 via-transparent to-pitch-500/5" />
        <div className="container mx-auto max-w-7xl px-4 py-24 lg:py-32 text-center relative">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-sm text-brand-400 mb-6">
            <Trophy className="h-4 w-4" />
            La plataforma definitiva de porras deportivas
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-tight mb-6">
            Compite con tus amigos.{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-brand-600">
              Predice.
            </span>{" "}
            Gana Coronas.
          </h1>

          <p className="text-lg text-gray-400 max-w-2xl mx-auto mb-10">
            Crea porras de supervivencia o marcador exacto, invita a tus amigos, y compite
            en tiempo real con clasificaciones automáticas.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/registro">Empezar gratis</Link>
            </Button>
            <Button asChild variant="secondary" size="lg" className="w-full sm:w-auto">
              <Link href="/porras">Explorar porras públicas</Link>
            </Button>
          </div>

          <p className="mt-6 text-sm text-gray-600">
            100 Coronas de bienvenida · Sin tarjeta de crédito · Gratis para siempre
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 bg-surface-card border-t border-surface-border">
        <div className="container mx-auto max-w-7xl px-4">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            Todo lo que necesitas para tu porra
          </h2>
          <p className="text-gray-400 text-center mb-12">
            Dos modalidades, clasificaciones automáticas y chat en tiempo real.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-surface-border bg-surface-hover p-6 hover:border-brand-500/30 transition-colors"
                >
                  <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border mb-4 ${feature.color}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-semibold text-white mb-2">{feature.title}</h3>
                  <p className="text-sm text-gray-400">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-surface">
        <div className="container mx-auto max-w-3xl px-4 text-center">
          <Trophy className="h-12 w-12 text-brand-500 mx-auto mb-6" />
          <h2 className="text-3xl font-bold text-white mb-4">¿Listo para competir?</h2>
          <p className="text-gray-400 mb-8">
            Únete a miles de aficionados que ya predicen los resultados de sus ligas favoritas.
          </p>
          <Button asChild size="lg">
            <Link href="/registro">Crear mi cuenta gratis</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
