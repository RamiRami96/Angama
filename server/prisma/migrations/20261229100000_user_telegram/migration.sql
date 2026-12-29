-- A Telegram user has no email and no password.
-- Servers that still run the old code keep working: they always write both, and never read the new columns.

-- Do not queue behind a long transaction: everybody else would wait behind us.
SET LOCAL lock_timeout = '5s';

-- Nothing here reads or rewrites the table, so the strong lock is held for a moment.
ALTER TABLE "User"
    ADD COLUMN "telegramId" BIGINT,
    ADD COLUMN "telegramChatId" BIGINT,
    ADD COLUMN "telegramBlockedAt" TIMESTAMP(3),
    ALTER COLUMN "email" DROP NOT NULL,
    ALTER COLUMN "passwordHash" DROP NOT NULL;
