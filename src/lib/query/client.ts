import { QueryClient } from "@tanstack/react-query";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // SSR: no revalidar inmediatamente en cliente tras hidratación
        staleTime: 60 * 1000,   // 1 min por defecto
        gcTime:    10 * 60 * 1000, // 10 min en memoria
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  if (typeof window === "undefined") {
    // Servidor: nuevo cliente por request
    return makeQueryClient();
  }
  // Browser: reutilizar instancia
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}
