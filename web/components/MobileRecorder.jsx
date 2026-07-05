"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { METRIC_FIELDS, METRIC_LABELS, TIME_SLOTS } from "../lib/factory";

function createEmptyMetrics() {
  return METRIC_FIELDS.reduce((accumulator, field) => {
    accumulator[field] = "";
    return accumulator;
  }, {});
}

function createEmptyNewProfile() {
  return {
    style_no: "",
    color: "",
    po_number: "",
    cut_number: "",
    hourly_target: "",
    notes: "",
  };
}

function buildTimestampFromSlot(slotLabel) {
  const now = new Date();
  const [time, period] = slotLabel.split(" ");
  const [hoursValue, minutesValue] = time.split(":").map(Number);
  let hours = hoursValue % 12;
  if (period === "PM") hours += 12;
  if (period === "AM" && hoursValue === 12) hours = 0;
  const timestamp = new Date(now);
  timestamp.setHours(hours, minutesValue, 0, 0);
  return timestamp.toISOString();
}

export default function MobileRecorder({ profile: initialProfile }) {
  const [profile, setProfile] = useState(initialProfile ?? null);
  const [selectedSlot, setSelectedSlot] = useState(TIME_SLOTS[0]);
  const [metrics, setMetrics] = useState(createEmptyMetrics());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const slotRefs = useRef([]);

  const [assignments, setAssignments] = useState([]);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(null);

  const [poProfiles, setPoProfiles] = useState([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState(null);
  const [showNewProfileForm, setShowNewProfileForm] = useState(false);
  const [newProfile, setNewProfile] = useState(createEmptyNewProfile());
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [completingProfile, setCompletingProfile] = useState(false);

  useEffect(() => {
    if (profile) return;

    let mounted = true;

    async function loadProfile() {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;

      if (!userId) return;

      const { data } = await supabase
        .from("profiles")
        .select(
          "id, email, full_name, role, department_id, line_no, is_active, departments(name)",
        )
        .eq("id", userId)
        .single();

      if (mounted && data) {
        setProfile(data);
      }
    }

    loadProfile();

    return () => {
      mounted = false;
    };
  }, [profile]);

  useEffect(() => {
    const slotIndex = TIME_SLOTS.indexOf(selectedSlot);
    const element = slotRefs.current[slotIndex];
    if (element) {
      element.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [selectedSlot]);

  async function fetchAssignments() {
    if (!profile?.id) return;

    setLoadingAssignments(true);

    const { data, error } = await supabase
      .from("recorder_assignments")
      .select("id, department_id, line_no, departments(name)")
      .eq("profile_id", profile.id)
      .order("department_id", { ascending: true })
      .order("line_no", { ascending: true });

    setLoadingAssignments(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setAssignments(data ?? []);
  }

  useEffect(() => {
    if (!profile?.id) return;
    fetchAssignments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  useEffect(() => {
    if (assignments.length === 0) {
      setSelectedAssignmentId(null);
      return;
    }

    if (
      !assignments.some((assignment) => assignment.id === selectedAssignmentId)
    ) {
      setSelectedAssignmentId(assignments[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments]);

  const selectedAssignment = useMemo(
    () =>
      assignments.find(
        (assignment) => assignment.id === selectedAssignmentId,
      ) ?? null,
    [assignments, selectedAssignmentId],
  );

  const departmentId = selectedAssignment?.department_id ?? null;
  const lineNo = selectedAssignment?.line_no ?? null;
  const departmentName = selectedAssignment?.departments?.name ?? "Department";

  async function fetchPoProfiles() {
    if (departmentId === null || lineNo === null) return;

    setLoadingProfiles(true);

    const { data, error } = await supabase
      .from("po_profiles")
      .select(
        "id, style_no, color, po_number, cut_number, hourly_target, notes, status",
      )
      .eq("department_id", departmentId)
      .eq("line_no", lineNo)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    setLoadingProfiles(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setPoProfiles(data ?? []);
  }

  useEffect(() => {
    setSelectedProfileId(null);
    setPoProfiles([]);

    if (departmentId === null || lineNo === null) return;
    fetchPoProfiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departmentId, lineNo]);

  const selectedProfile = useMemo(
    () => poProfiles.find((item) => item.id === selectedProfileId) ?? null,
    [poProfiles, selectedProfileId],
  );

  const canSubmit = useMemo(
    () =>
      Boolean(
        profile?.id &&
        departmentId !== null &&
        lineNo !== null &&
        selectedProfile,
      ),
    [departmentId, lineNo, profile, selectedProfile],
  );

  function updateNewProfileField(field, value) {
    setNewProfile((current) => ({ ...current, [field]: value }));
  }

  function updateMetric(field, value) {
    setMetrics((current) => ({ ...current, [field]: value }));
  }

  async function handleCreateProfile() {
    if (departmentId === null || lineNo === null || !profile?.id) {
      setNotice("Select a department/line assignment first.");
      return;
    }

    const styleNo = newProfile.style_no.trim();
    const poNumber = newProfile.po_number.trim();

    if (!styleNo || !poNumber) {
      setNotice("Style No and PO Number are required to create a profile.");
      return;
    }

    setCreatingProfile(true);
    setNotice("");

    const { data, error } = await supabase
      .from("po_profiles")
      .insert({
        department_id: departmentId,
        line_no: lineNo,
        style_no: styleNo,
        color: newProfile.color.trim() || null,
        po_number: poNumber,
        cut_number: newProfile.cut_number.trim() || null,
        hourly_target: Number(newProfile.hourly_target) || 0,
        notes: newProfile.notes.trim() || null,
        created_by: profile.id,
      })
      .select()
      .single();

    setCreatingProfile(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setShowNewProfileForm(false);
    setNewProfile(createEmptyNewProfile());
    setPoProfiles((current) => [data, ...current]);
    setSelectedProfileId(data.id);
    setNotice("Profile created and selected.");
  }

  async function handleMarkComplete() {
    if (!selectedProfile) return;

    const confirmed = window.confirm(
      "Mark this PO as complete? It will be locked and only management can reopen it.",
    );
    if (!confirmed) return;

    setCompletingProfile(true);
    setNotice("");

    const { error } = await supabase
      .from("po_profiles")
      .update({ status: "completed" })
      .eq("id", selectedProfile.id);

    setCompletingProfile(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setPoProfiles((current) =>
      current.filter((item) => item.id !== selectedProfile.id),
    );
    setSelectedProfileId(null);
    setNotice(
      "PO marked complete and locked. Ask management to reopen it if needed.",
    );
  }

  async function handleSubmit() {
    if (!profile?.id || departmentId === null || lineNo === null) {
      setNotice("Select a department/line assignment first.");
      return;
    }

    if (!selectedProfile) {
      setNotice("Select or create a PO/Style profile first.");
      return;
    }

    setSaving(true);
    setNotice("");

    const metricValues = METRIC_FIELDS.reduce((accumulator, field) => {
      const raw = metrics[field];
      const numeric = Number(raw);
      accumulator[field] = raw !== "" && Number.isFinite(numeric) ? numeric : 0;
      return accumulator;
    }, {});

    const payload = {
      user_id: profile.id,
      department_id: departmentId,
      line_no: lineNo,
      po_profile_id: selectedProfile.id,
      po_number: selectedProfile.po_number,
      time_slot: buildTimestampFromSlot(selectedSlot),
      ...metricValues,
    };

    const { error } = await supabase.from("production_logs").insert(payload);
    setSaving(false);

    if (error) {
      setNotice(error.message);
      return;
    }

    setNotice("Saved. Moving to the next slot.");
    setMetrics(createEmptyMetrics());

    const currentIndex = TIME_SLOTS.indexOf(selectedSlot);
    const nextSlot =
      TIME_SLOTS[Math.min(currentIndex + 1, TIME_SLOTS.length - 1)];
    setSelectedSlot(nextSlot);
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-white/5 p-4 shadow-2xl shadow-cyan-950/20 backdrop-blur md:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
            Mobile recorder
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-white">
            Fast production entry
          </h2>
          <p className="text-sm text-slate-300">
            Thumb-friendly controls for {departmentName} / Line No{" "}
            {lineNo ?? "-"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-xs text-slate-300">
          {profile?.role ?? "loading"}
        </div>
      </div>

      {notice ? (
        <div className="mt-4 rounded-2xl border border-cyan-400/20 bg-cyan-400/10 px-4 py-3 text-sm text-cyan-100">
          {notice}
        </div>
      ) : null}

      <div className="mt-5">
        <p className="mb-2 text-sm font-medium text-slate-200">Working line</p>

        {loadingAssignments ? (
          <p className="text-sm text-slate-400">Loading your assignments...</p>
        ) : null}

        {!loadingAssignments && assignments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/50 p-5 text-center">
            <p className="text-sm text-slate-300">
              You have no department/line assignments yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Ask an admin to assign you to a department and line before you can
              log production.
            </p>
          </div>
        ) : null}

        {!loadingAssignments && assignments.length > 0 ? (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {assignments.map((assignment) => {
              const active = assignment.id === selectedAssignmentId;
              return (
                <button
                  key={assignment.id}
                  type="button"
                  onClick={() => setSelectedAssignmentId(assignment.id)}
                  className={`shrink-0 rounded-full px-4 py-3 text-sm font-semibold transition ${active ? "bg-cyan-400 text-slate-950" : "border border-white/10 bg-slate-950/50 text-slate-200 hover:border-cyan-400/40"}`}
                >
                  {assignment.departments?.name ?? "Department"} · Line{" "}
                  {assignment.line_no}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="mt-5">
        <p className="mb-2 text-sm font-medium text-slate-200">Time slot</p>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {TIME_SLOTS.map((slot, index) => {
            const active = slot === selectedSlot;
            return (
              <button
                key={slot}
                ref={(element) => {
                  slotRefs.current[index] = element;
                }}
                onClick={() => setSelectedSlot(slot)}
                className={`shrink-0 rounded-full px-4 py-3 text-sm font-semibold transition ${active ? "bg-cyan-400 text-slate-950" : "border border-white/10 bg-slate-950/50 text-slate-200 hover:border-cyan-400/40"}`}
              >
                {slot}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-white/10 bg-slate-950/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-white">PO / Style profile</p>
          <button
            type="button"
            disabled={departmentId === null || lineNo === null}
            onClick={() => setShowNewProfileForm((current) => !current)}
            className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showNewProfileForm ? "Cancel new profile" : "+ New profile"}
          </button>
        </div>

        {loadingProfiles ? (
          <p className="mt-3 text-sm text-slate-400">Loading profiles...</p>
        ) : null}

        {!loadingProfiles &&
        departmentId !== null &&
        lineNo !== null &&
        poProfiles.length === 0 &&
        !showNewProfileForm ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-slate-950/50 p-5 text-center">
            <p className="text-sm text-slate-300">
              No active PO/Style profiles for this line yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Create one before you can log production.
            </p>
            <button
              type="button"
              onClick={() => setShowNewProfileForm(true)}
              className="mt-4 rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
            >
              + New profile
            </button>
          </div>
        ) : null}

        {!loadingProfiles && poProfiles.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {poProfiles.map((item) => {
              const active = item.id === selectedProfileId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedProfileId(item.id)}
                  className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${active ? "bg-cyan-400 text-slate-950" : "border border-white/10 bg-slate-950/50 text-slate-200 hover:border-cyan-400/40"}`}
                >
                  Style {item.style_no} · {item.color || "No color"} · PO{" "}
                  {item.po_number} · Cut {item.cut_number || "-"}
                </button>
              );
            })}
          </div>
        ) : null}

        {selectedProfile ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-slate-300">
            <p>Hourly target: {selectedProfile.hourly_target} pcs</p>
            {selectedProfile.notes ? (
              <p className="mt-1 text-xs text-slate-400">
                {selectedProfile.notes}
              </p>
            ) : null}
            <button
              type="button"
              disabled={completingProfile}
              onClick={handleMarkComplete}
              className="mt-3 rounded-full border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-xs font-semibold text-rose-100 transition hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {completingProfile ? "Marking complete..." : "Mark PO complete"}
            </button>
          </div>
        ) : null}

        {showNewProfileForm ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-slate-200">
                <span>Style No</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.style_no}
                  onChange={(event) =>
                    updateNewProfileField("style_no", event.target.value)
                  }
                  placeholder="0310"
                />
              </label>
              <label className="space-y-2 text-sm text-slate-200">
                <span>Color</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.color}
                  onChange={(event) =>
                    updateNewProfileField("color", event.target.value)
                  }
                  placeholder="Navy"
                />
              </label>
              <label className="space-y-2 text-sm text-slate-200">
                <span>PO Number</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.po_number}
                  onChange={(event) =>
                    updateNewProfileField("po_number", event.target.value)
                  }
                  placeholder="95519"
                />
              </label>
              <label className="space-y-2 text-sm text-slate-200">
                <span>Cut Number</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.cut_number}
                  onChange={(event) =>
                    updateNewProfileField("cut_number", event.target.value)
                  }
                  placeholder="C-12"
                />
              </label>
              <label className="space-y-2 text-sm text-slate-200">
                <span>Hourly Target</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.hourly_target}
                  onChange={(event) =>
                    updateNewProfileField("hourly_target", event.target.value)
                  }
                  placeholder="120"
                />
              </label>
              <label className="space-y-2 text-sm text-slate-200 sm:col-span-2">
                <span>Notes</span>
                <textarea
                  className="min-h-20 w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newProfile.notes}
                  onChange={(event) =>
                    updateNewProfileField("notes", event.target.value)
                  }
                  placeholder="Fabric note, delivery note, etc."
                />
              </label>
            </div>

            <button
              type="button"
              disabled={creatingProfile}
              onClick={handleCreateProfile}
              className="mt-4 rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingProfile ? "Creating..." : "Create profile"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {METRIC_FIELDS.map((field) => (
          <div
            key={field}
            className="rounded-3xl border border-white/10 bg-slate-950/40 p-4"
          >
            <p className="text-sm font-medium text-white">
              {METRIC_LABELS[field]}
            </p>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              placeholder="0"
              value={metrics[field]}
              onChange={(event) => updateMetric(field, event.target.value)}
              className="mt-3 w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-2xl font-semibold text-white outline-none focus:border-cyan-400/60"
            />
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={!canSubmit || saving}
          onClick={handleSubmit}
          className="flex-1 rounded-2xl bg-cyan-400 px-4 py-4 text-lg font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save entry"}
        </button>
      </div>
    </section>
  );
}
