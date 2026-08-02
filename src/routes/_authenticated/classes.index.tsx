import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, BookMarked, Users, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser, useUserRole, generateClassCode, classColor, CLASS_COLORS } from "@/lib/supabase-hooks";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/classes/")({
  component: ClassesPage,
});

type ClassRow = {
  id: string;
  name: string;
  subject: string;
  code: string;
  color: string;
  teacher_id: string;
  mock_student_count: number | null;
  member_count?: number;
};

function ClassesPage() {
  const { user } = useAuthUser();
  const { role, loading: roleLoading } = useUserRole(user?.id);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState<string>("");
  const [openCreate, setOpenCreate] = useState(false);
  const [editClass, setEditClass] = useState<ClassRow | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle().then(({ data }) => {
      setProfileName(data?.full_name || user.email?.split("@")[0] || "");
    });
    loadClasses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role]);

  async function loadClasses() {
    setLoading(true);
    const { data: rows } = await supabase.from("classes").select("*").order("created_at", { ascending: false });
    if (!rows) {
      setClasses([]);
      setLoading(false);
      return;
    }
    const ids = rows.map((r) => r.id);
    const counts: Record<string, number> = {};
    if (ids.length) {
      const { data: members } = await supabase.from("class_members").select("class_id").in("class_id", ids);
      members?.forEach((m) => {
        counts[m.class_id] = (counts[m.class_id] ?? 0) + 1;
      });
    }
    setClasses(rows.map((r) => ({ ...r, member_count: counts[r.id] ?? 0 })));
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="mx-auto max-w-3xl px-5 pt-8">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Hello, {profileName || "there"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {role === "teacher" ? "Your classes" : "Your enrolled classes"}
            </p>
          </div>
          {role === "teacher" && (
            <button
              onClick={() => setOpenCreate(true)}
              className="rounded-full p-2 text-foreground hover:bg-accent"
              aria-label="Create class"
            >
              <Plus className="h-6 w-6" />
            </button>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {loading || roleLoading ? (
            <div className="col-span-full py-16 text-center text-sm text-muted-foreground">Loading…</div>
          ) : classes.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-border p-10 text-center">
              <BookMarked className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                {role === "teacher" ? "No classes yet. Create your first one." : "No classes yet. Join one with a code."}
              </p>
            </div>
          ) : (
            classes.map((c) => (
              <ClassCard key={c.id} c={c} isTeacher={role === "teacher"} onEdit={() => setEditClass(c)} />
            ))
          )}
        </div>

        {role === "student" && (
          <div className="fixed bottom-24 right-6 z-30">
            <Link
              to="/classes/join"
              className="flex items-center gap-2 rounded-full bg-brand-soft px-5 py-3 text-sm font-semibold text-primary shadow-lg"
            >
              <Plus className="h-4 w-4" /> Join Class
            </Link>
          </div>
        )}
      </div>

      <BottomNav />
      {role === "teacher" && (
        <CreateClassDialog
          open={openCreate}
          onOpenChange={setOpenCreate}
          onCreated={(id) => {
            setOpenCreate(false);
            loadClasses();
            navigate({ to: "/classes/$classId", params: { classId: id } });
          }}
          userId={user?.id ?? ""}
        />
      )}
      {role === "teacher" && (
        <EditCountDialog
          cls={editClass}
          onOpenChange={(v) => !v && setEditClass(null)}
          onSaved={() => {
            setEditClass(null);
            loadClasses();
          }}
        />
      )}
    </div>
  );
}

function ClassCard({ c, isTeacher, onEdit }: { c: ClassRow; isTeacher: boolean; onEdit: () => void }) {
  const color = classColor(c.color);
  const count = c.mock_student_count ?? c.member_count ?? 0;
  return (
    <Link
      to="/classes/$classId"
      params={{ classId: c.id }}
      className="group block overflow-hidden rounded-2xl border border-border bg-card transition-transform hover:-translate-y-0.5"
    >
      <div className={`${color.bg} px-5 py-4`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className={`text-lg font-semibold ${color.text}`}>{c.name}</h3>
          <span className={`rounded-full px-2.5 py-1 text-xs font-mono font-semibold ${color.chip}`}>{c.code}</span>
        </div>
      </div>
      <div className="space-y-1.5 px-5 py-4 text-sm text-muted-foreground">
        {c.subject && (
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4" />
            {c.subject}
          </div>
        )}
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4" />
          {count} students
          {isTeacher && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onEdit();
              }}
              className="ml-auto rounded-full p-1.5 hover:bg-accent"
              aria-label="Edit student count"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}

function EditCountDialog({
  cls,
  onOpenChange,
  onSaved,
}: {
  cls: ClassRow | null;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cls) {
      setValue(String(cls.mock_student_count ?? cls.member_count ?? 0));
      setCode(cls.code);
    }
  }, [cls]);

  async function save() {
    if (!cls) return;
    const n = parseInt(value, 10);
    if (isNaN(n) || n < 0) return toast.error("Enter a valid number");
    const newCode = code.trim().toUpperCase();
    if (newCode.length < 4 || newCode.length > 10 || !/^[A-Z0-9]+$/.test(newCode))
      return toast.error("Code must be 4–10 letters/numbers");
    setBusy(true);
    const { error } = await supabase
      .from("classes")
      .update({ mock_student_count: n, code: newCode })
      .eq("id", cls.id);
    setBusy(false);
    if (error)
      return toast.error(error.message.includes("duplicate") ? "That class code is already taken" : error.message);
    toast.success("Class updated");
    onSaved();
  }

  return (
    <Dialog open={!!cls} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit class</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Class code</label>
            <input
              className="w-full rounded-lg bg-input px-4 py-3 font-mono uppercase tracking-widest outline-none"
              value={code}
              maxLength={10}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Students joined</label>
            <input
              type="number"
              min={0}
              className="w-full rounded-lg bg-input px-4 py-3 outline-none"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={busy} className="w-full">
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function CreateClassDialog({
  open,

  onOpenChange,
  onCreated,
  userId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: (id: string) => void;
  userId: string;
}) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [code, setCode] = useState("");
  const [color, setColor] = useState("violet");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) return toast.error("Name required");
    const custom = code.trim().toUpperCase();
    if (custom && (custom.length < 4 || custom.length > 10 || !/^[A-Z0-9]+$/.test(custom)))
      return toast.error("Code must be 4–10 letters/numbers");
    const finalCode = custom || generateClassCode();
    setBusy(true);
    const { data, error } = await supabase
      .from("classes")
      .insert({ name: name.trim(), subject: subject.trim(), color, code: finalCode, teacher_id: userId })
      .select("id")
      .single();
    setBusy(false);
    if (error)
      return toast.error(error.message.includes("duplicate") ? "That class code is already taken" : error.message);
    toast.success(`Class created: ${finalCode}`);
    setName("");
    setSubject("");
    setCode("");
    onCreated(data.id);
  }


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a class</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <input
            className="w-full rounded-lg bg-input px-4 py-3 outline-none"
            placeholder="Class name e.g. TYIT_AI"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="w-full rounded-lg bg-input px-4 py-3 outline-none"
            placeholder="Subject e.g. Artificial Intelligence"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <input
            className="w-full rounded-lg bg-input px-4 py-3 font-mono uppercase tracking-widest outline-none"
            placeholder="Custom class code (optional)"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />

          <div className="flex gap-2">
            {CLASS_COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => setColor(c.name)}
                className={`h-9 w-9 rounded-full ${c.bg} ring-offset-2 ${color === c.name ? "ring-2 ring-primary" : ""}`}
                aria-label={c.name}
              />
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy} className="w-full">
            {busy ? "Creating…" : "Create Class"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
