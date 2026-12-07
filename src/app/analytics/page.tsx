"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Layers,
  Crosshair,
  GitCompareArrows,
  Users,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { useDashboard } from "@/components/DashboardShell";
import { DumbbellPlot, type DumbbellItem } from "@/components/DumbbellPlot";

type QuadrantKey = "mastery" | "surface" | "conceptual" | "at_risk";

interface AnalyticsResponse {
  summary: {
    hwMcRate: number | null;
    labMcRate: number | null;
    supervisionGap: number | null;
    psPassRate: number | null;
    activeStudents: number;
    totalResponses: number;
    contradictedCount: number;
    reattemptRowsCollapsed: number;
  };
  weeklyTrends: Array<{
    period: number;
    label: string;
    hwMcRate: number | null;
    labMcRate: number | null;
    overallMcRate: number | null;
    psPassRate: number | null;
    hwCount: number;
    labCount: number;
    psCount: number;
    activeStudents: number;
  }>;
  familyTrends: Array<Record<string, string | number | null>>;
  families: string[];
  familyLabels: Record<string, string>;
  dumbbellByClass: Array<{
    id: string;
    label: string;
    hwRate: number | null;
    labRate: number | null;
    gap: number | null;
    hwN: number;
    labN: number;
    students: number;
  }>;
  dumbbellByFamily: Array<{
    id: string;
    label: string;
    hwRate: number | null;
    labRate: number | null;
    gap: number | null;
    hwN: number;
    labN: number;
  }>;
  dumbbellByCode: Array<{
    id: string;
    label: string;
    family: string;
    hwRate: number;
    labRate: number;
    gap: number;
    hwN: number;
    labN: number;
  }>;
  quadrantClasses: Array<{
    class: string;
    students: number;
    mcRate: number;
    psPassRate: number;
    hwMcRate: number | null;
    labMcRate: number | null;
    quadrant: QuadrantKey;
  }>;
  quadrantStudents: Array<{
    student_id: string;
    alias: string;
    student_name: string;
    class: string;
    mcRate: number;
    psPassRate: number;
    mpCount: number;
    psCount: number;
    quadrant: QuadrantKey;
  }>;
  quadrantThresholds: {
    mcThreshold: number;
    psThreshold: number;
  };
  comparisonProfiles: Record<
    string,
    {
      id: string;
      label: string;
      students: number;
      hwMcRate: number | null;
      labMcRate: number | null;
      overallMcRate: number;
      supervisionGap: number | null;
      psPassRate: number | null;
      familyRates: Record<string, number>;
      weeklyRates: Array<{
        period: number;
        label: string;
        mcRate: number | null;
        psPassRate: number | null;
      }>;
    }
  >;
  filters: {
    classes: string[];
    weeks: number[];
    mergedWeekPairs: Array<[number, number]>;
  };
}

const FAMILY_COLORS: Record<string, string> = {
  VA: "#6366f1",
  OP: "#f43f5e",
  SQ: "#10b981",
  EX: "#f59e0b",
  IO: "#0ea5e9",
  CO: "#8b5cf6",
  LO: "#ec4899",
};

const QUADRANT_META: Record<
  QuadrantKey,
  { label: string; desc: string; color: string; pill: string }
