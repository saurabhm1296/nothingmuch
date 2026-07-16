import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "student" | "teacher";

export function useAuthUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
    });
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { user, loading };
}

export function useUserRole(userId: string | undefined) {
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setRole(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        setRole((data?.role as AppRole) ?? "student");
        setLoading(false);
      });
  }, [userId]);

  return { role, loading };
}

export function generateClassCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export const CLASS_COLORS = [
  { name: "violet", bg: "bg-violet-100", text: "text-violet-900", chip: "bg-violet-200 text-violet-900" },
  { name: "pink", bg: "bg-pink-100", text: "text-pink-900", chip: "bg-pink-200 text-pink-900" },
  { name: "sky", bg: "bg-sky-100", text: "text-sky-900", chip: "bg-sky-200 text-sky-900" },
  { name: "amber", bg: "bg-amber-100", text: "text-amber-900", chip: "bg-amber-200 text-amber-900" },
  { name: "emerald", bg: "bg-emerald-100", text: "text-emerald-900", chip: "bg-emerald-200 text-emerald-900" },
];

export function classColor(name: string) {
  return CLASS_COLORS.find((c) => c.name === name) ?? CLASS_COLORS[0];
}
