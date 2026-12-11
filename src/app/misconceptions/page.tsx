"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import {
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  SlidersHorizontal,
  ShieldCheck,
  User,
  RotateCcw,
  FileSpreadsheet,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useDashboard } from "@/components/DashboardShell";

interface CodeMetricItem {
  code: string;
  family: string;
  evaluatedStudents: number;
  hasMisconceptionStudents: number;
  prevalenceRate: number;
  totalTested: number;
  totalIdentified: number;
  avgTested: number;
  unknownCount: number;
  isLowN: boolean;
  children?: CodeMetricItem[];
}

interface SingleStudentItem {
  code: string;
  family: string;
  tested: number;
  identified: number;
  unknown: number;
  status: "has_misconception" | "clean" | "not_evaluated";
  children?: SingleStudentItem[];
}

interface MisconceptionApiData {
  items: CodeMetricItem[];
  heatmapRows: Array<{
    class: string;
    code: string;
    evaluated: number;
    hasMisconception: number;
    rate: number;
    isLowN: boolean;
  }>;
  singleStudent: {
    student_id: string;
    alias: string;
    class: string;
    items: SingleStudentItem[];
  } | null;
  quality: {
    totalRawResponses: number;
    deduplicatedResponses: number;
    reattemptRowsCollapsed: number;
    contradictedCount: number;
    contradictedExcluded: boolean;
    unknownCount: number;
    unknownMode: "separate" | "exclude";
    lowNCount: number;
    lowNMode: "flag" | "hide";
    minEvaluated: number;
  };
  totalActiveStudents: number;
  progression: Array<{
    week: number;
    label?: string;
    total_student_weeks: number;
    hw_mc_to_lab_clean: number;
    persistent_mc: number;
    suspicious_lab_mc: number;
    both_clean: number;
  }>;
  clusterSummary: Array<{
    id: number;
    source_class: string;
    student_id: string;
    alias: string;
    student_name: string;
    week_2: string;
    week_3: string;
    week_4: string;
    ok: number;
    suspicious: number;
    tidak_oke: number;
    cluster_akhir: string;
  }>;
  detailPerubahan: Array<Record<string, unknown>>;
  filters: {
    classes: string[];
    weeks: number[];
    rawWeeks?: number[];
    mergedWeekPairs?: Array<[number, number]>;
    students: Array<{ student_id: string; alias: string; class: string }>;
  };
}

