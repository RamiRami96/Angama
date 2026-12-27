-- The primary key of a partitioned table must contain the partition column.
CREATE UNIQUE INDEX CONCURRENTLY "Notification_legacy_pkey" ON "Notification" ("id", "createdAt");
