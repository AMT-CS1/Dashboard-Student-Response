import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import XLSX from "xlsx";

const ROOT = process.cwd();
const EXCEL_PATH = path.join(ROOT, "Dataset_Real_Response_Mahasiswa.xlsx");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "dashboard.db");

if (!fs.existsSync(EXCEL_PATH)) {
  console.error("Excel file not found at:", EXCEL_PATH);
  process.exit(1);
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
}

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = OFF;");
db.exec("PRAGMA temp_store = MEMORY;");

db.exec(`
  CREATE TABLE responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT,
    student_name TEXT,
    class TEXT,
    week INTEGER,
    timestamp TEXT,
    activity_type TEXT,
    question TEXT,
    student_response TEXT,
    text_response TEXT,
    compiler_result TEXT,
    misconception_tested TEXT,
    mp_result TEXT,
    supervision TEXT
  );
  CREATE TABLE student_classes (student_id TEXT PRIMARY KEY, class TEXT);
  CREATE TABLE misconception_hits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT, week INTEGER, hw_misconception TEXT, lab_misconception TEXT,
    is_hwmp_exist INTEGER, is_hwps_exist INTEGER, is_labmp_exist INTEGER
  );
  CREATE TABLE bank_soal_mp (
    question_id TEXT PRIMARY KEY, question_type TEXT, question_text TEXT,
    correct_answer TEXT, general_feedback TEXT,
    option_a TEXT, option_a_feedback TEXT, option_b TEXT, option_b_feedback TEXT,
    option_c TEXT, option_c_feedback TEXT, option_d TEXT, option_d_feedback TEXT,
    list_misconception TEXT, question_tag TEXT, activity_week_key TEXT
  );
  CREATE TABLE bank_soal_ps (
    question_id TEXT PRIMARY KEY, question_type TEXT, question_text TEXT, question_tag TEXT
  );
  CREATE TABLE cluster_summary (
    id INTEGER PRIMARY KEY AUTOINCREMENT, source_class TEXT, student_id TEXT, student_name TEXT,
    week_2 TEXT, week_3 TEXT, week_4 TEXT, suspicious INTEGER, tidak_oke INTEGER, ok INTEGER,
    incomplete INTEGER, tidak_mengerjakan INTEGER, cluster_akhir TEXT, kasus_hw_ke_lab_bersih INTEGER
  );
  CREATE TABLE cluster_detail (
    id INTEGER PRIMARY KEY AUTOINCREMENT, source_class TEXT, student_id TEXT, student_name TEXT,
    week INTEGER, hw_misconception TEXT, lab_misconception TEXT,
    is_hwmp_exist INTEGER, is_hwps_exist INTEGER, is_labmp_exist INTEGER,
    cluster TEXT, catatan_hw_ke_lab_bersih TEXT
  );
  CREATE TABLE mp_tested_per_week (
    key TEXT PRIMARY KEY, activity_type TEXT, week TEXT, question_count INTEGER,
    misconception_tested_list TEXT, misconception_count INTEGER
  );
  CREATE TABLE reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT, bag_id TEXT, approach TEXT, week INTEGER, class TEXT,
    codes_in_bag INTEGER, codes_passing INTEGER, detected_misconception TEXT,
    model_explanation TEXT, evidence_code_num TEXT, evidence_code TEXT,
    s_prediction_to_code TEXT, all_code_ref TEXT, reviewer TEXT, q1_shown TEXT,
    q2_real_misconception TEXT, q3_matching_id TEXT, notes TEXT, random_order REAL,
    flags TEXT, judge_label TEXT, judge_id TEXT, judge_defined_misconception TEXT,
    judge_confidence TEXT, judge_reason TEXT, novelty_check_reason TEXT,
    judge_repeat TEXT, other_approach_found TEXT, other_approach_judge_id TEXT, lookup_key TEXT
  );
  CREATE TABLE no_detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT, bag_id TEXT, approach TEXT, week INTEGER, class TEXT,
    codes_in_bag INTEGER, codes_passing INTEGER, why_no_result TEXT, other_approach_found TEXT,
    all_code_ref TEXT, reviewer TEXT, did_it_miss TEXT, notes TEXT, lookup_key TEXT
  );
  CREATE TABLE llm_comparisons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, approach TEXT, student_id TEXT, week INTEGER, bag_id TEXT,
    is_hwmp_exist INTEGER, is_hwps_exist INTEGER, is_labmp_exist INTEGER, ps_row_count INTEGER,
    hw_misconception TEXT, lab_misconception TEXT, llm_status TEXT, judge_label TEXT,
    judge_id TEXT, detected_misconception TEXT, is_match_hw INTEGER, is_match_lab INTEGER,
    is_match_any INTEGER, comparison_status TEXT
  );
  CREATE TABLE upload_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT, uploaded_at TEXT, mode TEXT,
    sheets_imported TEXT, rows_imported INTEGER
  );
  CREATE TABLE detail_perubahan (
    id INTEGER PRIMARY KEY AUTOINCREMENT, row_json TEXT, imported_at TEXT
  );
`);

