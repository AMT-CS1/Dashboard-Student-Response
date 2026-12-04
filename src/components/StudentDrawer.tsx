"use client";

import React, { useEffect, useState } from "react";
import { X, Code2, CheckCircle2, AlertTriangle, Layers, Cpu } from "lucide-react";

interface StudentData {
  profile: {
    student_id: string;
    alias?: string;
    student_name: string;
    class: string;
    total_responses: number;
  };
  hits: Array<{
    week: number;
    hw_misconception: string;
    lab_misconception: string;
    is_hwmp_exist: number;
    is_hwps_exist: number;
    is_labmp_exist: number;
  }>;
  clusterSummary: {
    cluster_akhir: string;
    week_2: string;
    week_3: string;
    week_4: string;
    ok: number;
    suspicious: number;
    tidak_oke: number;
  } | null;
  llmComparisons: Array<{
    approach: string;
    week: number;
    comparison_status: string;
    judge_label: string;
    judge_id: string;
    detected_misconception: string;
  }>;
  responses: Array<{
    id: number;
    week: number;
    activity_type: string;
    question: string;
    student_response: string;
    compiler_result: string;
    misconception_tested: string;
    mp_result: string;
  }>;
}

export function StudentDrawer({
  studentId,
  showRealIdentity = false,
  onClose,
}: {
  studentId: string | null;
  showRealIdentity?: boolean;
  onClose: () => void;
}) {
  const [data, setData] = useState<StudentData | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"timeline" | "code" | "llm">("timeline");

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    fetch(`/api/students/${encodeURIComponent(studentId)}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (!studentId) return null;

  const psResponses = (data?.responses || []).filter((r) => r.activity_type === "HW_PS");

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Student 360° Profile
            </div>
            <h2 className="text-xl font-bold mt-0.5">
              {showRealIdentity
                ? data?.profile?.student_name || studentId
                : data?.profile?.alias || "MHS-???"}
            </h2>
            <div className="flex flex-wrap gap-2 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                {showRealIdentity
                  ? `NIM: ${data?.profile?.student_id || studentId}`
                  : `ID: ${data?.profile?.alias || "MHS-???"}`}
              </span>
              {data?.profile?.class && (
                <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-medium">
                  {data.profile.class}
                </span>
              )}
              {data?.clusterSummary?.cluster_akhir && (
                <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-medium">
                  Cluster: {data.clusterSummary.cluster_akhir}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-4 text-sm">
          <button
            onClick={() => setTab("timeline")}
            className={`py-3 border-b-2 font-medium flex items-center gap-1.5 ${
              tab === "timeline"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500"
            }`}
          >
            <Layers className="w-4 h-4" /> Weekly Timeline
          </button>
          <button
            onClick={() => setTab("code")}
            className={`py-3 border-b-2 font-medium flex items-center gap-1.5 ${
              tab === "code"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500"
            }`}
          >
            <Code2 className="w-4 h-4" /> Pseudocode ({psResponses.length})
          </button>
          <button
            onClick={() => setTab("llm")}
            className={`py-3 border-b-2 font-medium flex items-center gap-1.5 ${
              tab === "llm"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500"
            }`}
          >
            <Cpu className="w-4 h-4" /> LLM Detections ({data?.llmComparisons?.length || 0})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="text-center py-12 text-slate-500">Loading student data...</div>
          ) : tab === "timeline" ? (
            <div className="space-y-3">
              {data?.hits?.length ? (
                data.hits.map((h) => (
                  <div
                    key={h.week}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm">Week {h.week}</span>
                      <div className="flex gap-1.5 text-[11px]">
                        <span className={`px-2 py-0.5 rounded ${h.is_hwmp_exist ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-500 dark:bg-slate-700"}`}>
                          HW_MP
                        </span>
                        <span className={`px-2 py-0.5 rounded ${h.is_hwps_exist ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-500 dark:bg-slate-700"}`}>
                          HW_PS
                        </span>
                        <span className={`px-2 py-0.5 rounded ${h.is_labmp_exist ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-500 dark:bg-slate-700"}`}>
                          LAB_MP
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-slate-500 mb-0.5">HW Misconceptions</div>
                        <div className="font-mono font-medium text-rose-600 dark:text-rose-400">
                          {h.hw_misconception || "Clean (None)"}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 mb-0.5">LAB Misconceptions</div>
                        <div className="font-mono font-medium text-amber-600 dark:text-amber-400">
                          {h.lab_misconception || "Clean (None)"}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-sm text-slate-500">No weekly misconception records found.</div>
              )}
            </div>
          ) : tab === "code" ? (
            <div className="space-y-4">
              {psResponses.map((r) => {
                const passed = r.compiler_result?.startsWith("Passed all");
                return (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        Week {r.week} • {r.question}
                      </span>
                      <span
                        className={`flex items-center gap-1 font-medium ${
                          passed ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                        {r.compiler_result?.slice(0, 60) || "No compiler output"}
                      </span>
                    </div>
                    <pre className="p-3.5 text-xs font-mono bg-slate-950 text-slate-100 overflow-x-auto max-h-60">
                      {r.student_response || "(empty)"}
                    </pre>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {data?.llmComparisons?.map((c, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      Week {c.week} • {c.approach} Approach
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-medium">
                      {c.comparison_status}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Judge: <span className="font-mono font-medium">{c.judge_label || "-"}</span> ({c.judge_id || "-"})
                  </div>
                  {c.detected_misconception && (
                    <div className="text-slate-500 dark:text-slate-400">
                      Detected: {c.detected_misconception}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
