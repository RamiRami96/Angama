SET LOCAL lock_timeout = '5s';

-- Reads the whole table, but the app can read and write meanwhile. ATTACH PARTITION then trusts the check.
ALTER TABLE "Notification" VALIDATE CONSTRAINT "Notification_legacy_check";