const toStr = (v) => (v === null || v === undefined ? "" : String(v).trim());
const toInt = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};
const toFloat = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const toBool = (v) => {
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = toStr(v).toLowerCase();
  return s === "true" || s === "1" || s === "yes" ? 1 : 0;
};

console.log("Reading workbook:", EXCEL_PATH);
const wb = XLSX.readFile(EXCEL_PATH);
const importedSummary = [];
let totalRows = 0;

function runSheet(name, fn) {
  if (!wb.Sheets[name]) return;
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "" });
  db.exec("BEGIN TRANSACTION");
  const count = fn(rows);
  db.exec("COMMIT");
  importedSummary.push(`${name} (${count})`);
  totalRows += count;
  console.log(`  Imported ${name}: ${count} rows`);
}

runSheet("Data Response Mahasiswa", (rows) => {
  const stmt = db.prepare(`INSERT INTO responses (student_id, student_name, class, week, timestamp, activity_type, question, student_response, text_response, compiler_result, misconception_tested, mp_result, supervision) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.student_id)) continue;
    stmt.run(toStr(r.student_id), toStr(r.student_name), toStr(r.class), toInt(r.week), toStr(r.timestamp), toStr(r.activity_type), toStr(r.question), toStr(r.student_response), toStr(r.text_response), toStr(r.compiler_result), toStr(r.misconception_tested), toStr(r.mp_result), toStr(r.supervision));
    c++;
  }
  return c;
});

runSheet("Data Kelas", (rows) => {
  const stmt = db.prepare(`INSERT OR REPLACE INTO student_classes (student_id, class) VALUES (?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.student_id)) continue;
    stmt.run(toStr(r.student_id), toStr(r.class));
    c++;
  }
  return c;
});

runSheet("Misconception Hit", (rows) => {
  const stmt = db.prepare(`INSERT INTO misconception_hits (student_id, week, hw_misconception, lab_misconception, is_hwmp_exist, is_hwps_exist, is_labmp_exist) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.student_id)) continue;
    stmt.run(toStr(r.student_id), toInt(r.week), toStr(r.HW_misconception), toStr(r.LAB_misconception), toBool(r.is_HWMP_exist), toBool(r.is_HWPS_esxist ?? r.is_HWPS_exist), toBool(r.is_LABMP_exist));
    c++;
  }
  return c;
});

runSheet("Bank Soal", (rows) => {
  const stmt = db.prepare(`INSERT OR REPLACE INTO bank_soal_mp (question_id, question_type, question_text, correct_answer, general_feedback, option_a, option_a_feedback, option_b, option_b_feedback, option_c, option_c_feedback, option_d, option_d_feedback, list_misconception, question_tag, activity_week_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.question_id)) continue;
    stmt.run(toStr(r.question_id), toStr(r.question_type), toStr(r.question_text), toStr(r["Correct answer"] ?? r.correct_answer), toStr(r.general_feedback), toStr(r.option_a), toStr(r.option_a_feedback), toStr(r.option_b), toStr(r.option_b_feedback), toStr(r.option_c), toStr(r.option_c_feedback), toStr(r.option_d), toStr(r.option_d_feedback), toStr(r.list_misconception), toStr(r.question_tag), toStr(r.activity_week_key));
    c++;
  }
  return c;
});

