import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowLeft, QrCode as QrIcon, Users, Clock, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser, useUserRole, classColor } from "@/lib/supabase-hooks";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/classes/$classId")({
  component: ClassDetailPage,
});

type Cls = { id: string; name: string; subject: string; code: string; color: string; teacher_id: string };
type Sess = { id: string; token: string; expires_at: string; created_at: string };
type Rec = { id: string; marked_at: string; student_id: string; session_id: string };

function ClassDetailPage() {
  const { classId } = Route.useParams();
  const { user } = useAuthUser();
  const { role } = useUserRole(user?.id);
  const [cls, setCls] = useState<Cls | null>(null);
  const [session, setSession] = useState<Sess | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [records, setRecords] = useState<Rec[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    supabase.from("classes").select("*").eq("id", classId).maybeSingle().then(({ data }) => setCls(data));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, user, role]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function load() {
    if (!user) return;
    const { count } = await supabase
      .from("class_members")
      .select("*", { count: "exact", head: true })
      .eq("class_id", classId);
    setMemberCount(count ?? 0);

    const { data: latest } = await supabase
      .from("attendance_sessions")
      .select("*")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setSession(latest ?? null);
    if (latest) {
      const url = `${window.location.origin}/scan?token=${latest.token}`;
      QRCode.toDataURL(url, { width: 320, margin: 1 }).then(setQrDataUrl);
      const { data: recs } = await supabase
        .from("attendance_records")
        .select("*")
        .eq("session_id", latest.id)
        .order("marked_at", { ascending: false });
      setRecords(recs ?? []);
    } else {
      setQrDataUrl("");
      setRecords([]);
    }
  }

  async function startSession() {
    if (!user) return;
    const token = crypto.randomUUID();
    const expires_at = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const { error } = await supabase
      .from("attendance_sessions")
      .insert({ class_id: classId, token, expires_at, created_by: user.id });
    if (error) return toast.error(error.message);
    toast.success("Session started (15 min)");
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

function MyAttendance({ classId, userId }: { classId: string; userId?: string }) {
  const [rows, setRows] = useState<{ marked_at: string }[]>([]);
  useEffect(() => {
    if (!userId) return;
    supabase
      .from("attendance_sessions")
      .select("id")
      .eq("class_id", classId)
      .then(async ({ data: sessions }) => {
        const ids = sessions?.map((s) => s.id) ?? [];
        if (!ids.length) return setRows([]);
        const { data } = await supabase
          .from("attendance_records")
          .select("marked_at")
          .in("session_id", ids)
          .eq("student_id", userId)
          .order("marked_at", { ascending: false });
        setRows(data ?? []);
      });
  }, [classId, userId]);
  return (
    <div className="mt-6">
      <h3 className="font-semibold">Your attendance</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No records yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="rounded-lg bg-muted px-4 py-2.5 text-sm">
              Present · {new Date(r.marked_at).toLocaleString()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
