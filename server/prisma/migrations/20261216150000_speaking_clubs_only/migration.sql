-- The app is only for speaking clubs, so social games are removed.

-- Their applications and interest links are deleted by ON DELETE CASCADE.
DELETE FROM "Club" WHERE "type" = 'game';

ALTER TABLE "Club" DROP COLUMN "type";
DROP TYPE "ClubType";

-- Also removes these interests from the users who picked them.
DELETE FROM "Interest" WHERE name IN ('Mafia', 'Board games');