runSheet("QuestionBankProblemSolve", (rows) => {
  const stmt = db.prepare(`INSERT OR REPLACE INTO bank_soal_ps (question_id, question_type, question_text, question_tag) VALUES (?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.question_id)) continue;
    stmt.run(toStr(r.question_id), toStr(r.question_type), toStr(r.question_text), toStr(r.question_tag));
    c++;
  }
  return c;
});

for (const cls of ["IF-50-02", "IF-50-03"]) {
  runSheet(`Ringkasan Cluster ${cls}`, (rows) => {
    const stmt = db.prepare(`INSERT INTO cluster_summary (source_class, student_id, student_name, week_2, week_3, week_4, suspicious, tidak_oke, ok, incomplete, tidak_mengerjakan, cluster_akhir, kasus_hw_ke_lab_bersih) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    let c = 0;
    for (const r of rows) {
      if (!toStr(r.student_id)) continue;
      stmt.run(cls, toStr(r.student_id), toStr(r.student_name), toStr(r["Week 2"]), toStr(r["Week 3"]), toStr(r["Week 4"]), toInt(r.suspicious) ?? 0, toInt(r["tidak oke"]) ?? 0, toInt(r.ok) ?? 0, toInt(r.incomplete) ?? 0, toInt(r["tidak mengerjakan"]) ?? 0, toStr(r.cluster_akhir), toInt(r.kasus_HW_ke_LAB_bersih) ?? 0);
      c++;
    }
    return c;
  });

  runSheet(`Detail Cluster ${cls}`, (rows) => {
    const stmt = db.prepare(`INSERT INTO cluster_detail (source_class, student_id, student_name, week, hw_misconception, lab_misconception, is_hwmp_exist, is_hwps_exist, is_labmp_exist, cluster, catatan_hw_ke_lab_bersih) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    let c = 0;
    for (const r of rows) {
      if (!toStr(r.student_id)) continue;
      stmt.run(cls, toStr(r.student_id), toStr(r.student_name), toInt(r.week), toStr(r.HW_misconception), toStr(r.LAB_misconception), toBool(r.is_HWMP_exist), toBool(r.is_HWPS_esxist ?? r.is_HWPS_exist), toBool(r.is_LABMP_exist), toStr(r.cluster), toStr(r.catatan_HW_ke_LAB_bersih));
      c++;
    }
    return c;
  });
}

runSheet("MP Tested per Week", (rows) => {
  const stmt = db.prepare(`INSERT OR REPLACE INTO mp_tested_per_week (key, activity_type, week, question_count, misconception_tested_list, misconception_count) VALUES (?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r.key)) continue;
    stmt.run(toStr(r.key), toStr(r.activity_type), toStr(r.week), toInt(r.question_count) ?? 0, toStr(r.misconception_tested_list), toInt(r.misconception_count) ?? 0);
    c++;
  }
  return c;
});