> = {
  mastery: {
    label: "Mastery",
    desc: "Low MC, High PS Pass",
    color: "#10b981",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  surface: {
    label: "Surface / Suspicious",
    desc: "High MC, High PS Pass",
    color: "#f59e0b",
    pill: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  conceptual: {
    label: "Conceptual-Only",
    desc: "Low MC, Low PS Pass",
    color: "#0ea5e9",
    pill: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  at_risk: {
    label: "At-Risk",
    desc: "High MC, Low PS Pass",
    color: "#f43f5e",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
};

export default function DeepAnalysisPage() {
  const { openStudent, showRealIdentity } = useDashboard();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Global filters
  const [selectedClass, setSelectedClass] = useState("");
  const [weekMode, setWeekMode] = useState<"all" | "single" | "range">("all");
  const [weekStart, setWeekStart] = useState<number>(2);
  const [weekEnd, setWeekEnd] = useState<number>(5);
  const [contradicted, setContradicted] = useState<"exclude" | "include">("exclude");

  // Panel-local toggles
  const [trendMode, setTrendMode] = useState<"overview" | "families">("overview");
  const [dumbbellMode, setDumbbellMode] = useState<"class" | "family" | "code">("class");
  const [scatterMode, setScatterMode] = useState<"class" | "student">("class");
  const [entityA, setEntityA] = useState<string>("IF-50-01");
  const [entityB, setEntityB] = useState<string>("COHORT");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      weekMode,
      weekStart: String(weekStart),
      weekEnd: String(weekEnd),
      contradicted,
    });
    if (selectedClass) params.set("class", selectedClass);
    fetch(`/api/analytics?${params.toString()}`)
      .then((r) => r.json())
      .then((d: AnalyticsResponse) => {
        setData(d);
        if (d.filters?.classes?.length && !d.comparisonProfiles[entityA]) {
          setEntityA(d.filters.classes[0]);
        }
      })
      .finally(() => setLoading(false));
  }, [selectedClass, weekMode, weekStart, weekEnd, contradicted]);

  const mergedEndByStart = useMemo(() => {
    const pairs = data?.filters?.mergedWeekPairs ?? [[5, 6]];
    return new Map<number, number>(pairs);
  }, [data]);

  const dumbbellItems: DumbbellItem[] = useMemo(() => {
    if (!data) return [];
    if (dumbbellMode === "class") {
      return data.dumbbellByClass.map((d) => ({
        id: d.id,
        label: d.label,
        sublabel: `${d.students} students`,
        valueA: d.hwRate,
        valueB: d.labRate,
        metaA: `n=${d.hwN}`,
        metaB: `n=${d.labN}`,
        highlighted: selectedClass === d.id,
      }));
    }
    if (dumbbellMode === "family") {
      return data.dumbbellByFamily.map((d) => ({
        id: d.id,
        label: d.label,
        valueA: d.hwRate,
        valueB: d.labRate,
        metaA: `n=${d.hwN}`,
        metaB: `n=${d.labN}`,
      }));
    }
    return data.dumbbellByCode.map((d) => ({
      id: d.id,
      label: d.label,
      sublabel: d.family,
      valueA: d.hwRate,
      valueB: d.labRate,
      metaA: `n=${d.hwN}`,
      metaB: `n=${d.labN}`,
    }));
  }, [data, dumbbellMode, selectedClass]);

  const quadrantCounts = useMemo(() => {
    const counts: Record<QuadrantKey, number> = {
      mastery: 0,
      surface: 0,
      conceptual: 0,
      at_risk: 0,
    };
    if (!data) return counts;
    const list = scatterMode === "class" ? data.quadrantClasses : data.quadrantStudents;
    for (const item of list) {
      counts[item.quadrant]++;
    }
    return counts;
  }, [data, scatterMode]);

  const profileA = data?.comparisonProfiles?.[entityA];
  const profileB = data?.comparisonProfiles?.[entityB];

  const radarData = useMemo(() => {
    if (!data || !profileA || !profileB) return [];
    return data.families.map((fam) => ({
      family: fam,
      fullLabel: data.familyLabels[fam] || fam,
      A: profileA.familyRates[fam] ?? 0,
      B: profileB.familyRates[fam] ?? 0,
    }));
  }, [data, profileA, profileB]);

  const comparisonDumbbellItems: DumbbellItem[] = useMemo(() => {
    if (!data || !profileA || !profileB) return [];
    return data.families.map((fam) => ({
      id: fam,
      label: data.familyLabels[fam] || fam,
      valueA: profileA.familyRates[fam] ?? 0,
      valueB: profileB.familyRates[fam] ?? 0,
    }));
  }, [data, profileA, profileB]);

  if (!data && loading) {
    return (
      <div className="py-24 text-center text-slate-500 dark:text-slate-400">
        Computing deep analytics...
      </div>
    );
  }
  if (!data) return null;

  const availableWeeks = data.filters.weeks.length ? data.filters.weeks : [2, 3, 4, 5];
  const formatWeekOption = (w: number) => {
    const end = mergedEndByStart.get(w);
    return end !== undefined ? `Week ${w}–${end}` : `Week ${w}`;
  };

  return (
    <div className="space-y-6">
      {/* Header + Unified Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Deep Analysis Studio</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Sparkles className="w-3 h-3" />
              Multi-Angle
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Weekly trajectories, HW vs LAB supervision gap, MP–PS performance quadrants, and head-to-head class comparison
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">All Classes ({data.filters.classes.length})</option>
            {data.filters.classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={weekMode}
            onChange={(e) => setWeekMode(e.target.value as "all" | "single" | "range")}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="all">All Periods</option>
            <option value="single">Single Period</option>
            <option value="range">Period Range</option>
          </select>

          {weekMode === "single" && (
            <select
              value={weekStart}
              onChange={(e) => setWeekStart(Number(e.target.value))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {availableWeeks.map((w) => (
                <option key={w} value={w}>
                  {formatWeekOption(w)}
                </option>
              ))}
            </select>
          )}

          {weekMode === "range" && (
            <div className="flex items-center gap-1">
              <select
                value={weekStart}
                onChange={(e) => setWeekStart(Number(e.target.value))}
                className="px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {availableWeeks.map((w) => (
                  <option key={w} value={w}>
                    {formatWeekOption(w)}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">–</span>
              <select
                value={weekEnd}
                onChange={(e) => setWeekEnd(Number(e.target.value))}
                className="px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {availableWeeks.map((w) => (
                  <option key={w} value={w}>
                    {formatWeekOption(w)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <select
            value={contradicted}
            onChange={(e) => setContradicted(e.target.value as "exclude" | "include")}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            title="Filter responses contradicting Bank Soal"
          >
            <option value="exclude">
              Exclude Contradicted ({data.summary.contradictedCount.toLocaleString()})
            </option>
            <option value="include">Include Contradicted</option>
          </select>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="HW_MP Misconception"
          value={data.summary.hwMcRate !== null ? `${data.summary.hwMcRate}%` : "N/A"}
          sub="Unsupervised homework MC"
          icon={Activity}
          accent="text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-400"
        />
        <MetricCard
          title="LAB_MP Misconception"
          value={data.summary.labMcRate !== null ? `${data.summary.labMcRate}%` : "N/A"}
          sub="Supervised lab MC"
          icon={AlertTriangle}
          accent="text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400"
        />
        <MetricCard
          title="Supervision Gap (LAB − HW)"
          value={
            data.summary.supervisionGap !== null
              ? `${data.summary.supervisionGap > 0 ? "+" : ""}${data.summary.supervisionGap}%`
              : "N/A"
          }
          sub={
            data.summary.supervisionGap !== null && data.summary.supervisionGap > 0
              ? "Higher misconceptions under supervision"
              : "Misconceptions reduced in lab"
          }
          icon={TrendingUp}
          accent={
            (data.summary.supervisionGap ?? 0) > 0
              ? "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400"
              : "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400"
          }
        />
        <MetricCard
          title="PS All-Tests Pass Rate"
          value={data.summary.psPassRate !== null ? `${data.summary.psPassRate}%` : "N/A"}
          sub={`${data.summary.activeStudents.toLocaleString()} active students • ${data.summary.reattemptRowsCollapsed.toLocaleString()} reattempts deduped`}
          icon={CheckCircle2}
          accent="text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
      </div>

      {/* PANEL 1: Weekly Multi-Line Trajectory */}
      <section className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-500" />
              Weekly Trajectory: Misconception Rate vs Problem-Solving Pass Rate
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {trendMode === "overview"
                ? "Tracks unsupervised HW_MP, supervised LAB_MP, and coding HW_PS pass rates across course periods"
                : "Tracks misconception prevalence across all 7 conceptual families over time"}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70 self-start">
            <button
              onClick={() => setTrendMode("overview")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                trendMode === "overview"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              HW vs LAB vs PS
            </button>
            <button
              onClick={() => setTrendMode("families")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                trendMode === "families"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              7 Families
            </button>
          </div>
        </div>

        <div className="h-80">
          {trendMode === "overview" ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={data.weeklyTrends}
                margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
              >
                <defs>
                  <linearGradient id="labAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="psAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload;
                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 shadow-lg text-xs space-y-1.5">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {label} ({row.activeStudents} students)
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                            HW_MP MC Rate:
                          </span>
                          <span className="font-mono font-semibold">
                            {row.hwMcRate !== null ? `${row.hwMcRate}% (n=${row.hwCount})` : "N/A"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            LAB_MP MC Rate:
                          </span>
                          <span className="font-mono font-semibold">
                            {row.labMcRate !== null ? `${row.labMcRate}% (n=${row.labCount})` : "N/A"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            HW_PS Pass Rate:
                          </span>
                          <span className="font-mono font-semibold">
                            {row.psPassRate !== null ? `${row.psPassRate}% (n=${row.psCount})` : "N/A"}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="labMcRate"
                  fill="url(#labAreaGrad)"
                  stroke="#f43f5e"
                  strokeWidth={2.5}
                  dot={{ r: 5, fill: "#f43f5e", strokeWidth: 2, stroke: "#fff" }}
                  activeDot={{ r: 7 }}
                  name="LAB_MP Misconception %"
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="hwMcRate"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 5, fill: "#6366f1", strokeWidth: 2, stroke: "#fff" }}
                  activeDot={{ r: 7 }}
                  name="HW_MP Misconception %"
                  connectNulls
                />
                <Area
                  type="monotone"
                  dataKey="psPassRate"
                  fill="url(#psAreaGrad)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  strokeDasharray="6 3"
                  dot={{ r: 5, fill: "#10b981", strokeWidth: 2, stroke: "#fff" }}
                  activeDot={{ r: 7 }}
                  name="HW_PS All-Tests Pass %"
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.familyTrends}
                margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, "auto"]} unit="%" tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(val: unknown, name: string) => [
                    val !== null && val !== undefined ? `${val}%` : "N/A",
                    data.familyLabels[name] || name,
                  ]}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    fontSize: "12px",
                  }}
                />
                <Legend />
                {data.families.map((fam) => (
                  <Line
                    key={fam}
                    type="monotone"
                    dataKey={fam}
                    name={fam}
                    stroke={FAMILY_COLORS[fam] || "#64748b"}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* PANELS 2 & 3: Connected Dumbbell Dot Plot + Quadrant Scatter/Bubble Plot */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* PANEL 2: Connected Dumbbell Dot Plot */}
        <section className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Layers className="w-4 h-4 text-rose-500" />
                Supervision Gap Dumbbell (HW_MP → LAB_MP)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connected dot plot sorted by largest LAB − HW misconception shift
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70 self-start">
              {(
                [
                  ["class", "By Class"],
                  ["family", "By Family"],
                  ["code", "Top Codes"],
                ] as const
              ).map(([key, lbl]) => (
                <button
                  key={key}
                  onClick={() => setDumbbellMode(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    dumbbellMode === key
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <DumbbellPlot
            items={dumbbellItems}
            labelA="HW_MP"
            labelB="LAB_MP"
            colorA="#6366f1"
            colorB="#f43f5e"
            semanticGap={true}
          />
        </section>

        {/* PANEL 3: Quadrant Scatter / Bubble Plot */}
        <section className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-emerald-500" />
                Performance Quadrant: MC Rate vs PS Pass Rate
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {scatterMode === "class"
                  ? "Bubble size reflects student count per class"
                  : "Click any student dot to inspect their Student 360° drawer"}
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70 self-start">
              <button
                onClick={() => setScatterMode("class")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scatterMode === "class"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Classes (Bubble)
              </button>
              <button
                onClick={() => setScatterMode("student")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scatterMode === "student"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Students ({data.quadrantStudents.length})
              </button>
            </div>
          </div>

          {/* Quadrant Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(["mastery", "surface", "conceptual", "at_risk"] as QuadrantKey[]).map((qk) => (
              <div
                key={qk}
                className={`px-2.5 py-1.5 rounded-lg border text-xs ${QUADRANT_META[qk].pill}`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="truncate">{QUADRANT_META[qk].label}</span>
                  <span className="font-mono">{quadrantCounts[qk]}</span>
                </div>
                <div className="text-[10px] opacity-80 truncate">{QUADRANT_META[qk].desc}</div>
              </div>
            ))}
          </div>

          <div className="h-[340px] flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 15, right: 20, bottom: 20, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.18} />
                <XAxis
                  type="number"
                  dataKey="mcRate"
                  name="MC Rate"
                  unit="%"
                  domain={[0, scatterMode === "class" ? 60 : 100]}
                  tick={{ fontSize: 11 }}
                  label={{
                    value: "MP Misconception Rate (%)",
                    position: "insideBottom",
                    offset: -10,
                    fontSize: 11,
                    fill: "#64748b",
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="psPassRate"
                  name="PS Pass Rate"
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11 }}
                  label={{
                    value: "PS Pass Rate (%)",
                    angle: -90,
                    position: "insideLeft",
                    fontSize: 11,
                    fill: "#64748b",
                  }}
                />
                {scatterMode === "class" && (
                  <ZAxis type="number" dataKey="students" range={[140, 520]} name="Students" />
                )}
                <ReferenceLine
                  x={data.quadrantThresholds.mcThreshold}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
                <ReferenceLine
                  y={data.quadrantThresholds.psThreshold}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload;
                    if (scatterMode === "class") {
                      return (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 shadow-lg text-xs space-y-1">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.class} ({item.students} students)
                          </div>
                          <div>MC Rate: <span className="font-mono font-semibold">{item.mcRate}%</span></div>
                          <div>PS Pass Rate: <span className="font-mono font-semibold">{item.psPassRate}%</span></div>
                          <div className="text-[11px] text-slate-500">
                            Quadrant: {QUADRANT_META[item.quadrant as QuadrantKey].label}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 shadow-lg text-xs space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {showRealIdentity
                            ? `${item.student_id} • ${item.student_name}`
                            : item.alias}
                        </div>
                        <div className="text-slate-500">{item.class}</div>
                        <div>MC Rate: <span className="font-mono font-semibold">{item.mcRate}%</span> (n={item.mpCount})</div>
                        <div>PS Pass Rate: <span className="font-mono font-semibold">{item.psPassRate}%</span> (n={item.psCount})</div>
                        <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium pt-0.5">
                          Click dot to open Student 360°
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterMode === "class" ? data.quadrantClasses : data.quadrantStudents}
                  onClick={(point) => {
                    if (scatterMode === "student" && point?.student_id) {
                      openStudent(point.student_id);
                    }
                  }}
                  className={scatterMode === "student" ? "cursor-pointer" : ""}
                >
                  {(scatterMode === "class" ? data.quadrantClasses : data.quadrantStudents).map(
                    (entry, idx) => (
                      <Cell
                        key={idx}
                        fill={QUADRANT_META[entry.quadrant].color}
                        fillOpacity={scatterMode === "class" ? 0.78 : 0.65}
                        stroke={
                          scatterMode === "class" && entry.class === selectedClass
                            ? "#0f172a"
                            : QUADRANT_META[entry.quadrant].color
                        }
                        strokeWidth={
                          scatterMode === "class" && entry.class === selectedClass ? 2.5 : 1
                        }
                      />
                    )
                  )}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* PANEL 4: Head-to-Head Comparison Section */}
      {profileA && profileB && (
        <section className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <GitCompareArrows className="w-4 h-4 text-indigo-500" />
                Head-to-Head Comparison
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare any two classes—or benchmark a class against the All-Classes Cohort Average
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
                <select
                  value={entityA}
                  onChange={(e) => setEntityA(e.target.value)}
                  className="px-3 py-1.5 text-sm font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30"
                >
                  <option value="COHORT">All Classes (Cohort Avg)</option>
                  {data.filters.classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs font-semibold text-slate-400 px-1">VS</span>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                <select
                  value={entityB}
                  onChange={(e) => setEntityB(e.target.value)}
                  className="px-3 py-1.5 text-sm font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30"
                >
                  <option value="COHORT">All Classes (Cohort Avg)</option>
                  {data.filters.classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* KPI Delta Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <DeltaCard
              label="HW_MP MC Rate"
              valA={profileA.hwMcRate}
              valB={profileB.hwMcRate}
              unit="%"
              lowerIsBetter
            />
            <DeltaCard
              label="LAB_MP MC Rate"
              valA={profileA.labMcRate}
              valB={profileB.labMcRate}
              unit="%"
              lowerIsBetter
            />
            <DeltaCard
              label="Supervision Gap"
              valA={profileA.supervisionGap}
              valB={profileB.supervisionGap}
              unit="%"
              lowerIsBetter
            />
            <DeltaCard
              label="PS Pass Rate"
              valA={profileA.psPassRate}
              valB={profileB.psPassRate}
              unit="%"
              lowerIsBetter={false}
            />
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                Active Students
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                  {profileA.students}
                </span>
                <span className="text-xs text-slate-400">vs</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {profileB.students}
                </span>
              </div>
            </div>
          </div>

          {/* Radar Overlay + Mirrored Family Dot Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div className="border border-slate-100 dark:border-slate-800 rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-1">
                7-Family Misconception Fingerprint (Radar Overlay)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Misconception rate (%) across each conceptual family
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="74%">
                    <PolarGrid stroke="#64748b" opacity={0.25} />
                    <PolarAngleAxis dataKey="family" tick={{ fontSize: 12, fontWeight: 600 }} />
                    <PolarRadiusAxis angle={30} domain={[0, "auto"]} tick={{ fontSize: 10 }} />
                    <Radar
                      name={profileA.label}
                      dataKey="A"
                      stroke="#6366f1"
                      fill="#6366f1"
                      fillOpacity={0.28}
                      strokeWidth={2}
                    />
                    <Radar
                      name={profileB.label}
                      dataKey="B"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                    <Tooltip formatter={(v: number) => `${v}%`} />
                    <Legend />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-slate-100 dark:border-slate-800 rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-1">
                Family-by-Family Dot Comparison
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Exact percentage gap between {profileA.label} and {profileB.label}
              </p>
              <DumbbellPlot
                items={comparisonDumbbellItems}
                labelA={profileA.label}
                labelB={profileB.label}
                colorA="#6366f1"
                colorB="#10b981"
                semanticGap={false}
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function MetricCard({
  title,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</div>
        <div className="text-2xl font-bold mt-1 font-mono">{value}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</div>
      </div>
      <div className={`p-2.5 rounded-lg shrink-0 ${accent}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}

function DeltaCard({
  label,
  valA,
  valB,
  unit,
  lowerIsBetter,
}: {
  label: string;
  valA: number | null;
  valB: number | null;
  unit: string;
  lowerIsBetter: boolean;
}) {
  const diff =
    valA !== null && valB !== null ? Math.round((valA - valB) * 10) / 10 : null;
  const isPositiveOutcome =
    diff !== null ? (lowerIsBetter ? diff < 0 : diff > 0) : null;

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {label}
        </span>
        {diff !== null && (
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
              diff === 0
                ? "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                : isPositiveOutcome
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
            }`}
          >
            {diff > 0 ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : diff < 0 ? (
              <ArrowDownRight className="w-3 h-3" />
            ) : null}
            {diff > 0 ? `+${diff}` : diff}
            {unit}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between font-mono">
        <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
          {valA !== null ? `${valA}${unit}` : "N/A"}
        </span>
        <span className="text-xs text-slate-400">vs</span>
        <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
          {valB !== null ? `${valB}${unit}` : "N/A"}
        </span>
      </div>
    </div>
  );
}
