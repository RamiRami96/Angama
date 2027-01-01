-- Removes what only the mobile app used. Only a backup can bring this data back: see docs/telegram/runbook.md.
-- Servers older than ded610d break here.
-- All of it happens, or nothing: Prisma sends this file as one transaction.
SET LOCAL lock_timeout = '5s';

-- "User" first, like deleting a user does, so the two cannot deadlock.
LOCK TABLE "User" IN ACCESS EXCLUSIVE MODE;

DROP FUNCTION notification_partitions(TIMESTAMP);
DROP TABLE "Notification"; -- with all its partitions
DROP TABLE "PushToken";
DROP TABLE "RefreshToken";
DROP TABLE "EmailToken";
DROP TYPE "EmailTokenType";

-- Nobody can use these accounts without the app. Their clubs, and all requests from them and to them, go too.
DELETE FROM "User" WHERE "telegramId" IS NULL;

-- Also drops the indexes User_email_key and User_email_lower_key
ALTER TABLE "User"
    DROP COLUMN "email",
    DROP COLUMN "passwordHash",
    DROP COLUMN "emailVerifiedAt",
    DROP COLUMN "avatarUrl";
