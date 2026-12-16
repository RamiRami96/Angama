-- Interests the app offers at sign-up (client/src/shared/lib/interests.ts).
-- Without these rows the server silently drops the interests a user picks.
INSERT INTO "Interest" (name)
VALUES
  ('English'),
  ('Debate'),
  ('Mafia'),
  ('Book club'),
  ('Public speaking'),
  ('Board games'),
  ('Storytelling'),
  ('Psychology')
ON CONFLICT (name) DO NOTHING;
