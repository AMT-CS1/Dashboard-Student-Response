import type { DatabaseSync } from "node:sqlite";
import { getStudentAliasMaps, resolveStudentId } from "./anonymize";

export interface AnalyticsParams {
  weekMode: "all" | "single" | "range";
  weekStart: number;
  weekEnd: number;
  activity: "BOTH" | "HW_MP" | "LAB_MP";
  classFilter: string;
  level: "code" | "family";
  studentId: string;
  minIdentified: number;
  minTested: number;
  unit: "question" | "response";
  contradicted: "exclude" | "include";
  unknownMode: "separate" | "exclude";
  minEvaluated: number;
  lowNMode: "flag" | "hide";
}

export interface CodeMetricItem {
  code: string;
  family: string;
  evaluatedStudents: number;
  hasMisconceptionStudents: number;
  prevalenceRate: number;
  totalTested: number;
  totalIdentified: number;
  avgTested: number;
  unknownCount: number;
  isLowN: boolean;
}

export interface FamilyMetricItem extends CodeMetricItem {
  children: CodeMetricItem[];
}

export interface SingleStudentItem {
  code: string;
  family: string;
  tested: number;
  identified: number;
  unknown: number;
  status: "has_misconception" | "clean" | "not_evaluated";
  children?: SingleStudentItem[];
}

export interface HeatmapCell {
  class: string;
  code: string;
  evaluated: number;
  hasMisconception: number;
  rate: number;
  isLowN: boolean;
}

export interface DataQualitySummary {
  totalRawResponses: number;
  deduplicatedResponses: number;
  reattemptRowsCollapsed: number;
  contradictedCount: number;
  contradictedExcluded: boolean;
  unknownCount: number;
  unknownMode: "separate" | "exclude";
  lowNCount: number;
  lowNMode: "flag" | "hide";
  minEvaluated: number;
}

interface ParsedOptionFeedback {
  kind: "correct" | "non_diagnostic" | "misconception" | "unparseable";
  codes: string[];
}

interface ParsedBankQuestion {
  question_id: string;
  correct_answer: string;
  testedCodes: string[];
  options: Record<"A" | "B" | "C" | "D", ParsedOptionFeedback>;
}

const CODE_REGEX = /^[A-Z]{2,4}-\d{2}$/;

export function normalizeCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/_/g, "-")
    .replace(/^I0-/, "IO-")
    .replace(/\s+/g, "");
  return cleaned;
}

