-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "importanceDistance" INTEGER NOT NULL DEFAULT 40,
ADD COLUMN     "importanceGoal" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "importanceInterests" INTEGER NOT NULL DEFAULT 70;

-- CreateTable
CREATE TABLE "RecommendationQueueItem" (
    "userId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "explore" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationQueueItem_pkey" PRIMARY KEY ("userId","candidateId")
);

-- CreateIndex
CREATE INDEX "RecommendationQueueItem_userId_position_idx" ON "RecommendationQueueItem"("userId", "position");

-- AddForeignKey
ALTER TABLE "RecommendationQueueItem" ADD CONSTRAINT "RecommendationQueueItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationQueueItem" ADD CONSTRAINT "RecommendationQueueItem_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
