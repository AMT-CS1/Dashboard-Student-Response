"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Users, FileText, AlertCircle, CheckCircle2, ClipboardCheck } from "lucide-react";

interface OverviewData {
  kpis: {
    totalResponses: number;
    uniqueStudents: number;
    uniqueClasses: number;
    hwMpCount: number;
    hwPsCount: number;
    labMpCount: number;
    positiveMcCount: number;
    negativeMcCount: number;
    unknownMcCount?: number;
    psPassedCount: number;
  };
  weeklyActivity: Array<{ week: number; HW_MP: number; HW_PS: number; LAB_MP: number; positive_mc: number }>;
  topMisconceptions: Array<{ code: string; total_tested: number; positive_hits: number; hit_rate: number; isLowN?: boolean }>;
  classBreakdown: Array<{ class: string; students: number; responses: number; positive_hits: number; mp_answered: number }>;
  clusterCounts: Array<{ cluster: string; count: number }>;
  reviewProgress: { total: number; reviewed: number };
  quality?: {
    contradictedCount: number;
    contradictedExcluded: boolean;
    unknownCount: number;
  };
  filters: { classes: string[]; weeks: number[] };
}

const PIE_COLORS = ["#10b981", "#f59e0b", "#ef4444", "#6366f1", "#94a3b8"];

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [selectedClass, setSelectedClass] = useState("");
  const [weekMode, setWeekMode] = useState<"all" | "single" | "range">("all");
  const [weekStart, setWeekStart] = useState<number>(2);
  const [weekEnd, setWeekEnd] = useState<number>(6);
  const [activity, setActivity] = useState<"BOTH" | "HW_MP" | "LAB_MP">("BOTH");
  const [contradicted, setContradicted] = useState<"exclude" | "include">("exclude");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      weekMode,
      weekStart: String(weekStart),
      weekEnd: String(weekEnd),
      activity,
      contradicted,
    });
    if (selectedClass) params.set("class", selectedClass);
    fetch(`/api/overview?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [selectedClass, weekMode, weekStart, weekEnd, activity, contradicted]);

  if (!data && loading) {
    return <div className="py-20 text-center text-slate-500">Loading dashboard overview...</div>;
  }
  if (!data) return null;

  const mpTotal = (data.kpis.positiveMcCount || 0) + (data.kpis.negativeMcCount || 0);
  const mcRate = mpTotal ? ((100 * data.kpis.positiveMcCount) / mpTotal).toFixed(1) : "0";
  const psPassRate = data.kpis.hwPsCount
    ? ((100 * data.kpis.psPassedCount) / data.kpis.hwPsCount).toFixed(1)
    : "0";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Student responses, misconception detection, and problem-solving performance
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">All Classes ({data.filters.classes.length})</option>
            {data.filters.classes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value as "BOTH" | "HW_MP" | "LAB_MP")}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="BOTH">HW_MP + LAB_MP</option>
            <option value="HW_MP">HW_MP</option>
            <option value="LAB_MP">LAB_MP</option>
          </select>
          <select
            value={weekMode}
            onChange={(e) => setWeekMode(e.target.value as "all" | "single" | "range")}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="all">All Weeks (2–6)</option>
            <option value="single">Single Week</option>
            <option value="range">Week Range</option>
          </select>
          {weekMode === "single" && (
            <select
              value={weekStart}
              onChange={(e) => setWeekStart(Number(e.target.value))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {data.filters.weeks.map((w) => (
                <option key={w} value={w}>Week {w}</option>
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
                {data.filters.weeks.map((w) => (
                  <option key={w} value={w}>W{w}</option>
                ))}
              </select>
              <span className="text-slate-400">–</span>
              <select
                value={weekEnd}
                onChange={(e) => setWeekEnd(Number(e.target.value))}
                className="px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {data.filters.weeks.map((w) => (
                  <option key={w} value={w}>W{w}</option>
                ))}
              </select>
            </div>
          )}
          <select
            value={contradicted}
            onChange={(e) => setContradicted(e.target.value as "exclude" | "include")}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            title="Respons bertentangan vs Bank Soal"
          >
            <option value="exclude">Exclude Contradicted ({data.quality?.contradictedCount ?? 0})</option>
            <option value="include">Include Contradicted</option>
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <KpiCard
          title="Total Responses"
          value={data.kpis.totalResponses.toLocaleString()}
          sub={`HW_MP ${data.kpis.hwMpCount.toLocaleString()} • PS ${data.kpis.hwPsCount.toLocaleString()}`}
          icon={FileText}
          color="text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-400"
        />
        <KpiCard
          title="Active Students"
          value={data.kpis.uniqueStudents.toLocaleString()}
          sub={`Across ${data.kpis.uniqueClasses} classes`}
          icon={Users}
          color="text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400"
        />
        <KpiCard
          title="MP Misconception Rate"
          value={`${mcRate}%`}
          sub={`${data.kpis.positiveMcCount.toLocaleString()} positive hits`}
          icon={AlertCircle}
          color="text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400"
        />
        <KpiCard
          title="PS All-Tests Pass Rate"
          value={`${psPassRate}%`}
          sub={`${data.kpis.psPassedCount.toLocaleString()} / ${data.kpis.hwPsCount.toLocaleString()} passed`}
          icon={CheckCircle2}
          color="text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
        <KpiCard
          title="Human Review Progress"
          value={`${data.reviewProgress.reviewed} / ${data.reviewProgress.total}`}
          sub="Review workbench annotations"
          icon={ClipboardCheck}
          color="text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold mb-4">Weekly Activity Distribution</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weeklyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="week" tickFormatter={(w) => `Week ${w}`} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="HW_MP" stackId="a" fill="#6366f1" name="HW Multiple Choice" />
                <Bar dataKey="HW_PS" stackId="a" fill="#10b981" name="HW Problem Solve" />
                <Bar dataKey="LAB_MP" stackId="a" fill="#f59e0b" name="LAB Multiple Choice" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold mb-4">Cluster Distribution (IF-50-02 & 03)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.clusterCounts}
                  dataKey="count"
                  nameKey="cluster"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {data.clusterCounts.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold mb-1">Top Misconception Codes (Student Prevalence %)</h2>
          <p className="text-xs text-slate-500 mb-3">
            {data.quality
              ? `Contradicted: ${data.quality.contradictedCount.toLocaleString()} (${data.quality.contradictedExcluded ? "excluded" : "included"}) • Unknown: ${data.quality.unknownCount.toLocaleString()} (separate)`
              : ""}
          </p>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topMisconceptions} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis type="category" dataKey="code" width={70} />
                <Tooltip formatter={(val: number) => [`${val}%`, "Prevalence"]} />
                <Bar dataKey="hit_rate" fill="#f43f5e" name="Prevalence (%)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
          <h2 className="font-semibold mb-4">Class Performance Summary</h2>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 px-3 text-right">Students</th>
                  <th className="py-2 px-3 text-right">Responses</th>
                  <th className="py-2 pl-3 text-right">MC Hit Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.classBreakdown.map((c) => {
                  const rate = c.mp_answered ? ((100 * c.positive_hits) / c.mp_answered).toFixed(1) : "0.0";
                  return (
                    <tr key={c.class} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-medium">{c.class}</td>
                      <td className="py-2 px-3 text-right">{c.students}</td>
                      <td className="py-2 px-3 text-right">{c.responses.toLocaleString()}</td>
                      <td className="py-2 pl-3 text-right font-mono">
                        <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs">
                          {rate}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between">
      <div>
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</div>
        <div className="text-2xl font-bold mt-1">{value}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{sub}</div>
      </div>
      <div className={`p-2.5 rounded-lg ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
