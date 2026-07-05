"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { METRIC_FIELDS, METRIC_LABELS } from "../lib/factory";

function pad(value) {
  return String(value).padStart(2, "0");
}

function getCurrentMonthInput() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

function monthKeyFromInput(monthInput) {
  return `${monthInput}-01`;
}

function getMonthRange(monthInput) {
  const [yearValue, monthValue] = monthInput.split("-").map(Number);
  const start = new Date(yearValue, monthValue - 1, 1);
  const end = new Date(yearValue, monthValue, 1);

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

function formatMonthLabel(monthInput) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(new Date(`${monthInput}-01T00:00:00`));
}

function formatDayLabel(isoValue) {
  return new Intl.DateTimeFormat("en", { day: "numeric" }).format(
    new Date(isoValue),
  );
}

function isSameDay(firstIso, secondDate = new Date()) {
  const first = new Date(firstIso);
  return (
    first.getFullYear() === secondDate.getFullYear() &&
    first.getMonth() === secondDate.getMonth() &&
    first.getDate() === secondDate.getDate()
  );
}

function createEmptyMetrics() {
  return METRIC_FIELDS.reduce((accumulator, field) => {
    accumulator[field] = 0;
    return accumulator;
  }, {});
}

function sumMetrics(rows) {
  return rows.reduce((accumulator, row) => {
    for (const field of METRIC_FIELDS) {
      accumulator[field] += Number(row[field] ?? 0);
    }
    return accumulator;
  }, createEmptyMetrics());
}