runSheet("Review", (rows) => {
  const stmt = db.prepare(`INSERT INTO reviews (bag_id, approach, week, class, codes_in_bag, codes_passing, detected_misconception, model_explanation, evidence_code_num, evidence_code, s_prediction_to_code, all_code_ref, reviewer, q1_shown, q2_real_misconception, q3_matching_id, notes, random_order, flags, judge_label, judge_id, judge_defined_misconception, judge_confidence, judge_reason, novelty_check_reason, judge_repeat, other_approach_found, other_approach_judge_id, lookup_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r["Bag ID"])) continue;
    stmt.run(toStr(r["Bag ID"]), toStr(r["Approach"]), toInt(r["Week"]), toStr(r["Class"]), toInt(r["Codes in bag"]) ?? 0, toInt(r["Codes passing"]) ?? 0, toStr(r["Detected misconception"]), toStr(r["Model's explanation"]), toStr(r["Evidence code #"]), toStr(r["Evidence code (up to 3)"]), toStr(r["S prediction to code #"]), toStr(r["All code for this bag"]), toStr(r["Reviewer"]), toStr(r["Q1 Shown in the code?"]), toStr(r["Q2 A real language misconception?"]), toStr(r["Q3 Matching defined ID"]), toStr(r["Notes"]), toFloat(r["Random order"]), toStr(r["Flags"]), toStr(r["Judge label"]), toStr(r["Judge ID"]), toStr(r["Judge's defined misconception"]), toStr(r["Judge confidence"]), toStr(r["Judge reason"]), toStr(r["Novelty check reason"]), toStr(r["Judge repeat"]), toStr(r["Other approach found"]), toStr(r["Other approach's judge ID"]), toStr(r["lookup_key"]));
    c++;
  }
  return c;
});

runSheet("No detection", (rows) => {
  const stmt = db.prepare(`INSERT INTO no_detections (bag_id, approach, week, class, codes_in_bag, codes_passing, why_no_result, other_approach_found, all_code_ref, reviewer, did_it_miss, notes, lookup_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let c = 0;
  for (const r of rows) {
    if (!toStr(r["Bag ID"])) continue;
    stmt.run(toStr(r["Bag ID"]), toStr(r["Approach"]), toInt(r["Week"]), toStr(r["Class"]), toInt(r["Codes in bag"]) ?? 0, toInt(r["Codes passing"]) ?? 0, toStr(r["Why no result"]), toStr(r["Other approach found"]), toStr(r["All code for this bag"]), toStr(r["Reviewer"]), toStr(r["Did it miss a misconception?"]), toStr(r["Notes"]), toStr(r["lookup_key"]));
    c++;
  }
  return c;
});

for (const approach of ["Single", "Multiple"]) {
  runSheet(approach, (rows) => {
    const stmt = db.prepare(`INSERT INTO llm_comparisons (approach, student_id, week, bag_id, is_hwmp_exist, is_hwps_exist, is_labmp_exist, ps_row_count, hw_misconception, lab_misconception, llm_status, judge_label, judge_id, detected_misconception, is_match_hw, is_match_lab, is_match_any, comparison_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    let c = 0;
    for (const r of rows) {
      if (!toStr(r.student_id)) continue;
      stmt.run(approach, toStr(r.student_id), toInt(r.week), toStr(r.bag_id), toBool(r.is_HWMP_exist), toBool(r.is_HWPS_esxist ?? r.is_HWPS_exist), toBool(r.is_LABMP_exist), toInt(r.ps_row_count) ?? 0, toStr(r.HW_misconception), toStr(r.LAB_misconception), toStr(r.llm_status), toStr(r.judge_label), toStr(r.judge_id), toStr(r.detected_misconception), toBool(r.is_match_HW), toBool(r.is_match_LAB), toBool(r.is_match_ANY), toStr(r.comparison_status));
      c++;
    }
    return c;
  });
}

runSheet("Detail Perubahan", (rows) => {
  const stmt = db.prepare(`INSERT INTO detail_perubahan (row_json, imported_at) VALUES (?, ?)`);
  const now = new Date().toISOString();
  let c = 0;
  for (const r of rows) {
    const hasVal = Object.values(r).some((v) => toStr(v) !== "");
    if (!hasVal) continue;
    stmt.run(JSON.stringify(r), now);
    c++;
  }
  return c;
});

db.exec(`
  CREATE INDEX idx_responses_student ON responses(student_id);
  CREATE INDEX idx_responses_class ON responses(class);
  CREATE INDEX idx_responses_week ON responses(week);
  CREATE INDEX idx_responses_activity ON responses(activity_type);
  CREATE INDEX idx_responses_question ON responses(question);
  CREATE INDEX idx_responses_mp_result ON responses(mp_result);
  CREATE INDEX idx_responses_mc ON responses(misconception_tested);
  CREATE INDEX idx_mc_hits_student ON misconception_hits(student_id);
  CREATE INDEX idx_mc_hits_week ON misconception_hits(week);
  CREATE INDEX idx_cluster_summary_class ON cluster_summary(source_class);
  CREATE INDEX idx_cluster_summary_student ON cluster_summary(student_id);
  CREATE INDEX idx_cluster_detail_class ON cluster_detail(source_class);
  CREATE INDEX idx_cluster_detail_student ON cluster_detail(student_id);
  CREATE INDEX idx_reviews_bag ON reviews(bag_id);
  CREATE INDEX idx_reviews_approach ON reviews(approach);
  CREATE INDEX idx_reviews_class ON reviews(class);
  CREATE INDEX idx_reviews_judge_label ON reviews(judge_label);
  CREATE INDEX idx_nodet_bag ON no_detections(bag_id);
  CREATE INDEX idx_llm_comp_approach ON llm_comparisons(approach);
  CREATE INDEX idx_llm_comp_status ON llm_comparisons(comparison_status);
  CREATE INDEX idx_llm_comp_student ON llm_comparisons(student_id);
`);

db.prepare(`INSERT INTO upload_history (filename, uploaded_at, mode, sheets_imported, rows_imported) VALUES (?, ?, ?, ?, ?)`).run(
  "Dataset_Real_Response_Mahasiswa.xlsx (Initial Seed)",
  new Date().toISOString(),
  "replace",
  importedSummary.join(", "),
  totalRows
);

console.log(`\nDone! Seeded ${totalRows} total rows into ${DB_PATH}`);
