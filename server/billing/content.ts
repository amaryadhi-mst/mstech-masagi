import { eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  extraExercises,
  lessons,
  levels,
  otherSubjectMaterials,
  teacherExercises,
  teacherMaterials,
  users,
  videos,
} from "../../drizzle/schema";
import type { BillingResourceType } from "../../drizzle/billingSchema";

async function existsById(table: any, id: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  return rows.length > 0;
}

/** Apakah resource konten yang akan dijadikan cakupan produk benar-benar ada. */
export async function billingResourceExists(
  resourceType: BillingResourceType,
  resourceId: number,
): Promise<boolean> {
  switch (resourceType) {
    case "all":
      return resourceId === 0;
    case "level":
    case "assessment":
      // Ujian pada aplikasi ini disimpan per level (exercises.isAssessment).
      return existsById(levels, resourceId);
    case "lesson":
      return existsById(lessons, resourceId);
    case "video":
      return existsById(videos, resourceId);
    case "material":
      return existsById(teacherMaterials, resourceId);
    case "extra_exercise":
      return existsById(extraExercises, resourceId);
    case "other_subject":
      return existsById(otherSubjectMaterials, resourceId);
    case "teacher_exercise":
      return existsById(teacherExercises, resourceId);
    default:
      return false;
  }
}

export async function billingLessonLevelId(
  lessonId: number,
): Promise<number | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({ levelId: lessons.levelId })
    .from(lessons)
    .where(eq(lessons.id, lessonId))
    .limit(1);
  return rows[0]?.levelId ?? null;
}

export async function billingUserExists(userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows.length > 0;
}

export async function billingUserSummary(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}
