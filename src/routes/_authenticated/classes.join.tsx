import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, UserPlus, LogIn } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/lib/supabase-hooks";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/classes/join")({
  component: JoinPage,
});

function JoinPage() {
  const { user } = useAuthUser();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function join() {
    const c = code.trim().toUpperCase();
    if (c.length !== 6) return toast.error("Enter a 6-character code");
    if (!user) return;
    setBusy(true);
    const { data: cls, error } = await supabase.from("classes").select("id").eq("code", c).maybeSingle();
    if (error || !cls) {
      setBusy(false);
      return toast.error("Class not found");
    }
    const { error: insErr } = await supabase
      .from("class_members")
      .insert({ class_id: cls.id, student_id: user.id });
    setBusy(false);
    if (insErr && !insErr.message.includes("duplicate")) return toast.error(insErr.message);
    toast.success("Joined class");
    navigate({ to: "/classes/$classId", params: { classId: cls.id } });
  }

  return (
    <div className="min-h-screen bg-background px-5 py-6">
      <div className="mx-auto max-w-md">
        <div className="relative flex items-center justify-center">
          <Link to="/classes" className="absolute left-0 rounded-full p-2 hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-semibold">Join a Class</h1>
        </div>

        <div className="mt-10 flex justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-soft">
            <UserPlus className="h-10 w-10 text-primary" />
          </div>
        </div>

        <h2 className="mt-10 text-2xl font-bold">Enter Class Code</h2>
        <p className="mt-1 text-sm text-muted-foreground">Ask your teacher for the 6-character class code.</p>

        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
          placeholder="ABC123"
          className="mt-6 w-full rounded-xl bg-input px-4 py-5 text-center font-mono text-2xl tracking-[0.4em] outline-none"
          maxLength={6}
        />

        <Button onClick={join} disabled={busy} className="mt-6 h-12 w-full text-base font-semibold">
          <LogIn className="mr-2 h-5 w-5" />
          {busy ? "Joining…" : "Join Class"}
        </Button>
      </div>
    </div>
  );
}
