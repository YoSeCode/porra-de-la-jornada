"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Trophy, Menu, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth.store";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/porras", label: "Porras públicas" },
  { href: "/como-funciona", label: "Cómo funciona" },
  { href: "/clasificaciones", label: "Clasificaciones" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-surface-border bg-surface/80 backdrop-blur-md">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-bold text-white hover:opacity-90">
          <Trophy className="h-6 w-6 text-brand-500" />
          <span className="hidden sm:block">Porra de la Jornada</span>
          <span className="sm:hidden font-bold text-brand-500">PDLJ</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "text-sm transition-colors hover:text-white",
                pathname.startsWith(link.href) ? "text-white font-medium" : "text-gray-400"
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Desktop auth */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <Button asChild size="sm">
              <Link href="/dashboard">Mi panel</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Entrar</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/registro">Crear cuenta</Link>
              </Button>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="md:hidden p-2 text-gray-400 hover:text-white"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-surface-border bg-surface-card">
          <nav className="container mx-auto flex flex-col gap-1 p-4">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm transition-colors hover:bg-surface-hover",
                  pathname.startsWith(link.href) ? "text-white font-medium" : "text-gray-400"
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-surface-border pt-3">
              {user ? (
                <Button asChild size="sm">
                  <Link href="/dashboard" onClick={() => setMobileOpen(false)}>Mi panel</Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/login" onClick={() => setMobileOpen(false)}>Entrar</Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/registro" onClick={() => setMobileOpen(false)}>Crear cuenta</Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
