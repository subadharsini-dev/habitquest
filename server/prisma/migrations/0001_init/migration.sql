-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ThemeMode" AS ENUM ('SYSTEM', 'LIGHT', 'DARK');

-- CreateEnum
CREATE TYPE "WeekStart" AS ENUM ('MONDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "HabitCategory" AS ENUM ('HEALTH', 'FITNESS', 'LEARNING', 'PRODUCTIVITY', 'PERSONAL_DEV', 'LIFESTYLE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "TrackingType" AS ENUM ('CHECKBOX', 'NUMERIC', 'TIME', 'DURATION', 'LEETCODE');

-- CreateEnum
CREATE TYPE "HabitFrequency" AS ENUM ('DAILY', 'WEEKLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "TimeComparison" AS ENUM ('BEFORE', 'AFTER');

-- CreateEnum
CREATE TYPE "DurationMode" AS ENUM ('MINIMUM', 'MAXIMUM');

-- CreateEnum
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FriendshipStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "DuoChallengeStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAUSED', 'ENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DuoRole" AS ENUM ('CREATOR', 'INVITEE');

-- CreateEnum
CREATE TYPE "DuoMessageKind" AS ENUM ('MESSAGE', 'REACTION', 'REMINDER', 'RESCUE');

-- CreateEnum
CREATE TYPE "GoalMetricType" AS ENUM ('HABIT_DAYS', 'LEETCODE_COUNT', 'STREAK_DAYS', 'CUSTOM');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TransactionSource" AS ENUM ('HABIT', 'DAILY_BONUS', 'WEEKLY_GOAL', 'MONTHLY_GOAL', 'DUO_CHALLENGE', 'ACHIEVEMENT', 'SHOP_PURCHASE');

-- CreateEnum
CREATE TYPE "AchievementScope" AS ENUM ('PERSONAL', 'DUO', 'CODING', 'WELLNESS');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('REMINDER', 'STREAK_RESCUE', 'FRIEND_REQUEST', 'DUO_INVITE', 'DUO_COMPLETED', 'ACHIEVEMENT', 'GOAL');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "friendCode" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "bio" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "totalXp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "coins" INTEGER NOT NULL DEFAULT 50,
    "personalStreakFreezes" INTEGER NOT NULL DEFAULT 1,
    "duoStreakFreezes" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "theme" "ThemeMode" NOT NULL DEFAULT 'SYSTEM',
    "dailyResetTime" TEXT NOT NULL DEFAULT '00:00',
    "weekStart" "WeekStart" NOT NULL DEFAULT 'MONDAY',
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "habitReminders" BOOLEAN NOT NULL DEFAULT true,
    "pendingReminders" BOOLEAN NOT NULL DEFAULT true,
    "weeklyReminders" BOOLEAN NOT NULL DEFAULT true,
    "monthlyReminders" BOOLEAN NOT NULL DEFAULT true,
    "duoReminders" BOOLEAN NOT NULL DEFAULT true,
    "motivationalNotifs" BOOLEAN NOT NULL DEFAULT true,
    "streakRescueAlerts" BOOLEAN NOT NULL DEFAULT true,
    "xpBonusMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "soundEffects" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Habit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "HabitCategory" NOT NULL DEFAULT 'HEALTH',
    "customCategory" TEXT,
    "icon" TEXT NOT NULL DEFAULT 'Sparkles',
    "color" TEXT NOT NULL DEFAULT '#8B70D6',
    "trackingType" "TrackingType" NOT NULL DEFAULT 'CHECKBOX',
    "frequency" "HabitFrequency" NOT NULL DEFAULT 'DAILY',
    "targetValue" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "targetTime" TEXT,
    "timeComparison" "TimeComparison" NOT NULL DEFAULT 'BEFORE',
    "durationMode" "DurationMode" NOT NULL DEFAULT 'MINIMUM',
    "unit" TEXT,
    "reminderTime" TEXT,
    "startDate" TEXT NOT NULL,
    "notes" TEXT,
    "isPaused" BOOLEAN NOT NULL DEFAULT false,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Habit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitSchedule" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "daysOfWeek" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
    "timesPerWeek" INTEGER,

    CONSTRAINT "HabitSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitEntry" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "logicalDate" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "note" TEXT,
    "recordedTime" TEXT,
    "leetcodeNumber" INTEGER,
    "leetcodeTitle" TEXT,
    "leetcodeDifficulty" TEXT,
    "leetcodeTopic" TEXT,
    "leetcodeUrl" TEXT,
    "leetcodeLang" TEXT,
    "leetcodeCode" TEXT,
    "leetcodeApproach" TEXT,
    "clientSyncId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitCompletion" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "logicalDate" TEXT NOT NULL,
    "totalValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "targetValue" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "usedFreeze" BOOLEAN NOT NULL DEFAULT false,
    "xpAwarded" BOOLEAN NOT NULL DEFAULT false,
    "coinsAwarded" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonalStreak" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "habitId" TEXT,
    "streakKey" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "totalCompletedDays" INTEGER NOT NULL DEFAULT 0,
    "lastCompletedDate" TEXT,
    "lastEvaluatedDate" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalStreak_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FriendRequest" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FriendRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Friendship" (
    "id" TEXT NOT NULL,
    "userAId" TEXT NOT NULL,
    "userBId" TEXT NOT NULL,
    "status" "FriendshipStatus" NOT NULL DEFAULT 'ACTIVE',
    "blockedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuoChallenge" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "HabitCategory" NOT NULL DEFAULT 'HEALTH',
    "icon" TEXT NOT NULL DEFAULT 'Users',
    "color" TEXT NOT NULL DEFAULT '#8B70D6',
    "trackingType" "TrackingType" NOT NULL DEFAULT 'CHECKBOX',
    "frequency" "HabitFrequency" NOT NULL DEFAULT 'DAILY',
    "daysOfWeek" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
    "targetValue" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "targetTime" TEXT,
    "timeComparison" "TimeComparison" NOT NULL DEFAULT 'BEFORE',
    "durationMode" "DurationMode" NOT NULL DEFAULT 'MINIMUM',
    "unit" TEXT,
    "startDate" TEXT NOT NULL,
    "dailyDeadline" TEXT NOT NULL DEFAULT '23:59',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "status" "DuoChallengeStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DuoChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuoParticipant" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "DuoRole" NOT NULL DEFAULT 'INVITEE',
    "inviteStatus" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "joinedAt" TIMESTAMP(3),

    CONSTRAINT "DuoParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuoCompletion" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "logicalDate" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "note" TEXT,
    "recordedTime" TEXT,
    "leetcodeInfo" JSONB,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "usedFreeze" BOOLEAN NOT NULL DEFAULT false,
    "clientSyncId" TEXT,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuoCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuoStreak" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "totalSharedDays" INTEGER NOT NULL DEFAULT 0,
    "lastSharedDate" TEXT,
    "lastEvaluatedDate" TEXT,
    "rewardAwardedDates" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DuoStreak_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuoMessage" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "kind" "DuoMessageKind" NOT NULL DEFAULT 'MESSAGE',
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuoMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "habitId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metricType" "GoalMetricType" NOT NULL DEFAULT 'HABIT_DAYS',
    "targetValue" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "weekStartDate" TEXT NOT NULL,
    "weekEndDate" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 60,
    "coinReward" INTEGER NOT NULL DEFAULT 25,
    "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "rewardClaimed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "habitId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metricType" "GoalMetricType" NOT NULL DEFAULT 'HABIT_DAYS',
    "targetValue" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "monthKey" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 180,
    "coinReward" INTEGER NOT NULL DEFAULT 75,
    "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "rewardClaimed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoalProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weeklyGoalId" TEXT,
    "monthlyGoalId" TEXT,
    "logicalDate" TEXT NOT NULL,
    "delta" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "note" TEXT,
    "sourceKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoalProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XPTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "sourceType" "TransactionSource" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XPTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoinTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "sourceType" "TransactionSource" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "scope" "AchievementScope" NOT NULL DEFAULT 'PERSONAL',
    "icon" TEXT NOT NULL DEFAULT 'Trophy',
    "xpReward" INTEGER NOT NULL DEFAULT 50,
    "coinReward" INTEGER NOT NULL DEFAULT 20,
    "conditionType" TEXT NOT NULL,
    "conditionValue" INTEGER NOT NULL,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserAchievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "challengeId" TEXT,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reward" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "costCoins" INTEGER NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'Gift',
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Reward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardPurchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rewardId" TEXT NOT NULL,
    "costCoins" INTEGER NOT NULL,
    "customLabel" TEXT,
    "redeemed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "actionUrl" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_friendCode_key" ON "User"("friendCode");

-- CreateIndex
CREATE INDEX "User_username_idx" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_friendCode_idx" ON "User"("friendCode");

-- CreateIndex
CREATE UNIQUE INDEX "Profile_userId_key" ON "Profile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSettings_userId_key" ON "UserSettings"("userId");

-- CreateIndex
CREATE INDEX "Habit_userId_isArchived_isPaused_idx" ON "Habit"("userId", "isArchived", "isPaused");

-- CreateIndex
CREATE UNIQUE INDEX "HabitSchedule_habitId_key" ON "HabitSchedule"("habitId");

-- CreateIndex
CREATE UNIQUE INDEX "HabitEntry_clientSyncId_key" ON "HabitEntry"("clientSyncId");

-- CreateIndex
CREATE INDEX "HabitEntry_habitId_logicalDate_idx" ON "HabitEntry"("habitId", "logicalDate");

-- CreateIndex
CREATE INDEX "HabitEntry_userId_logicalDate_idx" ON "HabitEntry"("userId", "logicalDate");

-- CreateIndex
CREATE INDEX "HabitCompletion_userId_logicalDate_completed_idx" ON "HabitCompletion"("userId", "logicalDate", "completed");

-- CreateIndex
CREATE UNIQUE INDEX "HabitCompletion_habitId_logicalDate_key" ON "HabitCompletion"("habitId", "logicalDate");

-- CreateIndex
CREATE INDEX "PersonalStreak_userId_idx" ON "PersonalStreak"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonalStreak_userId_streakKey_key" ON "PersonalStreak"("userId", "streakKey");

-- CreateIndex
CREATE INDEX "FriendRequest_receiverId_status_idx" ON "FriendRequest"("receiverId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FriendRequest_senderId_receiverId_key" ON "FriendRequest"("senderId", "receiverId");

-- CreateIndex
CREATE INDEX "Friendship_userAId_status_idx" ON "Friendship"("userAId", "status");

-- CreateIndex
CREATE INDEX "Friendship_userBId_status_idx" ON "Friendship"("userBId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_userAId_userBId_key" ON "Friendship"("userAId", "userBId");

-- CreateIndex
CREATE INDEX "DuoChallenge_status_idx" ON "DuoChallenge"("status");

-- CreateIndex
CREATE INDEX "DuoParticipant_userId_inviteStatus_idx" ON "DuoParticipant"("userId", "inviteStatus");

-- CreateIndex
CREATE UNIQUE INDEX "DuoParticipant_challengeId_userId_key" ON "DuoParticipant"("challengeId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "DuoCompletion_clientSyncId_key" ON "DuoCompletion"("clientSyncId");

-- CreateIndex
CREATE INDEX "DuoCompletion_challengeId_logicalDate_idx" ON "DuoCompletion"("challengeId", "logicalDate");

-- CreateIndex
CREATE UNIQUE INDEX "DuoCompletion_challengeId_userId_logicalDate_key" ON "DuoCompletion"("challengeId", "userId", "logicalDate");

-- CreateIndex
CREATE UNIQUE INDEX "DuoStreak_challengeId_key" ON "DuoStreak"("challengeId");

-- CreateIndex
CREATE INDEX "DuoMessage_challengeId_createdAt_idx" ON "DuoMessage"("challengeId", "createdAt");

-- CreateIndex
CREATE INDEX "WeeklyGoal_userId_status_idx" ON "WeeklyGoal"("userId", "status");

-- CreateIndex
CREATE INDEX "MonthlyGoal_userId_status_idx" ON "MonthlyGoal"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GoalProgress_sourceKey_key" ON "GoalProgress"("sourceKey");

-- CreateIndex
CREATE INDEX "GoalProgress_userId_logicalDate_idx" ON "GoalProgress"("userId", "logicalDate");

-- CreateIndex
CREATE UNIQUE INDEX "XPTransaction_idempotencyKey_key" ON "XPTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "XPTransaction_userId_createdAt_idx" ON "XPTransaction"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoinTransaction_idempotencyKey_key" ON "CoinTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CoinTransaction_userId_createdAt_idx" ON "CoinTransaction"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_code_key" ON "Achievement"("code");

-- CreateIndex
CREATE INDEX "UserAchievement_userId_idx" ON "UserAchievement"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAchievement_userId_achievementId_key" ON "UserAchievement"("userId", "achievementId");

-- CreateIndex
CREATE UNIQUE INDEX "Reward_code_key" ON "Reward"("code");

-- CreateIndex
CREATE INDEX "RewardPurchase_userId_createdAt_idx" ON "RewardPurchase"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSettings" ADD CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitSchedule" ADD CONSTRAINT "HabitSchedule_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitEntry" ADD CONSTRAINT "HabitEntry_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitEntry" ADD CONSTRAINT "HabitEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCompletion" ADD CONSTRAINT "HabitCompletion_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitCompletion" ADD CONSTRAINT "HabitCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalStreak" ADD CONSTRAINT "PersonalStreak_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalStreak" ADD CONSTRAINT "PersonalStreak_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userAId_fkey" FOREIGN KEY ("userAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userBId_fkey" FOREIGN KEY ("userBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoChallenge" ADD CONSTRAINT "DuoChallenge_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoParticipant" ADD CONSTRAINT "DuoParticipant_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "DuoChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoParticipant" ADD CONSTRAINT "DuoParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoCompletion" ADD CONSTRAINT "DuoCompletion_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "DuoChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoCompletion" ADD CONSTRAINT "DuoCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoStreak" ADD CONSTRAINT "DuoStreak_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "DuoChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoMessage" ADD CONSTRAINT "DuoMessage_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "DuoChallenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuoMessage" ADD CONSTRAINT "DuoMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyGoal" ADD CONSTRAINT "WeeklyGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyGoal" ADD CONSTRAINT "WeeklyGoal_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyGoal" ADD CONSTRAINT "MonthlyGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyGoal" ADD CONSTRAINT "MonthlyGoal_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalProgress" ADD CONSTRAINT "GoalProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalProgress" ADD CONSTRAINT "GoalProgress_weeklyGoalId_fkey" FOREIGN KEY ("weeklyGoalId") REFERENCES "WeeklyGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalProgress" ADD CONSTRAINT "GoalProgress_monthlyGoalId_fkey" FOREIGN KEY ("monthlyGoalId") REFERENCES "MonthlyGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XPTransaction" ADD CONSTRAINT "XPTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoinTransaction" ADD CONSTRAINT "CoinTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardPurchase" ADD CONSTRAINT "RewardPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardPurchase" ADD CONSTRAINT "RewardPurchase_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "Reward"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

