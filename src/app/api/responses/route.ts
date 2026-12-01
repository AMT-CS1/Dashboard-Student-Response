import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const cls = searchParams.get("class") || "";
    const week = searchParams.get("week") || "";
    const activity = searchParams.get("activity") || "";
    const mpResult = searchParams.get("mpResult") || "";
    const misconception = searchParams.get("misconception") || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 25)));

    const where: string[] = [];
    const params: (string | number)[] = [];

    if (search) {
      where.push(
        "(student_id LIKE ? OR student_name LIKE ? OR question LIKE ? OR misconception_tested LIKE ? OR compiler_result LIKE ?)"
      );
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (cls) {
      where.push("class = ?");
      params.push(cls);
    }
    if (week) {
      where.push("week = ?");
      params.push(Number(week));
    }
    if (activity) {
      where.push("activity_type = ?");
      params.push(activity);
    }
    if (mpResult) {
      where.push("mp_result = ?");
      params.push(mpResult);
    }
    if (misconception) {
      where.push("misconception_tested = ?");
      params.push(misconception);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM responses ${whereSql}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT * FROM responses ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    const misconceptions = (
      db
        .prepare(
          `SELECT DISTINCT misconception_tested as code
           FROM responses
           WHERE misconception_tested != ''
           ORDER BY misconception_tested ASC`
        )
        .all() as { code: string }[]
    ).map((r) => r.code);

    return NextResponse.json({
      rows,
      total: countRow.total,
      page,
      pageSize,
      misconceptions,
    });
  } catch (error) {
    console.error("Responses API error:", error);
    return NextResponse.json({ error: "Failed to query responses" }, { status: 500 });
  }
}
