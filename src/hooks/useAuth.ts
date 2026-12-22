import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [role, setRole] = useState<{ userId: string; admin: boolean } | null>(null);

  useEffect(() => {
    // Supabase sends INITIAL_SESSION as well as later sign-in and sign-out events.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      setInitialized(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = user?.id;
  useEffect(() => {
    setRole(null);
    if (!userId) return;
    let current = true;
    async function checkAdmin(id: string) {
      let admin = false;
      try {
        const { data, error } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", id)
          .eq("role", "admin")
          .maybeSingle();
        admin = !error && data?.role === "admin";
      } catch {
        // Deny access when a role cannot be verified.
      }
      if (current) setRole({ userId: id, admin });
    }
    void checkAdmin(userId);
    return () => { current = false; };
  }, [userId]);

  const loading = !initialized || (!!userId && role?.userId !== userId);
  const isAdmin = !!role && role.userId === userId && role.admin;

  return { session, user, isAdmin, loading, signOut: () => supabase.auth.signOut() };
}
