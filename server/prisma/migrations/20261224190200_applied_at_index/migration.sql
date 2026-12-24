-- CONCURRENTLY does not block writes. It cannot run in a transaction, so it must stay the only statement here.
-- If it fails, it leaves an INVALID index: drop that one before you try again.
CREATE INDEX CONCURRENTLY "Application_clubId_status_appliedAt_idx" ON "Application"("clubId", "status", "appliedAt");
