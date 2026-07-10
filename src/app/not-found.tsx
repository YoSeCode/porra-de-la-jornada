import Link from "next/link";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="text-center">
        <Trophy className="h-16 w-16 text-brand-500/40 mx-auto mb-6" />
        <h1 className="text-6xl font-extrabold text-white mb-3">404</h1>
        <p className="text-gray-400 text-lg mb-8">
          Esta página no existe o ha sido movida.
        </p>
        <div className="flex justify-center gap-3">
          <Button asChild>
            <Link href="/">Ir al inicio</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/dashboard">Mi panel</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
