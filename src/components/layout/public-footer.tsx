import Link from "next/link";
import { Trophy } from "lucide-react";

export function PublicFooter() {
  return (
    <footer className="border-t border-surface-border bg-surface mt-auto">
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="col-span-1 sm:col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-2 font-bold text-white">
              <Trophy className="h-6 w-6 text-brand-500" />
              Porra de la Jornada
            </Link>
            <p className="mt-3 text-sm text-gray-500">
              La plataforma definitiva para porras deportivas privadas y públicas.
            </p>
          </div>

          {/* Platform */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Plataforma</h4>
            <ul className="space-y-2">
              {[
                { href: "/porras", label: "Explorar porras" },
                { href: "/como-funciona", label: "Cómo funciona" },
                { href: "/clasificaciones", label: "Clasificaciones" },
                { href: "/registro", label: "Crear cuenta gratis" },
              ].map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-gray-500 hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Legal</h4>
            <ul className="space-y-2">
              {[
                { href: "/privacidad", label: "Privacidad" },
                { href: "/terminos", label: "Términos de uso" },
                { href: "/cookies", label: "Cookies" },
              ].map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-gray-500 hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Soporte</h4>
            <ul className="space-y-2">
              {[
                { href: "/ayuda", label: "Centro de ayuda" },
                { href: "/contacto", label: "Contacto" },
              ].map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-gray-500 hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-surface-border pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-gray-600">
            © {new Date().getFullYear()} Porra de la Jornada. Todos los derechos reservados.
          </p>
          <p className="text-xs text-gray-600">
            Datos de partidos: football-data.org
          </p>
        </div>
      </div>
    </footer>
  );
}
