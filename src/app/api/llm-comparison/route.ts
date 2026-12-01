import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const approach = searchParams.get("approach") || "";
    const status = searchParams.get("status") || "";
    const week = searchParams.get("week") || "";
    const search = (searchParams.get("search") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 25)));

    const statusBreakdown = db
      .prepare(
        `SELECT
          comparison_status as status,
          SUM(CASE WHEN approach = 'Single' THEN 1 ELSE 0 END) as single_count,
          SUM(CASE WHEN approach = 'Multiple' THEN 1 ELSE 0 END) as multiple_count
        FROM llm_comparisons
        ${week ? "WHERE week = ?" : ""}
        GROUP BY comparison_status
        ORDER BY (single_count + multiple_count) DESC`
      )
      .all(...(week ? [Number(week)] : []));

    const judgeLabelBreakdown = db
      .prepare(
        `SELECT
          judge_label as label,
          SUM(CASE WHEN approach = 'S' THEN 1 ELSE 0 END) as single_count,
          SUM(CASE WHEN approach = 'M' THEN 1 ELSE 0 END) as multiple_count
        FROM reviews
        WHERE judge_label != ''
        GROUP BY judge_label
        ORDER BY (single_count + multiple_count) DESC`
      )
      .all();

    const weeklyComparison = db
      .prepare(
        `SELECT
          week,
          approach,
          SUM(CASE WHEN comparison_status LIKE 'Exact%' THEN 1 ELSE 0 END) as exact_match,
          SUM(CASE WHEN comparison_status LIKE 'Novel%' THEN 1 ELSE 0 END) as novel_new,
          SUM(CASE WHEN comparison_status = 'LLM-only' THEN 1 ELSE 0 END) as llm_only,
          SUM(CASE WHEN comparison_status = 'MP-only' THEN 1 ELSE 0 END) as mp_only,
          SUM(CASE WHEN comparison_status = 'Both-Clean' THEN 1 ELSE 0 END) as both_clean
        FROM llm_comparisons
        GROUP BY week, approach
        ORDER BY week ASC, approach ASC`
      )
      .all();

    // Paginated table
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (approach) {
      where.push("approach = ?");
      params.push(approach);
    }
    if (status) {
      where.push("comparison_status = ?");
      params.push(status);
    }
    if (week) {
      where.push("week = ?");
      params.push(Number(week));
    }
    if (search) {
      where.push("(student_id LIKE ? OR bag_id LIKE ? OR judge_id LIKE ? OR detected_misconception LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = db
      .prepare(`SELECT COUNT(*) as total FROM llm_comparisons ${whereSql}`)
      .get(...params) as { total: number };

    const items = db
      .prepare(
        `SELECT * FROM llm_comparisons ${whereSql} ORDER BY week ASC, student_id ASC LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    return NextResponse.json({
      statusBreakdown,
      judgeLabelBreakdown,
      weeklyComparison,
      items,
      total: totalRow.total,
      page,
      pageSize,
    });
  } catch (error) {
    console.error("LLM Comparison API error:", error);
    return NextResponse.json({ error: "Failed to load LLM comparison data" }, { status: 500 });
  }
}