function getOrderKey(styleId, poNumber) {
  return `${styleId}::${poNumber}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function ProgressRing({
  value,
  size = 140,
  stroke = 14,
  accent = "#22d3ee",
  track = "rgba(15,23,42,0.45)",
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalizedValue = clamp(value, 0, 100);
  const offset = circumference - (normalizedValue / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={track}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="text-3xl font-semibold text-white">
          {Math.round(normalizedValue)}%
        </p>
        <p className="mt-1 text-xs uppercase tracking-[0.26em] text-slate-300">
          progress
        </p>
      </div>
    </div>
  );
}

function SparkBars({ buckets }) {
  const maxValue = Math.max(1, ...buckets.map((bucket) => bucket.value));

  return (
    <div className="flex h-44 items-end gap-2 rounded-3xl border border-white/10 bg-slate-950/35 p-4">
      {buckets.map((bucket) => {
        const height =
          bucket.value > 0 ? Math.max(10, (bucket.value / maxValue) * 100) : 8;

        return (
          <div
            key={bucket.label}
            className="flex flex-1 flex-col items-center gap-2"
          >
            <div className="flex h-36 w-full items-end rounded-2xl bg-white/5 px-1 py-1">
              <div
                className="w-full rounded-xl bg-gradient-to-t from-cyan-500 via-cyan-300 to-emerald-300 shadow-lg shadow-cyan-950/30"
                style={{ height: `${height}%` }}
              />
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-slate-100">
                {bucket.label}
              </p>
              <p className="text-[11px] text-slate-400">{bucket.value}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ComparisonBars({ rows }) {
  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const planned = Number(row.plannedQuantity ?? 0);
        const actual = Number(row.actualQuantity ?? 0);
        const maxValue = Math.max(planned, actual, 1);
        const plannedWidth = `${(planned / maxValue) * 100}%`;
        const actualWidth = `${(actual / maxValue) * 100}%`;
        const progress =
          planned > 0
            ? clamp((actual / planned) * 100, 0, 999)
            : actual > 0
              ? 100
              : 0;

        return (
          <div
            key={row.key}
            className="rounded-3xl border border-white/10 bg-slate-950/35 p-4"
          >
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                  PO target
                </p>
                <h4 className="mt-1 text-lg font-semibold text-white">
                  Style {row.styleCode} · PO {row.poNumber}
                </h4>
                <p className="text-sm text-slate-300">
                  Planned {planned} pcs · Actual {actual} pcs
                </p>
              </div>
              <div className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-sm text-cyan-100">
                {Math.round(progress)}%
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-slate-400">
                  <span>Planned</span>
                  <span>{planned}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-amber-400/80"
                    style={{ width: plannedWidth }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-slate-400">
                  <span>Actual</span>
                  <span>{actual}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-cyan-400"
                    style={{ width: actualWidth }}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DesktopDashboard({ profile, initialLogs = [] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [monthlyGoals, setMonthlyGoals] = useState([]);
  const [productionOrders, setProductionOrders] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthInput());
  const [activeTab, setActiveTab] = useState("summary");
  const [loading, setLoading] = useState(false);
  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(createEmptyMetrics());
  const [notice, setNotice] = useState("");
  const [creatingUser, setCreatingUser] = useState(false);
  const [creatingDepartment, setCreatingDepartment] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState("");
  const [newUser, setNewUser] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "recorder",
    assignments: [{ department_id: "", line_no: "" }],
  });
  const [monthlyGoalForm, setMonthlyGoalForm] = useState({
    title: "Monthly factory target",
    target_quantity: "",
    notes: "",
  });
  const [orderForm, setOrderForm] = useState({
    style_code: "",
    po_number: "",
    target_quantity: "",
    notes: "",
  });

  const canManageGoals =
    profile.role === "admin" || profile.role === "management";
  const canManageUsers = profile.role === "admin";

  function getAuthHeaders() {
    return supabase.auth.getSession().then(({ data }) => {
      const accessToken = data?.session?.access_token;

      if (!accessToken) {
        return null;
      }

      return {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      };
    });
  }

  async function loadDepartments() {
    setLoadingDepartments(true);

    const { data, error: queryError } = await supabase
      .from("departments")
      .select("id, name")
      .eq("is_active", true)
      .order("name");

    if (queryError) {
      setError(queryError.message);
      setDepartments([]);
      setLoadingDepartments(false);
      return;
    }

    setDepartments(data ?? []);
    setLoadingDepartments(false);
  }

  async function loadMonthData(monthInput) {
    const { startIso, endIso } = getMonthRange(monthInput);
    setLoading(true);
    setError("");

    const [logResult, goalResult, orderResult] = await Promise.all([
      supabase
        .from("production_logs")
        .select(
          "id, user_id, department_id, line_no, style_id, po_number, time_slot, qty_cut, qty_line_in, qty_line_out, qty_qc_passed, qty_hanger_out, qty_iron, qty_warehouse_in, departments(name), styles(code, target_quantity), profiles(full_name)",
        )
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("time_slot", { ascending: true }),
      supabase
        .from("monthly_goals")
        .select("id, goal_month, title, target_quantity, notes, created_at")
        .eq("goal_month", monthKeyFromInput(monthInput))
        .order("created_at", { ascending: true }),
      supabase
        .from("production_orders")
        .select(
          "id, style_id, po_number, month_key, target_quantity, notes, is_active, created_at, styles(code)",
        )
        .eq("month_key", monthKeyFromInput(monthInput))
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
    ]);

    const nextError =
      logResult.error?.message ||
      goalResult.error?.message ||
      orderResult.error?.message ||
      "";

    if (nextError) {
      setError(nextError);
    }

    setLogs(logResult.data ?? []);
    setMonthlyGoals(goalResult.data ?? []);
    setProductionOrders(orderResult.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadDepartments();
  }, []);

  useEffect(() => {
    setMonthlyGoalForm((current) => ({
      ...current,
      target_quantity: current.target_quantity || "",
    }));
    setOrderForm((current) => ({
      ...current,
      target_quantity: current.target_quantity || "",
    }));
    loadMonthData(selectedMonth);
  }, [selectedMonth]);

  useEffect(() => {
    setMonthlyGoalForm((current) => ({
      ...current,
      title: current.title || "Monthly factory target",
    }));
  }, [selectedMonth]);

  const orderRows = useMemo(() => {
    const map = new Map();

    for (const order of productionOrders) {
      const styleCode = order.styles?.code ?? "Style";
      const key = getOrderKey(order.style_id, order.po_number);
      map.set(key, {
        key,
        styleId: order.style_id,
        styleCode,
        poNumber: order.po_number,
        plannedQuantity: Number(order.target_quantity ?? 0),
        actualQuantity: 0,
        notes: order.notes ?? "",
      });
    }

    for (const log of logs) {
      const styleCode = log.styles?.code ?? "Style";
      const poNumber = log.po_number || "Unassigned";
      const key = getOrderKey(log.style_id, poNumber);

      if (!map.has(key)) {
        map.set(key, {
          key,
          styleId: log.style_id,
          styleCode,
          poNumber,
          plannedQuantity: 0,
          actualQuantity: 0,
          notes: "",
        });
      }

      const entry = map.get(key);
      entry.actualQuantity += Number(log.qty_line_out ?? 0);
    }

    return Array.from(map.values()).sort((first, second) => {
      if (first.styleCode === second.styleCode) {
        return String(first.poNumber).localeCompare(
          String(second.poNumber),
          undefined,
          { numeric: true },
        );
      }
      return String(first.styleCode).localeCompare(
        String(second.styleCode),
        undefined,
        { numeric: true },
      );
    });
  }, [logs, productionOrders]);

  const styleGroups = useMemo(() => {
    const map = new Map();

    for (const row of orderRows) {
      const key = row.styleCode;
      if (!map.has(key)) {
        map.set(key, {
          styleCode: row.styleCode,
          plannedTotal: 0,
          actualTotal: 0,
          orders: [],
        });
      }

      const entry = map.get(key);
      entry.plannedTotal += Number(row.plannedQuantity ?? 0);
      entry.actualTotal += Number(row.actualQuantity ?? 0);
      entry.orders.push(row);
    }

    return Array.from(map.values()).sort((first, second) => {
      if (second.actualTotal === first.actualTotal) {
        return String(first.styleCode).localeCompare(
          String(second.styleCode),
          undefined,
          { numeric: true },
        );
      }
      return second.actualTotal - first.actualTotal;
    });
  }, [orderRows]);

  const dayBuckets = useMemo(() => {
    const daysInMonth = new Date(
      Number(selectedMonth.slice(0, 4)),
      Number(selectedMonth.slice(5, 7)),
      0,
    ).getDate();
    const buckets = Array.from({ length: daysInMonth }, (_, index) => ({
      label: String(index + 1),
      value: 0,
    }));

    for (const log of logs) {
      const day = new Date(log.created_at).getDate();
      const bucket = buckets[day - 1];
      if (bucket) {
        bucket.value += Number(log.qty_line_out ?? 0);
      }
    }

    return buckets;
  }, [logs, selectedMonth]);

  const totalMonthlyTarget = useMemo(
    () =>
      monthlyGoals.reduce(
        (sum, goal) => sum + Number(goal.target_quantity ?? 0),
        0,
      ),
    [monthlyGoals],
  );
  const totalPlannedPoTarget = useMemo(
    () =>
      orderRows.reduce((sum, row) => sum + Number(row.plannedQuantity ?? 0), 0),
    [orderRows],
  );
  const totalActualMonth = useMemo(
    () => logs.reduce((sum, log) => sum + Number(log.qty_line_out ?? 0), 0),
    [logs],
  );
  const todayActual = useMemo(
    () =>
      logs
        .filter((log) => isSameDay(log.created_at))
        .reduce((sum, log) => sum + Number(log.qty_line_out ?? 0), 0),
    [logs],
  );
  const monthlyGoalProgress =
    totalMonthlyTarget > 0 ? (totalActualMonth / totalMonthlyTarget) * 100 : 0;
  const poGoalProgress =
    totalPlannedPoTarget > 0
      ? (totalActualMonth / totalPlannedPoTarget) * 100
      : 0;
  const loggedEntries = logs.length;
  const stylesCount = styleGroups.length;
  const topOrderRows = orderRows.slice(0, 8);
  const monthlyGoalSummary = monthlyGoals[0] ?? null;

  async function beginEdit(log) {
    setEditingId(log.id);
    const nextDraft = {};
    for (const field of METRIC_FIELDS) {
      nextDraft[field] = Number(log[field] ?? 0);
    }
    setDraft(nextDraft);
    setNotice("");
  }

  async function saveEdit(logId) {
    const { error: updateError } = await supabase
      .from("production_logs")
      .update(draft)
      .eq("id", logId);

    if (updateError) {
      setNotice(updateError.message);
      return;
    }

    setNotice("Entry updated successfully.");
    setEditingId(null);
    await loadMonthData(selectedMonth);
  }

  async function ensureStyleRow(styleCode) {
    const normalizedCode = styleCode.trim();

    const { data: existingStyle, error: selectError } = await supabase
      .from("styles")
      .select("id, code")
      .eq("code", normalizedCode)
      .maybeSingle();

    if (selectError) {
      throw new Error(selectError.message);
    }

    if (existingStyle) {
      return existingStyle;
    }

    const { data: createdStyle, error: insertError } = await supabase
      .from("styles")
      .upsert(
        [
          {
            code: normalizedCode,
            description: "Production style catalog entry",
          },
        ],
        { onConflict: "code" },
      )
      .select("id, code")
      .single();

    if (insertError) {
      throw new Error(insertError.message);
    }

    return createdStyle;
  }

  async function createDepartment(event) {
    event.preventDefault();
    setCreatingDepartment(true);
    setNotice("");
    setError("");

    const headers = await getAuthHeaders();

    if (!headers) {
      setError("Please sign in again.");
      setCreatingDepartment(false);
      return;
    }

    const response = await fetch("/api/admin/departments", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: newDepartmentName }),
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setError(payload.error || "Unable to create department.");
      setCreatingDepartment(false);
      return;
    }

    setNotice(
      `Created ${payload.department?.name ?? "department"} successfully.`,
    );
    setNewDepartmentName("");
    await loadDepartments();
    setCreatingDepartment(false);
  }

  async function createUser(event) {
    event.preventDefault();
    setCreatingUser(true);
    setNotice("");
    setError("");

    if (!newUser.full_name || !newUser.email || !newUser.password) {
      setError("Full name, email, and password are required.");
      setCreatingUser(false);
      return;
    }

    const validAssignments = newUser.assignments
      .filter((assignment) => assignment.department_id && assignment.line_no)
      .map((assignment) => ({
        department_id: Number(assignment.department_id),
        line_no: Number(assignment.line_no),
      }));

    if (newUser.role === "recorder" && validAssignments.length === 0) {
      setError("Recorders need at least one department + line assignment.");
      setCreatingUser(false);
      return;
    }

    const headers = await getAuthHeaders();

    if (!headers) {
      setError("Please sign in again.");
      setCreatingUser(false);
      return;
    }

    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers,
      body: JSON.stringify({
        full_name: newUser.full_name,
        email: newUser.email,
        password: newUser.password,
        role: newUser.role,
        assignments: validAssignments,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setError(payload.error || "Unable to create user.");
      setCreatingUser(false);
      return;
    }

    setNotice(`Created ${payload.user?.email ?? "new user"} successfully.`);
    setNewUser({
      full_name: "",
      email: "",
      password: "",
      role: "recorder",
      assignments: [{ department_id: "", line_no: "" }],
    });
    setCreatingUser(false);
  }

  async function createMonthlyGoal(event) {
    event.preventDefault();
    setSavingGoal(true);
    setNotice("");
    setError("");

    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        setError("Please sign in again.");
        setSavingGoal(false);
        return;
      }

      const response = await supabase.from("monthly_goals").upsert(
        [
          {
            goal_month: monthKeyFromInput(selectedMonth),
            title: monthlyGoalForm.title.trim() || "Monthly factory target",
            target_quantity: Number(monthlyGoalForm.target_quantity || 0),
            notes: monthlyGoalForm.notes.trim() || null,
            created_by: profile.id,
          },
        ],
        { onConflict: "goal_month" },
      );

      if (response.error) {
        setError(response.error.message);
        setSavingGoal(false);
        return;
      }

      setNotice("Monthly goal saved.");
      setMonthlyGoalForm((current) => ({ ...current, notes: "" }));
      await loadMonthData(selectedMonth);
    } catch (saveError) {
      setError(saveError.message);
    }

    setSavingGoal(false);
  }

  async function createProductionOrder(event) {
    event.preventDefault();
    setSavingOrder(true);
    setNotice("");
    setError("");

    try {
      const style = await ensureStyleRow(orderForm.style_code);
      const headers = await getAuthHeaders();

      if (!headers) {
        setError("Please sign in again.");
        setSavingOrder(false);
        return;
      }

      const response = await supabase.from("production_orders").upsert(
        [
          {
            style_id: style.id,
            po_number: orderForm.po_number.trim(),
            month_key: monthKeyFromInput(selectedMonth),
            target_quantity: Number(orderForm.target_quantity || 0),
            notes: orderForm.notes.trim() || null,
            created_by: profile.id,
            is_active: true,
          },
        ],
        { onConflict: "style_id,po_number,month_key" },
      );

      if (response.error) {
        setError(response.error.message);
        setSavingOrder(false);
        return;
      }

      setNotice(`Saved PO target for style ${style.code}.`);
      setOrderForm({
        style_code: "",
        po_number: "",
        target_quantity: "",
        notes: "",
      });
      await loadMonthData(selectedMonth);
    } catch (saveError) {
      setError(saveError.message);
    }

    setSavingOrder(false);
  }

  const monthlyGoalCards = monthlyGoals.map((goal) => ({
    label: goal.title,
    value: Number(goal.target_quantity ?? 0),
  }));

  return (
    <section className="rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,_rgba(15,23,42,0.92)_0%,_rgba(2,6,23,0.96)_100%)] p-4 shadow-[0_30px_80px_rgba(2,6,23,0.6)] backdrop-blur md:p-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-cyan-300/80">
            Desktop management
          </p>
          <h2 className="mt-1 text-3xl font-semibold text-white">
            Management cockpit
          </h2>
          <p className="text-sm text-slate-300">
            Signed in as {profile.full_name || profile.email}. Track monthly
            goals, PO targets, and live actuals in one place.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
            Role: {profile.role}
          </div>
          <button
            onClick={() => loadMonthData(selectedMonth)}
            className="rounded-full border border-white/10 bg-slate-950/40 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-cyan-400/40 hover:text-white"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="rounded-full border border-white/10 bg-white/5 p-1">
          {["summary", "details"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${activeTab === tab ? "bg-cyan-400 text-slate-950" : "text-slate-200 hover:text-white"}`}
            >
              {tab === "summary" ? "Summary view" : "PO detail view"}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/40 px-4 py-2 text-sm text-slate-200">
          <span>Month</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(event) => setSelectedMonth(event.target.value)}
            className="bg-transparent text-white outline-none"
          />
        </label>
      </div>

      {error ? (
        <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {notice}
        </div>
      ) : null}

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-slate-400">Monthly actual</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {totalActualMonth}
          </p>
          <p className="mt-1 text-xs uppercase tracking-[0.24em] text-cyan-300/80">
            {formatMonthLabel(selectedMonth)}
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-slate-400">Monthly target</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {totalMonthlyTarget}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Management-set goal for the month
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-slate-400">PO planned total</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {totalPlannedPoTarget}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sum of all PO target quantities
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-slate-400">Today actual</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {todayActual}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Updates with hourly recorder entries
          </p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm text-slate-400">Styles / entries</p>
          <p className="mt-2 text-3xl font-semibold text-white">
            {stylesCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {loggedEntries} log rows loaded
          </p>
        </div>
      </div>

      {activeTab === "summary" ? (
        <div className="mt-5 space-y-5">
          <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
            <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/35 p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                    Monthly goal status
                  </p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">
                    Target vs actual
                  </h3>
                  <p className="text-sm text-slate-300">
                    Separate the monthly factory goal from the sum of PO
                    commitments.
                  </p>
                </div>
                <ProgressRing value={monthlyGoalProgress} accent="#34d399" />
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-sm text-slate-400">Goal gap</p>
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {Math.max(0, totalMonthlyTarget - totalActualMonth)}
                  </p>
                </div>
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-sm text-slate-400">PO gap</p>
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {Math.max(0, totalPlannedPoTarget - totalActualMonth)}
                  </p>
                </div>
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-sm text-slate-400">Goal progress</p>
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {Math.round(monthlyGoalProgress)}%
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-3 text-sm font-medium text-slate-200">
                  Daily production trend
                </p>
                <SparkBars
                  buckets={dayBuckets.slice(
                    Math.max(0, dayBuckets.length - 14),
                  )}
                />
              </div>
            </div>

            <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/35 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-amber-300/80">
                    PO dashboard
                  </p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">
                    Planned vs actual by PO
                  </h3>
                  <p className="text-sm text-slate-300">
                    A quick visual check for every active PO in the selected
                    month.
                  </p>
                </div>
                <div className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-sm text-amber-100">
                  {Math.round(poGoalProgress)}%
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {topOrderRows.length ? (
                  <ComparisonBars rows={topOrderRows} />
                ) : (
                  <div className="rounded-3xl border border-dashed border-white/15 bg-white/5 p-6 text-sm text-slate-300">
                    No PO goals have been created for this month yet.
                  </div>
                )}
              </div>
            </div>
          </div>

          {canManageGoals ? (
            <div className="grid gap-4 xl:grid-cols-2">
              <form
                onSubmit={createMonthlyGoal}
                className="rounded-[1.75rem] border border-emerald-400/20 bg-emerald-400/5 p-5"
              >
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-emerald-300/80">
                    Management goal
                  </p>
                  <h3 className="mt-1 text-xl font-semibold text-white">
                    Set monthly factory target
                  </h3>
                  <p className="text-sm text-slate-300">
                    This is the management-set monthly goal, separate from PO
                    commitments.
                  </p>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>Month</span>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(event) => setSelectedMonth(event.target.value)}
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>Target pieces</span>
                    <input
                      type="number"
                      min="0"
                      value={monthlyGoalForm.target_quantity}
                      onChange={(event) =>
                        setMonthlyGoalForm((current) => ({
                          ...current,
                          target_quantity: event.target.value,
                        }))
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                      placeholder="15000"
                    />
                  </label>
                </div>

                <label className="mt-3 block space-y-2 text-sm text-slate-200">
                  <span>Title</span>
                  <input
                    value={monthlyGoalForm.title}
                    onChange={(event) =>
                      setMonthlyGoalForm((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                    placeholder="Monthly factory target"
                  />
                </label>

                <label className="mt-3 block space-y-2 text-sm text-slate-200">
                  <span>Notes</span>
                  <textarea
                    value={monthlyGoalForm.notes}
                    onChange={(event) =>
                      setMonthlyGoalForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                    className="min-h-28 w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                    placeholder="Why this target matters this month"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingGoal}
                  className="mt-4 rounded-2xl bg-emerald-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingGoal ? "Saving goal..." : "Save monthly goal"}
                </button>
              </form>

              <form
                onSubmit={createProductionOrder}
                className="rounded-[1.75rem] border border-amber-400/20 bg-amber-400/5 p-5"
              >
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-amber-300/80">
                    Style and PO target
                  </p>
                  <h3 className="mt-1 text-xl font-semibold text-white">
                    Set style PO quantity
                  </h3>
                  <p className="text-sm text-slate-300">
                    Add each PO under a style so management can compare planned
                    vs actual production clearly.
                  </p>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>Month</span>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(event) => setSelectedMonth(event.target.value)}
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>Style code</span>
                    <input
                      value={orderForm.style_code}
                      onChange={(event) =>
                        setOrderForm((current) => ({
                          ...current,
                          style_code: event.target.value,
                        }))
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                      placeholder="3003"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>PO number</span>
                    <input
                      value={orderForm.po_number}
                      onChange={(event) =>
                        setOrderForm((current) => ({
                          ...current,
                          po_number: event.target.value,
                        }))
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                      placeholder="95519"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-slate-200">
                    <span>PO target</span>
                    <input
                      type="number"
                      min="0"
                      value={orderForm.target_quantity}
                      onChange={(event) =>
                        setOrderForm((current) => ({
                          ...current,
                          target_quantity: event.target.value,
                        }))
                      }
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                      placeholder="1200"
                    />
                  </label>
                </div>

                <label className="mt-3 block space-y-2 text-sm text-slate-200">
                  <span>Notes</span>
                  <textarea
                    value={orderForm.notes}
                    onChange={(event) =>
                      setOrderForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                    className="min-h-28 w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none"
                    placeholder="PO detail, delivery note, or quality note"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingOrder}
                  className="mt-4 rounded-2xl bg-amber-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingOrder ? "Saving PO..." : "Save PO target"}
                </button>
              </form>
            </div>
          ) : null}

          <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/35 p-5">
            <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                  Goal snapshot
                </p>
                <h3 className="mt-1 text-xl font-semibold text-white">
                  Monthly goals and PO targets
                </h3>
              </div>
              <p className="text-sm text-slate-400">
                {monthlyGoalSummary
                  ? monthlyGoalSummary.title
                  : "No monthly goal set yet"}
              </p>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {monthlyGoalCards.length ? (
                monthlyGoalCards.map((goal) => (
                  <div
                    key={goal.label}
                    className="rounded-3xl border border-white/10 bg-white/5 p-4"
                  >
                    <p className="text-sm text-slate-400">{goal.label}</p>
                    <p className="mt-2 text-3xl font-semibold text-white">
                      {goal.value}
                    </p>
                  </div>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-white/15 bg-white/5 p-4 text-sm text-slate-300 md:col-span-3">
                  No monthly goals have been saved for this month yet.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === "details" ? (
        <div className="mt-5 space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {styleGroups.length ? (
              styleGroups.map((styleGroup) => {
                const progress =
                  styleGroup.plannedTotal > 0
                    ? clamp(
                        (styleGroup.actualTotal / styleGroup.plannedTotal) *
                          100,
                        0,
                        999,
                      )
                    : styleGroup.actualTotal > 0
                      ? 100
                      : 0;

                return (
                  <div
                    key={styleGroup.styleCode}
                    className="rounded-[1.75rem] border border-white/10 bg-slate-950/35 p-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                          Style detail
                        </p>
                        <h3 className="mt-1 text-2xl font-semibold text-white">
                          Style {styleGroup.styleCode}
                        </h3>
                        <p className="text-sm text-slate-300">
                          Planned {styleGroup.plannedTotal} pcs · Actual{" "}
                          {styleGroup.actualTotal} pcs
                        </p>
                      </div>
                      <div className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-sm text-cyan-100">
                        {Math.round(progress)}%
                      </div>
                    </div>

                    <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-300"
                        style={{ width: `${clamp(progress, 0, 100)}%` }}
                      />
                    </div>

                    <div className="mt-4 space-y-3">
                      {styleGroup.orders.map((order) => {
                        const orderProgress =
                          order.plannedQuantity > 0
                            ? clamp(
                                (order.actualQuantity / order.plannedQuantity) *
                                  100,
                                0,
                                999,
                              )
                            : order.actualQuantity > 0
                              ? 100
                              : 0;

                        return (
                          <div
                            key={order.key}
                            className="rounded-3xl border border-white/10 bg-white/5 p-4"
                          >
                            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                              <div>
                                <p className="text-sm font-medium text-white">
                                  PO {order.poNumber}
                                </p>
                                <p className="text-xs text-slate-400">
                                  Planned {order.plannedQuantity} pcs
                                </p>
                              </div>
                              <div className="text-right text-sm text-slate-200">
                                <p>Actual {order.actualQuantity}</p>
                                <p className="text-xs text-slate-400">
                                  {Math.round(orderProgress)}%
                                </p>
                              </div>
                            </div>
                            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full bg-amber-400"
                                style={{
                                  width: `${clamp(orderProgress, 0, 100)}%`,
                                }}
                              />
                            </div>
                            {order.notes ? (
                              <p className="mt-3 text-xs text-slate-400">
                                {order.notes}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-[1.75rem] border border-dashed border-white/15 bg-white/5 p-6 text-sm text-slate-300 lg:col-span-2">
                No PO details found for this month yet.
              </div>
            )}
          </div>

          <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/35 p-5">
            <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                  Audit view
                </p>
                <h3 className="mt-1 text-xl font-semibold text-white">
                  Current month production entries
                </h3>
              </div>
              <p className="text-sm text-slate-400">
                Use Edit to correct incorrect entries.
              </p>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-white/10 text-sm">
                <thead className="text-left text-slate-300">
                  <tr>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">Style / PO</th>
                    {METRIC_FIELDS.map((field) => (
                      <th key={field} className="py-2 px-2 text-center">
                        {METRIC_LABELS[field]}
                      </th>
                    ))}
                    <th className="py-2 pl-4">Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-100">
                  {logs.map((log) => {
                    const isEditing = editingId === log.id;

                    return (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-300">
                          {new Date(log.time_slot).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-300">
                          {log.departments?.name ?? "Department"}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-300">
                          {log.styles?.code ?? "Style"} /{" "}
                          {log.po_number ?? "PO"}
                        </td>
                        {METRIC_FIELDS.map((field) => (
                          <td key={field} className="py-3 px-2 text-center">
                            {isEditing ? (
                              <input
                                type="number"
                                min="0"
                                className="w-20 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-center text-white outline-none"
                                value={draft[field]}
                                onChange={(event) =>
                                  setDraft((current) => ({
                                    ...current,
                                    [field]: Number(event.target.value),
                                  }))
                                }
                              />
                            ) : (
                              log[field]
                            )}
                          </td>
                        ))}
                        <td className="py-3 pl-4">
                          {isEditing ? (
                            <div className="flex gap-2">
                              <button
                                className="rounded-xl bg-cyan-400 px-3 py-2 font-medium text-slate-950"
                                onClick={() => saveEdit(log.id)}
                              >
                                Save
                              </button>
                              <button
                                className="rounded-xl border border-white/10 px-3 py-2 text-slate-200"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              className="rounded-xl border border-white/10 px-3 py-2 text-slate-200 transition hover:border-cyan-400/40 hover:text-white"
                              onClick={() => beginEdit(log)}
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {canManageUsers ? (
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          <form
            onSubmit={createDepartment}
            className="rounded-3xl border border-white/10 bg-white/5 p-4 md:p-5"
          >
            <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                  Admin tools
                </p>
                <h3 className="mt-1 text-xl font-semibold text-white">
                  Create department
                </h3>
                <p className="text-sm text-slate-300">
                  Separate cutting, ironing, sewing, and warehouse teams.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end">
              <label className="space-y-2 text-sm text-slate-200 md:flex-1">
                <span>Department name</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newDepartmentName}
                  onChange={(event) => setNewDepartmentName(event.target.value)}
                  placeholder="Cutting Department"
                />
              </label>

              <button
                type="submit"
                disabled={creatingDepartment}
                className="rounded-2xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creatingDepartment
                  ? "Creating department..."
                  : "Create department"}
              </button>
            </div>
          </form>

          <form
            onSubmit={createUser}
            className="rounded-3xl border border-cyan-400/20 bg-cyan-400/5 p-4 md:p-5"
          >
            <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-cyan-300/80">
                  Admin tools
                </p>
                <h3 className="mt-1 text-xl font-semibold text-white">
                  Create new user
                </h3>
                <p className="text-sm text-slate-300">
                  This creates the Supabase auth account and the matching
                  profile row.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm text-slate-200">
                <span>Full name</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newUser.full_name}
                  onChange={(event) =>
                    setNewUser((current) => ({
                      ...current,
                      full_name: event.target.value,
                    }))
                  }
                  placeholder="Team Leader Name"
                />
              </label>

              <label className="space-y-2 text-sm text-slate-200">
                <span>Email</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newUser.email}
                  onChange={(event) =>
                    setNewUser((current) => ({
                      ...current,
                      email: event.target.value,
                    }))
                  }
                  placeholder="user@example.com"
                  type="email"
                />
              </label>

              <label className="space-y-2 text-sm text-slate-200">
                <span>Temp password</span>
                <input
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newUser.password}
                  onChange={(event) =>
                    setNewUser((current) => ({
                      ...current,
                      password: event.target.value,
                    }))
                  }
                  placeholder="Temporary password"
                  type="password"
                />
              </label>

              <label className="space-y-2 text-sm text-slate-200">
                <span>Role</span>
                <select
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                  value={newUser.role}
                  onChange={(event) =>
                    setNewUser((current) => ({
                      ...current,
                      role: event.target.value,
                    }))
                  }
                >
                  <option value="admin">Admin</option>
                  <option value="management">Management</option>
                  <option value="recorder">Recorder</option>
                </select>
              </label>
            </div>

            {newUser.role === "recorder" ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-200">
                    Line assignments
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setNewUser((current) => ({
                        ...current,
                        assignments: [
                          ...current.assignments,
                          { department_id: "", line_no: "" },
                        ],
                      }))
                    }
                    className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
                  >
                    + Add line
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  This recorder will only be able to log production and manage
                  PO/Style profiles for the department + line combinations
                  selected here. Add one row per line they look after (a
                  recorder can cover multiple lines and departments).
                </p>

                {newUser.assignments.map((assignment, index) => (
                  <div
                    key={index}
                    className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/40 p-3 md:flex-row md:items-end"
                  >
                    <label className="space-y-2 text-sm text-slate-200 md:flex-1">
                      <span>Department</span>
                      <select
                        className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                        value={assignment.department_id}
                        onChange={(event) =>
                          setNewUser((current) => ({
                            ...current,
                            assignments: current.assignments.map(
                              (row, rowIndex) =>
                                rowIndex === index
                                  ? {
                                      ...row,
                                      department_id: event.target.value,
                                    }
                                  : row,
                            ),
                          }))
                        }
                      >
                        <option value="">Select department</option>
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-2 text-sm text-slate-200 md:w-40">
                      <span>Line No</span>
                      <input
                        className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-white outline-none focus:border-cyan-400/60"
                        value={assignment.line_no}
                        onChange={(event) =>
                          setNewUser((current) => ({
                            ...current,
                            assignments: current.assignments.map(
                              (row, rowIndex) =>
                                rowIndex === index
                                  ? { ...row, line_no: event.target.value }
                                  : row,
                            ),
                          }))
                        }
                        placeholder="1"
                        type="number"
                        min="1"
                      />
                    </label>

                    {newUser.assignments.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setNewUser((current) => ({
                            ...current,
                            assignments: current.assignments.filter(
                              (_, rowIndex) => rowIndex !== index,
                            ),
                          }))
                        }
                        className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm font-semibold text-rose-100 transition hover:bg-rose-400/20"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="mt-4">
              <button
                type="submit"
                disabled={creatingUser}
                className="rounded-2xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creatingUser ? "Creating user..." : "Create user"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/40 p-6 text-sm text-slate-300">
          Loading month data...
        </div>
      ) : null}
      {loadingDepartments ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/40 p-6 text-sm text-slate-300">
          Loading departments...
        </div>
      ) : null}
    </section>
  );
}
