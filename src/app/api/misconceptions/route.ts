import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getStudentAliasMaps } from "@/lib/anonymize";
import {
  computeMisconceptionAnalytics,
  parseAnalyticsParams,
} from "@/lib/misconception-engine";

const MERGED_WEEK_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [5, 6],
  [11, 12],
  [13, 14],
];

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const params = parseAnalyticsParams(searchParams);

    const rawWeeks = (
      db
        .prepare("SELECT DISTINCT week FROM responses WHERE week IS NOT NULL ORDER BY week ASC")
        .all() as { week: number }[]
    ).map((r) => r.week);

    const activeMergedPairs = MERGED_WEEK_PAIRS.filter(
      ([a, b]) => rawWeeks.includes(a) && rawWeeks.includes(b)
    );
    const mergedEndByStart = new Map<number, number>(activeMergedPairs.map(([a, b]) => [a, b]));
    const mergedStartByEnd = new Map<number, number>(activeMergedPairs.map(([a, b]) => [b, a]));

    // Expand merged week pair selections (5-6, 11-12, 13-14) to cover both weeks
    const effectiveParams = { ...params };
    if (activeMergedPairs.length > 0) {
      if (params.weekMode === "single") {
        const pairEnd = mergedEndByStart.get(params.weekStart);
        const pairStart = mergedStartByEnd.get(params.weekStart);
        if (pairEnd !== undefined) {
          effectiveParams.weekMode = "range";
          effectiveParams.weekStart = params.weekStart;
          effectiveParams.weekEnd = pairEnd;
        } else if (pairStart !== undefined) {
          effectiveParams.weekMode = "range";
          effectiveParams.weekStart = pairStart;
          effectiveParams.weekEnd = params.weekStart;
        }
      } else if (params.weekMode === "range") {
        const expandedStart = mergedStartByEnd.get(effectiveParams.weekStart);
        if (expandedStart !== undefined) effectiveParams.weekStart = expandedStart;
        const expandedEnd = mergedEndByStart.get(effectiveParams.weekEnd);
        if (expandedEnd !== undefined) effectiveParams.weekEnd = expandedEnd;
      }
    }

    const analytics = computeMisconceptionAnalytics(db, effectiveParams);
    const aliasMaps = getStudentAliasMaps(db);

    // HW to LAB progression (filtered by week if applicable)
    const progWhere: string[] = [];
    const progParams: (string | number)[] = [];
    if (effectiveParams.weekMode === "single") {
      progWhere.push("mh.week = ?");
      progParams.push(effectiveParams.weekStart);
    } else if (effectiveParams.weekMode === "range") {
      progWhere.push("mh.week BETWEEN ? AND ?");
      progParams.push(effectiveParams.weekStart, effectiveParams.weekEnd);
    }
    if (effectiveParams.classFilter) {
      progWhere.push("sc.class = ?");
      progParams.push(effectiveParams.classFilter);
    }

    const periodExpr =
      activeMergedPairs.length > 0
        ? `CASE ${activeMergedPairs.map(([a, b]) => `WHEN mh.week = ${b} THEN ${a}`).join(" ")} ELSE mh.week END`
        : "mh.week";
    const progressionRaw = db
      .prepare(
        `SELECT
          period_week as week,
          COUNT(*) as total_student_weeks,
          SUM(CASE WHEN has_hw_mc = 1 AND has_lab_mc = 0 AND has_labmp = 1 THEN 1 ELSE 0 END) as hw_mc_to_lab_clean,
          SUM(CASE WHEN has_hw_mc = 1 AND has_lab_mc = 1 THEN 1 ELSE 0 END) as persistent_mc,
          SUM(CASE WHEN has_hw_mc = 0 AND has_hwmp = 1 AND has_lab_mc = 1 THEN 1 ELSE 0 END) as suspicious_lab_mc,
          SUM(CASE WHEN has_hw_mc = 0 AND has_lab_mc = 0 AND has_hwmp = 1 AND has_labmp = 1 THEN 1 ELSE 0 END) as both_clean
        FROM (
          SELECT
            mh.student_id,
            ${periodExpr} as period_week,
            MAX(CASE WHEN mh.hw_misconception != '' THEN 1 ELSE 0 END) as has_hw_mc,
            MAX(CASE WHEN mh.lab_misconception != '' THEN 1 ELSE 0 END) as has_lab_mc,
            MAX(mh.is_hwmp_exist) as has_hwmp,
            MAX(mh.is_labmp_exist) as has_labmp
          FROM misconception_hits mh
          LEFT JOIN student_classes sc ON mh.student_id = sc.student_id
          ${progWhere.length ? `WHERE ${progWhere.join(" AND ")}` : ""}
          GROUP BY mh.student_id, period_week
        )
        GROUP BY period_week
        ORDER BY period_week ASC`
      )
      .all(...progParams) as Array<{
      week: number;
      total_student_weeks: number;
      hw_mc_to_lab_clean: number;
      persistent_mc: number;
      suspicious_lab_mc: number;
      both_clean: number;
    }>;

    const progression = progressionRaw.map((row) => {
      const end = mergedEndByStart.get(row.week);
      return {
        ...row,
        label: end !== undefined ? `Pekan ${row.week}–${end}` : `Pekan ${row.week}`,
      };
    });

    const clusterRaw = db
      .prepare(
        `SELECT * FROM cluster_summary
         ${params.classFilter ? "WHERE source_class = ?" : ""}
         ORDER BY source_class ASC, student_id ASC`
      )
      .all(...(params.classFilter ? [params.classFilter] : [])) as Array<
      Record<string, unknown> & { student_id: string }
    >;

    const clusterSummary = clusterRaw.map((c) => ({
      ...c,
      alias: aliasMaps.idToAlias.get(c.student_id) || "MHS-???",
    }));

    const classes = (
      db
        .prepare("SELECT DISTINCT class FROM responses WHERE class != '' ORDER BY class ASC")
        .all() as { class: string }[]
    ).map((r) => r.class);

    const weeks = rawWeeks.filter((w) => !mergedStartByEnd.has(w));

    const students = params.classFilter
      ? aliasMaps.list.filter((s) => s.class === params.classFilter)
      : aliasMaps.list;

    const detailPerubahanRaw = db
      .prepare(`SELECT id, row_json, imported_at FROM detail_perubahan ORDER BY id ASC LIMIT 200`)
      .all() as Array<{ id: number; row_json: string; imported_at: string }>;

    const detailPerubahan = detailPerubahanRaw.map((r) => {
      try {
        return { id: r.id, ...JSON.parse(r.row_json) };
      } catch {
        return { id: r.id, raw: r.row_json };
      }
    });

    return NextResponse.json({
      params,
      ...analytics,
      progression,
      clusterSummary,
      detailPerubahan,
      filters: {
        classes,
        weeks,
        rawWeeks,
        mergedWeekPairs: activeMergedPairs,
        students,
      },
    });
  } catch (error) {
    console.error("Misconceptions API error:", error);
    return NextResponse.json(
      { error: "Failed to load misconception analytics" },
      { status: 500 }
    );
  }
}
