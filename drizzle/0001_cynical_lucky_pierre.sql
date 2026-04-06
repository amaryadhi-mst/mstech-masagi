CREATE TABLE `badges` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(50) NOT NULL,
	`name` varchar(100) NOT NULL,
	`description` text,
	`icon` varchar(10) NOT NULL,
	`color` varchar(20) DEFAULT '#fbbf24',
	`condition` json,
	`pointsReward` int NOT NULL DEFAULT 50,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `badges_id` PRIMARY KEY(`id`),
	CONSTRAINT `badges_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `exercise_attempts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`exerciseId` int NOT NULL,
	`levelId` int NOT NULL,
	`userAnswer` int NOT NULL,
	`isCorrect` boolean NOT NULL,
	`timeSpentMs` int,
	`pointsEarned` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `exercise_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` int AUTO_INCREMENT NOT NULL,
	`levelId` int NOT NULL,
	`lessonId` int,
	`exerciseType` enum('addition','subtraction','multiplication','division','mixed','story_problem','finger_recognition','comparison') NOT NULL,
	`question` text NOT NULL,
	`operand1` int,
	`operand2` int,
	`operator` varchar(5),
	`correctAnswer` int NOT NULL,
	`options` json,
	`hint` text,
	`storyContext` text,
	`difficulty` enum('easy','medium','hard') DEFAULT 'easy',
	`isAssessment` boolean NOT NULL DEFAULT false,
	`orderIndex` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `exercises_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `extra_exercises` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(200) NOT NULL,
	`subject` varchar(100) NOT NULL DEFAULT 'Matematika',
	`level` varchar(20) DEFAULT 'Semua',
	`question` text NOT NULL,
	`questionType` enum('multiple_choice','essay','true_false','fill_blank') NOT NULL DEFAULT 'multiple_choice',
	`options` json,
	`correctAnswer` text NOT NULL,
	`explanation` text,
	`difficulty` enum('easy','medium','hard') DEFAULT 'easy',
	`addedBy` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `extra_exercises_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lessons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`levelId` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`lessonType` enum('intro','finger_formation','addition','subtraction','multiplication','division','mixed','story_problem','geometry','fraction','measurement','comparison') NOT NULL,
	`content` json,
	`orderIndex` int NOT NULL,
	`pointsReward` int NOT NULL DEFAULT 10,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lessons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `levels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(20) NOT NULL,
	`name` varchar(100) NOT NULL,
	`description` text,
	`targetAge` varchar(50),
	`duration` varchar(50),
	`orderIndex` int NOT NULL,
	`maxNumber` int DEFAULT 10,
	`topics` json,
	`color` varchar(20) DEFAULT '#6366f1',
	`icon` varchar(50) DEFAULT '🖐️',
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `levels_id` PRIMARY KEY(`id`),
	CONSTRAINT `levels_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `other_subject_materials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(200) NOT NULL,
	`subject` varchar(100) NOT NULL,
	`level` varchar(20) DEFAULT 'Semua',
	`content` text NOT NULL,
	`summary` text,
	`tags` json,
	`addedBy` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `other_subject_materials_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `parent_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`parentName` varchar(200) NOT NULL,
	`relationship` enum('Ayah','Ibu','Wali') DEFAULT 'Ibu',
	`phone` varchar(20) NOT NULL,
	`email` varchar(320),
	`occupation` varchar(100),
	`address` text,
	`city` varchar(100),
	`province` varchar(100),
	`institutionName` varchar(200),
	`subscriptionInfo` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `parent_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `parent_profiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `psychotest_questions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category` enum('verbal','numeric','spatial','logical','personality','memory','attention') NOT NULL,
	`question` text NOT NULL,
	`questionType` enum('multiple_choice','true_false','sequence','image_choice') NOT NULL DEFAULT 'multiple_choice',
	`options` json,
	`correctAnswer` text,
	`explanation` text,
	`difficulty` enum('easy','medium','hard') DEFAULT 'easy',
	`timeLimit` int DEFAULT 60,
	`imageUrl` varchar(500),
	`addedBy` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `psychotest_questions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `psychotest_results` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`category` varchar(50) NOT NULL,
	`totalQuestions` int NOT NULL,
	`correctAnswers` int NOT NULL,
	`score` float NOT NULL,
	`timeTakenMs` int,
	`completedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `psychotest_results_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `schools` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`city` varchar(100),
	`province` varchar(100),
	`address` text,
	`partnerCode` varchar(50),
	`managerId` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `schools_id` PRIMARY KEY(`id`),
	CONSTRAINT `schools_partnerCode_unique` UNIQUE(`partnerCode`)
);
--> statement-breakpoint
CREATE TABLE `student_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`fullName` varchar(200) NOT NULL,
	`nickname` varchar(100),
	`birthDate` varchar(20),
	`birthPlace` varchar(100),
	`gender` enum('L','P'),
	`schoolName` varchar(200),
	`schoolLevel` enum('TK','SD','SMP','SMA','Lainnya') DEFAULT 'SD',
	`grade` varchar(20),
	`address` text,
	`city` varchar(100),
	`province` varchar(100),
	`photoUrl` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `student_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `student_profiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `teacher_exercises` (
	`id` int AUTO_INCREMENT NOT NULL,
	`schoolId` int NOT NULL,
	`uploadedBy` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`subject` varchar(100) NOT NULL,
	`gradeLevel` varchar(50),
	`questions` json NOT NULL,
	`totalQuestions` int NOT NULL DEFAULT 0,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`reviewedBy` int,
	`reviewNote` text,
	`reviewedAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teacher_exercises_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teacher_materials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`schoolId` int NOT NULL,
	`uploadedBy` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`subject` varchar(100) NOT NULL,
	`gradeLevel` varchar(50),
	`fileUrl` varchar(1000) NOT NULL,
	`fileType` enum('pdf','ppt','pptx','doc','docx') NOT NULL,
	`fileSize` int,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`reviewedBy` int,
	`reviewNote` text,
	`reviewedAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `teacher_materials_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_badges` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`badgeId` int NOT NULL,
	`earnedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_badges_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_progress` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`levelId` int NOT NULL,
	`status` enum('locked','in_progress','completed') NOT NULL DEFAULT 'locked',
	`lessonsCompleted` int NOT NULL DEFAULT 0,
	`totalLessons` int NOT NULL DEFAULT 0,
	`exercisesCompleted` int NOT NULL DEFAULT 0,
	`correctAnswers` int NOT NULL DEFAULT 0,
	`totalAttempts` int NOT NULL DEFAULT 0,
	`pointsEarned` int NOT NULL DEFAULT 0,
	`assessmentScore` float,
	`assessmentPassed` boolean NOT NULL DEFAULT false,
	`unlockedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_progress_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `videos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`youtubeUrl` varchar(500) NOT NULL,
	`category` varchar(100) NOT NULL DEFAULT 'Metode Jari',
	`level` varchar(20) DEFAULT 'Semua',
	`addedBy` int,
	`viewCount` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `videos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','school_manager','teacher') NOT NULL DEFAULT 'user';--> statement-breakpoint
ALTER TABLE `users` ADD `schoolId` int;--> statement-breakpoint
ALTER TABLE `users` ADD `totalPoints` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `currentLevelId` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `verificationStatus` enum('pending','verified','rejected') DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `subscriptionType` varchar(50) DEFAULT 'trial';--> statement-breakpoint
ALTER TABLE `users` ADD `verifiedAt` timestamp;--> statement-breakpoint
ALTER TABLE `users` ADD `verifiedBy` int;--> statement-breakpoint
ALTER TABLE `users` ADD `verificationNote` text;--> statement-breakpoint
ALTER TABLE `users` ADD `biodataCompleted` boolean DEFAULT false NOT NULL;