export function splitCodes(raw: string): string[] {
  if (!raw) return [];
  const parts = raw.split(/[,;]+/);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const c = normalizeCode(p);
    if (CODE_REGEX.test(c) && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

export function getFamily(code: string): string {
  const idx = code.indexOf("-");
  return idx > 0 ? code.slice(0, idx) : code;
}

function classifyOptionFeedback(
  feedback: string,
  optionLetter: string,
  correctAnswer: string
): ParsedOptionFeedback {
  const lower = (feedback || "").trim().toLowerCase();
  if (/\b(correct|orrect)\b/.test(lower)) {
    return { kind: "correct", codes: [] };
  }
  if (/non[\s-]*diagnostic/.test(lower)) {
    return { kind: "non_diagnostic", codes: [] };
  }
  const codes = splitCodes(feedback || "");
  if (codes.length > 0) {
    return { kind: "misconception", codes };
  }
  if (
    correctAnswer &&
    optionLetter.toUpperCase() === correctAnswer.trim().toUpperCase()
  ) {
    return { kind: "correct", codes: [] };
  }
  return { kind: "unparseable", codes: [] };
}

export function loadBankMap(db: DatabaseSync): Map<string, ParsedBankQuestion> {
  const rows = db
    .prepare(
      `SELECT question_id, correct_answer, list_misconception,
              option_a_feedback, option_b_feedback, option_c_feedback, option_d_feedback
       FROM bank_soal_mp`
    )
    .all() as Array<{
    question_id: string;
    correct_answer: string;
    list_misconception: string;
    option_a_feedback: string;
    option_b_feedback: string;
    option_c_feedback: string;
    option_d_feedback: string;
  }>;

  const map = new Map<string, ParsedBankQuestion>();
  for (const r of rows) {
    const correct = (r.correct_answer || "").trim().toUpperCase();
    const options: Record<"A" | "B" | "C" | "D", ParsedOptionFeedback> = {
      A: classifyOptionFeedback(r.option_a_feedback, "A", correct),
      B: classifyOptionFeedback(r.option_b_feedback, "B", correct),
      C: classifyOptionFeedback(r.option_c_feedback, "C", correct),
      D: classifyOptionFeedback(r.option_d_feedback, "D", correct),
    };
    const testedSet = new Set<string>(splitCodes(r.list_misconception));
    for (const opt of Object.values(options)) {
      for (const c of opt.codes) testedSet.add(c);
    }
    map.set(r.question_id, {
      question_id: r.question_id,
      correct_answer: correct,
      testedCodes: Array.from(testedSet),
      options,
    });
  }
  return map;
}

export function isRowContradicted(
  studentResponse: string,
  mpResult: string,
  bankRow: ParsedBankQuestion | undefined
): boolean {
  if (!bankRow) return false;
  const res = (mpResult || "").trim().toLowerCase();
  if (res !== "positive" && res !== "negative") return false;
  const opt = (studentResponse || "").trim().toUpperCase();
  if (opt !== "A" && opt !== "B" && opt !== "C" && opt !== "D") return false;

  const fb = bankRow.options[opt];
  if (fb.kind === "correct" || fb.kind === "non_diagnostic") {
    return res === "positive";
  }
  if (fb.kind === "misconception") {
    return res === "negative";
  }
  return false;
}

interface RawResponseRow {
  id: number;
  student_id: string;
  class: string;
  week: number;
  timestamp: string;
  activity_type: string;
  question: string;
  student_response: string;
  misconception_tested: string;
  mp_result: string;
}

export function parseAnalyticsParams(searchParams: URLSearchParams): AnalyticsParams {
  const weekModeRaw = searchParams.get("weekMode") || "all";
  const weekMode: "all" | "single" | "range" =
    weekModeRaw === "single" || weekModeRaw === "range" ? weekModeRaw : "all";

  // Backward compatibility with legacy ?week=2
  const legacyWeek = searchParams.get("week");
  let weekStart = Number(searchParams.get("weekStart") || legacyWeek || 2);
  let weekEnd = Number(searchParams.get("weekEnd") || legacyWeek || 6);
  if (!Number.isFinite(weekStart)) weekStart = 2;
  if (!Number.isFinite(weekEnd)) weekEnd = 6;
  const effectiveWeekMode =
    legacyWeek && !searchParams.get("weekMode") ? "single" : weekMode;

  const actRaw = (searchParams.get("activity") || "BOTH").toUpperCase();
  const activity: "BOTH" | "HW_MP" | "LAB_MP" =
    actRaw === "HW_MP" || actRaw === "LAB_MP" ? actRaw : "BOTH";

  const levelRaw = searchParams.get("level") || "code";
  const level: "code" | "family" = levelRaw === "family" ? "family" : "code";

  const unitRaw = searchParams.get("unit") || "question";
  const unit: "question" | "response" = unitRaw === "response" ? "response" : "question";

  const contradictedRaw = searchParams.get("contradicted") || "exclude";
  const contradicted: "exclude" | "include" =
    contradictedRaw === "include" ? "include" : "exclude";

  const unknownRaw = searchParams.get("unknownMode") || "separate";
  const unknownMode: "separate" | "exclude" =
    unknownRaw === "exclude" ? "exclude" : "separate";

  const lowNModeRaw = searchParams.get("lowNMode") || "flag";
  const lowNMode: "flag" | "hide" = lowNModeRaw === "hide" ? "hide" : "flag";

  const minIdentified = Math.max(1, Math.min(10, Number(searchParams.get("minIdentified") || 1) || 1));
  const minTested = Math.max(1, Math.min(20, Number(searchParams.get("minTested") || 1) || 1));
  const minEvaluated = Math.max(1, Math.min(500, Number(searchParams.get("minEvaluated") || 10) || 10));

  return {
    weekMode: effectiveWeekMode,
    weekStart: Math.min(weekStart, weekEnd),
    weekEnd: Math.max(weekStart, weekEnd),
    activity,
    classFilter: (searchParams.get("class") || "").trim(),
    level,
    studentId: (searchParams.get("studentId") || "").trim(),
    minIdentified,
    minTested,
    unit,
    contradicted,
    unknownMode,
    minEvaluated,
    lowNMode,
  };
}

export function computeMisconceptionAnalytics(
  db: DatabaseSync,
  params: AnalyticsParams
) {
  const bankMap = loadBankMap(db);
  const aliasMaps = getStudentAliasMaps(db);
  const resolvedStudentId = params.studentId
    ? resolveStudentId(db, params.studentId)
    : "";

  const where: string[] = [];
  const sqlParams: (string | number)[] = [];

  if (params.activity === "HW_MP") {
    where.push("activity_type = 'HW_MP'");
  } else if (params.activity === "LAB_MP") {
    where.push("activity_type = 'LAB_MP'");
  } else {
    where.push("activity_type IN ('HW_MP', 'LAB_MP')");
  }

  if (params.weekMode === "single") {
    where.push("week = ?");
    sqlParams.push(params.weekStart);
  } else if (params.weekMode === "range") {
    where.push("week BETWEEN ? AND ?");
    sqlParams.push(params.weekStart, params.weekEnd);
  }

  if (params.classFilter) {
    where.push("class = ?");
    sqlParams.push(params.classFilter);
  }

  if (resolvedStudentId) {
    where.push("student_id = ?");
    sqlParams.push(resolvedStudentId);
  }

  const rawRows = db
    .prepare(
      `SELECT id, student_id, class, week, timestamp, activity_type, question,
              student_response, misconception_tested, mp_result
       FROM responses
       WHERE ${where.join(" AND ")}`
    )
    .all(...sqlParams) as unknown as RawResponseRow[];

  // Deduplicate if unit === "question": per (student_id, activity_type, question),
  // keep latest non-unknown attempt by timestamp (fallback to latest unknown).
  let workingRows: RawResponseRow[];
  if (params.unit === "question") {
    const grouped = new Map<string, RawResponseRow>();
    for (const r of rawRows) {
      const key = `${r.student_id}|${r.activity_type}|${r.question}`;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, r);
        continue;
      }
      const existingUnknown =
        existing.mp_result === "unknown" ||
        existing.student_response === "-" ||
        existing.student_response === "";
      const currUnknown =
        r.mp_result === "unknown" ||
        r.student_response === "-" ||
        r.student_response === "";

      if (existingUnknown && !currUnknown) {
        grouped.set(key, r);
      } else if (existingUnknown === currUnknown) {
        if ((r.timestamp || "") >= (existing.timestamp || "")) {
          grouped.set(key, r);
        }
      }
    }
    workingRows = Array.from(grouped.values());
  } else {
    workingRows = rawRows;
  }

  const reattemptRowsCollapsed = rawRows.length - workingRows.length;

  let contradictedCount = 0;
  let unknownCount = 0;

  // Per-student -> code/family counters
  // Map<studentId, { class: string, codes: Map<code, {tested, identified, unknown}>, families: Map<fam, {tested, identified, unknown}> }>
  const studentData = new Map<
    string,
    {
      cls: string;
      codes: Map<string, { tested: number; identified: number; unknown: number }>;
      families: Map<string, { tested: number; identified: number; unknown: number }>;
    }
  >();

  const allCodesSet = new Set<string>();
  const allFamiliesSet = new Set<string>();

  for (const r of workingRows) {
    const bankRow = bankMap.get(r.question);
    const contradicted = isRowContradicted(r.student_response, r.mp_result, bankRow);
    if (contradicted) {
      contradictedCount++;
      if (params.contradicted === "exclude") continue;
    }

    const resLower = (r.mp_result || "").trim().toLowerCase();
    const isUnknown =
      resLower === "unknown" ||
      r.student_response === "-" ||
      r.student_response === "";

    if (isUnknown) {
      unknownCount++;
    }

    // Tested codes: bank_soal_mp.list_misconception union responses.misconception_tested
    const respCodes = splitCodes(r.misconception_tested);
    const testedCodesSet = new Set<string>(
      bankRow && bankRow.testedCodes.length > 0 ? bankRow.testedCodes : respCodes
    );

    // Identified codes: when mp_result === 'positive'
    let identifiedCodes: string[] = [];
    if (!isUnknown && resLower === "positive") {
      identifiedCodes = respCodes;
      if (identifiedCodes.length === 0 && bankRow) {
        const opt = (r.student_response || "").trim().toUpperCase();
        if (opt === "A" || opt === "B" || opt === "C" || opt === "D") {
          identifiedCodes = bankRow.options[opt].codes;
        }
      }
      for (const ic of identifiedCodes) testedCodesSet.add(ic);
    }

    if (testedCodesSet.size === 0) continue;

    let sRec = studentData.get(r.student_id);
    if (!sRec) {
      sRec = { cls: r.class || "", codes: new Map(), families: new Map() };
      studentData.set(r.student_id, sRec);
    }

    const testedFamilies = new Set<string>();
    for (const c of testedCodesSet) {
      allCodesSet.add(c);
      const fam = getFamily(c);
      allFamiliesSet.add(fam);
      testedFamilies.add(fam);

      let cStat = sRec.codes.get(c);
      if (!cStat) {
        cStat = { tested: 0, identified: 0, unknown: 0 };
        sRec.codes.set(c, cStat);
      }
      if (isUnknown) {
        cStat.unknown += 1;
      } else {
        cStat.tested += 1;
      }
    }

    const identifiedFamilies = new Set<string>();
    for (const ic of identifiedCodes) {
      const cStat = sRec.codes.get(ic);
      if (cStat) cStat.identified += 1;
      identifiedFamilies.add(getFamily(ic));
    }

    for (const fam of testedFamilies) {
      let fStat = sRec.families.get(fam);
      if (!fStat) {
        fStat = { tested: 0, identified: 0, unknown: 0 };
        sRec.families.set(fam, fStat);
      }
      if (isUnknown) {
        fStat.unknown += 1;
      } else {
        fStat.tested += 1;
      }
    }

    for (const fam of identifiedFamilies) {
      const fStat = sRec.families.get(fam);
      if (fStat) fStat.identified += 1;
    }
  }

  // Aggregate code-level metrics
  const codeMetricsMap = new Map<string, CodeMetricItem>();
  for (const code of Array.from(allCodesSet).sort()) {
    let evaluated = 0;
    let hasMc = 0;
    let totalTested = 0;
    let totalIdentified = 0;
    let totalUnknown = 0;

    for (const sRec of studentData.values()) {
      const st = sRec.codes.get(code);
      if (!st) continue;
      totalUnknown += st.unknown;
      if (st.tested >= params.minTested) {
        evaluated++;
        totalTested += st.tested;
        totalIdentified += st.identified;
        if (st.identified >= params.minIdentified) {
          hasMc++;
        }
      }
    }

    codeMetricsMap.set(code, {
      code,
      family: getFamily(code),
      evaluatedStudents: evaluated,
      hasMisconceptionStudents: hasMc,
      prevalenceRate: evaluated > 0 ? Math.round((1000 * hasMc) / evaluated) / 10 : 0,
      totalTested,
      totalIdentified,
      avgTested: evaluated > 0 ? Math.round((10 * totalTested) / evaluated) / 10 : 0,
      unknownCount: params.unknownMode === "separate" ? totalUnknown : 0,
      isLowN: evaluated < params.minEvaluated,
    });
  }

  // Aggregate family-level metrics with nested children
  const familyMetricsList: FamilyMetricItem[] = [];
  for (const fam of Array.from(allFamiliesSet).sort()) {
    let evaluated = 0;
    let hasMc = 0;
    let totalTested = 0;
    let totalIdentified = 0;
    let totalUnknown = 0;

    for (const sRec of studentData.values()) {
      const st = sRec.families.get(fam);
      if (!st) continue;
      totalUnknown += st.unknown;
      if (st.tested >= params.minTested) {
        evaluated++;
        totalTested += st.tested;
        totalIdentified += st.identified;
        if (st.identified >= params.minIdentified) {
          hasMc++;
        }
      }
    }

    const children = Array.from(codeMetricsMap.values())
      .filter((c) => c.family === fam)
      .filter((c) => params.lowNMode !== "hide" || !c.isLowN)
      .sort((a, b) => b.prevalenceRate - a.prevalenceRate || b.evaluatedStudents - a.evaluatedStudents);

    familyMetricsList.push({
      code: fam,
      family: fam,
      evaluatedStudents: evaluated,
      hasMisconceptionStudents: hasMc,
      prevalenceRate: evaluated > 0 ? Math.round((1000 * hasMc) / evaluated) / 10 : 0,
      totalTested,
      totalIdentified,
      avgTested: evaluated > 0 ? Math.round((10 * totalTested) / evaluated) / 10 : 0,
      unknownCount: params.unknownMode === "separate" ? totalUnknown : 0,
      isLowN: evaluated < params.minEvaluated,
      children,
    });
  }

  const allCodeList = Array.from(codeMetricsMap.values());
  const lowNCount =
    params.level === "family"
      ? familyMetricsList.filter((f) => f.isLowN).length
      : allCodeList.filter((c) => c.isLowN).length;

  const visibleCodes = allCodeList
    .filter((c) => params.lowNMode !== "hide" || !c.isLowN)
    .sort((a, b) => b.prevalenceRate - a.prevalenceRate || b.evaluatedStudents - a.evaluatedStudents);

  const visibleFamilies = familyMetricsList
    .filter((f) => params.lowNMode !== "hide" || !f.isLowN)
    .sort((a, b) => b.prevalenceRate - a.prevalenceRate || b.evaluatedStudents - a.evaluatedStudents);

  // Build Class x Code/Family heatmap
  const visibleKeys = new Set(
    (params.level === "family" ? visibleFamilies : visibleCodes).map((x) => x.code)
  );
  const classBucket = new Map<string, { evaluated: number; hasMc: number }>();
  for (const sRec of studentData.values()) {
    if (!sRec.cls) continue;
    const map = params.level === "family" ? sRec.families : sRec.codes;
    for (const [k, st] of map.entries()) {
      if (!visibleKeys.has(k)) continue;
      if (st.tested < params.minTested) continue;
      const bk = `${sRec.cls}|${k}`;
      let cur = classBucket.get(bk);
      if (!cur) {
        cur = { evaluated: 0, hasMc: 0 };
        classBucket.set(bk, cur);
      }
      cur.evaluated++;
      if (st.identified >= params.minIdentified) cur.hasMc++;
    }
  }

  const heatmapRows: HeatmapCell[] = [];
  for (const [bk, val] of classBucket.entries()) {
    const [cls, code] = bk.split("|");
    heatmapRows.push({
      class: cls,
      code,
      evaluated: val.evaluated,
      hasMisconception: val.hasMc,
      rate: val.evaluated > 0 ? Math.round((1000 * val.hasMc) / val.evaluated) / 10 : 0,
      isLowN: val.evaluated < params.minEvaluated,
    });
  }

  // Single student profile if requested
  let singleStudent: {
    student_id: string;
    alias: string;
    class: string;
    items: SingleStudentItem[];
  } | null = null;

  if (resolvedStudentId) {
    const sRec = studentData.get(resolvedStudentId);
    const alias = aliasMaps.idToAlias.get(resolvedStudentId) || "MHS-???";
    const classifyStatus = (tested: number, identified: number) => {
      if (tested < params.minTested) return "not_evaluated" as const;
      return identified >= params.minIdentified ? ("has_misconception" as const) : ("clean" as const);
    };

    const codeItems: SingleStudentItem[] = [];
    if (sRec) {
      for (const [code, st] of sRec.codes.entries()) {
        codeItems.push({
          code,
          family: getFamily(code),
          tested: st.tested,
          identified: st.identified,
          unknown: params.unknownMode === "separate" ? st.unknown : 0,
          status: classifyStatus(st.tested, st.identified),
        });
      }
    }
    codeItems.sort((a, b) => b.identified - a.identified || b.tested - a.tested || a.code.localeCompare(b.code));

    if (params.level === "family" && sRec) {
      const famItems: SingleStudentItem[] = [];
      for (const [fam, st] of sRec.families.entries()) {
        famItems.push({
          code: fam,
          family: fam,
          tested: st.tested,
          identified: st.identified,
          unknown: params.unknownMode === "separate" ? st.unknown : 0,
          status: classifyStatus(st.tested, st.identified),
          children: codeItems.filter((c) => c.family === fam),
        });
      }
      famItems.sort((a, b) => b.identified - a.identified || b.tested - a.tested || a.code.localeCompare(b.code));
      singleStudent = {
        student_id: resolvedStudentId,
        alias,
        class: sRec.cls,
        items: famItems,
      };
    } else {
      singleStudent = {
        student_id: resolvedStudentId,
        alias,
        class: sRec?.cls || "",
        items: codeItems,
      };
    }
  }

  const quality: DataQualitySummary = {
    totalRawResponses: rawRows.length,
    deduplicatedResponses: workingRows.length,
    reattemptRowsCollapsed,
    contradictedCount,
    contradictedExcluded: params.contradicted === "exclude",
    unknownCount,
    unknownMode: params.unknownMode,
    lowNCount,
    lowNMode: params.lowNMode,
    minEvaluated: params.minEvaluated,
  };

  return {
    items: params.level === "family" ? visibleFamilies : visibleCodes,
    codeItems: visibleCodes,
    familyItems: visibleFamilies,
    heatmapRows,
    singleStudent,
    quality,
    totalActiveStudents: studentData.size,
  };
}
