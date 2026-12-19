-- ============================================================
-- Enum types
-- ============================================================

CREATE TYPE "ClubType" AS ENUM ('speaking', 'game');
CREATE TYPE "ApplicationStatus" AS ENUM ('pending', 'approved', 'declined');


-- ============================================================
-- Tables
-- ============================================================

CREATE TABLE "User" (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name           TEXT         NOT NULL,
    email          TEXT         NOT NULL UNIQUE,
    "passwordHash" TEXT         NOT NULL,
    city           TEXT         NOT NULL DEFAULT '',
    "avatarUrl"    TEXT,
    "createdAt"    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE "Club" (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    "hostId"       UUID         NOT NULL UNIQUE REFERENCES "User"(id) ON DELETE CASCADE,
    type           "ClubType"   NOT NULL,
    title          TEXT         NOT NULL,
    description    TEXT         NOT NULL,
    "startsAt"     TIMESTAMPTZ  NOT NULL,
    "durationMin"  INTEGER      NOT NULL CHECK ("durationMin" > 0),
    place          TEXT         NOT NULL,
    language       TEXT         NOT NULL,
    level          TEXT         NOT NULL DEFAULT 'All levels',
    "seatsTotal"   INTEGER      NOT NULL CHECK ("seatsTotal" > 0),
    "createdAt"    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE "Interest" (
    id    SERIAL  PRIMARY KEY,
    name  TEXT    NOT NULL UNIQUE
);

CREATE TABLE "Application" (
    id            UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId"      UUID                 NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "clubId"      UUID                 NOT NULL REFERENCES "Club"(id) ON DELETE CASCADE,
    message       TEXT                 NOT NULL,
    status        "ApplicationStatus"  NOT NULL DEFAULT 'pending',
    "createdAt"   TIMESTAMPTZ          NOT NULL DEFAULT now(),
    "reviewedAt"  TIMESTAMPTZ,
    UNIQUE ("userId", "clubId")
);

-- Only the SHA-256 hash of a refresh token is stored, never the token itself.
CREATE TABLE "RefreshToken" (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId"       UUID         NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "tokenHash"    TEXT         NOT NULL UNIQUE,
    "expiresAt"    TIMESTAMPTZ  NOT NULL,
    "revokedAt"    TIMESTAMPTZ,
    "createdAt"    TIMESTAMPTZ  NOT NULL DEFAULT now()
);


-- ============================================================
-- Join tables (many-to-many)
-- ============================================================

CREATE TABLE "UserInterest" (
    "userId"      UUID     NOT NULL REFERENCES "User"(id)     ON DELETE CASCADE,
    "interestId"  INTEGER  NOT NULL REFERENCES "Interest"(id) ON DELETE CASCADE,
    PRIMARY KEY ("userId", "interestId")
);

CREATE TABLE "ClubInterest" (
    "clubId"      UUID     NOT NULL REFERENCES "Club"(id)     ON DELETE CASCADE,
    "interestId"  INTEGER  NOT NULL REFERENCES "Interest"(id) ON DELETE CASCADE,
    PRIMARY KEY ("clubId", "interestId")
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX ON "Club" ("startsAt");
CREATE INDEX ON "Application" ("clubId", status);
CREATE INDEX ON "Application" ("userId", status);
CREATE INDEX ON "RefreshToken" ("userId");
