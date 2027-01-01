import { existsSync } from 'node:fs';
import pg from 'pg';

const USAGE = `Usage: pnpm sample-clubs [--remove]
Adds sample clubs for local testing, or replaces the ones it added before. --remove only deletes them.`;

const HOUR = 60 * 60 * 1000;
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

if (existsSync('.env')) process.loadEnvFile();

// One user can host one club, so every club has its own host.
const clubs = Array.from({ length: 25 }, (_, i) => {
    const game = i % 3 === 2;

    return {
        type: game ? 'game' : 'speaking',
        title: `${game ? 'Mafia night' : 'Speaking club'} ${i + 1}`,
        interest: game ? 'Mafia' : 'English',
        description: game ? 'We play and explain the rules to new players.' : 'We talk about a new topic every time.',
        startsAt: new Date(Date.now() + (i + 1) * 12 * HOUR),
        durationMin: [60, 90, 120][i % 3],
        place: i % 2 ? 'Abay Avenue 10' : 'Online',
        language: ['English', 'Russian', 'English', 'Kazakh'][i % 4],
        seatsTotal: i % 5 === 4 ? 2 : 8,
        members: i % 5 === 4 ? 2 : i % 4, // every fifth club is full
    };
});

const args = process.argv.slice(2);
let db;

try {
    if (args.some((arg) => arg !== '--remove')) throw new Error(USAGE);
    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first');
    if (!LOCAL.includes(new URL(process.env.DATABASE_URL).hostname)) throw new Error('This script is only for a database on this computer');

    db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query('BEGIN');
    await db.query(`DELETE FROM "User" WHERE id LIKE 'sample-user-%'`); // their clubs and requests go with them

    if (!args.length) {
        for (const [i, { interest }] of clubs.entries()) {
            await db.query('INSERT INTO "User" (id, name) VALUES ($1, $2)', [`sample-user-${i}`, `Sample host ${i + 1}`]);
            await db.query('INSERT INTO "_InterestToUser" ("A", "B") SELECT id, $1 FROM "Interest" WHERE name = $2', [`sample-user-${i}`, interest]);
        }

        for (const [i, club] of clubs.entries()) {
            await db.query(
                `INSERT INTO "Club" (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [`sample-club-${i}`, `sample-user-${i}`, club.type, club.title, club.description, club.startsAt.toISOString(),
                    club.durationMin, club.place, club.language, club.seatsTotal],
            );

            await db.query('INSERT INTO "_ClubToInterest" ("A", "B") SELECT $1, id FROM "Interest" WHERE name = $2', [`sample-club-${i}`, club.interest]);

            for (let n = 1; n <= club.members; n++) {
                await db.query(
                    `INSERT INTO "Application" (id, "userId", "clubId", message, status) VALUES (gen_random_uuid(), $1, $2, '', 'approved')`,
                    [`sample-user-${(i + n) % clubs.length}`, `sample-club-${i}`],
                );
            }
        }
    }

    await db.query('COMMIT');
    console.log(`${args.length ? 'The sample clubs are removed' : `Added ${clubs.length} sample clubs`}. The bot shows the change after 30 seconds at most`);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db?.end();
}
