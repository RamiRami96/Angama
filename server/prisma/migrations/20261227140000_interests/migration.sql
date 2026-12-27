-- The interests the app offers (client/src/shared/lib/interests.ts). The API ignores names that are not in this table,
-- so in a new database nobody could save an interest.
INSERT INTO "Interest" (name)
VALUES ('English'), ('Debate'), ('Mafia'), ('Book club'), ('Public speaking'), ('Board games'), ('Storytelling'), ('Psychology')
ON CONFLICT (name) DO NOTHING;
