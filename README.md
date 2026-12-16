# äñgämä

Mobile app for speaking clubs and social games (Mafia, Werewolf, board games).
React Native + Expo (managed), Expo Router, NativeWind, TanStack Query, React Hook Form + Zod.

## Setup

Start the server first, then the app.

### Server

You need Node.js 24, pnpm and a running PostgreSQL (for example Postgres.app).

```bash
cd server
pnpm install
cp .env.example .env               # then set your database user, password and port
pnpm exec prisma migrate deploy    # creates the database and tables, adds the interests
pnpm exec prisma generate          # builds the Prisma client
pnpm start:dev                     # http://localhost:3000
```

Run `migrate deploy` and `generate` again after you pull new migrations or change the schema.

Other commands: `pnpm test` (Vitest), `pnpm lint`, `pnpm build`.

### App

```bash
cd client
npm install
cp .env.example .env     # then edit if needed
npx expo start           # press i for the iOS simulator
```

Other commands: `npm test` (Jest), `npm run typecheck` (tsc).

## Environment variables

| File | Variable | Meaning |
| --- | --- | --- |
| `server/.env` | `DATABASE_URL` | PostgreSQL connection string |
| `server/.env` | `JWT_SECRET` | Secret that signs login tokens |
| `server/.env` | `PUBLIC_URL` | Base address saved in photo links |
| `server/.env` | `PORT` | Server port, 3000 by default |
| `client/.env` | `EXPO_PUBLIC_API_URL` | Base URL of the server, for example `http://localhost:3000` |

On a real phone, `localhost` means the phone itself. Put your computer's IP address in
`PUBLIC_URL` and `EXPO_PUBLIC_API_URL`.

## Folder map (Feature-Sliced Design)

A layer imports only from layers below it. Slices on one layer never import each other.
Each slice exposes only `index.ts`. Segments: `ui/`, `model/` (hooks, Zod schemas), `lib/` (pure functions).

```
app/             Expo Router routes. Thin: each file re-exports a page or layout
src/
  app/           providers (Query, Toast, Auth), root layout, route guard, global.css
  pages/         screen layout only
  widgets/       blocks made of entities and features
  features/      one user action: form, mutation hook, schema
  entities/      data types, key factories, query hooks, small helpers
  shared/
    api/         fetch client, token storage, endpoint functions, API types
    ui/          Screen, GlassCard, Button, Chip, Toast, Skeleton ...
    lib/         toggleItem, form error helpers, shared Zod field rules
    config/      env values
    theme/       tokens.js (colors, radii, font sizes), the only place with them
```

Why `app/` and `src/app/` both exist: Expo Router reads routes from `app/` (set in `app.json`),
and FSD's top layer is `src/app/`.

## Notes

- Routes: `(auth)` sign-up and log-in; `(tabs)` clubs, host and profile; stack screens
  `club/[id]`, `club/[id]/apply`, `edit-profile`, `requests`, `going`.
- The Host tab opens Create club, or the host view of your club if you already host one.
- Toasts: `ToastProvider` is mounted in `src/app/providers`, but it lives in `shared/ui`
  so features can call `useToast()` (a lower layer cannot import from `app`).
- Offline: NetInfo feeds TanStack's `onlineManager`. Screens show a red "No internet connection"
  banner, and queries fail fast so lists show "Couldn't load ..." with Try again.
- Reduced motion: every animation checks `useReducedMotion()`.

## Tests

`npm test` covers the pure helpers (`getClubViewMode`, `getSeatsText`, date formatting, `toggleItem`,
form error helpers, filter and create-club mapping) and the Zod schemas.

## Changing the palette

Edit `src/shared/theme/tokens.js`. Tailwind and the TypeScript code both read it.
