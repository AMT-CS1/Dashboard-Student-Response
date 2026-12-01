import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") || "review"; // 'review' | 'no_detection'
    const approach = searchParams.get("approach") || "";
    const judgeLabel = searchParams.get("judgeLabel") || "";
    const reviewStatus = searchParams.get("reviewStatus") || ""; // 'reviewed' | 'unreviewed'
    const cls = searchParams.get("class") || "";
    const search = (searchParams.get("search") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") || 15)));

    const where: string[] = [];
    const params: (string | number)[] = [];

    if (approach) {
      where.push("approach = ?");
      params.push(approach);
    }
    if (cls) {
      where.push("class = ?");
      params.push(cls);
    }
    if (reviewStatus === "reviewed") {
      where.push("reviewer != ''");
    } else if (reviewStatus === "unreviewed") {
      where.push("(reviewer = '' OR reviewer IS NULL)");
    }

    if (tab === "no_detection") {
      if (search) {
        where.push("(bag_id LIKE ? OR why_no_result LIKE ? OR other_approach_found LIKE ? OR reviewer LIKE ?)");
        const like = `%${search}%`;
        params.push(like, like, like, like);
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const totalRow = db
        .prepare(`SELECT COUNT(*) as total FROM no_detections ${whereSql}`)
        .get(...params) as { total: number };
      const items = db
        .prepare(`SELECT * FROM no_detections ${whereSql} ORDER BY id ASC LIMIT ? OFFSET ?`)
        .all(...params, pageSize, (page - 1) * pageSize);

      return NextResponse.json({ items, total: totalRow.total, page, pageSize, tab });
    } else {
      if (judgeLabel) {
        where.push("judge_label = ?");
        params.push(judgeLabel);
      }
      if (search) {
        where.push(
          "(bag_id LIKE ? OR detected_misconception LIKE ? OR judge_id LIKE ? OR flags LIKE ? OR reviewer LIKE ?)"
        );
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const totalRow = db
        .prepare(`SELECT COUNT(*) as total FROM reviews ${whereSql}`)
        .get(...params) as { total: number };
      const items = db
        .prepare(`SELECT * FROM reviews ${whereSql} ORDER BY random_order ASC, id ASC LIMIT ? OFFSET ?`)
        .all(...params, pageSize, (page - 1) * pageSize);

      const stats = db
        .prepare(
          `SELECT
            COUNT(*) as total,
            SUM(CASE WHEN reviewer != '' THEN 1 ELSE 0 END) as reviewed
           FROM reviews`
        )
        .get() as { total: number; reviewed: number };

      return NextResponse.json({ items, total: totalRow.total, stats, page, pageSize, tab });
    }
  } catch (error) {
    console.error("Reviews GET error:", error);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const db = getDb();
    const body = await req.json();
    const { tab = "review", id } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing record id" }, { status: 400 });
    }

    if (tab === "no_detection") {
      db.prepare(
        `UPDATE no_detections
         SET reviewer = ?, did_it_miss = ?, notes = ?
         WHERE id = ?`
      ).run(
        String(body.reviewer ?? "").trim(),
        String(body.did_it_miss ?? "").trim(),
        String(body.notes ?? "").trim(),
        Number(id)
      );
      const updated = db.prepare("SELECT * FROM no_detections WHERE id = ?").get(Number(id));
      return NextResponse.json({ ok: true, item: updated });
    } else {
      db.prepare(
        `UPDATE reviews
         SET reviewer = ?, q1_shown = ?, q2_real_misconception = ?, q3_matching_id = ?, notes = ?
         WHERE id = ?`
      ).run(
        String(body.reviewer ?? "").trim(),
        String(body.q1_shown ?? "").trim(),
        String(body.q2_real_misconception ?? "").trim(),
        String(body.q3_matching_id ?? "").trim(),
        String(body.notes ?? "").trim(),
        Number(id)
      );
      const updated = db.prepare("SELECT * FROM reviews WHERE id = ?").get(Number(id));
      return NextResponse.json({ ok: true, item: updated });
    }
  } catch (error) {
    console.error("Reviews PATCH error:", error);
    return NextResponse.json({ error: "Failed to save review" }, { status: 500 });
  }
}
