import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Lock, ChevronRight, Sun, Moon, Info, GraduationCap, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser, useUserRole } from "@/lib/supabase-hooks";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useAuthUser();
  const { role } = useUserRole(user?.id);
  const navigate = useNavigate();
  const [profileName, setProfileName] = useState<string>("");
  const [dark, setDark] = useState(false);
  const [openPw, setOpenPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle().then(({ data }) => {
      setProfileName(data?.full_name ?? "");
    });
  }, [user]);

  useEffect(() => {
    const saved = localStorage.getItem("theme") === "dark";
    setDark(saved);
    document.documentElement.classList.toggle("dark", saved);
  }, []);

  function toggleDark(v: boolean) {
    setDark(v);
    document.documentElement.classList.toggle("dark", v);
    localStorage.setItem("theme", v ? "dark" : "light");
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const initial = (profileName || user?.email || "?").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="mx-auto max-w-3xl px-5 pt-8">
        <h1 className="text-2xl font-bold">Settings</h1>

        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-lg font-bold text-primary">
            {initial}
          </div>
          <div>
            <div className="text-base font-semibold">{profileName || "—"}</div>
            <div className="text-sm text-muted-foreground">{user?.email}</div>
            {role && (
              <span className="mt-1 inline-block rounded-md bg-brand-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                {role}
              </span>
            )}
          </div>
        </div>

        <SectionLabel>Account</SectionLabel>
        <button
          onClick={() => setOpenPw(true)}
          className="flex w-full items-center justify-between rounded-2xl bg-card px-4 py-4 text-left"
        >
          <span className="flex items-center gap-3">
            <Lock className="h-5 w-5" />
            <span>
              <div className="font-semibold">Change Password</div>
              <div className="text-sm text-muted-foreground">Update your account password</div>
            </span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </button>

        <SectionLabel>Appearance</SectionLabel>
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-4">
          <span className="flex items-center gap-3">
            {dark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            <span>
              <div className="font-semibold">Dark Mode</div>
              <div className="text-sm text-muted-foreground">Switch between light and dark theme</div>
            </span>
          </span>
          <Switch checked={dark} onCheckedChange={toggleDark} />
        </div>

        <SectionLabel>About</SectionLabel>
        <div className="overflow-hidden rounded-2xl bg-card">
          <div className="flex items-center justify-between px-4 py-4">
            <span className="flex items-center gap-3">
              <Info className="h-5 w-5" />
              <span className="font-semibold">App Version</span>
            </span>
            <span className="text-sm text-muted-foreground">1.0.0</span>
          </div>
          <div className="flex items-center gap-3 border-t border-border px-4 py-4">
            <GraduationCap className="h-5 w-5" />
            <span>
              <div className="font-semibold">AttendEase</div>
              <div className="text-sm text-muted-foreground">Smart Attendance Management</div>
            </span>
          </div>
        </div>

        <Button variant="destructive" onClick={signOut} className="mt-6 h-12 w-full text-base font-semibold">
          <LogOut className="mr-2 h-5 w-5" /> Sign Out
        </Button>
      </div>

      <BottomNav />
      <PasswordDialog open={openPw} onOpenChange={setOpenPw} />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 mt-6 px-1 text-sm font-medium text-primary">{children}</div>;
}

function PasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (pw.length < 6) return toast.error("Password too short");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    setPw("");
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change Password</DialogTitle>
        </DialogHeader>
        <input
          type="password"
          className="w-full rounded-lg bg-input px-4 py-3 outline-none"
          placeholder="New password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        <DialogFooter>
          <Button onClick={submit} disabled={busy} className="w-full">
            {busy ? "Updating…" : "Update"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
