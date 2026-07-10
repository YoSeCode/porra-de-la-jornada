import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth.store";
import { useQuery } from "@tanstack/react-query";

export function useAuth() {
  const store = useAuthStore();
  const supabase = createClient();

  // Suscribirse a cambios de sesión
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      store.setSession(session);
      store.setUser(session?.user ?? null);
      store.setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        store.setSession(session);
        store.setUser(session?.user ?? null);
        store.setIsLoading(false);
      }
    );

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    user:      store.user,
    session:   store.session,
    profile:   store.profile,
    isLoading: store.isLoading,
    isAuthenticated: !!store.user,
    isAdmin:   store.profile?.role === "admin",
    isPremium: store.profile?.subscription_tier === "premium",
  };
}

export function useProfile() {
  const { user } = useAuthStore();
  const { setProfile } = useAuthStore();
  const supabase = createClient();

  const query = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (query.data) setProfile(query.data);
  }, [query.data, setProfile]);

  return query;
}
