"use client";

import React, { useEffect, useState } from "react";
import { Download, Save, CheckCircle2, Code2 } from "lucide-react";
import { useDashboard } from "@/components/DashboardShell";

interface ReviewItem {
  id: number;
  bag_id: string;
  approach: string;
  week: number;
  class: string;
  codes_in_bag: number;
  codes_passing: number;
  detected_misconception?: string;
  model_explanation?: string;
  evidence_code?: string;
  flags?: string;
  judge_label?: string;
  judge_id?: string;
  judge_confidence?: string;
  judge_reason?: string;
  other_approach_found?: string;
  why_no_result?: string;
  reviewer: string;
  q1_shown?: string;
  q2_real_misconception?: string;
  q3_matching_id?: string;
  did_it_miss?: string;
  notes: string;
}

export default function ReviewWorkbenchPage() {
  const { openStudent } = useDashboard();
  const [tab, setTab] = useState<"review" | "no_detection">("review");
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [selected, setSelected] = useState<ReviewItem | null>(null);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<{ total: number; reviewed: number } | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [approach, setApproach] = useState("");
  const [judgeLabel, setJudgeLabel] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Editable fields
  const [reviewer, setReviewer] = useState("");
  const [q1, setQ1] = useState("");
  const [q2, setQ2] = useState("");
  const [q3, setQ3] = useState("");
  const [didItMiss, setDidItMiss] = useState("");
  const [notes, setNotes] = useState("");

  const fetchReviews = () => {
    const params = new URLSearchParams({ tab, page: String(page), pageSize: "15" });
    if (search) params.set("search", search);
    if (approach) params.set("approach", approach);
    if (judgeLabel && tab === "review") params.set("judgeLabel", judgeLabel);
    if (reviewStatus) params.set("reviewStatus", reviewStatus);

    fetch(`/api/reviews?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || []);
        setTotal(d.total || 0);
        if (d.stats) setStats(d.stats);
        if (d.items?.length && !selected) {
          selectItem(d.items[0]);
        }
      });
  };

  useEffect(() => {
    setSelected(null);
    fetchReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, search, approach, judgeLabel, reviewStatus]);

  const selectItem = (item: ReviewItem) => {
    setSelected(item);
    setReviewer(item.reviewer || localStorage.getItem("lastReviewer") || "");
    setQ1(item.q1_shown || "");
    setQ2(item.q2_real_misconception || "");
    setQ3(item.q3_matching_id || item.judge_id || "");
    setDidItMiss(item.did_it_miss || "");
    setNotes(item.notes || "");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    if (reviewer) localStorage.setItem("lastReviewer", reviewer);
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab,
          id: selected.id,
          reviewer,
          q1_shown: q1,
          q2_real_misconception: q2,
          q3_matching_id: q3,
          did_it_miss: didItMiss,
          notes,
        }),
      });
      const data = await res.json();
      if (data.ok && data.item) {
        setItems((prev) => prev.map((it) => (it.id === data.item.id ? data.item : it)));
        setSelected(data.item);
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Human Review Workbench</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Annotate LLM detections (Q1/Q2/Q3) with evidence code side-by-side and export back to Excel
            {stats ? ` • ${stats.reviewed} / ${stats.total} reviewed` : ""}
          </p>
        </div>
        <a
          href="/api/reviews/export"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors"
        >
          <Download className="w-4 h-4" /> Export Reviewed (.xlsx)
        </a>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-medium">
          <button
            onClick={() => { setTab("review"); setPage(1); }}
            className={`px-3 py-1.5 rounded-md ${tab === "review" ? "bg-white dark:bg-slate-700 shadow-xs" : "text-slate-500"}`}
          >
            Review Tab
          </button>
          <button
            onClick={() => { setTab("no_detection"); setPage(1); }}
            className={`px-3 py-1.5 rounded-md ${tab === "no_detection" ? "bg-white dark:bg-slate-700 shadow-xs" : "text-slate-500"}`}
          >
            No Detection Tab
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search Bag ID, Judge ID, flags..."
          className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex-1 min-w-48"
        />

        <select
          value={approach}
          onChange={(e) => { setApproach(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Approaches</option>
          <option value="S">Single (S)</option>
          <option value="M">Multiple (M)</option>
        </select>

        {tab === "review" && (
          <select
            value={judgeLabel}
            onChange={(e) => { setJudgeLabel(e.target.value); setPage(1); }}
            className="px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">All Judge Labels</option>
            <option value="semantic_match">semantic_match</option>
            <option value="novel_valid">novel_valid</option>
            <option value="invalid">invalid</option>
            <option value="judge_error">judge_error</option>
          </select>
        )}

        <select
          value={reviewStatus}
          onChange={(e) => { setReviewStatus(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="">All Status</option>
          <option value="unreviewed">Unreviewed</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </div>

      {/* Split Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[72vh]">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex justify-between">
            <span>Showing {items.length} of {total.toLocaleString()}</span>
            <span>Page {page}/{totalPages}</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => selectItem(item)}
                  className={`w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                    active ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-l-4 border-indigo-600" : ""
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold">{item.bag_id}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                        {item.approach}
                      </span>
                      {item.reviewer && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">
                    {tab === "review" ? item.detected_misconception || "(no description)" : item.why_no_result}
                  </div>
                  {item.judge_label && (
                    <div className="mt-1 flex gap-1.5 text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                        {item.judge_label}
                      </span>
                      {item.judge_id && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-mono">
                          {item.judge_id}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between text-xs">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        {/* Right Detail & Form */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          {!selected ? (
            <div className="py-20 text-center text-slate-500">Select a bag from the left list to review.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold font-mono">{selected.bag_id}</h2>
                    <button
                      onClick={() => openStudent(selected.bag_id.split("_")[0])}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Open Student 360° →
                    </button>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Class {selected.class} • Week {selected.week} • Approach {selected.approach} • Passing {selected.codes_passing}/{selected.codes_in_bag}
                  </div>
                </div>
                {selected.flags && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-medium">
                    Flags: {selected.flags}
                  </span>
                )}
              </div>

              {tab === "review" ? (
                <div className="space-y-3 text-sm">
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 space-y-1">
                    <div className="text-xs font-semibold uppercase text-slate-500">Detected Misconception</div>
                    <div className="font-medium">{selected.detected_misconception}</div>
                    {selected.model_explanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{selected.model_explanation}</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 text-xs space-y-1">
                    <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                      LLM-Judge: {selected.judge_label} ({selected.judge_id}) • Confidence: {selected.judge_confidence}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{selected.judge_reason}</div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5 flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5" /> Evidence Code
                    </div>
                    <pre className="p-3.5 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-56 whitespace-pre-wrap">
                      {selected.evidence_code || "(No evidence code snippet)"}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-sm space-y-2">
                  <div><span className="font-semibold">Why no result:</span> {selected.why_no_result}</div>
                  <div><span className="font-semibold">Other approach found:</span> {selected.other_approach_found || "None"}</div>
                </div>
              )}

              {/* Annotation Form */}
              <form onSubmit={handleSave} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Reviewer Name</label>
                    <input
                      type="text"
                      value={reviewer}
                      onChange={(e) => setReviewer(e.target.value)}
                      placeholder="Your name..."
                      className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  {tab === "review" ? (
                    <>
                      <div>
                        <label className="block text-xs font-medium mb-1">Q1: Shown in the code?</label>
                        <select
                          value={q1}
                          onChange={(e) => setQ1(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="">-- Select --</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                          <option value="Unclear">Unclear</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Q2: A real language misconception?</label>
                        <select
                          value={q2}
                          onChange={(e) => setQ2(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="">-- Select --</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                          <option value="Unclear">Unclear</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Q3: Matching Defined ID</label>
                        <input
                          type="text"
                          value={q3}
                          onChange={(e) => setQ3(e.target.value)}
                          placeholder="e.g. CO-01, IO-02, NEW"
                          className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium mb-1">Did it miss a misconception?</label>
                      <select
                        value={didItMiss}
                        onChange={(e) => setDidItMiss(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="">-- Select --</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Reviewer Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional notes..."
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Annotation"}
                  </button>
                  {savedToast && (
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      Saved to SQLite!
                    </span>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
