"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import MobileRecorder from "./MobileRecorder";
import DesktopDashboard from "./DesktopDashboard";
import { supabase } from "../lib/supabase";
import { ROLES } from "../lib/factory";

export default function ResponsiveWorkspace({ initialLogs = [] }) {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      const { data: sessionData } = await supabase.auth.getSession();
      const currentSession = sessionData?.session ?? null;

      if (!mounted) return;

      setSession(currentSession);

      if (!currentSession) {
        setLoading(false);
        router.replace("/login");
        return;
      }

      const { data: profileData, error } = await supabase
        .from("profiles")
        .select(
          "id, email, full_name, role, department_id, line_no, is_active, departments(name)",
        )
        .eq("id", currentSession.user.id)
        .single();

      if (!mounted) return;

      if (error || !profileData || profileData.is_active === false) {
        setMessage(
          error?.message ?? "Your account is inactive. Please sign in again.",
        );
        await supabase.auth.signOut();
        router.replace("/login");
        setLoading(false);
        return;
      }

      setProfile(profileData);
      setLoading(false);

      if (
        profileData.role === ROLES.admin ||
        profileData.role === ROLES.management
      ) {
        setMessage("Desktop management access granted.");
      } else {
        setMessage(
          `Recorder mode loaded for ${profileData.departments?.name ?? "the assigned department"}.`,
        );
      }
    }

    bootstrap();

    return () => {
      mounted = false;
    };
  }, [router]);

  const roleLabel = useMemo(() => profile?.role ?? "guest", [profile]);

  async function handleLogout() {
    setLoggingOut(true);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMessage("Signed out successfully.");
    setLoggingOut(false);
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="rounded-3xl border border-white/10 bg-white/5 px-6 py-4 text-sm text-slate-200 shadow-2xl shadow-cyan-950/30">
          Loading production workspace...
        </div>
      </main>
    );
  }

  if (!session || !profile) {
    return null;
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.18),_transparent_28%),radial-gradient(circle_at_top_right,_rgba(251,191,36,0.14),_transparent_24%),radial-gradient(circle_at_bottom,_rgba(99,102,241,0.12),_transparent_30%),linear-gradient(180deg,_#020617_0%,_#0b1120_45%,_#111827_100%)] px-4 py-6 text-slate-100 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4">
        <header className="rounded-[2rem] border border-white/10 bg-white/5 px-5 py-4 shadow-lg shadow-cyan-950/20 backdrop-blur">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                Garment Factory Production System
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-white">
                {profile.full_name || session.user.email}
              </h1>
              <p className="text-sm text-slate-300">{message}</p>
              <p className="mt-1 text-xs text-slate-400">
                {profile.departments?.name
                  ? `${profile.departments.name} · Line No ${profile.line_no ?? "-"}`
                  : "Monthly performance cockpit"}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
                Role: {roleLabel}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-full border border-white/10 bg-slate-950/40 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-rose-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loggingOut ? "Signing out..." : "Logout"}
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-[minmax(0,1fr)]">
          {profile.role === ROLES.recorder ? (
            <div className="mx-auto w-full max-w-xl md:max-w-2xl">
              <MobileRecorder profile={profile} />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DesktopDashboard profile={profile} initialLogs={initialLogs} />
              </div>
              <div className="block md:hidden rounded-3xl border border-white/10 bg-white/5 p-8 text-sm text-slate-300">
                Desktop management tools are intended for larger screens.
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
