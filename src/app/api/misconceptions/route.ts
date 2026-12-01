import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const week = searchParams.get("week") || "";
    const activity = searchParams.get("activity") || "";

    const where: string[] = ["misconception_tested != ''", "mp_result IN ('positive', 'negative')"];
    const params: (string | number)[] = [];
    if (week) {
      where.push("week = ?");
      params.push(Number(week));
    }
    if (activity) {
      where.push("activity_type = ?");
      params.push(activity);
    }

    const heatmapRows = db
      .prepare(
        `SELECT
          class,
          misconception_tested as code,
          COUNT(*) as total,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as hits,
          ROUND(100.0 * SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) / COUNT(*), 1) as rate
        FROM responses
        WHERE ${where.join(" AND ")}
        GROUP BY class, misconception_tested
        ORDER BY class ASC, code ASC`
      )
      .all(...params);

    const weeklyTrends = db
      .prepare(
        `SELECT
          week,
          activity_type,
          COUNT(*) as total,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as hits,
          ROUND(100.0 * SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) / COUNT(*), 1) as rate
        FROM responses
        WHERE misconception_tested != '' AND mp_result IN ('positive', 'negative')
        GROUP BY week, activity_type
        ORDER BY week ASC, activity_type ASC`
      )
      .all();

    // HW to LAB progression from misconception_hits joined with student_classes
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
        GROUP BY mh.week
        ORDER BY mh.week ASC`
      )
      .all();

    const clusterSummary = db
      .prepare(
        `SELECT * FROM cluster_summary ORDER BY source_class ASC, student_name ASC`
      )
      .all();

    const mpTested = db.prepare(`SELECT * FROM mp_tested_per_week ORDER BY key ASC`).all();

    return NextResponse.json({
      heatmapRows,
      weeklyTrends,
      progression,
      clusterSummary,
      mpTested,
    });
  } catch (error) {
    console.error("Misconceptions API error:", error);
    return NextResponse.json({ error: "Failed to load misconception analytics" }, { status: 500 });
  }
}
