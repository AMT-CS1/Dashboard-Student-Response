import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ingestWorkbook, previewWorkbook, type TargetTable } from "@/lib/ingest";

export async function GET() {
  try {
    const db = getDb();
    const history = db
      .prepare("SELECT * FROM upload_history ORDER BY id DESC LIMIT 30")
      .all();
    return NextResponse.json({ history });
  } catch (error) {
    console.error("Upload history error:", error);
    return NextResponse.json({ error: "Failed to load upload history" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const action = String(formData.get("action") || "preview");
    const mode = (String(formData.get("mode") || "append") === "replace"
      ? "replace"
      : "append") as "append" | "replace";
    const mappingRaw = formData.get("sheetMapping");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (action === "preview") {
      const sheets = previewWorkbook(buffer);
      return NextResponse.json({
        filename: file.name,
        size: file.size,
        sheets,
      });
    }

    let sheetMapping: Record<string, TargetTable | ""> | undefined;
    if (mappingRaw && typeof mappingRaw === "string") {
      try {
        sheetMapping = JSON.parse(mappingRaw);
      } catch {
        // ignore invalid json
      }
    }

    const db = getDb();
    const result = ingestWorkbook(db, buffer, {
      mode,
      sheetMapping,
      filename: file.name,
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    console.error("Upload POST error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process file" },
      { status: 500 }
    );
  }
}
