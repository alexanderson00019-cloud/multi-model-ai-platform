-- AlterEnum
ALTER TYPE "UsageFeature" ADD VALUE 'demo';

-- AlterTable
ALTER TABLE "PlatformSettings" ADD COLUMN     "demoDailyLimit" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "publicDemos" BOOLEAN NOT NULL DEFAULT false;
