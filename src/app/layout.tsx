import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://porradelajornada.es"),
  title: {
    default: "Porra de la Jornada — Predicciones deportivas en tiempo real",
    template: "%s | Porra de la Jornada",
  },
  description:
    "Crea y únete a porras deportivas privadas o públicas. Supervivencia, marcadores exactos y más. Compite con tus amigos en tiempo real.",
  keywords: ["porra", "predicciones", "fútbol", "quiniela", "supervivencia", "liga"],
  authors: [{ name: "Porra de la Jornada" }],
  creator: "Porra de la Jornada",
  openGraph: {
    type: "website",
    locale: "es_ES",
    url: "https://porradelajornada.es",
    siteName: "Porra de la Jornada",
    title: "Porra de la Jornada",
    description: "Predicciones deportivas en tiempo real con tus amigos",
  },
  twitter: {
    card: "summary_large_image",
    title: "Porra de la Jornada",
    description: "Predicciones deportivas en tiempo real con tus amigos",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased bg-surface text-white`}>
        <Providers>
          {children}
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast: "bg-surface-card border border-surface-border",
                title: "text-white font-semibold",
                description: "text-gray-400",
              },
            }}
          />
        </Providers>
      </body>
    </html>
  );
}
