import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ArrowLeft, QrCode as QrIcon, Users, Clock, Trash2, Check, X, Plus, Calendar as CalendarIcon } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuthUser, useUserRole, classColor } from "@/lib/supabase-hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/classes/$classId")({
  component: ClassDetailPage,
});

type Cls = { id: string; name: string; subject: string; code: string; color: string; teacher_id: string };
type Sess = { id: string; token: string; expires_at: string; created_at: string; title: string };
type Rec = { id: string; marked_at: string; student_id: string; session_id: string };
type Member = { student_id: string; full_name: string; email: string };

function ClassDetailPage() {
  const { classId } = Route.useParams();
  const { user } = useAuthUser();
  const { role } = useUserRole(user?.id);
  const [cls, setCls] = useState<Cls | null>(null);
  const [sessions, setSessions] = useState<Sess[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [records, setRecords] = useState<Rec[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState("");
  const [now, setNow] = useState(Date.now());
  const [editDateId, setEditDateId] = useState<string | null>(null);
  const dateDraft = useRef<string>("");


  const session = sessions.find((s) => s.id === selectedId) ?? null;

  useEffect(() => {
    supabase.from("classes").select("*").eq("id", classId).maybeSingle().then(({ data }) => setCls(data));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, user, role]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session) {
      setQrDataUrl("");
      setRecords([]);
      return;
    }
    QRCode.toDataURL(`${window.location.origin}/scan?token=${session.token}`, { width: 320, margin: 1 }).then(
      setQrDataUrl,
    );
    loadRecords(session.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function loadRecords(sessionId: string) {
    const { data } = await supabase
      .from("attendance_records")
      .select("*")
      .eq("session_id", sessionId)
      .order("marked_at", { ascending: false });
    setRecords(data ?? []);
  }

  async function load() {
    if (!user) return;
    const { data: mem } = await supabase.from("class_members").select("student_id").eq("class_id", classId);
    const ids = (mem ?? []).map((m) => m.student_id);
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,full_name,email").in("id", ids);
      setMembers(
        ids.map((id) => {
          const p = (profs ?? []).find((x) => x.id === id);
          return { student_id: id, full_name: p?.full_name || "Student", email: p?.email || "" };
        }),
      );
    } else setMembers([]);

    const { data: list } = await supabase
      .from("attendance_sessions")
      .select("*")
      .eq("class_id", classId)
      .order("created_at", { ascending: false });
    setSessions(list ?? []);
    setSelectedId((prev) => prev ?? list?.[0]?.id ?? null);
  }

  async function startSession() {
    if (!user) return;
    const name = title.trim();
    if (!name) return toast.error("Enter a lecture title");
    const token = crypto.randomUUID();
    const expires_at = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("attendance_sessions")
      .insert({ class_id: classId, token, expires_at, created_by: user.id, title: name })
      .select()
      .maybeSingle();
    if (error) return toast.error(error.message);
    setTitle("");
    toast.success("Lecture created");
    setSelectedId(data?.id ?? null);
    load();
  }

  async function endSession() {
    if (!session) return;
    const { error } = await supabase
      .from("attendance_sessions")
      .update({ expires_at: new Date().toISOString() })
      .eq("id", session.id);
    if (error) return toast.error(error.message);
    load();
  }

  async function deleteSession(id: string) {
    await supabase.from("attendance_records").delete().eq("session_id", id);
    const { error } = await supabase.from("attendance_sessions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    if (selectedId === id) setSelectedId(null);
    load();
  }

  async function updateSessionDate(id: string) {
    const v = dateDraft.current;
    if (!v) return setEditDateId(null);
    const existing = sessions.find((s) => s.id === id);
    const base = existing ? new Date(existing.created_at) : new Date();
    const [y, m, d] = v.split("-").map(Number);
    const next = new Date(base);
    next.setFullYear(y, m - 1, d);
    const { error } = await supabase
      .from("attendance_sessions")
      .update({ created_at: next.toISOString() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    dateDraft.current = "";
    setEditDateId(null);
    toast.success("Lecture date updated");
    load();
  }


  async function toggleStudent(studentId: string) {
    if (!session) return toast.error("Create or select a lecture first");
    const existing = records.find((r) => r.student_id === studentId);
    if (existing) {
      const { error } = await supabase.from("attendance_records").delete().eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase
        .from("attendance_records")
        .insert({ session_id: session.id, student_id: studentId });
      if (error) return toast.error(error.message);
    }
    loadRecords(session.id);
  }

  if (!cls) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  const color = classColor(cls.color);
  const isTeacher = role === "teacher" && user?.id === cls.teacher_id;
  const active = session && new Date(session.expires_at).getTime() > now;
  const secondsLeft = session ? Math.max(0, Math.floor((new Date(session.expires_at).getTime() - now) / 1000)) : 0;

  if (!isTeacher) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <div className="mx-auto max-w-3xl px-5 pt-6">
          <div className="flex items-start gap-3">
            <Link to="/classes" className="mt-1 shrink-0">
              <ArrowLeft className="h-6 w-6" />
            </Link>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{cls.name}</h1>
              {cls.subject && <p className="text-sm text-muted-foreground">{cls.subject}</p>}
            </div>
          </div>
          {active && (
            <div className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-sm text-primary">
              A session is live. Tap{" "}
              <Link to="/scan" className="font-semibold underline">
                Scan QR
              </Link>{" "}
              to mark attendance.
            </div>
          )}
          <MyAttendance classId={classId} userId={user?.id} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-16">
      <div className={`${color.bg} px-5 pb-8 pt-6`}>
        <div className="mx-auto max-w-3xl">
          <Link to="/classes" className="inline-flex items-center gap-2 text-sm font-medium">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <div className="mt-4 flex items-start justify-between gap-3">
            <div>
              <h1 className={`text-2xl font-bold ${color.text}`}>{cls.name}</h1>
              {cls.subject && <p className={`mt-1 text-sm ${color.text} opacity-80`}>{cls.subject}</p>}
            </div>
            <span className={`rounded-full px-3 py-1.5 text-xs font-mono font-semibold ${color.chip}`}>{cls.code}</span>
          </div>
          <div className={`mt-3 flex items-center gap-1.5 text-sm ${color.text} opacity-80`}>
            <Users className="h-4 w-4" /> {members.length} students
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl space-y-6 px-5 py-6">
        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Create Lecture</h2>
          <div className="mt-3 flex gap-2">
            <Input
              placeholder="Lecture title (e.g. Unit 1 – Intro)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && startSession()}
            />
            <Button onClick={startSession}>
              <Plus className="mr-1.5 h-4 w-4" /> Create
            </Button>
          </div>

          {sessions.length > 0 && (
            <ul className="mt-4 space-y-2">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={`cursor-pointer rounded-xl border px-4 py-3 ${
                    s.id === selectedId ? "border-primary bg-brand-soft" : "border-border bg-muted/40"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.title || "Untitled lecture"}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(s.created_at).toLocaleDateString(undefined, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditDateId(editDateId === s.id ? null : s.id);
                      }}
                      className="rounded-lg p-2 text-muted-foreground hover:text-primary"
                      aria-label="Edit lecture date"
                    >
                      <CalendarIcon className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSession(s.id);
                      }}
                      className="rounded-lg p-2 text-muted-foreground hover:text-destructive"
                      aria-label="Delete lecture"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {editDateId === s.id && (
                    <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <Input
                        type="date"
                        defaultValue={new Date(s.created_at).toISOString().slice(0, 10)}
                        onChange={(e) => (dateDraft.current = e.target.value)}
                      />
                      <Button size="sm" onClick={() => updateSessionDate(s.id)}>
                        Save
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {session ? session.title || "Untitled lecture" : "Students"}
            </h2>
            <span className="text-sm text-muted-foreground">
              {records.length}/{members.length} present
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Tap a student to mark them present or absent.</p>

          <ul className="mt-4 space-y-2">
            {members.length === 0 && (
              <li className="text-sm text-muted-foreground">No students have joined yet.</li>
            )}
            {members.map((m) => {
              const rec = records.find((r) => r.student_id === m.student_id);
              return (
                <li key={m.student_id}>
                  <button
                    onClick={() => toggleStudent(m.student_id)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      rec ? "border-primary bg-brand-soft" : "border-border bg-muted/40"
                    }`}
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        rec ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground"
                      }`}
                    >
                      {rec ? <Check className="h-5 w-5" /> : <X className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{m.full_name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {rec ? "Present" : "Absent"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {session && (
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold">QR Check-in</h2>
            {active ? (
              <>
                <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  Expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                </div>
                {qrDataUrl && (
                  <div className="mt-4 flex justify-center">
                    <img src={qrDataUrl} alt="Attendance QR" className="rounded-xl border border-border" />
                  </div>
                )}
                <Button variant="destructive" className="mt-4 w-full" onClick={endSession}>
                  <Trash2 className="mr-2 h-4 w-4" /> End check-in
                </Button>
              </>
            ) : (
              <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                <QrIcon className="h-4 w-4" /> Check-in window closed for this lecture.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}


function StudentRow({ studentId, time }: { studentId: string; time: string }) {
  const [name, setName] = useState<string>(studentId.slice(0, 8));
  useEffect(() => {
    supabase.from("profiles").select("full_name,email").eq("id", studentId).maybeSingle().then(({ data }) => {
      if (data) setName(data.full_name || data.email || studentId.slice(0, 8));
    });
  }, [studentId]);
  return (
    <li className="flex items-center justify-between rounded-lg bg-muted px-4 py-2.5 text-sm">
      <span className="font-medium">{name}</span>
      <span className="text-muted-foreground">{new Date(time).toLocaleTimeString()}</span>
    </li>
  );
}

type Lecture = { id: string; date: string; present: boolean; title: string };

function MyAttendance({ classId, userId }: { classId: string; userId?: string }) {
  const [lectures, setLectures] = useState<Lecture[]>([]);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from("attendance_sessions")
      .select("id,created_at,title")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .then(async ({ data: sessions }) => {
        const list = sessions ?? [];
        if (!list.length) return setLectures([]);
        const { data: recs } = await supabase
          .from("attendance_records")
          .select("session_id")
          .in(
            "session_id",
            list.map((s) => s.id),
          )
          .eq("student_id", userId);
        const marked = new Set((recs ?? []).map((r) => r.session_id));
        setLectures(
          list.map((s) => ({ id: s.id, date: s.created_at, title: s.title ?? "", present: marked.has(s.id) })),
        );
      });
  }, [classId, userId]);

  const total = lectures.length;
  const present = lectures.filter((l) => l.present).length;
  const absent = total - present;
  const pct = total ? (present / total) * 100 : 0;

  return (
    <div className="mt-5">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary to-accent-foreground p-6 text-primary-foreground">
        <p className="text-sm opacity-80">Attendance</p>
        <p className="text-4xl font-bold">{pct.toFixed(1)}%</p>
        <div className="mt-6 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xl font-bold">{total}</p>
            <p className="text-xs opacity-80">Total</p>
          </div>
          <div>
            <p className="text-xl font-bold">{present}</p>
            <p className="text-xs opacity-80">Present</p>
          </div>
          <div>
            <p className="text-xl font-bold">{absent}</p>
            <p className="text-xs opacity-80">Absent</p>
          </div>
        </div>
        <div className="absolute right-6 top-6 grid h-14 w-14 place-items-center rounded-full border-4 border-primary-foreground/40">
          <span className="text-xs font-semibold">{Math.round(pct)}%</span>
        </div>
      </div>

      <h3 className="mt-6 font-semibold">Lecture History</h3>
      {lectures.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No lectures yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {lectures.map((l, i) => (
            <li
              key={l.id}
              className="flex items-center gap-3 rounded-xl bg-muted/60 px-4 py-3"
            >
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                  l.present ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-500"
                }`}
              >
                {l.present ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{l.title || `Lecture ${lectures.length - i}`}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(l.date).toLocaleDateString(undefined, {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  l.present ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"
                }`}
              >
                {l.present ? "Present" : "Absent"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
