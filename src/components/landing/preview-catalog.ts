import "server-only";
import { readFile } from "node:fs/promises";

// Vercel previews intentionally have no privileged database credentials.
// Read the same single-line CSV records used by scripts/import-curriculum.py.
export async function previewChapters(subjects: string[], grade: string, board: string) {
  if (process.env.VERCEL_ENV !== "preview") return null;
  const csv = await readFile(process.cwd() + "/curriculum/topics-bank-2026-27.csv", "utf8");
  const rows = [];
  for (const line of csv.trim().split(/\r?\n/).slice(1)) {
    const cells = Array.from(line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g),
      match => match[1].replace(/^"|"$/g, "").replaceAll('""', '"'));
    if (cells.length !== 14) return null;
    const [, curriculum, level, subject, title, order, year, active] = cells;
    if (year === "2026-27" && active === "TRUE" && curriculum === board && level === grade && subjects.includes(subject)) {
      rows.push({ subject, title, order: Number(order) });
    }
  }
  return rows.sort((a, b) => a.subject.localeCompare(b.subject) || a.order - b.order)
    .map(({ subject, title }) => ({ subject, title }));
}
