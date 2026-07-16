import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { QrCode, CameraOff, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/lib/supabase-hooks";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const searchSchema = z.object({ token: z.string().optional() });

export const Route = createFileRoute("/_authenticated/scan")({
  validateSearch: searchSchema,
  component: ScanPage,
});

function ScanPage() {
  const { user } = useAuthUser();
  const { token: initialToken } = useSearch({ from: "/_authenticated/scan" });
  const navigate = useNavigate();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<"idle" | "checking" | "ok" | "err">("idle");
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    if (initialToken && user) {
      markPresent(initialToken);
    }
    return () => {
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken, user]);

  async function start() {
    setStatus("idle");
    setMessage("");
    try {
      const qr = new Html5Qrcode("qr-reader");
      scannerRef.current = qr;
      setScanning(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 250 },
        async (decoded) => {
          const token = extractToken(decoded);
          if (token) {
            await stop();
            await markPresent(token);
          }
        },
        () => {},
      );
    } catch (e) {
      setScanning(false);
      toast.error("Camera access denied");
      console.error(e);
    }
  }

  async function stop() {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        scannerRef.current.clear();
        scannerRef.current = null;
      }
    } catch { /* ignore */ }
    setScanning(false);
  }

  async function markPresent(token: string) {
    if (!user) return;
    setStatus("checking");
    const { data: sess, error } = await supabase
      .from("attendance_sessions")
      .select("id, class_id, expires_at")
      .eq("token", token)
      .maybeSingle();
    if (error || !sess) {
      setStatus("err");
      setMessage("Invalid QR code");
      return;
    }
    if (new Date(sess.expires_at).getTime() < Date.now()) {
      setStatus("err");
      setMessage("Session expired");
      return;
    }
    const { error: insErr } = await supabase
      .from("attendance_records")
      .insert({ session_id: sess.id, student_id: user.id });
    if (insErr) {
      if (insErr.message.includes("duplicate")) {
        setStatus("ok");
        setMessage("Already marked present");
      } else {
        setStatus("err");
        setMessage(insErr.message);
      }
      return;
    }
    setStatus("ok");
    setMessage("Marked present!");
    setTimeout(() => navigate({ to: "/classes/$classId", params: { classId: sess.class_id } }), 1200);
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="mx-auto max-w-md px-5 pt-8">
        <h1 className="text-2xl font-bold">Scan QR</h1>
        <p className="mt-1 text-sm text-muted-foreground">Point at your teacher's attendance QR code.</p>

        <div className="mt-6 aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
          <div id="qr-reader" className="h-full w-full" />
          {!scanning && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <QrCode className="h-16 w-16" />
              <p className="text-sm">Camera preview</p>
            </div>
          )}
        </div>

        <div className="mt-4 flex gap-2">
          {!scanning ? (
            <Button onClick={start} className="h-12 flex-1 text-base font-semibold">
              <QrCode className="mr-2 h-5 w-5" /> Start Scanning
            </Button>
          ) : (
            <Button variant="outline" onClick={stop} className="h-12 flex-1">
              <CameraOff className="mr-2 h-5 w-5" /> Stop
            </Button>
          )}
        </div>

        {status !== "idle" && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
              status === "ok"
                ? "bg-emerald-100 text-emerald-900"
                : status === "err"
                  ? "bg-red-100 text-red-900"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {status === "ok" && <CheckCircle2 className="h-5 w-5" />}
            {status === "checking" ? "Checking…" : message}
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
}

function extractToken(decoded: string): string | null {
  try {
    const u = new URL(decoded);
    return u.searchParams.get("token");
  } catch {
    return decoded.length > 0 ? decoded : null;
  }
}
