import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "MP"; // 'MP' | 'PS'
    const search = (searchParams.get("search") || "").trim();

    if (type === "PS") {
      const where = search
        ? "WHERE question_id LIKE ? OR question_text LIKE ? OR question_tag LIKE ?"
        : "";
      const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
      const questions = db
        .prepare(`SELECT * FROM bank_soal_ps ${where} ORDER BY question_id ASC`)
        .all(...params) as Record<string, unknown>[];

      const statsRows = db
        .prepare(
          `SELECT
            question,
            COUNT(*) as submissions,
            SUM(CASE WHEN compiler_result LIKE 'Passed all%' THEN 1 ELSE 0 END) as passed
          FROM responses
          WHERE activity_type = 'HW_PS'
          GROUP BY question`
        )
        .all() as { question: string; submissions: number; passed: number }[];

      const statsMap = new Map(statsRows.map((s) => [s.question, s]));

      const enriched = questions.map((q) => {
        const s = statsMap.get(String(q.question_id)) || { submissions: 0, passed: 0 };
        return {
          ...q,
          submissions: s.submissions,
          passed: s.passed,
          passRate: s.submissions ? Math.round((1000 * s.passed) / s.submissions) / 10 : 0,
        };
      });

      return NextResponse.json({ type: "PS", questions: enriched });
    } else {
      const where = search
        ? "WHERE question_id LIKE ? OR question_text LIKE ? OR list_misconception LIKE ? OR activity_week_key LIKE ?"
        : "";
      const params = search
        ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`]
        : [];
      const questions = db
        .prepare(`SELECT * FROM bank_soal_mp ${where} ORDER BY question_id ASC`)
        .all(...params) as Record<string, unknown>[];

      const distRows = db
        .prepare(
          `SELECT
            question,
            UPPER(student_response) as opt,
            COUNT(*) as cnt
          FROM responses
          WHERE activity_type IN ('HW_MP', 'LAB_MP')
          GROUP BY question, UPPER(student_response)`
        )
        .all() as { question: string; opt: string; cnt: number }[];

      const distMap = new Map<string, Record<string, number>>();
      for (const r of distRows) {
        if (!distMap.has(r.question)) distMap.set(r.question, { A: 0, B: 0, C: 0, D: 0, OTHER: 0 });
        const d = distMap.get(r.question)!;
        if (r.opt === "A" || r.opt === "B" || r.opt === "C" || r.opt === "D") {
          d[r.opt] += r.cnt;
        } else {
          d.OTHER += r.cnt;
        }
      }

      const enriched = questions.map((q) => {
        const d = distMap.get(String(q.question_id)) || { A: 0, B: 0, C: 0, D: 0, OTHER: 0 };
        const total = d.A + d.B + d.C + d.D + d.OTHER;
        return {
          ...q,
          distribution: d,
          totalResponses: total,
        };
      });

      return NextResponse.json({ type: "MP", questions: enriched });
    }
  } catch (error) {
    console.error("Questions API error:", error);
    return NextResponse.json({ error: "Failed to load questions" }, { status: 500 });
  }
}
