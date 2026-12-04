import * as XLSX from "xlsx";
import type { DatabaseSync } from "node:sqlite";
import { invalidateAliasCache } from "./anonymize";

export type TargetTable =
  | "responses"
  | "student_classes"
  | "misconception_hits"
  | "bank_soal_mp"
  | "bank_soal_ps"
  | "cluster_summary"
  | "cluster_detail"
  | "mp_tested_per_week"
  | "reviews"
  | "no_detections"
  | "llm_comparisons_single"
  | "llm_comparisons_multiple"
  | "detail_perubahan";

export interface SheetPreview {
  sheetName: string;
  detectedTarget: TargetTable | null;
  rowCount: number;
  headers: string[];
  sampleRows: Record<string, unknown>[];
}

export interface IngestResult {
  sheetsImported: { sheetName: string; target: TargetTable; rows: number }[];
  totalRows: number;
}

function toStr(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function toInt(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function toFloat(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toBoolInt(val: unknown): number {
  if (typeof val === "boolean") return val ? 1 : 0;
  const s = toStr(val).toLowerCase();
  return s === "true" || s === "1" || s === "yes" ? 1 : 0;
}

export function detectTargetTable(
  sheetName: string,
  headers: string[]
): TargetTable | null {
  const name = sheetName.toLowerCase().trim();
  const h = new Set(headers.map((x) => x.toLowerCase().trim()));

  if (name === "data response mahasiswa" || (h.has("student_id") && h.has("activity_type") && h.has("student_response"))) {
    if (name === "ps responses") return null; // subset of Data Response Mahasiswa
    return "responses";
  }
  if (name === "data kelas" || (h.size === 2 && h.has("student_id") && h.has("class"))) {
    return "student_classes";
  }
  if (name === "misconception hit" || (h.has("hw_misconception") && h.has("lab_misconception") && !h.has("cluster") && !h.has("llm_status"))) {
    return "misconception_hits";
  }
  if (name === "bank soal" || (h.has("question_id") && h.has("option_a"))) {
    return "bank_soal_mp";
  }
  if (name === "questionbankproblemsolve" || (h.has("question_id") && h.has("question_tag") && !h.has("option_a"))) {
    return "bank_soal_ps";
  }
  if (name.startsWith("ringkasan cluster") || (h.has("cluster_akhir") && h.has("suspicious"))) {
    return "cluster_summary";
  }
  if (name.startsWith("detail cluster") || (h.has("cluster") && h.has("catatan_hw_ke_lab_bersih"))) {
    return "cluster_detail";
  }
  if (name === "mp tested per week" || (h.has("misconception_tested_list") && h.has("question_count"))) {
    return "mp_tested_per_week";
  }
  if (name === "review" || (h.has("bag id") && h.has("detected misconception"))) {
    return "reviews";
  }
  if (name === "no detection" || (h.has("bag id") && h.has("why no result"))) {
    return "no_detections";
  }
  if (name === "single" || (h.has("comparison_status") && name.includes("single"))) {
    return "llm_comparisons_single";
  }
  if (name === "multiple" || (h.has("comparison_status") && name.includes("multiple"))) {
    return "llm_comparisons_multiple";
  }
  if (name === "detail perubahan" || name.includes("perubahan") || name.includes("changelog")) {
    return "detail_perubahan";
  }
  return null;
}

export function previewWorkbook(buffer: Buffer): SheetPreview[] {
  const wb = XLSX.read(buffer, { type: "buffer" });
  return wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: "",
    });
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    return {
      sheetName,
      detectedTarget: detectTargetTable(sheetName, headers),
      rowCount: rows.length,
      headers: headers.slice(0, 20),
      sampleRows: rows.slice(0, 3),
    };
  });
}

function extractClassFromSheetName(sheetName: string): string {
  const m = sheetName.match(/IF-\d+-[\w]+/i);
  return m ? m[0].toUpperCase() : sheetName;
}