export default function MisconceptionsPage() {
  const { openStudent, showRealIdentity } = useDashboard();
  const [data, setData] = useState<MisconceptionApiData | null>(null);
  const [loading, setLoading] = useState(true);

  // Section A: Pemilihan data
  const [weekMode, setWeekMode] = useState<"all" | "single" | "range">("all");
  const [weekStart, setWeekStart] = useState<number>(2);
  const [weekEnd, setWeekEnd] = useState<number>(5);
  const [activity, setActivity] = useState<"BOTH" | "HW_MP" | "LAB_MP">("BOTH");
  const [classFilter, setClassFilter] = useState("");
  const [level, setLevel] = useState<"code" | "family">("code");
  const [studentId, setStudentId] = useState("");

  // Section B: Aturan "memiliki miskonsepsi"
  const [minIdentified, setMinIdentified] = useState<number>(1);
  const [minTested, setMinTested] = useState<number>(1);
  const [unit, setUnit] = useState<"question" | "response">("question");

  // Section C: Kualitas data
  const [contradicted, setContradicted] = useState<"exclude" | "include">("exclude");
  const [unknownMode, setUnknownMode] = useState<"separate" | "exclude">("separate");
  const [minEvaluated, setMinEvaluated] = useState<number>(10);
  const [lowNMode, setLowNMode] = useState<"flag" | "hide">("flag");

  // UI states
  const [expandedFamilies, setExpandedFamilies] = useState<Record<string, boolean>>({});
  const [clusterFilter, setClusterFilter] = useState("");
  const [clusterSearch, setClusterSearch] = useState("");
  const [showChanges, setShowChanges] = useState(false);

  type SortKey =
    | "evaluatedStudents"
    | "hasMisconceptionStudents"
    | "prevalenceRate"
    | "totalTested"
    | "totalIdentified"
    | "avgTested"
    | "unknownCount";
  type ChartMetric = "prevalenceRate" | "totalTested" | "totalIdentified";

  const [sortKey, setSortKey] = useState<SortKey>("prevalenceRate");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("prevalenceRate");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
    if (key === "prevalenceRate" || key === "totalTested" || key === "totalIdentified") {
      setChartMetric(key);
    }
  };

  const handleChartMetric = (metric: ChartMetric) => {
    setChartMetric(metric);
    setSortKey(metric);
    setSortDir("desc");
  };

  const resetControls = () => {
    setWeekMode("all");
    setWeekStart(2);
    setWeekEnd(5);
    setActivity("BOTH");
    setClassFilter("");
    setLevel("code");
    setStudentId("");
    setMinIdentified(1);
    setMinTested(1);
    setUnit("question");
    setContradicted("exclude");
    setUnknownMode("separate");
    setMinEvaluated(10);
    setLowNMode("flag");
    setSortKey("prevalenceRate");
    setSortDir("desc");
    setChartMetric("prevalenceRate");
  };

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      weekMode,
      weekStart: String(weekStart),
      weekEnd: String(weekEnd),
      activity,
      class: classFilter,
      level,
      studentId,
      minIdentified: String(minIdentified),
      minTested: String(minTested),
      unit,
      contradicted,
      unknownMode,
      minEvaluated: String(minEvaluated),
      lowNMode,
    });
    fetch(`/api/misconceptions?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [
    weekMode,
    weekStart,
    weekEnd,
    activity,
    classFilter,
    level,
    studentId,
    minIdentified,
    minTested,
    unit,
    contradicted,
    unknownMode,
    minEvaluated,
    lowNMode,
  ]);

  const toggleFamily = (fam: string) => {
    setExpandedFamilies((prev) => ({ ...prev, [fam]: !prev[fam] }));
  };

  const sortedItems = useMemo(() => {
    if (!data) return [];
    const cmp = (a: CodeMetricItem, b: CodeMetricItem) => {
      const diff = (a[sortKey] - b[sortKey]) * (sortDir === "desc" ? -1 : 1);
      if (diff !== 0) return diff;
      return b.evaluatedStudents - a.evaluatedStudents;
    };
    return [...data.items].sort(cmp).map((item) =>
      item.children && item.children.length > 0
        ? { ...item, children: [...item.children].sort(cmp) }
        : item
    );
  }, [data, sortKey, sortDir]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    }
    return sortDir === "desc" ? (
      <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
    ) : (
      <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
    );
  };

  const { classes, codes, matrix } = useMemo(() => {
    if (!data) {
      return {
        classes: [],
        codes: [],
        matrix: new Map<string, { rate: number; evaluated: number; hasMc: number; isLowN: boolean }>(),
      };
    }
    const clsSet = new Set<string>();
    const mat = new Map<string, { rate: number; evaluated: number; hasMc: number; isLowN: boolean }>();
    for (const r of data.heatmapRows) {
      clsSet.add(r.class);
      mat.set(`${r.class}|${r.code}`, {
        rate: r.rate,
        evaluated: r.evaluated,
        hasMc: r.hasMisconception,
        isLowN: r.isLowN,
      });
    }
    const topCodes = data.items.slice(0, 16).map((x) => x.code);
    return {
      classes: Array.from(clsSet).sort(),
      codes: topCodes,
      matrix: mat,
    };
  }, [data]);

  const filteredClusters = useMemo(() => {
    if (!data) return [];
    return data.clusterSummary.filter((c) => {
      if (clusterFilter && c.cluster_akhir !== clusterFilter) return false;
      if (clusterSearch) {
        const q = clusterSearch.toLowerCase();
        const matchAlias = (c.alias || "").toLowerCase().includes(q);
        const matchClass = (c.source_class || "").toLowerCase().includes(q);
        const matchReal =
          showRealIdentity &&
          (c.student_id.toLowerCase().includes(q) || c.student_name.toLowerCase().includes(q));
        return matchAlias || matchClass || matchReal;
      }
      return true;
    });
  }, [data, clusterFilter, clusterSearch, showRealIdentity]);

  const mergedWeekPairs: Array<[number, number]> = data?.filters?.mergedWeekPairs ?? [[5, 6]];
  const mergedEndByStart = new Map<number, number>(mergedWeekPairs);
  const availableWeeks = data?.filters?.weeks?.length ? data.filters.weeks : [2, 3, 4, 5];
  const rawWeeks = data?.filters?.rawWeeks?.length ? data.filters.rawWeeks : [2, 3, 4, 5, 6];
  const formatWeekLabel = (w: number) => {
    const end = mergedEndByStart.get(w);
    return end !== undefined ? `Pekan ${w}–${end}` : `Pekan ${w}`;
  };
  const formatWeekShort = (w: number) => {
    const end = mergedEndByStart.get(w);
    return end !== undefined ? `P${w}–${end}` : `P${w}`;
  };

  if (!data && loading) {
    return <div className="py-20 text-center text-slate-500">Memuat analitik miskonsepsi...</div>;
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kontrol & Prevalensi Miskonsepsi</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Analisis prevalensi berbasis mahasiswa (jumlah dites vs teridentifikasi), drill-down Family → Kode, dan kontrol kualitas data
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.detailPerubahan.length > 0 && (
            <button
              onClick={() => setShowChanges((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Detail Perubahan ({data.detailPerubahan.length})
            </button>
          )}
          <button
            onClick={resetControls}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Kontrol
          </button>
        </div>
      </div>

      {/* 11 Controls Panel */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* A. Pemilihan Data */}
          <div className="p-3.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              A. Pemilihan Data
            </div>

            {/* 1. Pekan */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">1. Pekan</label>
              <div className="flex gap-1.5">
                <select
                  value={weekMode}
                  onChange={(e) => setWeekMode(e.target.value as "all" | "single" | "range")}
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="all">Semua pekan ({rawWeeks[0]}–{rawWeeks[rawWeeks.length - 1]})</option>
                  <option value="single">Satu pekan</option>
                  <option value="range">Rentang pekan</option>
                </select>
                {weekMode === "single" && (
                  <select
                    value={weekStart}
                    onChange={(e) => setWeekStart(Number(e.target.value))}
                    className="w-32 px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {availableWeeks.map((w) => (
                      <option key={w} value={w}>{formatWeekLabel(w)}</option>
                    ))}
                  </select>
                )}
                {weekMode === "range" && (
                  <>
                    <select
                      value={weekStart}
                      onChange={(e) => setWeekStart(Number(e.target.value))}
                      className="w-24 px-1.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {availableWeeks.map((w) => (
                        <option key={w} value={w}>{formatWeekShort(w)}</option>
                      ))}
                    </select>
                    <span className="self-center text-xs text-slate-400">–</span>
                    <select
                      value={weekEnd}
                      onChange={(e) => setWeekEnd(Number(e.target.value))}
                      className="w-24 px-1.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {availableWeeks.map((w) => (
                        <option key={w} value={w}>{formatWeekShort(w)}</option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>

            {/* 2. Jenis Aktivitas & 3. Kelas */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">2. Jenis Aktivitas</label>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value as "BOTH" | "HW_MP" | "LAB_MP")}
                  className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="BOTH">Keduanya (HW + LAB)</option>
                  <option value="HW_MP">HW_MP</option>
                  <option value="LAB_MP">LAB_MP</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">3. Kelas</label>
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setStudentId("");
                  }}
                  className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Semua kelas ({data.filters.classes.length})</option>
                  {data.filters.classes.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4. Tingkat & 5. Mahasiswa */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">4. Tingkat</label>
                <div className="grid grid-cols-2 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setLevel("code")}
                    className={`py-1.5 font-medium ${
                      level === "code"
                        ? "bg-indigo-600 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Kode
                  </button>
                  <button
                    type="button"
                    onClick={() => setLevel("family")}
                    className={`py-1.5 font-medium ${
                      level === "family"
                        ? "bg-indigo-600 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Family
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">5. Mahasiswa</label>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                >
                  <option value="">Semua mahasiswa ({data.filters.students.length})</option>
                  {data.filters.students.map((s) => (
                    <option key={s.student_id} value={s.alias}>
                      {showRealIdentity ? `${s.student_id} (${s.alias})` : `${s.alias} (${s.class})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* B. Aturan "Memiliki Miskonsepsi" */}
          <div className="p-3.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              B. Aturan &quot;Memiliki Miskonsepsi&quot;
            </div>

            {/* 6. minimal_teridentifikasi */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  6. Minimal Teridentifikasi
                </label>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                  ≥ {minIdentified}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={minIdentified}
                onChange={(e) => setMinIdentified(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
              <div className="text-[11px] text-slate-500">
                Memiliki miskonsepsi jika jumlah teridentifikasi ≥ {minIdentified}
              </div>
            </div>

            {/* 7. minimal_dites */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  7. Minimal Dites (Penyebut)
                </label>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  ≥ {minTested}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={minTested}
                onChange={(e) => setMinTested(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <div className="text-[11px] text-slate-500">
                Mahasiswa dinilai jika jumlah dites ≥ {minTested} (di bawahnya tidak masuk penyebut)
              </div>
            </div>

            {/* 8. satuan_hitung */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                8. Satuan Hitung
              </label>
              <div className="grid grid-cols-2 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setUnit("question")}
                  className={`py-1.5 font-medium ${
                    unit === "question"
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Soal Berbeda
                </button>
                <button
                  type="button"
                  onClick={() => setUnit("response")}
                  className={`py-1.5 font-medium ${
                    unit === "response"
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Jumlah Respons
                </button>
              </div>
            </div>
          </div>

          {/* C. Kualitas Data */}
          <div className="p-3.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              C. Kualitas Data
            </div>

            {/* 9. respons_bertentangan */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                9. Respons Bertentangan (vs Bank Soal)
              </label>
              <div className="grid grid-cols-2 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setContradicted("exclude")}
                  className={`py-1.5 font-medium ${
                    contradicted === "exclude"
                      ? "bg-emerald-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Keluarkan
                </button>
                <button
                  type="button"
                  onClick={() => setContradicted("include")}
                  className={`py-1.5 font-medium ${
                    contradicted === "include"
                      ? "bg-amber-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Sertakan
                </button>
              </div>
            </div>

            {/* 10. respons_unknown */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                10. Respons Unknown
              </label>
              <div className="grid grid-cols-2 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setUnknownMode("separate")}
                  className={`py-1.5 font-medium ${
                    unknownMode === "separate"
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Laporkan Terpisah
                </button>
                <button
                  type="button"
                  onClick={() => setUnknownMode("exclude")}
                  className={`py-1.5 font-medium ${
                    unknownMode === "exclude"
                      ? "bg-slate-700 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Keluarkan
                </button>
              </div>
            </div>

            {/* 11. minimal_mahasiswa_dinilai */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  11. Min. Mahasiswa Dinilai
                </label>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                  N ≥ {minEvaluated}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={minEvaluated}
                  onChange={(e) => setMinEvaluated(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
                <div className="flex-1 grid grid-cols-2 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setLowNMode("flag")}
                    className={`py-1 font-medium ${
                      lowNMode === "flag"
                        ? "bg-amber-600 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Beri Tanda
                  </button>
                  <button
                    type="button"
                    onClick={() => setLowNMode("hide")}
                    className={`py-1 font-medium ${
                      lowNMode === "hide"
                        ? "bg-slate-700 text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Sembunyikan
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Data Quality Audit Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Audit Kualitas Data:</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            Respons mentah: <b>{data.quality.totalRawResponses.toLocaleString()}</b>
          </span>
          {data.quality.reattemptRowsCollapsed > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
              Reattempt digabung: <b>{data.quality.reattemptRowsCollapsed}</b>
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full ${
              data.quality.contradictedCount > 0
                ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            Bertentangan: <b>{data.quality.contradictedCount.toLocaleString()}</b>{" "}
            ({data.quality.contradictedExcluded ? "dikeluarkan" : "disertakan"})
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
            Unknown: <b>{data.quality.unknownCount.toLocaleString()}</b>{" "}
            ({data.quality.unknownMode === "separate" ? "dilaporkan terpisah" : "dikeluarkan"})
          </span>
          {data.quality.lowNCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
              {level === "family" ? "Family" : "Kode"} N &lt; {data.quality.minEvaluated}:{" "}
              <b>{data.quality.lowNCount}</b> ({data.quality.lowNMode === "hide" ? "disembunyikan" : "diberi tanda"})
            </span>
          )}
        </div>
      </div>

      {/* Optional Detail Perubahan table */}
      {showChanges && data.detailPerubahan.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-indigo-200 dark:border-indigo-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm">Detail Perubahan Dataset (dari Workbook)</h2>
            <button
              onClick={() => setShowChanges(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Tutup
            </button>
          </div>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  {Object.keys(data.detailPerubahan[0])
                    .filter((k) => k !== "id")
                    .map((col) => (
                      <th key={col} className="py-1.5 pr-4 font-semibold">{col}</th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.detailPerubahan.map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(data.detailPerubahan[0])
                      .filter((k) => k !== "id")
                      .map((col) => (
                        <td key={col} className="py-1.5 pr-4">{String(row[col] ?? "")}</td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Single-Student Diagnostic View OR Cohort Prevalence View */}
      {data.singleStudent ? (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-semibold">
                  Profil Miskonsepsi Individu:{" "}
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">
                    {showRealIdentity
                      ? `${data.singleStudent.student_id} (${data.singleStudent.alias})`
                      : data.singleStudent.alias}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Kelas {data.singleStudent.class || "-"} • Aturan: dites ≥ {minTested}, teridentifikasi ≥ {minIdentified}
                </p>
              </div>
            </div>
            <button
              onClick={() => openStudent(data.singleStudent!.student_id)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Buka Student 360° Drawer
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{level === "family" ? "Family / Kode" : "Kode"}</th>
                  <th className="py-2 px-3 text-right">Jumlah Dites</th>
                  <th className="py-2 px-3 text-right">Jumlah Teridentifikasi</th>
                  {unknownMode === "separate" && (
                    <th className="py-2 px-3 text-right">Unknown</th>
                  )}
                  <th className="py-2 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.singleStudent.items.map((item) => {
                  const isExp = !!expandedFamilies[item.code];
                  const hasChildren = level === "family" && item.children && item.children.length > 0;
                  return (
                    <React.Fragment key={item.code}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 pr-3 font-mono font-semibold">
                          {hasChildren ? (
                            <button
                              onClick={() => toggleFamily(item.code)}
                              className="inline-flex items-center gap-1 hover:text-indigo-600"
                            >
                              {isExp ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                              {item.code}
                              <span className="text-[11px] font-sans font-normal text-slate-400">
                                ({item.children!.length} kode)
                              </span>
                            </button>
                          ) : (
                            item.code
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{item.tested}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">{item.identified}</td>
                        {unknownMode === "separate" && (
                          <td className="py-2 px-3 text-right font-mono text-amber-600 dark:text-amber-400">
                            {item.unknown}
                          </td>
                        )}
                        <td className="py-2 pl-3">
                          <StatusBadge status={item.status} />
                        </td>
                      </tr>
                      {hasChildren &&
                        isExp &&
                        item.children!.map((ch) => (
                          <tr
                            key={ch.code}
                            className="bg-slate-50/70 dark:bg-slate-800/30 text-xs"
                          >
                            <td className="py-1.5 pr-3 pl-8 font-mono text-slate-600 dark:text-slate-300">
                              ↳ {ch.code}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono">{ch.tested}</td>
                            <td className="py-1.5 px-3 text-right font-mono">{ch.identified}</td>
                            {unknownMode === "separate" && (
                              <td className="py-1.5 px-3 text-right font-mono text-amber-600 dark:text-amber-400">
                                {ch.unknown}
                              </td>
                            )}
                            <td className="py-1.5 pl-3">
                              <StatusBadge status={ch.status} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Prevalence Chart + Expandable Table */}
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                <h2 className="font-semibold">
                  {chartMetric === "prevalenceRate"
                    ? "Prevalensi Miskonsepsi"
                    : chartMetric === "totalTested"
                    ? "Total Evidence Dites"
                    : "Total Teridentifikasi"}{" "}
                  ({level === "family" ? "Per Family" : "Top 14 Kode"})
                </h2>
                <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
                  {(
                    [
                      ["prevalenceRate", "Prevalensi %"],
                      ["totalTested", "Total Dites"],
                      ["totalIdentified", "Teridentifikasi"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleChartMetric(key)}
                      className={`px-2 py-1 font-medium transition-colors ${
                        chartMetric === key
                          ? key === "totalTested"
                            ? "bg-sky-600 text-white"
                            : key === "totalIdentified"
                            ? "bg-amber-600 text-white"
                            : "bg-indigo-600 text-white"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                {chartMetric === "prevalenceRate"
                  ? `% mahasiswa memiliki miskonsepsi (teridentifikasi ≥ ${minIdentified} dari mahasiswa dites ≥ ${minTested})`
                  : chartMetric === "totalTested"
                  ? `Total evaluasi valid pada filter aktif (${activity === "BOTH" ? "HW + LAB" : activity})`
                  : `Total temuan miskonsepsi positif pada filter aktif (${activity === "BOTH" ? "HW + LAB" : activity})`}
              </p>
              <div className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={sortedItems.slice(0, 14)}
                    layout="vertical"
                    margin={{ left: 10, right: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    {chartMetric === "prevalenceRate" ? (
                      <XAxis type="number" domain={[0, 100]} unit="%" />
                    ) : (
                      <XAxis
                        type="number"
                        domain={[0, "auto"]}
                        tickFormatter={(v: number) => v.toLocaleString("id-ID")}
                      />
                    )}
                    <YAxis type="category" dataKey="code" width={64} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: number) =>
                        chartMetric === "prevalenceRate"
                          ? [`${val}%`, "Prevalensi"]
                          : chartMetric === "totalTested"
                          ? [Number(val).toLocaleString("id-ID"), "Total Dites"]
                          : [Number(val).toLocaleString("id-ID"), "Teridentifikasi"]
                      }
                    />
                    <Bar dataKey={chartMetric} radius={[0, 4, 4, 0]}>
                      {sortedItems.slice(0, 14).map((entry) => (
                        <Cell
                          key={entry.code}
                          fill={
                            entry.isLowN
                              ? "#a855f7"
                              : chartMetric === "totalTested"
                              ? "#0284c7"
                              : chartMetric === "totalIdentified"
                              ? "#d97706"
                              : entry.prevalenceRate >= 40
                              ? "#e11d48"
                              : "#6366f1"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-3 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="font-semibold">
                    Tabel Prevalensi ({level === "family" ? "Klik Family untuk buka Kode" : `${sortedItems.length} Kode`})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Total mahasiswa aktif pada filter: <b>{data.totalActiveStudents}</b> • Klik header kolom untuk mengurutkan
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs text-left">
                  <thead className="uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900">
                    <tr>
                      <th className="py-2 pr-3">{level === "family" ? "Family / Kode" : "Kode"}</th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("evaluatedStudents")}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200 uppercase"
                        >
                          Dinilai (N) {renderSortIcon("evaluatedStudents")}
                        </button>
                      </th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("hasMisconceptionStudents")}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200 uppercase"
                        >
                          Memiliki MC {renderSortIcon("hasMisconceptionStudents")}
                        </button>
                      </th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("prevalenceRate")}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200 uppercase"
                        >
                          Prevalensi {renderSortIcon("prevalenceRate")}
                        </button>
                      </th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("totalTested")}
                          className="inline-flex items-center justify-end gap-1 hover:text-sky-700 dark:hover:text-sky-300 uppercase"
                        >
                          Total Dites {renderSortIcon("totalTested")}
                        </button>
                      </th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("totalIdentified")}
                          className="inline-flex items-center justify-end gap-1 hover:text-amber-700 dark:hover:text-amber-300 uppercase"
                        >
                          Teridentifikasi {renderSortIcon("totalIdentified")}
                        </button>
                      </th>
                      <th className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("avgTested")}
                          className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200 uppercase"
                        >
                          Rata² Dites {renderSortIcon("avgTested")}
                        </button>
                      </th>
                      {unknownMode === "separate" && (
                        <th className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort("unknownCount")}
                            className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200 uppercase"
                          >
                            Unknown {renderSortIcon("unknownCount")}
                          </button>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sortedItems.map((item) => {
                      const isExp = !!expandedFamilies[item.code];
                      const hasChildren = level === "family" && item.children && item.children.length > 0;
                      return (
                        <React.Fragment key={item.code}>
                          <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">
                              {hasChildren ? (
                                <button
                                  onClick={() => toggleFamily(item.code)}
                                  className="inline-flex items-center gap-1 hover:text-indigo-600"
                                >
                                  {isExp ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                  {item.code}
                                  <span className="text-[10px] font-sans font-normal text-slate-400">
                                    ({item.children!.length})
                                  </span>
                                </button>
                              ) : (
                                item.code
                              )}
                              {item.isLowN && lowNMode === "flag" && (
                                <span
                                  className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-sans bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300"
                                  title={`Mahasiswa dinilai < ${minEvaluated}`}
                                >
                                  N&lt;{minEvaluated}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">{item.evaluatedStudents}</td>
                            <td className="py-2 px-2 text-right font-mono">{item.hasMisconceptionStudents}</td>
                            <td className="py-2 px-2 text-right font-mono font-semibold">
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                {item.prevalenceRate}%
                              </span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-semibold text-sky-700 dark:text-sky-300">
                              {item.totalTested.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-semibold text-amber-700 dark:text-amber-300">
                              {item.totalIdentified.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-500">{item.avgTested}</td>
                            {unknownMode === "separate" && (
                              <td className="py-2 pl-2 text-right font-mono text-amber-600 dark:text-amber-400">
                                {item.unknownCount}
                              </td>
                            )}
                          </tr>
                          {hasChildren &&
                            isExp &&
                            item.children!.map((ch) => (
                              <tr
                                key={ch.code}
                                className="bg-slate-50/70 dark:bg-slate-800/30"
                              >
                                <td className="py-1.5 pr-3 pl-7 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  ↳ {ch.code}
                                  {ch.isLowN && lowNMode === "flag" && (
                                    <span className="ml-1.5 px-1 py-0.5 rounded text-[10px] font-sans bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                                      N&lt;{minEvaluated}
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono">{ch.evaluatedStudents}</td>
                                <td className="py-1.5 px-2 text-right font-mono">{ch.hasMisconceptionStudents}</td>
                                <td className="py-1.5 px-2 text-right font-mono">{ch.prevalenceRate}%</td>
                                <td className="py-1.5 px-2 text-right font-mono text-sky-700 dark:text-sky-300">
                                  {ch.totalTested.toLocaleString("id-ID")}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono text-amber-700 dark:text-amber-300">
                                  {ch.totalIdentified.toLocaleString("id-ID")}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono text-slate-500">{ch.avgTested}</td>
                                {unknownMode === "separate" && (
                                  <td className="py-1.5 pl-2 text-right font-mono text-amber-600 dark:text-amber-400">
                                    {ch.unknownCount}
                                  </td>
                                )}
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Heatmap synced with all 11 controls */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
            <h2 className="font-semibold mb-1">
              Heatmap Kelas × {level === "family" ? "Family" : "Top Kode"} (% Mahasiswa Memiliki Miskonsepsi)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Mengikuti seluruh aturan kontrol di atas. Hover sel untuk melihat jumlah mahasiswa (teridentifikasi / dinilai).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 text-left font-semibold sticky left-0 bg-white dark:bg-slate-900">Kelas</th>
                    {codes.map((code) => (
                      <th key={code} className="p-2 text-center font-mono font-semibold">{code}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {classes.map((cls) => (
                    <tr key={cls} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="p-2 font-medium whitespace-nowrap sticky left-0 bg-white dark:bg-slate-900">{cls}</td>
                      {codes.map((code) => {
                        const cell = matrix.get(`${cls}|${code}`);
                        const rate = cell?.rate;
                        const bg =
                          rate === undefined
                            ? "bg-slate-50 dark:bg-slate-800/40 text-slate-400"
                            : rate >= 40
                            ? "bg-rose-600 text-white font-semibold"
                            : rate >= 25
                            ? "bg-rose-400 text-white"
                            : rate >= 12
                            ? "bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-100"
                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300";
                        return (
                          <td key={code} className="p-1 text-center">
                            <div
                              className={`py-1.5 px-2 rounded ${bg}`}
                              title={
                                cell
                                  ? `${cls} • ${code}: ${cell.hasMc}/${cell.evaluated} mahasiswa (${cell.rate}%)`
                                  : "Tidak ada data"
                              }
                            >
                              {rate !== undefined ? `${rate}%` : "-"}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* HW to LAB Progression */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <h2 className="font-semibold mb-4">Progresi Miskonsepsi HW → LAB per Pekan</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.progression}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="week" tickFormatter={(w) => formatWeekLabel(Number(w))} />
              <YAxis />
              <Tooltip labelFormatter={(w) => formatWeekLabel(Number(w))} />
              <Legend />
              <Bar dataKey="both_clean" fill="#10b981" name="Both Clean" />
              <Bar dataKey="hw_mc_to_lab_clean" fill="#38bdf8" name="HW MC → LAB Clean (Membaik)" />
              <Bar dataKey="persistent_mc" fill="#f43f5e" name="Persistent MC (HW & LAB)" />
              <Bar dataKey="suspicious_lab_mc" fill="#f59e0b" name="Suspicious (HW Clean → LAB MC)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cluster Explorer (with Masked IDs by default) */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold">
            Student Cluster Explorer (Klik ID untuk tampilan 360°)
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={clusterSearch}
              onChange={(e) => setClusterSearch(e.target.value)}
              placeholder={showRealIdentity ? "Cari NIM / nama / MHS..." : "Cari MHS-xxx atau kelas..."}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">Semua Cluster Akhir</option>
              <option value="ok">ok</option>
              <option value="suspicious">suspicious</option>
              <option value="tidak oke">tidak oke</option>
              <option value="incomplete">incomplete</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Kelas</th>
                <th className="py-2 px-3">{showRealIdentity ? "NIM" : "ID Mahasiswa"}</th>
                {showRealIdentity && <th className="py-2 px-3">Nama</th>}
                <th className="py-2 px-3">W2</th>
                <th className="py-2 px-3">W3</th>
                <th className="py-2 px-3">W4</th>
                <th className="py-2 pl-3">Cluster Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredClusters.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-3 font-medium">{c.source_class}</td>
                  <td className="py-2 px-3">
                    <button
                      onClick={() => openStudent(c.student_id)}
                      className="font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {showRealIdentity ? c.student_id : c.alias}
                    </button>
                  </td>
                  {showRealIdentity && <td className="py-2 px-3">{c.student_name}</td>}
                  <td className="py-2 px-3 text-xs">{c.week_2}</td>
                  <td className="py-2 px-3 text-xs">{c.week_3}</td>
                  <td className="py-2 px-3 text-xs">{c.week_4}</td>
                  <td className="py-2 pl-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {c.cluster_akhir}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: "has_misconception" | "clean" | "not_evaluated" }) {
  if (status === "has_misconception") {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
        Memiliki Miskonsepsi
      </span>
    );
  }
  if (status === "clean") {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
        Tidak Teridentifikasi
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
      Tidak Dinilai (&lt; min dites)
    </span>
  );
}
