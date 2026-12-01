import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const cls = searchParams.get("class") || "";
    const week = searchParams.get("week") || "";

    const whereClauses: string[] = [];
    const params: (string | number)[] = [];
    if (cls) {
      whereClauses.push("class = ?");
      params.push(cls);
    }
    if (week) {
      whereClauses.push("week = ?");
      params.push(Number(week));
    }
    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const kpis = db
      .prepare(
        `SELECT
          COUNT(*) as totalResponses,
          COUNT(DISTINCT student_id) as uniqueStudents,
          COUNT(DISTINCT class) as uniqueClasses,
          SUM(CASE WHEN activity_type = 'HW_MP' THEN 1 ELSE 0 END) as hwMpCount,
          SUM(CASE WHEN activity_type = 'HW_PS' THEN 1 ELSE 0 END) as hwPsCount,
          SUM(CASE WHEN activity_type = 'LAB_MP' THEN 1 ELSE 0 END) as labMpCount,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as positiveMcCount,
          SUM(CASE WHEN mp_result = 'negative' THEN 1 ELSE 0 END) as negativeMcCount,
          SUM(CASE WHEN activity_type = 'HW_PS' AND compiler_result LIKE 'Passed all%' THEN 1 ELSE 0 END) as psPassedCount
        FROM responses ${whereSql}`
      )
      .get(...params) as Record<string, number>;

    const weeklyActivity = db
      .prepare(
        `SELECT
          week,
          SUM(CASE WHEN activity_type = 'HW_MP' THEN 1 ELSE 0 END) as HW_MP,
          SUM(CASE WHEN activity_type = 'HW_PS' THEN 1 ELSE 0 END) as HW_PS,
          SUM(CASE WHEN activity_type = 'LAB_MP' THEN 1 ELSE 0 END) as LAB_MP,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as positive_mc
        FROM responses ${whereSql}
        GROUP BY week
        ORDER BY week ASC`
      )
      .all(...params);

    const topMisconceptions = db
      .prepare(
        `SELECT
          misconception_tested as code,
          COUNT(*) as total_tested,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as positive_hits,
          ROUND(100.0 * SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) / COUNT(*), 1) as hit_rate
        FROM responses
        ${whereSql ? whereSql + " AND" : "WHERE"} misconception_tested != '' AND mp_result IN ('positive', 'negative')
        GROUP BY misconception_tested
        ORDER BY positive_hits DESC
        LIMIT 12`
      )
      .all(...params);

    const classBreakdown = db
      .prepare(
        `SELECT
          class,
          COUNT(DISTINCT student_id) as students,
          COUNT(*) as responses,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as positive_hits,
          SUM(CASE WHEN mp_result IN ('positive', 'negative') THEN 1 ELSE 0 END) as mp_answered
        FROM responses
        ${week ? "WHERE week = ?" : ""}
        GROUP BY class
        ORDER BY class ASC`
      )
      .all(...(week ? [Number(week)] : []));

    const clusterCounts = db
      .prepare(
        `SELECT cluster_akhir as cluster, COUNT(*) as count
         FROM cluster_summary
         ${cls ? "WHERE source_class = ?" : ""}
         GROUP BY cluster_akhir
         ORDER BY count DESC`
      )
      .all(...(cls ? [cls] : []));

    const reviewProgress = db
      .prepare(
        `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN reviewer != '' THEN 1 ELSE 0 END) as reviewed
         FROM reviews`
      )
      .get() as { total: number; reviewed: number };

    const classes = (
      db.prepare("SELECT DISTINCT class FROM responses WHERE class != '' ORDER BY class ASC").all() as { class: string }[]
    ).map((r) => r.class);

    const weeks = (
      db.prepare("SELECT DISTINCT week FROM responses WHERE week IS NOT NULL ORDER BY week ASC").all() as { week: number }[]
    ).map((r) => r.week);

    return NextResponse.json({
      kpis,
      weeklyActivity,
      topMisconceptions,
      classBreakdown,
      clusterCounts,
      reviewProgress,
      filters: { classes, weeks },
    });
  } catch (error) {
    console.error("Overview API error:", error);
    return NextResponse.json({ error: "Failed to load overview data" }, { status: 500 });
  }
}
