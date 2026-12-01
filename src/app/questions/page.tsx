"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, CheckCircle2 } from "lucide-react";

interface MpQuestion {
  question_id: string;
  question_text: string;
  correct_answer: string;
  general_feedback: string;
  option_a: string;
  option_a_feedback: string;
  option_b: string;
  option_b_feedback: string;
  option_c: string;
  option_c_feedback: string;
  option_d: string;
  option_d_feedback: string;
  list_misconception: string;
  activity_week_key: string;
  distribution: { A: number; B: number; C: number; D: number; OTHER: number };
  totalResponses: number;
}

interface PsQuestion {
  question_id: string;
  question_text: string;
  question_tag: string;
  submissions: number;
  passed: number;
  passRate: number;
}

export default function QuestionsPage() {
  const [type, setType] = useState<"MP" | "PS">("MP");
  const [search, setSearch] = useState("");
  const [mpList, setMpList] = useState<MpQuestion[]>([]);
  const [psList, setPsList] = useState<PsQuestion[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ type });
    if (search) params.set("search", search);
    fetch(`/api/questions?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (type === "MP") setMpList(d.questions || []);
        else setPsList(d.questions || []);
      });
  }, [type, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Question Bank & Distractor Analyzer</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Inspect bilingual MP/PS questions alongside actual student answer distributions and pass rates
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-sm font-medium">
            <button
              onClick={() => setType("MP")}
              className={`px-3 py-1.5 rounded-md ${type === "MP" ? "bg-white dark:bg-slate-700 shadow-xs" : "text-slate-500"}`}
            >
              Multiple Choice (MP)
            </button>
            <button
              onClick={() => setType("PS")}
              className={`px-3 py-1.5 rounded-md ${type === "PS" ? "bg-white dark:bg-slate-700 shadow-xs" : "text-slate-500"}`}
            >
              Problem Solve (PS)
            </button>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question ID, code, text..."
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 w-64"
          />
        </div>
      </div>

      {type === "MP" ? (
        <div className="space-y-3">
          {mpList.map((q) => {
            const isOpen = expanded === q.question_id;
            const opts = [
              { key: "A", text: q.option_a, fb: q.option_a_feedback, count: q.distribution.A },
              { key: "B", text: q.option_b, fb: q.option_b_feedback, count: q.distribution.B },
              { key: "C", text: q.option_c, fb: q.option_c_feedback, count: q.distribution.C },
              { key: "D", text: q.option_d, fb: q.option_d_feedback, count: q.distribution.D },
            ];
            return (
              <div
                key={q.question_id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <button
                  onClick={() => setExpanded(isOpen ? null : q.question_id)}
                  className="w-full p-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-indigo-600 dark:text-indigo-400">
                        {q.question_id}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">
                        {q.activity_week_key || "MP"}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-mono">
                        {q.list_misconception}
                      </span>
                      <span className="text-xs text-slate-500">
                        {q.totalResponses.toLocaleString()} responses
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 line-clamp-2">
                      {q.question_text}
                    </p>
                  </div>
                  {isOpen ? <ChevronUp className="w-5 h-5 shrink-0" /> : <ChevronDown className="w-5 h-5 shrink-0" />}
                </button>

                {isOpen && (
                  <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    <pre className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs whitespace-pre-wrap font-sans">
                      {q.question_text}
                    </pre>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {opts.map((o) => {
                        const pct = q.totalResponses ? Math.round((100 * o.count) / q.totalResponses) : 0;
                        const isCorrect = q.correct_answer?.toUpperCase() === o.key;
                        return (
                          <div
                            key={o.key}
                            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                              isCorrect
                                ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20"
                                : "border-slate-200 dark:border-slate-800"
                            }`}
                          >
                            <div className="flex items-center justify-between font-semibold">
                              <span className="flex items-center gap-1.5">
                                Option {o.key}
                                {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                              </span>
                              <span className="font-mono">
                                {o.count} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full ${isCorrect ? "bg-emerald-500" : "bg-rose-500"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="text-slate-700 dark:text-slate-300">{o.text}</div>
                            <div className="text-[11px] font-mono text-slate-500">Label: {o.fb}</div>
                          </div>
                        );
                      })}
                    </div>
                    {q.general_feedback && (
                      <div className="p-3 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        <span className="font-semibold block mb-1">General Feedback:</span>
                        {q.general_feedback}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {psList.map((q) => (
            <div
              key={q.question_id}
              className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{q.question_id}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-mono">
                  Pass Rate: {q.passRate}% ({q.passed}/{q.submissions})
                </span>
              </div>
              <div className="text-xs text-slate-500 font-mono">Tags: {q.question_tag}</div>
              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-5">
                {q.question_text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
