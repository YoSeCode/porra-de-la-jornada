import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas que NO requieren autenticación
const PUBLIC_PREFIXES = [
  "/",
  "/porras",         // listado + detalle público
  "/jornadas",
  "/perfil",         // perfil público
  "/sobre-nosotros",
  "/privacidad",
  "/terminos",
  "/api/og",
  "/_next",
  "/favicon",
  "/images",
  "/robots",
  "/sitemap",
];

// Rutas solo para NO autenticados
const AUTH_ONLY_PREFIXES = [
  "/login",
  "/registro",
  "/recuperar-password",
  "/nueva-password",
  "/verificar-email",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── 1. Supabase client con cookies ────────────────────────────────────────
  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // ── 2. Obtener sesión actual ───────────────────────────────────────────────
  // IMPORTANT: always call getUser() not getSession() for security
  const { data: { user } } = await supabase.auth.getUser();

  // ── 3. Callback de auth — siempre permitir ────────────────────────────────
  if (pathname.startsWith("/auth/callback") || pathname.startsWith("/api/auth")) {
    return supabaseResponse;
  }

  // ── 4. Admin routes — requieren rol admin ─────────────────────────────────
  if (pathname.startsWith("/admin")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // ── 5. Auth-only routes — redirigir autenticados ──────────────────────────
  if (AUTH_ONLY_PREFIXES.some((p) => pathname.startsWith(p))) {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // ── 6. App routes — requieren auth ────────────────────────────────────────
  const isPublic =
    pathname === "/" ||
    PUBLIC_PREFIXES.some((p) => p !== "/" && pathname.startsWith(p));

  if (!isPublic && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // ── 7. Onboarding — forzar si no completado ───────────────────────────────
  if (
    user &&
    !pathname.startsWith("/onboarding") &&
    !pathname.startsWith("/auth") &&
    !isPublic
  ) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .single();

    if (profile && !profile.onboarding_completed) {
      const url = request.nextUrl.clone();
      url.pathname = "/onboarding";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
