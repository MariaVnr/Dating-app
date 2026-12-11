-- Причина скарги: рядок -> enum ComplaintReason (FR-17)
CREATE TYPE "ComplaintReason" AS ENUM ('FAKE_PROFILE', 'OFFENSIVE_MESSAGES', 'INAPPROPRIATE_CONTENT', 'SPAM', 'OTHER');

-- USING перетворює наявні значення замість видалення колонки
ALTER TABLE "Complaint" ALTER COLUMN "reason" TYPE "ComplaintReason" USING "reason"::"ComplaintReason";
