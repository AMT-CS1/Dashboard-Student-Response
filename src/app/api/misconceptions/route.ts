import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getStudentAliasMaps } from "@/lib/anonymize";
import {
  computeMisconceptionAnalytics,
  parseAnalyticsParams,
} from "@/lib/misconception-engine";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const params = parseAnalyticsParams(searchParams);

    const analytics = computeMisconceptionAnalytics(db, params);
    const aliasMaps = getStudentAliasMaps(db);

    // HW to LAB progression (filtered by week if applicable)
    const progWhere: string[] = [];
    const progParams: (string | number)[] = [];
    if (params.weekMode === "single") {
      progWhere.push("mh.week = ?");
      progParams.push(params.weekStart);
    } else if (params.weekMode === "range") {
      progWhere.push("mh.week BETWEEN ? AND ?");
      progParams.push(params.weekStart, params.weekEnd);
    }
    if (params.classFilter) {
      progWhere.push("sc.class = ?");
      progParams.push(params.classFilter);
    }

    const progression = db
      .prepare(
        `SELECT
          mh.week,
          COUNT(*) as total_student_weeks,
          SUM(CASE WHEN mh.hw_misconception != '' AND mh.lab_misconception = '' AND mh.is_labmp_exist = 1 THEN 1 ELSE 0 END) as hw_mc_to_lab_clean,
          SUM(CASE WHEN mh.hw_misconception != '' AND mh.lab_misconception != '' THEN 1 ELSE 0 END) as persistent_mc,
          SUM(CASE WHEN mh.hw_misconception = '' AND mh.is_hwmp_exist = 1 AND mh.lab_misconception != '' THEN 1 ELSE 0 END) as suspicious_lab_mc,
          SUM(CASE WHEN mh.hw_misconception = '' AND mh.lab_misconception = '' AND mh.is_hwmp_exist = 1 AND mh.is_labmp_exist = 1 THEN 1 ELSE 0 END) as both_clean
        FROM misconception_hits mh
        LEFT JOIN student_classes sc ON mh.student_id = sc.student_id
        ${progWhere.length ? `WHERE ${progWhere.join(" AND ")}` : ""}
        GROUP BY mh.week
        ORDER BY mh.week ASC`
      )
      .all(...progParams);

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

    const weeks = (
      db
        .prepare("SELECT DISTINCT week FROM responses WHERE week IS NOT NULL ORDER BY week ASC")
        .all() as { week: number }[]
    ).map((r) => r.week);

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
