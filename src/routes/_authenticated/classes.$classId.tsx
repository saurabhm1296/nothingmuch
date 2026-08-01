import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowLeft, QrCode as QrIcon, Users, Clock, RefreshCw, Trash2, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser, useUserRole, classColor } from "@/lib/supabase-hooks";
import { Button } from "@/components/ui/button";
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
            <Users className="h-4 w-4" /> {memberCount} students
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-5 py-6">
        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Attendance Session</h2>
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
              <p className="mt-3 text-center text-xs text-muted-foreground">Students scan to mark attendance</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={startSession}>
                  <RefreshCw className="mr-2 h-4 w-4" /> New Session
                </Button>
                <Button variant="destructive" onClick={endSession}>
                  <Trash2 className="mr-2 h-4 w-4" /> End
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Start a session to generate a QR code for students to scan.
              </p>
              <Button onClick={startSession} className="mt-4 w-full">
                <QrIcon className="mr-2 h-5 w-5" /> Start Attendance
              </Button>
            </>
          )}

          <div className="mt-8">
            <h3 className="font-semibold">Marked present ({records.length})</h3>
            <ul className="mt-3 space-y-2">
              {records.length === 0 && <li className="text-sm text-muted-foreground">No students yet.</li>}
              {records.map((r) => (
                <StudentRow key={r.id} studentId={r.student_id} time={r.marked_at} />
              ))}
            </ul>
          </div>
        </div>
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

type Lecture = { id: string; date: string; present: boolean };

function MyAttendance({ classId, userId }: { classId: string; userId?: string }) {
  const [lectures, setLectures] = useState<Lecture[]>([]);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from("attendance_sessions")
      .select("id,created_at")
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
          list.map((s) => ({ id: s.id, date: s.created_at, present: marked.has(s.id) })),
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
                <p className="truncate text-sm font-medium">Lecture {lectures.length - i}</p>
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
