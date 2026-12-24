-- DropIndex
DROP INDEX "Application_clubId_status_idx";

-- DropIndex
DROP INDEX "Outbox_createdAt_idx";

-- CreateIndex
CREATE INDEX "Application_clubId_status_createdAt_idx" ON "Application"("clubId", "status", "createdAt");


-- Partial indexes, written by hand: they are not in schema.prisma
-- CreateIndex
CREATE INDEX "Outbox_unpublished_idx" ON "Outbox"("createdAt") WHERE "publishedAt" IS NULL;

-- CreateIndex
CREATE INDEX "Notification_unread_idx" ON "Notification"("userId") WHERE "readAt" IS NULL;
