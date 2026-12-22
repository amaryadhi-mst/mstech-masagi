import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  boolean,
  json,
  float,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "school_manager", "teacher"]).default("user").notNull(),
  schoolId: int("schoolId"),
  totalPoints: int("totalPoints").default(0).notNull(),
  currentLevelId: int("currentLevelId").default(1).notNull(),
  verificationStatus: mysqlEnum("verificationStatus", ["pending", "verified", "rejected"]).default("pending").notNull(),
  subscriptionType: varchar("subscriptionType", { length: 50 }).default("trial"),
  verifiedAt: timestamp("verifiedAt"),
  verifiedBy: int("verifiedBy"),
  verificationNote: text("verificationNote"),
  biodataCompleted: boolean("biodataCompleted").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const levels = mysqlTable("levels", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  targetAge: varchar("targetAge", { length: 50 }),
  duration: varchar("duration", { length: 50 }),
  orderIndex: int("orderIndex").notNull(),
  maxNumber: int("maxNumber").default(10),
  topics: json("topics"),
  color: varchar("color", { length: 20 }).default("#6366f1"),
  icon: varchar("icon", { length: 50 }).default("🖐️"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Level = typeof levels.$inferSelect;

export const lessons = mysqlTable("lessons", {
  id: int("id").autoincrement().primaryKey(),
  levelId: int("levelId").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  lessonType: mysqlEnum("lessonType", [
    "intro", "finger_formation", "addition", "subtraction",
    "multiplication", "division", "mixed", "story_problem",
    "geometry", "fraction", "measurement", "comparison",
  ]).notNull(),
  content: json("content"),
  orderIndex: int("orderIndex").notNull(),
  pointsReward: int("pointsReward").default(10).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Lesson = typeof lessons.$inferSelect;

export const exercises = mysqlTable("exercises", {
  id: int("id").autoincrement().primaryKey(),
  levelId: int("levelId").notNull(),
  lessonId: int("lessonId"),
  exerciseType: mysqlEnum("exerciseType", [
    "addition", "subtraction", "multiplication", "division",
    "mixed", "story_problem", "finger_recognition", "comparison",
  ]).notNull(),
  question: text("question").notNull(),
  operand1: int("operand1"),
  operand2: int("operand2"),
  operator: varchar("operator", { length: 5 }),
  correctAnswer: int("correctAnswer").notNull(),
  options: json("options"),
  hint: text("hint"),
  storyContext: text("storyContext"),
  difficulty: mysqlEnum("difficulty", ["easy", "medium", "hard"]).default("easy"),
  isAssessment: boolean("isAssessment").default(false).notNull(),
  orderIndex: int("orderIndex").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Exercise = typeof exercises.$inferSelect;

export const userProgress = mysqlTable("user_progress", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  levelId: int("levelId").notNull(),
  status: mysqlEnum("status", ["locked", "in_progress", "completed"]).default("locked").notNull(),
  lessonsCompleted: int("lessonsCompleted").default(0).notNull(),
  totalLessons: int("totalLessons").default(0).notNull(),
  exercisesCompleted: int("exercisesCompleted").default(0).notNull(),
  correctAnswers: int("correctAnswers").default(0).notNull(),
  totalAttempts: int("totalAttempts").default(0).notNull(),
  pointsEarned: int("pointsEarned").default(0).notNull(),
  assessmentScore: float("assessmentScore"),
  assessmentPassed: boolean("assessmentPassed").default(false).notNull(),
  unlockedAt: timestamp("unlockedAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type UserProgress = typeof userProgress.$inferSelect;

export const exerciseAttempts = mysqlTable("exercise_attempts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  exerciseId: int("exerciseId").notNull(),
  levelId: int("levelId").notNull(),
  userAnswer: int("userAnswer").notNull(),
  isCorrect: boolean("isCorrect").notNull(),
  timeSpentMs: int("timeSpentMs"),
  pointsEarned: int("pointsEarned").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ExerciseAttempt = typeof exerciseAttempts.$inferSelect;

export const badges = mysqlTable("badges", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  icon: varchar("icon", { length: 10 }).notNull(),
  color: varchar("color", { length: 20 }).default("#fbbf24"),
  condition: json("condition"),
  pointsReward: int("pointsReward").default(50).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Badge = typeof badges.$inferSelect;

export const userBadges = mysqlTable("user_badges", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  badgeId: int("badgeId").notNull(),
  earnedAt: timestamp("earnedAt").defaultNow().notNull(),
});

export type UserBadge = typeof userBadges.$inferSelect;

export const videos = mysqlTable("videos", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  youtubeUrl: varchar("youtubeUrl", { length: 500 }).notNull(),
  category: varchar("category", { length: 100 }).default("Metode Jari").notNull(),
  level: varchar("level", { length: 20 }).default("Semua"),
  addedBy: int("addedBy"),
  viewCount: int("viewCount").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Video = typeof videos.$inferSelect;

export const extraExercises = mysqlTable("extra_exercises", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  subject: varchar("subject", { length: 100 }).default("Matematika").notNull(),
  level: varchar("level", { length: 20 }).default("Semua"),
  question: text("question").notNull(),
  questionType: mysqlEnum("questionType", ["multiple_choice", "essay", "true_false", "fill_blank"]).default("multiple_choice").notNull(),
  options: json("options"),
  correctAnswer: text("correctAnswer").notNull(),
  explanation: text("explanation"),
  difficulty: mysqlEnum("difficulty", ["easy", "medium", "hard"]).default("easy"),
  addedBy: int("addedBy"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type ExtraExercise = typeof extraExercises.$inferSelect;

export const otherSubjectMaterials = mysqlTable("other_subject_materials", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  level: varchar("level", { length: 20 }).default("Semua"),
  content: text("content").notNull(),
  summary: text("summary"),
  tags: json("tags"),
  addedBy: int("addedBy"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type OtherSubjectMaterial = typeof otherSubjectMaterials.$inferSelect;

export const psychotestQuestions = mysqlTable("psychotest_questions", {
  id: int("id").autoincrement().primaryKey(),
  category: mysqlEnum("category", ["verbal", "numeric", "spatial", "logical", "personality", "memory", "attention"]).notNull(),
  question: text("question").notNull(),
  questionType: mysqlEnum("questionType", ["multiple_choice", "true_false", "sequence", "image_choice"]).default("multiple_choice").notNull(),
  options: json("options"),
  correctAnswer: text("correctAnswer"),
  explanation: text("explanation"),
  difficulty: mysqlEnum("difficulty", ["easy", "medium", "hard"]).default("easy"),
  timeLimit: int("timeLimit").default(60),
  imageUrl: varchar("imageUrl", { length: 500 }),
  addedBy: int("addedBy"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type PsychotestQuestion = typeof psychotestQuestions.$inferSelect;

export const psychotestResults = mysqlTable("psychotest_results", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  category: varchar("category", { length: 50 }).notNull(),
  totalQuestions: int("totalQuestions").notNull(),
  correctAnswers: int("correctAnswers").notNull(),
  score: float("score").notNull(),
  timeTakenMs: int("timeTakenMs"),
  completedAt: timestamp("completedAt").defaultNow().notNull(),
});
export type PsychotestResult = typeof psychotestResults.$inferSelect;

export const studentProfiles = mysqlTable("student_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  fullName: varchar("fullName", { length: 200 }).notNull(),
  nickname: varchar("nickname", { length: 100 }),
  birthDate: varchar("birthDate", { length: 20 }),
  birthPlace: varchar("birthPlace", { length: 100 }),
  gender: mysqlEnum("gender", ["L", "P"]),
  schoolName: varchar("schoolName", { length: 200 }),
  schoolLevel: mysqlEnum("schoolLevel", ["TK", "SD", "SMP", "SMA", "Lainnya"]).default("SD"),
  grade: varchar("grade", { length: 20 }),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  province: varchar("province", { length: 100 }),
  photoUrl: varchar("photoUrl", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StudentProfile = typeof studentProfiles.$inferSelect;

export const parentProfiles = mysqlTable("parent_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  parentName: varchar("parentName", { length: 200 }).notNull(),
  relationship: mysqlEnum("relationship", ["Ayah", "Ibu", "Wali"]).default("Ibu"),
  phone: varchar("phone", { length: 20 }).notNull(),
  email: varchar("email", { length: 320 }),
  occupation: varchar("occupation", { length: 100 }),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  province: varchar("province", { length: 100 }),
  institutionName: varchar("institutionName", { length: 200 }),
  subscriptionInfo: text("subscriptionInfo"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ParentProfile = typeof parentProfiles.$inferSelect;

export const schools = mysqlTable("schools", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  city: varchar("city", { length: 100 }),
  province: varchar("province", { length: 100 }),
  address: text("address"),
  partnerCode: varchar("partnerCode", { length: 50 }).unique(),
  managerId: int("managerId"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type School = typeof schools.$inferSelect;

export const teacherMaterials = mysqlTable("teacher_materials", {
  id: int("id").autoincrement().primaryKey(),
  schoolId: int("schoolId").notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  subject: varchar("subject", { length: 100 }).notNull(),
  gradeLevel: varchar("gradeLevel", { length: 50 }),
  fileUrl: varchar("fileUrl", { length: 1000 }).notNull(),
  fileType: mysqlEnum("fileType", ["pdf", "ppt", "pptx", "doc", "docx"]).notNull(),
  fileSize: int("fileSize"),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  reviewedBy: int("reviewedBy"),
  reviewNote: text("reviewNote"),
  reviewedAt: timestamp("reviewedAt"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TeacherMaterial = typeof teacherMaterials.$inferSelect;

export const teacherExercises = mysqlTable("teacher_exercises", {
  id: int("id").autoincrement().primaryKey(),
  schoolId: int("schoolId").notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  subject: varchar("subject", { length: 100 }).notNull(),
  gradeLevel: varchar("gradeLevel", { length: 50 }),
  questions: json("questions").notNull(),
  totalQuestions: int("totalQuestions").default(0).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  reviewedBy: int("reviewedBy"),
  reviewNote: text("reviewNote"),
  reviewedAt: timestamp("reviewedAt"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TeacherExercise = typeof teacherExercises.$inferSelect;

// Billing / subscription access tables (see docs/langganan).
export * from "./billingSchema";
