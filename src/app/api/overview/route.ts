import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  computeMisconceptionAnalytics,
  parseAnalyticsParams,
} from "@/lib/misconception-engine";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const cls = searchParams.get("class") || "";
    const analyticsParams = parseAnalyticsParams(searchParams);

    const whereClauses: string[] = [];
    const params: (string | number)[] = [];
    if (cls) {
      whereClauses.push("class = ?");
      params.push(cls);
    }
    if (analyticsParams.weekMode === "single") {
      whereClauses.push("week = ?");
      params.push(analyticsParams.weekStart);
    } else if (analyticsParams.weekMode === "range") {
      whereClauses.push("week BETWEEN ? AND ?");
      params.push(analyticsParams.weekStart, analyticsParams.weekEnd);
    }
    if (analyticsParams.activity === "HW_MP") {
      whereClauses.push("activity_type IN ('HW_MP', 'HW_PS')");
    } else if (analyticsParams.activity === "LAB_MP") {
      whereClauses.push("activity_type = 'LAB_MP'");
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
          SUM(CASE WHEN mp_result = 'unknown' THEN 1 ELSE 0 END) as unknownMcCount,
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

    // Compute clean misconception prevalence using the shared engine
    const mcAnalytics = computeMisconceptionAnalytics(db, {
      ...analyticsParams,
      level: "code",
      lowNMode: "flag",
    });

    const topMisconceptions = mcAnalytics.codeItems.slice(0, 12).map((item) => ({
      code: item.code,
      total_tested: item.evaluatedStudents,
      positive_hits: item.hasMisconceptionStudents,
      hit_rate: item.prevalenceRate,
      isLowN: item.isLowN,
    }));

    const classWhere: string[] = [];
    const classParams: (string | number)[] = [];
    if (analyticsParams.weekMode === "single") {
      classWhere.push("week = ?");
      classParams.push(analyticsParams.weekStart);
    } else if (analyticsParams.weekMode === "range") {
      classWhere.push("week BETWEEN ? AND ?");
      classParams.push(analyticsParams.weekStart, analyticsParams.weekEnd);
    }
    if (analyticsParams.activity === "HW_MP") {
      classWhere.push("activity_type = 'HW_MP'");
    } else if (analyticsParams.activity === "LAB_MP") {
      classWhere.push("activity_type = 'LAB_MP'");
    }

    const classBreakdown = db
      .prepare(
        `SELECT
          class,
          COUNT(DISTINCT student_id) as students,
          COUNT(*) as responses,
          SUM(CASE WHEN mp_result = 'positive' THEN 1 ELSE 0 END) as positive_hits,
          SUM(CASE WHEN mp_result IN ('positive', 'negative') THEN 1 ELSE 0 END) as mp_answered
        FROM responses
        ${classWhere.length ? `WHERE ${classWhere.join(" AND ")}` : ""}
        GROUP BY class
        ORDER BY class ASC`
      )
      .all(...classParams);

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
      db
        .prepare("SELECT DISTINCT class FROM responses WHERE class != '' ORDER BY class ASC")
        .all() as { class: string }[]
    ).map((r) => r.class);

    const weeks = (
      db
        .prepare("SELECT DISTINCT week FROM responses WHERE week IS NOT NULL ORDER BY week ASC")
        .all() as { week: number }[]
    ).map((r) => r.week);

    return NextResponse.json({
      kpis,
      weeklyActivity,
      topMisconceptions,
      classBreakdown,
      clusterCounts,
      reviewProgress,
      quality: mcAnalytics.quality,
      filters: { classes, weeks },
    });
  } catch (error) {
    console.error("Overview API error:", error);
    return NextResponse.json({ error: "Failed to load overview data" }, { status: 500 });
  }
}
