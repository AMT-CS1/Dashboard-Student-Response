import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "dashboard.db");

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA temp_store = MEMORY;");
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS responses (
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
    CREATE INDEX IF NOT EXISTS idx_responses_student ON responses(student_id);
    CREATE INDEX IF NOT EXISTS idx_responses_class ON responses(class);
    CREATE INDEX IF NOT EXISTS idx_responses_week ON responses(week);
    CREATE INDEX IF NOT EXISTS idx_responses_activity ON responses(activity_type);
    CREATE INDEX IF NOT EXISTS idx_responses_question ON responses(question);
    CREATE INDEX IF NOT EXISTS idx_responses_mp_result ON responses(mp_result);
    CREATE INDEX IF NOT EXISTS idx_responses_mc ON responses(misconception_tested);

    CREATE TABLE IF NOT EXISTS student_classes (
      student_id TEXT PRIMARY KEY,
      class TEXT
    );

    CREATE TABLE IF NOT EXISTS misconception_hits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT,
      week INTEGER,
      hw_misconception TEXT,
      lab_misconception TEXT,
      is_hwmp_exist INTEGER,
      is_hwps_exist INTEGER,
      is_labmp_exist INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_mc_hits_student ON misconception_hits(student_id);
    CREATE INDEX IF NOT EXISTS idx_mc_hits_week ON misconception_hits(week);

    CREATE TABLE IF NOT EXISTS bank_soal_mp (
      question_id TEXT PRIMARY KEY,
      question_type TEXT,
      question_text TEXT,
      correct_answer TEXT,
      general_feedback TEXT,
      option_a TEXT,
      option_a_feedback TEXT,
      option_b TEXT,
      option_b_feedback TEXT,
      option_c TEXT,
      option_c_feedback TEXT,
      option_d TEXT,
      option_d_feedback TEXT,
      list_misconception TEXT,
      question_tag TEXT,
      activity_week_key TEXT
    );

    CREATE TABLE IF NOT EXISTS bank_soal_ps (
      question_id TEXT PRIMARY KEY,
      question_type TEXT,
      question_text TEXT,
      question_tag TEXT
    );

    CREATE TABLE IF NOT EXISTS cluster_summary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_class TEXT,
      student_id TEXT,
      student_name TEXT,
      week_2 TEXT,
      week_3 TEXT,
      week_4 TEXT,
      suspicious INTEGER,
      tidak_oke INTEGER,
      ok INTEGER,
      incomplete INTEGER,
      tidak_mengerjakan INTEGER,
      cluster_akhir TEXT,
      kasus_hw_ke_lab_bersih INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_cluster_summary_class ON cluster_summary(source_class);
    CREATE INDEX IF NOT EXISTS idx_cluster_summary_student ON cluster_summary(student_id);

    CREATE TABLE IF NOT EXISTS cluster_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_class TEXT,
      student_id TEXT,
      student_name TEXT,
      week INTEGER,
      hw_misconception TEXT,
      lab_misconception TEXT,
      is_hwmp_exist INTEGER,
      is_hwps_exist INTEGER,
      is_labmp_exist INTEGER,
      cluster TEXT,
      catatan_hw_ke_lab_bersih TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_cluster_detail_class ON cluster_detail(source_class);
    CREATE INDEX IF NOT EXISTS idx_cluster_detail_student ON cluster_detail(student_id);

    CREATE TABLE IF NOT EXISTS mp_tested_per_week (
      key TEXT PRIMARY KEY,
      activity_type TEXT,
      week TEXT,
      question_count INTEGER,
      misconception_tested_list TEXT,
      misconception_count INTEGER
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bag_id TEXT,
      approach TEXT,
      week INTEGER,
      class TEXT,
      codes_in_bag INTEGER,
      codes_passing INTEGER,
      detected_misconception TEXT,
      model_explanation TEXT,
      evidence_code_num TEXT,
      evidence_code TEXT,
      s_prediction_to_code TEXT,
      all_code_ref TEXT,
      reviewer TEXT,
      q1_shown TEXT,
      q2_real_misconception TEXT,
      q3_matching_id TEXT,
      notes TEXT,
      random_order REAL,
      flags TEXT,
      judge_label TEXT,
      judge_id TEXT,
      judge_defined_misconception TEXT,
      judge_confidence TEXT,
      judge_reason TEXT,
      novelty_check_reason TEXT,
      judge_repeat TEXT,
      other_approach_found TEXT,
      other_approach_judge_id TEXT,
      lookup_key TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_reviews_bag ON reviews(bag_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_approach ON reviews(approach);
    CREATE INDEX IF NOT EXISTS idx_reviews_class ON reviews(class);
    CREATE INDEX IF NOT EXISTS idx_reviews_judge_label ON reviews(judge_label);

    CREATE TABLE IF NOT EXISTS no_detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bag_id TEXT,
      approach TEXT,
      week INTEGER,
      class TEXT,
      codes_in_bag INTEGER,
      codes_passing INTEGER,
      why_no_result TEXT,
      other_approach_found TEXT,
      all_code_ref TEXT,
      reviewer TEXT,
      did_it_miss TEXT,
      notes TEXT,
      lookup_key TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_nodet_bag ON no_detections(bag_id);

    CREATE TABLE IF NOT EXISTS llm_comparisons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approach TEXT,
      student_id TEXT,
      week INTEGER,
      bag_id TEXT,
      is_hwmp_exist INTEGER,
      is_hwps_exist INTEGER,
      is_labmp_exist INTEGER,
      ps_row_count INTEGER,
      hw_misconception TEXT,
      lab_misconception TEXT,
      llm_status TEXT,
      judge_label TEXT,
      judge_id TEXT,
      detected_misconception TEXT,
      is_match_hw INTEGER,
      is_match_lab INTEGER,
      is_match_any INTEGER,
      comparison_status TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_llm_comp_approach ON llm_comparisons(approach);
    CREATE INDEX IF NOT EXISTS idx_llm_comp_status ON llm_comparisons(comparison_status);
    CREATE INDEX IF NOT EXISTS idx_llm_comp_student ON llm_comparisons(student_id);

    CREATE TABLE IF NOT EXISTS upload_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT,
      uploaded_at TEXT,
      mode TEXT,
      sheets_imported TEXT,
      rows_imported INTEGER
    );

    CREATE TABLE IF NOT EXISTS detail_perubahan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      row_json TEXT,
      imported_at TEXT
    );
  `);
}
