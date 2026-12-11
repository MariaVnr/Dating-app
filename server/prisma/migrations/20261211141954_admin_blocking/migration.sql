-- AlterTable
ALTER TABLE "User" ADD COLUMN     "blockComment" TEXT,
ADD COLUMN     "blockReason" "ComplaintReason",
ADD COLUMN     "blockedAt" TIMESTAMP(3),
ADD COLUMN     "blockedUntil" TIMESTAMP(3);