export function ingestSheetRows(
  db: DatabaseSync,
  target: TargetTable,
  rows: Record<string, unknown>[],
  sheetName: string,
  mode: "append" | "replace"
): number {
  if (rows.length === 0) return 0;

  db.exec("BEGIN TRANSACTION");
  try {
    if (mode === "replace") {
      if (target === "llm_comparisons_single") {
        db.exec("DELETE FROM llm_comparisons WHERE approach = 'Single'");
      } else if (target === "llm_comparisons_multiple") {
        db.exec("DELETE FROM llm_comparisons WHERE approach = 'Multiple'");
      } else if (target === "cluster_summary") {
        const cls = extractClassFromSheetName(sheetName);
        db.prepare("DELETE FROM cluster_summary WHERE source_class = ?").run(cls);
      } else if (target === "cluster_detail") {
        const cls = extractClassFromSheetName(sheetName);
        db.prepare("DELETE FROM cluster_detail WHERE source_class = ?").run(cls);
      } else {
        db.exec(`DELETE FROM ${target}`);
      }
    }

    let inserted = 0;

    if (target === "responses") {
      const stmt = db.prepare(`
        INSERT INTO responses (
          student_id, student_name, class, week, timestamp, activity_type,
          question, student_response, text_response, compiler_result,
          misconception_tested, mp_result, supervision
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(
          sid,
          toStr(r["student_name"]),
          toStr(r["class"]),
          toInt(r["week"]),
          toStr(r["timestamp"]),
          toStr(r["activity_type"]),
          toStr(r["question"]),
          toStr(r["student_response"]),
          toStr(r["text_response"]),
          toStr(r["compiler_result"]),
          toStr(r["misconception_tested"]),
          toStr(r["mp_result"]),
          toStr(r["supervision"])
        );
        inserted++;
      }
    } else if (target === "student_classes") {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO student_classes (student_id, class) VALUES (?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(sid, toStr(r["class"]));
        inserted++;
      }
    } else if (target === "misconception_hits") {
      const stmt = db.prepare(`
        INSERT INTO misconception_hits (
          student_id, week, hw_misconception, lab_misconception,
          is_hwmp_exist, is_hwps_exist, is_labmp_exist
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(
          sid,
          toInt(r["week"]),
          toStr(r["HW_misconception"]),
          toStr(r["LAB_misconception"]),
          toBoolInt(r["is_HWMP_exist"]),
          toBoolInt(r["is_HWPS_esxist"] ?? r["is_HWPS_exist"]),
          toBoolInt(r["is_LABMP_exist"])
        );
        inserted++;
      }
    } else if (target === "bank_soal_mp") {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO bank_soal_mp (
          question_id, question_type, question_text, correct_answer,
          general_feedback, option_a, option_a_feedback, option_b, option_b_feedback,
          option_c, option_c_feedback, option_d, option_d_feedback,
          list_misconception, question_tag, activity_week_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const qid = toStr(r["question_id"]);
        if (!qid) continue;
        stmt.run(
          qid,
          toStr(r["question_type"]),
          toStr(r["question_text"]),
          toStr(r["Correct answer"] ?? r["correct_answer"]),
          toStr(r["general_feedback"]),
          toStr(r["option_a"]),
          toStr(r["option_a_feedback"]),
          toStr(r["option_b"]),
          toStr(r["option_b_feedback"]),
          toStr(r["option_c"]),
          toStr(r["option_c_feedback"]),
          toStr(r["option_d"]),
          toStr(r["option_d_feedback"]),
          toStr(r["list_misconception"]),
          toStr(r["question_tag"]),
          toStr(r["activity_week_key"])
        );
        inserted++;
      }
    } else if (target === "bank_soal_ps") {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO bank_soal_ps (
          question_id, question_type, question_text, question_tag
        ) VALUES (?, ?, ?, ?)
      `);
      for (const r of rows) {
        const qid = toStr(r["question_id"]);
        if (!qid) continue;
        stmt.run(
          qid,
          toStr(r["question_type"]),
          toStr(r["question_text"]),
          toStr(r["question_tag"])
        );
        inserted++;
      }
    } else if (target === "cluster_summary") {
      const cls = extractClassFromSheetName(sheetName);
      const stmt = db.prepare(`
        INSERT INTO cluster_summary (
          source_class, student_id, student_name, week_2, week_3, week_4,
          suspicious, tidak_oke, ok, incomplete, tidak_mengerjakan,
          cluster_akhir, kasus_hw_ke_lab_bersih
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(
          cls,
          sid,
          toStr(r["student_name"]),
          toStr(r["Week 2"]),
          toStr(r["Week 3"]),
          toStr(r["Week 4"]),
          toInt(r["suspicious"]) ?? 0,
          toInt(r["tidak oke"]) ?? 0,
          toInt(r["ok"]) ?? 0,
          toInt(r["incomplete"]) ?? 0,
          toInt(r["tidak mengerjakan"]) ?? 0,
          toStr(r["cluster_akhir"]),
          toInt(r["kasus_HW_ke_LAB_bersih"]) ?? 0
        );
        inserted++;
      }
    } else if (target === "cluster_detail") {
      const cls = extractClassFromSheetName(sheetName);
      const stmt = db.prepare(`
        INSERT INTO cluster_detail (
          source_class, student_id, student_name, week, hw_misconception,
          lab_misconception, is_hwmp_exist, is_hwps_exist, is_labmp_exist,
          cluster, catatan_hw_ke_lab_bersih
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(
          cls,
          sid,
          toStr(r["student_name"]),
          toInt(r["week"]),
          toStr(r["HW_misconception"]),
          toStr(r["LAB_misconception"]),
          toBoolInt(r["is_HWMP_exist"]),
          toBoolInt(r["is_HWPS_esxist"] ?? r["is_HWPS_exist"]),
          toBoolInt(r["is_LABMP_exist"]),
          toStr(r["cluster"]),
          toStr(r["catatan_HW_ke_LAB_bersih"])
        );
        inserted++;
      }
    } else if (target === "mp_tested_per_week") {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO mp_tested_per_week (
          key, activity_type, week, question_count, misconception_tested_list, misconception_count
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const k = toStr(r["key"]);
        if (!k) continue;
        stmt.run(
          k,
          toStr(r["activity_type"]),
          toStr(r["week"]),
          toInt(r["question_count"]) ?? 0,
          toStr(r["misconception_tested_list"]),
          toInt(r["misconception_count"]) ?? 0
        );
        inserted++;
      }
    } else if (target === "reviews") {
      const stmt = db.prepare(`
        INSERT INTO reviews (
          bag_id, approach, week, class, codes_in_bag, codes_passing,
          detected_misconception, model_explanation, evidence_code_num, evidence_code,
          s_prediction_to_code, all_code_ref, reviewer, q1_shown, q2_real_misconception,
          q3_matching_id, notes, random_order, flags, judge_label, judge_id,
          judge_defined_misconception, judge_confidence, judge_reason,
          novelty_check_reason, judge_repeat, other_approach_found,
          other_approach_judge_id, lookup_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const bid = toStr(r["Bag ID"] ?? r["bag_id"]);
        if (!bid) continue;
        stmt.run(
          bid,
          toStr(r["Approach"] ?? r["approach"]),
          toInt(r["Week"] ?? r["week"]),
          toStr(r["Class"] ?? r["class"]),
          toInt(r["Codes in bag"] ?? r["codes_in_bag"]) ?? 0,
          toInt(r["Codes passing"] ?? r["codes_passing"]) ?? 0,
          toStr(r["Detected misconception"] ?? r["detected_misconception"]),
          toStr(r["Model's explanation"] ?? r["model_explanation"]),
          toStr(r["Evidence code #"] ?? r["evidence_code_num"]),
          toStr(r["Evidence code (up to 3)"] ?? r["evidence_code"]),
          toStr(r["S prediction to code #"] ?? r["s_prediction_to_code"]),
          toStr(r["All code for this bag"] ?? r["all_code_ref"]),
          toStr(r["Reviewer"] ?? r["reviewer"]),
          toStr(r["Q1 Shown in the code?"] ?? r["q1_shown"]),
          toStr(r["Q2 A real language misconception?"] ?? r["q2_real_misconception"]),
          toStr(r["Q3 Matching defined ID"] ?? r["q3_matching_id"]),
          toStr(r["Notes"] ?? r["notes"]),
          toFloat(r["Random order"] ?? r["random_order"]),
          toStr(r["Flags"] ?? r["flags"]),
          toStr(r["Judge label"] ?? r["judge_label"]),
          toStr(r["Judge ID"] ?? r["judge_id"]),
          toStr(r["Judge's defined misconception"] ?? r["judge_defined_misconception"]),
          toStr(r["Judge confidence"] ?? r["judge_confidence"]),
          toStr(r["Judge reason"] ?? r["judge_reason"]),
          toStr(r["Novelty check reason"] ?? r["novelty_check_reason"]),
          toStr(r["Judge repeat"] ?? r["judge_repeat"]),
          toStr(r["Other approach found"] ?? r["other_approach_found"]),
          toStr(r["Other approach's judge ID"] ?? r["other_approach_judge_id"]),
          toStr(r["lookup_key"])
        );
        inserted++;
      }
    } else if (target === "no_detections") {
      const stmt = db.prepare(`
        INSERT INTO no_detections (
          bag_id, approach, week, class, codes_in_bag, codes_passing,
          why_no_result, other_approach_found, all_code_ref, reviewer,
          did_it_miss, notes, lookup_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const bid = toStr(r["Bag ID"] ?? r["bag_id"]);
        if (!bid) continue;
        stmt.run(
          bid,
          toStr(r["Approach"] ?? r["approach"]),
          toInt(r["Week"] ?? r["week"]),
          toStr(r["Class"] ?? r["class"]),
          toInt(r["Codes in bag"] ?? r["codes_in_bag"]) ?? 0,
          toInt(r["Codes passing"] ?? r["codes_passing"]) ?? 0,
          toStr(r["Why no result"] ?? r["why_no_result"]),
          toStr(r["Other approach found"] ?? r["other_approach_found"]),
          toStr(r["All code for this bag"] ?? r["all_code_ref"]),
          toStr(r["Reviewer"] ?? r["reviewer"]),
          toStr(r["Did it miss a misconception?"] ?? r["did_it_miss"]),
          toStr(r["Notes"] ?? r["notes"]),
          toStr(r["lookup_key"])
        );
        inserted++;
      }
    } else if (target === "llm_comparisons_single" || target === "llm_comparisons_multiple") {
      const approach = target === "llm_comparisons_single" ? "Single" : "Multiple";
      const stmt = db.prepare(`
        INSERT INTO llm_comparisons (
          approach, student_id, week, bag_id, is_hwmp_exist, is_hwps_exist,
          is_labmp_exist, ps_row_count, hw_misconception, lab_misconception,
          llm_status, judge_label, judge_id, detected_misconception,
          is_match_hw, is_match_lab, is_match_any, comparison_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        const sid = toStr(r["student_id"]);
        if (!sid) continue;
        stmt.run(
          approach,
          sid,
          toInt(r["week"]),
          toStr(r["bag_id"]),
          toBoolInt(r["is_HWMP_exist"]),
          toBoolInt(r["is_HWPS_esxist"] ?? r["is_HWPS_exist"]),
          toBoolInt(r["is_LABMP_exist"]),
          toInt(r["ps_row_count"]) ?? 0,
          toStr(r["HW_misconception"]),
          toStr(r["LAB_misconception"]),
          toStr(r["llm_status"]),
          toStr(r["judge_label"]),
          toStr(r["judge_id"]),
          toStr(r["detected_misconception"]),
          toBoolInt(r["is_match_HW"]),
          toBoolInt(r["is_match_LAB"]),
          toBoolInt(r["is_match_ANY"]),
          toStr(r["comparison_status"])
        );
        inserted++;
      }
    } else if (target === "detail_perubahan") {
      const stmt = db.prepare(
        `INSERT INTO detail_perubahan (row_json, imported_at) VALUES (?, ?)`
      );
      const now = new Date().toISOString();
      for (const r of rows) {
        const hasVal = Object.values(r).some((v) => toStr(v) !== "");
        if (!hasVal) continue;
        stmt.run(JSON.stringify(r), now);
        inserted++;
      }
    }

    db.exec("COMMIT");
    invalidateAliasCache();
    return inserted;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function ingestWorkbook(
  db: DatabaseSync,
  buffer: Buffer,
  options: {
    mode: "append" | "replace";
    sheetMapping?: Record<string, TargetTable | "">;
    filename: string;
  }
): IngestResult {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheetsImported: { sheetName: string; target: TargetTable; rows: number }[] = [];
  let totalRows = 0;

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: "",
    });
    if (rows.length === 0) continue;

    const headers = Object.keys(rows[0]);
    const target =
      options.sheetMapping && sheetName in options.sheetMapping
        ? (options.sheetMapping[sheetName] || null)
        : detectTargetTable(sheetName, headers);

    if (!target) continue;

    const count = ingestSheetRows(db, target, rows, sheetName, options.mode);
    sheetsImported.push({ sheetName, target, rows: count });
    totalRows += count;
  }

  db.prepare(
    `INSERT INTO upload_history (filename, uploaded_at, mode, sheets_imported, rows_imported)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    options.filename,
    new Date().toISOString(),
    options.mode,
    sheetsImported.map((s) => `${s.sheetName} (${s.rows})`).join(", "),
    totalRows
  );

  return { sheetsImported, totalRows };
}
