-- Search in the clubs list. Triggers and the generated column are written by hand.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- AlterTable
ALTER TABLE "Club"
    ADD COLUMN "searchText" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "searchVector" tsvector GENERATED ALWAYS AS (
        to_tsvector('english'::regconfig, title || ' ' || description)
    ) STORED;

-- "searchText" also holds the host's name. A generated column cannot read another table, so triggers fill it.
CREATE FUNCTION club_fill_search_text() RETURNS trigger AS $$
DECLARE
    host_name TEXT;
BEGIN
    -- FOR SHARE: a rename at the same moment waits, so the old name cannot stay here.
    SELECT name INTO host_name FROM "User" WHERE id = NEW."hostId" FOR SHARE;

    NEW."searchText" := concat_ws(' ', NEW.title, NEW.place, host_name);

    RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER club_fill_search_text
    BEFORE INSERT OR UPDATE OF title, place, "hostId" ON "Club"
    FOR EACH ROW EXECUTE FUNCTION club_fill_search_text();

CREATE FUNCTION user_rename_in_club_search() RETURNS trigger AS $$
BEGIN
    UPDATE "Club" SET "searchText" = concat_ws(' ', title, place, NEW.name) WHERE "hostId" = NEW.id;

    RETURN NULL;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_rename_in_club_search
    AFTER UPDATE OF name ON "User"
    FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name)
    EXECUTE FUNCTION user_rename_in_club_search();

-- Fill the clubs that already exist
UPDATE "Club" c SET "searchText" = concat_ws(' ', c.title, c.place, u.name)
FROM "User" u WHERE u.id = c."hostId";

-- CreateIndex
CREATE INDEX "Club_searchText_idx" ON "Club" USING GIN ("searchText" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Club_searchVector_idx" ON "Club" USING GIN ("searchVector");
