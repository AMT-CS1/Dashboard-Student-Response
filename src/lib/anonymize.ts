import type { DatabaseSync } from "node:sqlite";

interface AliasMaps {
  idToAlias: Map<string, string>;
  aliasToId: Map<string, string>;
  list: Array<{ student_id: string; alias: string; class: string }>;
}

let cachedMaps: AliasMaps | null = null;

export function invalidateAliasCache() {
  cachedMaps = null;
}

export function getStudentAliasMaps(db: DatabaseSync): AliasMaps {
  if (cachedMaps) return cachedMaps;

  const rows = db
    .prepare(
      `SELECT student_id, MAX(class) as class FROM (
        SELECT student_id, class FROM responses WHERE student_id != ''
        UNION ALL
        SELECT student_id, class FROM student_classes WHERE student_id != ''
        UNION ALL
        SELECT student_id, '' as class FROM misconception_hits WHERE student_id != ''
        UNION ALL
        SELECT student_id, source_class as class FROM cluster_summary WHERE student_id != ''
      )
      GROUP BY student_id
      ORDER BY student_id ASC`
    )
    .all() as Array<{ student_id: string; class: string }>;

  const padLen = rows.length >= 1000 ? 4 : 3;
  const idToAlias = new Map<string, string>();
  const aliasToId = new Map<string, string>();
  const list: Array<{ student_id: string; alias: string; class: string }> = [];

  rows.forEach((r, idx) => {
    const alias = `MHS-${String(idx + 1).padStart(padLen, "0")}`;
    idToAlias.set(r.student_id, alias);
    aliasToId.set(alias.toUpperCase(), r.student_id);
    list.push({ student_id: r.student_id, alias, class: r.class || "" });
  });

  cachedMaps = { idToAlias, aliasToId, list };
  return cachedMaps;
}

export function getMaskedId(db: DatabaseSync, studentId: string): string {
  if (!studentId) return "";
  const { idToAlias } = getStudentAliasMaps(db);
  return idToAlias.get(studentId) || "MHS-???";
}

export function resolveStudentId(db: DatabaseSync, idOrAlias: string): string {
  const trimmed = idOrAlias.trim();
  if (!trimmed) return "";
  const { aliasToId } = getStudentAliasMaps(db);
  return aliasToId.get(trimmed.toUpperCase()) || trimmed;
}
