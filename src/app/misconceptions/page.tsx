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
} from "recharts";
import { useDashboard } from "@/components/DashboardShell";

interface MisconceptionData {
  heatmapRows: Array<{ class: string; code: string; total: number; hits: number; rate: number }>;
  progression: Array<{
    week: number;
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
    student_name: string;
    week_2: string;
    week_3: string;
    week_4: string;
    ok: number;
    suspicious: number;
    tidak_oke: number;
    cluster_akhir: string;
  }>;
}

export default function MisconceptionsPage() {
  const { openStudent } = useDashboard();
  const [data, setData] = useState<MisconceptionData | null>(null);
  const [week, setWeek] = useState("");
  const [activity, setActivity] = useState("");
  const [clusterFilter, setClusterFilter] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (week) params.set("week", week);
    if (activity) params.set("activity", activity);
    fetch(`/api/misconceptions?${params.toString()}`)
      .then((r) => r.json())
      .then(setData);
  }, [week, activity]);

  const { classes, codes, matrix } = useMemo(() => {
    if (!data) return { classes: [], codes: [], matrix: new Map<string, number>() };
    const clsSet = new Set<string>();
    const codeTotals = new Map<string, number>();
    const mat = new Map<string, number>();
    for (const r of data.heatmapRows) {
      clsSet.add(r.class);
      codeTotals.set(r.code, (codeTotals.get(r.code) || 0) + r.hits);
      mat.set(`${r.class}|${r.code}`, r.rate);
    }
    const topCodes = Array.from(codeTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([c]) => c);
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
      if (search) {
        const q = search.toLowerCase();
        return (
          c.student_id.toLowerCase().includes(q) ||
          c.student_name.toLowerCase().includes(q) ||
          c.source_class.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, clusterFilter, search]);

  if (!data) return <div className="py-20 text-center text-slate-500">Loading misconception analytics...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Misconceptions & Clusters</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Class × Misconception hit-rate heatmap, HW-to-LAB progression, and student cluster explorer
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={week}
            onChange={(e) => setWeek(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">All Weeks</option>
            {[2, 3, 4, 5, 6].map((w) => (
              <option key={w} value={w}>Week {w}</option>
            ))}
          </select>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">HW_MP + LAB_MP</option>
            <option value="HW_MP">HW_MP only</option>
            <option value="LAB_MP">LAB_MP only</option>
          </select>
        </div>
      </div>

      {/* Heatmap */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <h2 className="font-semibold mb-1">Class × Top Misconception Hit Rate (%)</h2>
        <p className="text-xs text-slate-500 mb-4">Darker red indicates a higher percentage of students hitting that misconception.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="p-2 text-left font-semibold sticky left-0 bg-white dark:bg-slate-900">Class</th>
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
                    const rate = matrix.get(`${cls}|${code}`);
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
                        <div className={`py-1.5 px-2 rounded ${bg}`}>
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

      {/* HW to LAB Progression */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <h2 className="font-semibold mb-4">HW → LAB Misconception Progression by Week</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.progression}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="week" tickFormatter={(w) => `Week ${w}`} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="both_clean" fill="#10b981" name="Both Clean" />
              <Bar dataKey="hw_mc_to_lab_clean" fill="#38bdf8" name="HW MC → LAB Clean (Improved)" />
              <Bar dataKey="persistent_mc" fill="#f43f5e" name="Persistent MC (HW & LAB)" />
              <Bar dataKey="suspicious_lab_mc" fill="#f59e0b" name="Suspicious (HW Clean → LAB MC)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cluster Explorer */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold">Student Cluster Explorer (Click student for 360° view)</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search NIM or name..."
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">All Final Clusters</option>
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
                <th className="py-2 pr-3">Class</th>
                <th className="py-2 px-3">NIM</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">W2</th>
                <th className="py-2 px-3">W3</th>
                <th className="py-2 px-3">W4</th>
                <th className="py-2 pl-3">Final Cluster</th>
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
                      {c.student_id}
                    </button>
                  </td>
                  <td className="py-2 px-3">{c.student_name}</td>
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
