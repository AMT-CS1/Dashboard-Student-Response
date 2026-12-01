import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();
    const reviews = db.prepare("SELECT * FROM reviews ORDER BY id ASC").all();
    const noDetections = db.prepare("SELECT * FROM no_detections ORDER BY id ASC").all();

    const wb = XLSX.utils.book_new();
    const wsReviews = XLSX.utils.json_to_sheet(reviews);
    const wsNoDet = XLSX.utils.json_to_sheet(noDetections);
    XLSX.utils.book_append_sheet(wb, wsReviews, "Review");
    XLSX.utils.book_append_sheet(wb, wsNoDet, "No detection");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Reviewed_Misconceptions_${new Date().toISOString().slice(0, 10)}.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Export reviews error:", error);
    return NextResponse.json({ error: "Failed to export reviews" }, { status: 500 });
  }
}
