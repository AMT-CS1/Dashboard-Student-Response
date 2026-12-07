import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getStudentAliasMaps } from "@/lib/anonymize";
import {
  getFamily,
  isRowContradicted,
  loadBankMap,
  splitCodes,
} from "@/lib/misconception-engine";

const MERGED_WEEK_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [5, 6],
  [11, 12],
  [13, 14],
];

const FAMILY_LABELS: Record<string, string> = {
  VA: "Variables (VA)",
  OP: "Operators (OP)",
  SQ: "Sequential (SQ)",
  EX: "Expressions (EX)",
  IO: "Input/Output (IO)",
  CO: "Conditionals (CO)",
  LO: "Loops (LO)",
};

interface RawRow {
  student_id: string;
  student_name: string;
  class: string;
  week: number;
  timestamp: string;
  activity_type: string;
  question: string;
  student_response: string;
  compiler_result: string;
  misconception_tested: string;
  mp_result: string;
}

type QuadrantKey = "mastery" | "surface" | "conceptual" | "at_risk";

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function classifyQuadrant(
  mcRate: number,
  psPassRate: number,
  mcThreshold: number,
  psThreshold: number
): QuadrantKey {
  if (mcRate <= mcThreshold && psPassRate >= psThreshold) return "mastery";
  if (mcRate > mcThreshold && psPassRate >= psThreshold) return "surface";
  if (mcRate <= mcThreshold && psPassRate < psThreshold) return "conceptual";
  return "at_risk";
}

