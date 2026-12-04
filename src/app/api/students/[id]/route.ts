import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getMaskedId, resolveStudentId } from "@/lib/anonymize";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rawId = decodeURIComponent(id);
    const db = getDb();
    const studentId = resolveStudentId(db, rawId);
    const alias = getMaskedId(db, studentId);

    const profile = db
      .prepare(
        `SELECT student_id, student_name, class, COUNT(*) as total_responses
         FROM responses WHERE student_id = ? GROUP BY student_id LIMIT 1`
      )
      .get(studentId) as
      | { student_id: string; student_name: string; class: string; total_responses: number }
      | undefined;

    const hits = db
      .prepare(
        `SELECT * FROM misconception_hits WHERE student_id = ? ORDER BY week ASC`
      )
      .all(studentId);

    const clusterSummary = db
      .prepare(`SELECT * FROM cluster_summary WHERE student_id = ?`)
      .get(studentId);

    const clusterDetails = db
      .prepare(`SELECT * FROM cluster_detail WHERE student_id = ? ORDER BY week ASC`)
      .all(studentId);

    const llmComparisons = db
      .prepare(
        `SELECT * FROM llm_comparisons WHERE student_id = ? ORDER BY week ASC, approach ASC`
      )
      .all(studentId);

    const reviews = db
      .prepare(
        `SELECT * FROM reviews WHERE bag_id LIKE ? ORDER BY week ASC, approach ASC`
      )
      .all(`${studentId}_%`);

    const responses = db
      .prepare(
        `SELECT * FROM responses WHERE student_id = ? ORDER BY week ASC, activity_type ASC, timestamp ASC LIMIT 200`
      )
      .all(studentId);

    return NextResponse.json({
      profile: profile
        ? { ...profile, alias }
        : { student_id: studentId, alias, student_name: "Unknown", class: "-", total_responses: 0 },
      hits,
      clusterSummary: clusterSummary || null,
      clusterDetails,
      llmComparisons,
      reviews,
      responses,
    });
  } catch (error) {
    console.error("Student 360 API error:", error);
    return NextResponse.json({ error: "Failed to load student profile" }, { status: 500 });
  }
}
