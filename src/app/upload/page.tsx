"use client";

import React, { useEffect, useState } from "react";
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle, History } from "lucide-react";

interface SheetPreview {
  sheetName: string;
  detectedTarget: string | null;
  rowCount: number;
  headers: string[];
}

interface UploadHistoryRow {
  id: number;
  filename: string;
  uploaded_at: string;
  mode: string;
  sheets_imported: string;
  rows_imported: number;
}

const TARGET_OPTIONS = [
  { value: "", label: "Skip this sheet" },
  { value: "responses", label: "Data Response Mahasiswa (responses)" },
  { value: "student_classes", label: "Data Kelas (student_classes)" },
  { value: "misconception_hits", label: "Misconception Hit (misconception_hits)" },
  { value: "bank_soal_mp", label: "Bank Soal MP (bank_soal_mp)" },
  { value: "bank_soal_ps", label: "QuestionBankProblemSolve (bank_soal_ps)" },
  { value: "cluster_summary", label: "Ringkasan Cluster (cluster_summary)" },
  { value: "cluster_detail", label: "Detail Cluster (cluster_detail)" },
  { value: "mp_tested_per_week", label: "MP Tested per Week (mp_tested_per_week)" },
  { value: "reviews", label: "Review (reviews)" },
  { value: "no_detections", label: "No detection (no_detections)" },
  { value: "llm_comparisons_single", label: "Single LLM Comparison" },
  { value: "llm_comparisons_multiple", label: "Multiple LLM Comparison" },
];

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<SheetPreview[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ totalRows: number; sheetsImported: { sheetName: string; rows: number }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<UploadHistoryRow[]>([]);

  const loadHistory = () => {
    fetch("/api/upload")
      .then((r) => r.json())
      .then((d) => setHistory(d.history || []));
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("action", "preview");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to preview file");
      setSheets(data.sheets || []);
      const initialMap: Record<string, string> = {};
      for (const s of data.sheets || []) {
        initialMap[s.sheetName] = s.detectedTarget || "";
      }
      setMapping(initialMap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to read file");
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("action", "import");
      fd.append("mode", mode);
      fd.append("sheetMapping", JSON.stringify(mapping));
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setResult(data);
      loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Add Data with Files</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Upload multi-sheet Excel workbooks (.xlsx) or single-sheet CSV/Excel files to append or replace dashboard data
        </p>
      </div>

      {/* Dropzone */}
      <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center cursor-pointer hover:border-indigo-500 bg-white dark:bg-slate-900 transition-colors">
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileSelect(f);
          }}
        />
        <UploadCloud className="w-10 h-10 mx-auto text-indigo-500 mb-3" />
        <div className="font-semibold text-sm">
          {file ? file.name : "Click to select an .xlsx, .xls, or .csv file"}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Headers are automatically matched to the 12 SQLite tables
        </div>
      </label>

      {loading && <div className="text-sm text-slate-500">Analyzing workbook sheets...</div>}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {result && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-sm space-y-1">
          <div className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Successfully imported {result.totalRows.toLocaleString()} rows!
          </div>
          <div className="text-xs">
            {result.sheetsImported.map((s) => `${s.sheetName}: ${s.rows} rows`).join(" • ")}
          </div>
        </div>
      )}

      {/* Preview & Mapping */}
      {sheets.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-semibold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
              Detected Sheets ({sheets.length})
            </h2>
            <div className="flex items-center gap-3 text-sm">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === "append"}
                  onChange={() => setMode("append")}
                />
                Append to existing
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === "replace"}
                  onChange={() => setMode("replace")}
                />
                Replace target tables
              </label>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sheets.map((s) => (
              <div key={s.sheetName} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-sm">{s.sheetName}</div>
                  <div className="text-xs text-slate-500">
                    {s.rowCount.toLocaleString()} rows • Headers: {s.headers.slice(0, 5).join(", ")}
                    {s.headers.length > 5 ? "..." : ""}
                  </div>
                </div>
                <select
                  value={mapping[s.sheetName] || ""}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [s.sheetName]: e.target.value }))}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {TARGET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <button
            onClick={handleImport}
            disabled={importing}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-50"
          >
            {importing ? "Importing into SQLite..." : "Confirm & Import Data"}
          </button>
        </div>
      )}

      {/* Upload History */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
        <h2 className="font-semibold mb-3 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" /> Import History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">File</th>
                <th className="py-2 px-3">Mode</th>
                <th className="py-2 px-3 text-right">Rows</th>
                <th className="py-2 pl-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2 pr-3 font-medium">{h.filename}</td>
                  <td className="py-2 px-3 uppercase font-mono">{h.mode}</td>
                  <td className="py-2 px-3 text-right font-mono">{h.rows_imported.toLocaleString()}</td>
                  <td className="py-2 pl-3 text-slate-500">{new Date(h.uploaded_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