function isPsPassed(compilerResult: string): boolean {
  return (compilerResult || "").includes("Passed all tests!");
}

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);

    const classFilter = (searchParams.get("class") || "").trim();
    const weekModeRaw = searchParams.get("weekMode") || "all";
    const weekMode: "all" | "single" | "range" =
      weekModeRaw === "single" || weekModeRaw === "range" ? weekModeRaw : "all";
    let weekStart = Number(searchParams.get("weekStart") || 2);
    let weekEnd = Number(searchParams.get("weekEnd") || 6);
    if (!Number.isFinite(weekStart)) weekStart = 2;
    if (!Number.isFinite(weekEnd)) weekEnd = 6;
    if (weekStart > weekEnd) [weekStart, weekEnd] = [weekEnd, weekStart];

    const contradictedMode: "exclude" | "include" =
      searchParams.get("contradicted") === "include" ? "include" : "exclude";

    const rawWeeks = (
      db
        .prepare(
          "SELECT DISTINCT week FROM responses WHERE week IS NOT NULL ORDER BY week ASC"
        )
        .all() as { week: number }[]
    ).map((r) => r.week);

    const activeMergedPairs = MERGED_WEEK_PAIRS.filter(
      ([a, b]) => rawWeeks.includes(a) && rawWeeks.includes(b)
    );
    const mergedEndByStart = new Map<number, number>(
      activeMergedPairs.map(([a, b]) => [a, b])
    );
    const mergedStartByEnd = new Map<number, number>(
      activeMergedPairs.map(([a, b]) => [b, a])
    );

    const toPeriod = (w: number): number => mergedStartByEnd.get(w) ?? w;
    const periodLabel = (p: number): string => {
      const end = mergedEndByStart.get(p);
      return end !== undefined ? `W${p}–${end}` : `W${p}`;
    };

    // Expand week filter for merged pairs
    let effStart = weekStart;
    let effEnd = weekEnd;
    let effMode = weekMode;
    if (activeMergedPairs.length > 0) {
      if (weekMode === "single") {
        const pairEnd = mergedEndByStart.get(weekStart);
        const pairStart = mergedStartByEnd.get(weekStart);
        if (pairEnd !== undefined) {
          effMode = "range";
          effStart = weekStart;
          effEnd = pairEnd;
        } else if (pairStart !== undefined) {
          effMode = "range";
          effStart = pairStart;
          effEnd = weekStart;
        }
      } else if (weekMode === "range") {
        const expStart = mergedStartByEnd.get(effStart);
        if (expStart !== undefined) effStart = expStart;
        const expEnd = mergedEndByStart.get(effEnd);
        if (expEnd !== undefined) effEnd = expEnd;
      }
    }

    const where: string[] = ["week IS NOT NULL"];
    const sqlParams: (string | number)[] = [];
    if (effMode === "single") {
      where.push("week = ?");
      sqlParams.push(effStart);
    } else if (effMode === "range") {
      where.push("week BETWEEN ? AND ?");
      sqlParams.push(effStart, effEnd);
    }

    const rawRows = db
      .prepare(
        `SELECT student_id, student_name, class, week, timestamp, activity_type,
                question, student_response, compiler_result, misconception_tested, mp_result
         FROM responses
         WHERE ${where.join(" AND ")}`
      )
      .all(...sqlParams) as unknown as RawRow[];

    const bankMap = loadBankMap(db);
    const aliasMaps = getStudentAliasMaps(db);

    // Deduplicate MP rows per (student_id, activity_type, question)
    // Deduplicate PS rows per (student_id, question) keeping latest attempt (or passed if any)
    const mpGrouped = new Map<string, RawRow>();
    const psGrouped = new Map<string, RawRow>();
    let rawMpCount = 0;

    for (const r of rawRows) {
      if (r.activity_type === "HW_MP" || r.activity_type === "LAB_MP") {
        rawMpCount++;
        const key = `${r.student_id}|${r.activity_type}|${r.question}`;
        const existing = mpGrouped.get(key);
        if (!existing) {
          mpGrouped.set(key, r);
          continue;
        }
        const exUnk =
          existing.mp_result === "unknown" ||
          existing.student_response === "-" ||
          existing.student_response === "";
        const curUnk =
          r.mp_result === "unknown" ||
          r.student_response === "-" ||
          r.student_response === "";
        if (exUnk && !curUnk) {
          mpGrouped.set(key, r);
        } else if (exUnk === curUnk && (r.timestamp || "") >= (existing.timestamp || "")) {
          mpGrouped.set(key, r);
        }
      } else if (r.activity_type === "HW_PS") {
        const key = `${r.student_id}|${r.question}`;
        const existing = psGrouped.get(key);
        if (!existing) {
          psGrouped.set(key, r);
          continue;
        }
        const exPass = isPsPassed(existing.compiler_result);
        const curPass = isPsPassed(r.compiler_result);
        if (!exPass && curPass) {
          psGrouped.set(key, r);
        } else if (exPass === curPass && (r.timestamp || "") >= (existing.timestamp || "")) {
          psGrouped.set(key, r);
        }
      }
    }

    const dedupMpAll = Array.from(mpGrouped.values());
    const dedupPsAll = Array.from(psGrouped.values());
    const reattemptRowsCollapsed = rawMpCount - dedupMpAll.length;

    // Filter contradicted rows
    let contradictedCount = 0;
    const validMpAll: RawRow[] = [];
    for (const r of dedupMpAll) {
      const bankRow = bankMap.get(r.question);
      const isContra = isRowContradicted(r.student_response, r.mp_result, bankRow);
      if (isContra) contradictedCount++;
      if (contradictedMode === "exclude" && isContra) continue;
      if (r.mp_result !== "positive" && r.mp_result !== "negative") continue;
      validMpAll.push(r);
    }

    // Scoped arrays for class-filtered views (trends, family/code dumbbell, student scatter)
    const scopedMp = classFilter
      ? validMpAll.filter((r) => r.class === classFilter)
      : validMpAll;
    const scopedPs = classFilter
      ? dedupPsAll.filter((r) => r.class === classFilter)
      : dedupPsAll;

    // All periods present
    const periodSet = new Set<number>();
    for (const w of rawWeeks) {
      if (effMode === "single" && w !== effStart) continue;
      if (effMode === "range" && (w < effStart || w > effEnd)) continue;
      periodSet.add(toPeriod(w));
    }
    const periods = Array.from(periodSet).sort((a, b) => a - b);

    // 1. Summary KPIs (scoped)
    let hwPos = 0;
    let hwTot = 0;
    let labPos = 0;
    let labTot = 0;
    const scopedStudents = new Set<string>();

    for (const r of scopedMp) {
      scopedStudents.add(r.student_id);
      const isPos = r.mp_result === "positive";
      if (r.activity_type === "HW_MP") {
        hwTot++;
        if (isPos) hwPos++;
      } else {
        labTot++;
        if (isPos) labPos++;
      }
    }
    let psPass = 0;
    for (const r of scopedPs) {
      scopedStudents.add(r.student_id);
      if (isPsPassed(r.compiler_result)) psPass++;
    }

    const hwMcRate = hwTot > 0 ? round1((100 * hwPos) / hwTot) : null;
    const labMcRate = labTot > 0 ? round1((100 * labPos) / labTot) : null;
    const supervisionGap =
      hwMcRate !== null && labMcRate !== null ? round1(labMcRate - hwMcRate) : null;
    const psPassRate =
      scopedPs.length > 0 ? round1((100 * psPass) / scopedPs.length) : null;

    // 2. Weekly Trajectory Trends + Family Trends (scoped)
    const periodStats = new Map<
      number,
      {
        hwPos: number;
        hwTot: number;
        labPos: number;
        labTot: number;
        psPass: number;
        psTot: number;
        students: Set<string>;
        families: Map<string, { pos: number; tot: number }>;
      }
    >();
    for (const p of periods) {
      periodStats.set(p, {
        hwPos: 0,
        hwTot: 0,
        labPos: 0,
        labTot: 0,
        psPass: 0,
        psTot: 0,
        students: new Set(),
        families: new Map(),
      });
    }

    const familyVolume = new Map<string, number>();

    for (const r of scopedMp) {
      const p = toPeriod(r.week);
      const bucket = periodStats.get(p);
      if (!bucket) continue;
      bucket.students.add(r.student_id);
      const isPos = r.mp_result === "positive";
      if (r.activity_type === "HW_MP") {
        bucket.hwTot++;
        if (isPos) bucket.hwPos++;
      } else {
        bucket.labTot++;
        if (isPos) bucket.labPos++;
      }

      const codes = splitCodes(r.misconception_tested);
      const fams = new Set(codes.map(getFamily));
      for (const fam of fams) {
        familyVolume.set(fam, (familyVolume.get(fam) || 0) + 1);
        const fb = bucket.families.get(fam) || { pos: 0, tot: 0 };
        fb.tot++;
        if (isPos) fb.pos++;
        bucket.families.set(fam, fb);
      }
    }

    for (const r of scopedPs) {
      const p = toPeriod(r.week);
      const bucket = periodStats.get(p);
      if (!bucket) continue;
      bucket.students.add(r.student_id);
      bucket.psTot++;
      if (isPsPassed(r.compiler_result)) bucket.psPass++;
    }

    const families = Array.from(familyVolume.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([f]) => f);

    const weeklyTrends = periods.map((p) => {
      const b = periodStats.get(p)!;
      const totMp = b.hwTot + b.labTot;
      return {
        period: p,
        label: periodLabel(p),
        hwMcRate: b.hwTot > 0 ? round1((100 * b.hwPos) / b.hwTot) : null,
        labMcRate: b.labTot > 0 ? round1((100 * b.labPos) / b.labTot) : null,
        overallMcRate: totMp > 0 ? round1((100 * (b.hwPos + b.labPos)) / totMp) : null,
        psPassRate: b.psTot > 0 ? round1((100 * b.psPass) / b.psTot) : null,
        hwCount: b.hwTot,
        labCount: b.labTot,
        psCount: b.psTot,
        activeStudents: b.students.size,
      };
    });

    const familyTrends = periods.map((p) => {
      const b = periodStats.get(p)!;
      const row: Record<string, string | number | null> = {
        period: p,
        label: periodLabel(p),
      };
      for (const fam of families) {
        const fb = b.families.get(fam);
        row[fam] = fb && fb.tot >= 5 ? round1((100 * fb.pos) / fb.tot) : null;
      }
      return row;
    });

    // 3. Dumbbell Dot Plots: By Class (all classes), By Family (scoped), By Code (scoped)
    const classAgg = new Map<
      string,
      {
        hwPos: number;
        hwTot: number;
        labPos: number;
        labTot: number;
        psPass: number;
        psTot: number;
        students: Set<string>;
        families: Map<string, { pos: number; tot: number }>;
        periods: Map<number, { mpPos: number; mpTot: number; psPass: number; psTot: number }>;
      }
    >();

    const ensureClass = (cls: string) => {
      let c = classAgg.get(cls);
      if (!c) {
        c = {
          hwPos: 0,
          hwTot: 0,
          labPos: 0,
          labTot: 0,
          psPass: 0,
          psTot: 0,
          students: new Set(),
          families: new Map(),
          periods: new Map(),
        };
        classAgg.set(cls, c);
      }
      return c;
    };

    const cohortFamilies = new Map<string, { pos: number; tot: number }>();
    const cohortPeriods = new Map<
      number,
      { mpPos: number; mpTot: number; psPass: number; psTot: number }
    >();
    const cohortStudents = new Set<string>();
    let cohortHwPos = 0;
    let cohortHwTot = 0;
    let cohortLabPos = 0;
    let cohortLabTot = 0;
    let cohortPsPass = 0;
    let cohortPsTot = 0;

    for (const r of validMpAll) {
      if (!r.class) continue;
      const c = ensureClass(r.class);
      c.students.add(r.student_id);
      cohortStudents.add(r.student_id);
      const isPos = r.mp_result === "positive";
      if (r.activity_type === "HW_MP") {
        c.hwTot++;
        cohortHwTot++;
        if (isPos) {
          c.hwPos++;
          cohortHwPos++;
        }
      } else {
        c.labTot++;
        cohortLabTot++;
        if (isPos) {
          c.labPos++;
          cohortLabPos++;
        }
      }
      const p = toPeriod(r.week);
      const cp = c.periods.get(p) || { mpPos: 0, mpTot: 0, psPass: 0, psTot: 0 };
      cp.mpTot++;
      if (isPos) cp.mpPos++;
      c.periods.set(p, cp);

      const chp = cohortPeriods.get(p) || { mpPos: 0, mpTot: 0, psPass: 0, psTot: 0 };
      chp.mpTot++;
      if (isPos) chp.mpPos++;
      cohortPeriods.set(p, chp);

      const fams = new Set(splitCodes(r.misconception_tested).map(getFamily));
      for (const fam of fams) {
        const cf = c.families.get(fam) || { pos: 0, tot: 0 };
        cf.tot++;
        if (isPos) cf.pos++;
        c.families.set(fam, cf);

        const chf = cohortFamilies.get(fam) || { pos: 0, tot: 0 };
        chf.tot++;
        if (isPos) chf.pos++;
        cohortFamilies.set(fam, chf);
      }
    }

    for (const r of dedupPsAll) {
      if (!r.class) continue;
      const c = ensureClass(r.class);
      c.students.add(r.student_id);
      cohortStudents.add(r.student_id);
      const passed = isPsPassed(r.compiler_result);
      c.psTot++;
      cohortPsTot++;
      if (passed) {
        c.psPass++;
        cohortPsPass++;
      }
      const p = toPeriod(r.week);
      const cp = c.periods.get(p) || { mpPos: 0, mpTot: 0, psPass: 0, psTot: 0 };
      cp.psTot++;
      if (passed) cp.psPass++;
      c.periods.set(p, cp);

      const chp = cohortPeriods.get(p) || { mpPos: 0, mpTot: 0, psPass: 0, psTot: 0 };
      chp.psTot++;
      if (passed) chp.psPass++;
      cohortPeriods.set(p, chp);
    }

    const dumbbellByClass = Array.from(classAgg.entries())
      .map(([cls, c]) => {
        const hwRate = c.hwTot > 0 ? round1((100 * c.hwPos) / c.hwTot) : null;
        const labRate = c.labTot > 0 ? round1((100 * c.labPos) / c.labTot) : null;
        const gap = hwRate !== null && labRate !== null ? round1(labRate - hwRate) : null;
        return {
          id: cls,
          label: cls,
          hwRate,
          labRate,
          gap,
          hwN: c.hwTot,
          labN: c.labTot,
          students: c.students.size,
        };
      })
      .sort((a, b) => (b.gap ?? -999) - (a.gap ?? -999));

    const famDumbbellMap = new Map<
      string,
      { hwPos: number; hwTot: number; labPos: number; labTot: number }
    >();
    const codeDumbbellMap = new Map<
      string,
      { hwPos: number; hwTot: number; labPos: number; labTot: number }
    >();

    for (const r of scopedMp) {
      const isPos = r.mp_result === "positive";
      const isHw = r.activity_type === "HW_MP";
      const codes = splitCodes(r.misconception_tested);
      const fams = new Set(codes.map(getFamily));
      for (const fam of fams) {
        const b = famDumbbellMap.get(fam) || { hwPos: 0, hwTot: 0, labPos: 0, labTot: 0 };
        if (isHw) {
          b.hwTot++;
          if (isPos) b.hwPos++;
        } else {
          b.labTot++;
          if (isPos) b.labPos++;
        }
        famDumbbellMap.set(fam, b);
      }
      for (const code of codes) {
        const b = codeDumbbellMap.get(code) || { hwPos: 0, hwTot: 0, labPos: 0, labTot: 0 };
        if (isHw) {
          b.hwTot++;
          if (isPos) b.hwPos++;
        } else {
          b.labTot++;
          if (isPos) b.labPos++;
        }
        codeDumbbellMap.set(code, b);
      }
    }

    const dumbbellByFamily = Array.from(famDumbbellMap.entries())
      .map(([fam, b]) => {
        const hwRate = b.hwTot > 0 ? round1((100 * b.hwPos) / b.hwTot) : null;
        const labRate = b.labTot > 0 ? round1((100 * b.labPos) / b.labTot) : null;
        const gap = hwRate !== null && labRate !== null ? round1(labRate - hwRate) : null;
        return {
          id: fam,
          label: FAMILY_LABELS[fam] || fam,
          hwRate,
          labRate,
          gap,
          hwN: b.hwTot,
          labN: b.labTot,
        };
      })
      .sort((a, b) => (b.gap ?? -999) - (a.gap ?? -999));

    const dumbbellByCode = Array.from(codeDumbbellMap.entries())
      .filter(([, b]) => b.hwTot >= 10 && b.labTot >= 10)
      .map(([code, b]) => {
        const hwRate = round1((100 * b.hwPos) / b.hwTot);
        const labRate = round1((100 * b.labPos) / b.labTot);
        const gap = round1(labRate - hwRate);
        return {
          id: code,
          label: code,
          family: getFamily(code),
          hwRate,
          labRate,
          gap,
          hwN: b.hwTot,
          labN: b.labTot,
        };
      })
      .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
      .slice(0, 14);

    // 4. Quadrant Scatter / Bubble Plot (Class-level + Student-level)
    const allClassMcRates: number[] = [];
    const allClassPsRates: number[] = [];
    const rawClassQuadrant = Array.from(classAgg.entries())
      .filter(([, c]) => c.hwTot + c.labTot > 0 && c.psTot > 0)
      .map(([cls, c]) => {
        const mcRate = round1((100 * (c.hwPos + c.labPos)) / (c.hwTot + c.labTot));
        const psRate = round1((100 * c.psPass) / c.psTot);
        allClassMcRates.push(mcRate);
        allClassPsRates.push(psRate);
        return {
          class: cls,
          students: c.students.size,
          mcRate,
          psPassRate: psRate,
          hwMcRate: c.hwTot > 0 ? round1((100 * c.hwPos) / c.hwTot) : null,
          labMcRate: c.labTot > 0 ? round1((100 * c.labPos) / c.labTot) : null,
        };
      });

    const mcThreshold =
      allClassMcRates.length > 0
        ? round1(allClassMcRates.reduce((a, b) => a + b, 0) / allClassMcRates.length)
        : 25;
    const psThreshold =
      allClassPsRates.length > 0
        ? round1(allClassPsRates.reduce((a, b) => a + b, 0) / allClassPsRates.length)
        : 50;

    const quadrantClasses = rawClassQuadrant.map((item) => ({
      ...item,
      quadrant: classifyQuadrant(item.mcRate, item.psPassRate, mcThreshold, psThreshold),
    }));

    // Student-level scatter (scoped by classFilter if set)
    const studentAgg = new Map<
      string,
      {
        student_name: string;
        class: string;
        mpPos: number;
        mpTot: number;
        psPass: number;
        psTot: number;
      }
    >();

    for (const r of scopedMp) {
      const s = studentAgg.get(r.student_id) || {
        student_name: r.student_name,
        class: r.class,
        mpPos: 0,
        mpTot: 0,
        psPass: 0,
        psTot: 0,
      };
      s.mpTot++;
      if (r.mp_result === "positive") s.mpPos++;
      if (!s.class && r.class) s.class = r.class;
      if (!s.student_name && r.student_name) s.student_name = r.student_name;
      studentAgg.set(r.student_id, s);
    }

    for (const r of scopedPs) {
      const s = studentAgg.get(r.student_id) || {
        student_name: r.student_name,
        class: r.class,
        mpPos: 0,
        mpTot: 0,
        psPass: 0,
        psTot: 0,
      };
      s.psTot++;
      if (isPsPassed(r.compiler_result)) s.psPass++;
      if (!s.class && r.class) s.class = r.class;
      if (!s.student_name && r.student_name) s.student_name = r.student_name;
      studentAgg.set(r.student_id, s);
    }

    const quadrantStudents = Array.from(studentAgg.entries())
      .filter(([, s]) => s.mpTot >= 3 && s.psTot >= 1)
      .map(([sid, s]) => {
        const mcRate = round1((100 * s.mpPos) / s.mpTot);
        const psRate = round1((100 * s.psPass) / s.psTot);
        return {
          student_id: sid,
          alias: aliasMaps.idToAlias.get(sid) || "MHS-???",
          student_name: s.student_name,
          class: s.class,
          mcRate,
          psPassRate: psRate,
          mpCount: s.mpTot,
          psCount: s.psTot,
          quadrant: classifyQuadrant(mcRate, psRate, mcThreshold, psThreshold),
        };
      });

    // 5. Head-to-Head Comparison Profiles (COHORT + every class)
    const allFamilies = Array.from(cohortFamilies.entries())
      .sort((a, b) => b[1].tot - a[1].tot)
      .map(([f]) => f);

    const buildFamilyRates = (map: Map<string, { pos: number; tot: number }>) => {
      const out: Record<string, number> = {};
      for (const fam of allFamilies) {
        const b = map.get(fam);
        out[fam] = b && b.tot > 0 ? round1((100 * b.pos) / b.tot) : 0;
      }
      return out;
    };

    const buildWeeklyRates = (
      map: Map<number, { mpPos: number; mpTot: number; psPass: number; psTot: number }>
    ) =>
      periods.map((p) => {
        const b = map.get(p);
        return {
          period: p,
          label: periodLabel(p),
          mcRate: b && b.mpTot > 0 ? round1((100 * b.mpPos) / b.mpTot) : null,
          psPassRate: b && b.psTot > 0 ? round1((100 * b.psPass) / b.psTot) : null,
        };
      });

    const cohortHwRate =
      cohortHwTot > 0 ? round1((100 * cohortHwPos) / cohortHwTot) : null;
    const cohortLabRate =
      cohortLabTot > 0 ? round1((100 * cohortLabPos) / cohortLabTot) : null;

    const comparisonProfiles: Record<
      string,
      {
        id: string;
        label: string;
        students: number;
        hwMcRate: number | null;
        labMcRate: number | null;
        overallMcRate: number;
        supervisionGap: number | null;
        psPassRate: number | null;
        familyRates: Record<string, number>;
        weeklyRates: Array<{
          period: number;
          label: string;
          mcRate: number | null;
          psPassRate: number | null;
        }>;
      }
    > = {
      COHORT: {
        id: "COHORT",
        label: "All Classes (Cohort Avg)",
        students: cohortStudents.size,
        hwMcRate: cohortHwRate,
        labMcRate: cohortLabRate,
        overallMcRate:
          cohortHwTot + cohortLabTot > 0
            ? round1((100 * (cohortHwPos + cohortLabPos)) / (cohortHwTot + cohortLabTot))
            : 0,
        supervisionGap:
          cohortHwRate !== null && cohortLabRate !== null
            ? round1(cohortLabRate - cohortHwRate)
            : null,
        psPassRate: cohortPsTot > 0 ? round1((100 * cohortPsPass) / cohortPsTot) : null,
        familyRates: buildFamilyRates(cohortFamilies),
        weeklyRates: buildWeeklyRates(cohortPeriods),
      },
    };

    const sortedClasses = Array.from(classAgg.keys()).sort();
    for (const cls of sortedClasses) {
      const c = classAgg.get(cls)!;
      const hwR = c.hwTot > 0 ? round1((100 * c.hwPos) / c.hwTot) : null;
      const labR = c.labTot > 0 ? round1((100 * c.labPos) / c.labTot) : null;
      comparisonProfiles[cls] = {
        id: cls,
        label: cls,
        students: c.students.size,
        hwMcRate: hwR,
        labMcRate: labR,
        overallMcRate:
          c.hwTot + c.labTot > 0
            ? round1((100 * (c.hwPos + c.labPos)) / (c.hwTot + c.labTot))
            : 0,
        supervisionGap: hwR !== null && labR !== null ? round1(labR - hwR) : null,
        psPassRate: c.psTot > 0 ? round1((100 * c.psPass) / c.psTot) : null,
        familyRates: buildFamilyRates(c.families),
        weeklyRates: buildWeeklyRates(c.periods),
      };
    }

    const weeks = rawWeeks.filter((w) => !mergedStartByEnd.has(w));

    return NextResponse.json({
      summary: {
        hwMcRate,
        labMcRate,
        supervisionGap,
        psPassRate,
        activeStudents: scopedStudents.size,
        totalResponses: scopedMp.length + scopedPs.length,
        contradictedCount,
        reattemptRowsCollapsed,
      },
      weeklyTrends,
      familyTrends,
      families: allFamilies,
      familyLabels: FAMILY_LABELS,
      dumbbellByClass,
      dumbbellByFamily,
      dumbbellByCode,
      quadrantClasses,
      quadrantStudents,
      quadrantThresholds: {
        mcThreshold,
        psThreshold,
      },
      comparisonProfiles,
      filters: {
        classes: sortedClasses,
        weeks,
        mergedWeekPairs: activeMergedPairs,
      },
    });
  } catch (error) {
    console.error("Analytics API error:", error);
    return NextResponse.json(
      { error: "Failed to compute deep analytics" },
      { status: 500 }
    );
  }
}
