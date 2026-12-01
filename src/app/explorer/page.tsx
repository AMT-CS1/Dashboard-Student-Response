"use client";

import React, { useEffect, useState } from "react";
import { Search, Code2, X } from "lucide-react";
import { useDashboard } from "@/components/DashboardShell";

interface ResponseRow {
  id: number;
  student_id: string;
  student_name: string;
  class: string;
  week: number;
  activity_type: string;
  question: string;
  student_response: string;
  compiler_result: string;
  misconception_tested: string;
  mp_result: string;
  supervision: string;
}

export default function DataExplorerPage() {
  const { openStudent } = useDashboard();
  const [rows, setRows] = useState<ResponseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [cls, setCls] = useState("");
  const [week, setWeek] = useState("");
  const [activity, setActivity] = useState("");
  const [mpResult, setMpResult] = useState("");
  const [misconception, setMisconception] = useState("");
  const [misconceptionOptions, setMisconceptionOptions] = useState<string[]>([]);
  const [codeModal, setCodeModal] = useState<ResponseRow | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "25" });
    if (search) params.set("search", search);
    if (cls) params.set("class", cls);
    if (week) params.set("week", week);
    if (activity) params.set("activity", activity);
    if (mpResult) params.set("mpResult", mpResult);
    if (misconception) params.set("misconception", misconception);

    fetch(`/api/responses?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setRows(d.rows || []);
        setTotal(d.total || 0);
        if (d.misconceptions) setMisconceptionOptions(d.misconceptions);
      });
  }, [page, search, cls, week, activity, mpResult, misconception]);

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Raw Data Explorer</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Fast server-side search & multi-filter across {total.toLocaleString()} student responses
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search NIM, name, question ID, misconception, compiler output..."
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <select
          value={week}
          onChange={(e) => { setWeek(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Weeks</option>
          {[2, 3, 4, 5, 6].map((w) => (
            <option key={w} value={w}>Week {w}</option>
          ))}
        </select>
        <select
          value={activity}
          onChange={(e) => { setActivity(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Activities</option>
          <option value="HW_MP">HW_MP</option>
          <option value="HW_PS">HW_PS</option>
          <option value="LAB_MP">LAB_MP</option>
        </select>
        <select
          value={mpResult}
          onChange={(e) => { setMpResult(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All MP Results</option>
          <option value="positive">positive</option>
          <option value="negative">negative</option>
          <option value="unknown">unknown</option>
        </select>
        <select
          value={misconception}
          onChange={(e) => { setMisconception(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All MC Tested</option>
          {misconceptionOptions.map((code) => (
            <option key={code} value={code}>{code}</option>
          ))}
        </select>
        <input
          type="text"
          value={cls}
          onChange={(e) => { setCls(e.target.value); setPage(1); }}
          placeholder="Class (e.g. IF-50-02)"
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 w-36"
        />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="uppercase text-slate-500 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">NIM</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Class</th>
                <th className="py-2.5 px-3">W</th>
                <th className="py-2.5 px-3">Activity</th>
                <th className="py-2.5 px-3">Question</th>
                <th className="py-2.5 px-3">Response / Code</th>
                <th className="py-2.5 px-3">MC Tested</th>
                <th className="py-2.5 px-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3">
                    <button
                      onClick={() => openStudent(r.student_id)}
                      className="font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {r.student_id}
                    </button>
                  </td>
                  <td className="py-2 px-3 max-w-40 truncate">{r.student_name}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{r.class}</td>
                  <td className="py-2 px-3">{r.week}</td>
                  <td className="py-2 px-3 font-mono">{r.activity_type}</td>
                  <td className="py-2 px-3 font-mono">{r.question}</td>
                  <td className="py-2 px-3">
                    {r.activity_type === "HW_PS" ? (
                      <button
                        onClick={() => setCodeModal(r)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                      >
                        <Code2 className="w-3 h-3" /> View Code
                      </button>
                    ) : (
                      <span className="font-mono font-semibold">{r.student_response}</span>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono">{r.misconception_tested || "-"}</td>
                  <td className="py-2 px-3">
                    {r.mp_result ? (
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          r.mp_result === "positive"
                            ? "bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {r.mp_result}
                      </span>
                    ) : (
                      <span className="text-slate-500 truncate max-w-44 inline-block">
                        {r.compiler_result?.slice(0, 35) || "-"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Page {page} of {totalPages.toLocaleString()}</span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Code Modal */}
      {codeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-sm font-semibold">
                {codeModal.student_name} ({codeModal.student_id}) • {codeModal.question}
              </div>
              <button onClick={() => setCodeModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                Compiler: {codeModal.compiler_result || "None"}
              </div>
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-auto max-h-96">
                {codeModal.student_response}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
