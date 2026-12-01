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
} from "recharts";
import { useDashboard } from "@/components/DashboardShell";

interface LlmData {
  statusBreakdown: Array<{ status: string; single_count: number; multiple_count: number }>;
  judgeLabelBreakdown: Array<{ label: string; single_count: number; multiple_count: number }>;
  items: Array<{
    id: number;
    approach: string;
    student_id: string;
    week: number;
    bag_id: string;
    hw_misconception: string;
    lab_misconception: string;
    llm_status: string;
    judge_label: string;
    judge_id: string;
    comparison_status: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
}

export default function LlmComparisonPage() {
  const { openStudent } = useDashboard();
  const [data, setData] = useState<LlmData | null>(null);
  const [approach, setApproach] = useState("");
  const [status, setStatus] = useState("");
  const [week, setWeek] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (approach) params.set("approach", approach);
    if (status) params.set("status", status);
    if (week) params.set("week", week);
    if (search) params.set("search", search);
    fetch(`/api/llm-comparison?${params.toString()}`)
      .then((r) => r.json())
      .then(setData);
  }, [approach, status, week, search, page]);

  if (!data) return <div className="py-20 text-center text-slate-500">Loading LLM comparison...</div>;

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">LLM Single vs Multiple Comparison</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Comparing McMiner LLM detection (Single vs Multiple approaches) against Multiple-Choice misconception hits
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold mb-4">Comparison Status: Single vs Multiple</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.statusBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="single_count" fill="#6366f1" name="Single (S)" />
                <Bar dataKey="multiple_count" fill="#10b981" name="Multiple (M)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold mb-4">LLM-Judge Label Distribution</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.judgeLabelBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="single_count" fill="#8b5cf6" name="Single (S)" />
                <Bar dataKey="multiple_count" fill="#f59e0b" name="Multiple (M)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bag Explorer */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Student-Week Comparison Explorer ({data.total.toLocaleString()} rows)</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search NIM, Bag ID, Judge ID..."
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={approach}
              onChange={(e) => { setApproach(e.target.value); setPage(1); }}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">All Approaches</option>
              <option value="Single">Single</option>
              <option value="Multiple">Multiple</option>
            </select>
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">All Statuses</option>
              {data.statusBreakdown.map((s) => (
                <option key={s.status} value={s.status}>{s.status}</option>
              ))}
            </select>
            <select
              value={week}
              onChange={(e) => { setWeek(e.target.value); setPage(1); }}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">All Weeks</option>
              {[2, 3, 4, 5].map((w) => (
                <option key={w} value={w}>Week {w}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Approach</th>
                <th className="py-2 px-3">Student ID</th>
                <th className="py-2 px-3">Week</th>
                <th className="py-2 px-3">HW MC</th>
                <th className="py-2 px-3">LAB MC</th>
                <th className="py-2 px-3">Judge ID</th>
                <th className="py-2 px-3">Judge Label</th>
                <th className="py-2 pl-3">Comparison Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-3 font-medium">{item.approach}</td>
                  <td className="py-2 px-3">
                    <button
                      onClick={() => openStudent(item.student_id)}
                      className="font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {item.student_id}
                    </button>
                  </td>
                  <td className="py-2 px-3">W{item.week}</td>
                  <td className="py-2 px-3 font-mono">{item.hw_misconception || "-"}</td>
                  <td className="py-2 px-3 font-mono">{item.lab_misconception || "-"}</td>
                  <td className="py-2 px-3 font-mono">{item.judge_id || "-"}</td>
                  <td className="py-2 px-3">{item.judge_label || "-"}</td>
                  <td className="py-2 pl-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                      {item.comparison_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
