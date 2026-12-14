# Lumen

A cinematic streaming-platform application for content you own or are licensed to distribute. It includes route-based discovery, members and profiles, watchlists, playback progress, seasons and episodes, and a relational admin Studio.

## Run locally

1. Install Node.js 22 or newer.
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env` and set a unique `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
4. Start the frontend and API: `npm run dev`
5. Open the Vite URL printed in the terminal (usually `http://localhost:5173`). Sign in with the admin credentials to open **Studio**.

SQLite data is created in `.data/lumen.sqlite` locally. Render configuration declares a persistent `/var/data` disk and requires `DATABASE_FILE=/var/data/lumen.sqlite`. Local development uses ephemeral storage unless `DATABASE_FILE` points to a durable volume.

## What’s included

- Browse, search, and filter movie/series catalog titles.
- Register, sign in/out, edit a profile, and save titles to My List.
- Admin dashboard with catalog/member counts and create, edit, feature, and delete actions.
- Playback for an administrator-provided video URL, shown in the browser’s native player.
- Session cookies are HTTP-only and same-site; account passwords are hashed with bcrypt.

In Studio, add poster and backdrop image URLs and (optionally) a playback URL from a video host/CDN you control. The sample catalog is illustrative and has no playable media. For a production service, connect a licensed streaming provider (for example, Mux), object storage, signed playback URLs, payment/subscription handling, rate limiting, email verification, and operational monitoring before launch. This starter is not a content hosting or DRM system.

## Production build

```sh
npm run build
NODE_ENV=production npm start
```

Set the environment values in `.env` or your hosting provider’s secret manager before production startup. Never use the example credentials or development session secret in a deployed service.
