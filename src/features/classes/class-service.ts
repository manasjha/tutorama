import { createClient } from "@/lib/supabase/server";

import type { ClassSession } from "./class-types";

export async function getClassesForParent(
  parentId: string,
  client?: Awaited<ReturnType<typeof createClient>>,
): Promise<ClassSession[]> {
  const supabase = client ?? await createClient();

  const { data, error } = await supabase
    .from("classes")
    .select("*")
    .eq("parent_id", parentId)
    .order("scheduled_start_at", { ascending: true, nullsFirst: false });

  if (error) {
    throw new Error("Could not load classes");
  }

  return data as ClassSession[];
}

export async function getClassForParent(
  parentId: string,
  classId: string,
): Promise<ClassSession | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("classes")
    .select("*")
    .eq("parent_id", parentId)
    .eq("id", classId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data as ClassSession | null;
}
