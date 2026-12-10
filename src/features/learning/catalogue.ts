import { debate, type Preference } from "./options";

export type SubjectCatalogue = Record<string, string[]>;

export function curriculumSubjects(catalogue: SubjectCatalogue, board: string, grade: string) {
  return catalogue[`${board}:${grade}`] ?? [];
}

export function adaptPreferences(preferences: Preference[], available: string[]) {
  const compatible = new Map<string, Preference>();
  if (available.length === 0) return [];
  for (const preference of preferences) {
    const subject = preference.subject === "Maths" ? "Mathematics"
      : preference.subject === "SST" ? "Social Science" : preference.subject;
    if ((available.includes(subject) || subject === debate) &&
      (!compatible.has(subject) || subject === preference.subject)) {
      compatible.set(subject, { ...preference, subject });
    }
  }
  return [...compatible.values()];
}
