# Lumen

A cinematic streaming-platform prototype for content you own or are licensed to distribute. Lumen includes a member catalog, profiles, watchlists, playback progress, movie and series pages, episodes, and an administrator Studio.

## Run locally

1. Install Node.js 22.13 or newer and run `npm install`.
2. Copy `.env.example` to `.env`; configure a unique `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
3. Run `npm run dev` and open the Vite URL printed in the terminal (usually `http://localhost:5173`).
4. Sign in with the configured administrator credentials to use Studio.

Local development uses SQLite at `.data/lumen.sqlite` when `DATABASE_URL` is not set. Production requires Supabase PostgreSQL through the server-only `DATABASE_URL` environment variable and a `SESSION_SECRET` of at least 32 characters. The Render service is kept on its free instance plan and does not attach a paid persistent disk; account, profile, session, watchlist, catalog, and playback-progress records live in Supabase instead of Render's temporary filesystem.

The ordered SQL schema migrations are in `supabase/migrations/`. They create the account/session and application tables, enable row-level security, and align the schema with the app's SQLite-compatible integer flags and nullable movie progress. The current Supabase project already has these migrations applied. For a new Supabase project, apply the migration files in timestamp order before deploying the app. Do not expose the database connection string in browser code or commit it to the repository.

At startup, `npm start` runs `scripts/migrate-sqlite-to-postgres.mjs` before the server. If a legacy SQLite file is available at `DATABASE_FILE` (or `/var/data/lumen.sqlite`), the script imports it once into an empty Supabase database and records an idempotency marker. It refuses to merge into non-empty target tables. The legacy file must actually be available to the running instance; a Render free instance's local filesystem is not durable, so do not rely on it as the long-term database.

## Discord communications integration

The Discord server chat uses a server-side bot token and a configured channel ID. Personal Discord account linking is a separate OAuth2 user authorization flow. Configure `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` on the server; register `https://lumen-prototype.onrender.com/api/discord/oauth/callback` as the OAuth2 redirect URI in the Discord Developer Portal (use the localhost callback when developing locally). Optionally set `DISCORD_OAUTH_REDIRECT_URI` to the exact registered URL. Never expose or commit the client secret.

Lumen encrypts stored Discord access and refresh tokens with an AES-256-GCM key derived from the server's `SESSION_SECRET`. Changing `SESSION_SECRET` makes previously stored Discord credentials unreadable, so users must reconnect. Personal DM listing and reading are gated behind Discord's partner-restricted `dm_channels.read` OAuth scope. Keep `DISCORD_DM_ACCESS_APPROVED=false` unless Discord has explicitly approved this scope for the Lumen application. Once approved, set it to `true` and users must reconnect to grant the new scope. The current DM interface is read-only; Lumen does not automate normal Discord user accounts or use the server bot to access personal DMs.

## Free media discovery and publishing

Studio's **Discover content** can search Internet Archive and Wikimedia Commons together or independently. Results are paginated, briefly cached, and can be refreshed; a partial provider outage does not hide results from the provider that remains available. Search reports skipped unsupported and duplicate files. Candidate files are screened for supported video formats and an allowlist of CC BY, CC BY-SA, CC0, or Public Domain Mark license URLs. This is a conservative filter, not a legal determination: administrators must inspect the original source, rights, license, attribution, artwork, and preview before importing. They must also confirm the item is a complete film or episode rather than a trailer or clip. Imports remain drafts. Publishing requires rights and playback verification; unverified and unpublished media is excluded from the public catalog.

YouTube content can be added by a known video ID. Studio checks the public oEmbed metadata and matches the supplied channel to the video, then plays it only through YouTube's official embedded player. The administrator must still verify the rights holder, embedding permission, complete-work status, and successful playback. Lumen does not search YouTube (the official search API requires a separately configured API key), download, proxy, or extract its video. Internet Archive and Wikimedia media play directly from their hosts; playback depends on each host's availability, browser support, and CORS/range behavior. HLS playback is available only in browsers with native HLS support. Lumen does not re-host video or bypass provider restrictions.

Imported metadata records provider, source item, license, attribution, and verification state. Include required attribution on public title and playback pages. A source may become unavailable or its rights may change; review imported items periodically and use Studio's refresh/re-verification tools. Search results are not automatically published, and the admin's verification is not legal advice.

## Features

- Search, genre filtering, catalog pagination, movie and series discovery, and metadata-based recommendations.
- Registration, login/logout, profiles, My List, account settings, and playback progress.
- Movie and series detail pages, season/episode listings, source attribution, and responsive playback pages.
- Studio administration for members, catalog items, provider discovery/import, drafts, publishing, metadata refresh, and source re-verification.
- Direct browser playback for imported files and official YouTube embeds. Player controls are limited to controls supported by the selected provider/browser.

## Verification

Run `npm test` for API, migration, and provider-normalization tests; `npm run typecheck` for TypeScript checks; and `npm run build` for the production frontend build.

Provider search and playback require outbound network access to the relevant media hosts. Automated provider tests use deterministic mocked responses and do not establish that a specific live item is licensed, available, or playable. Verify each item's terms and playback in the deployment environment before publishing.

## Production limitations

This is a prototype, not a commercial streaming service or DRM/content-delivery system. It does not provide legal review, automated rights determination, content moderation, email verification, billing, subscriptions, transcoding, adaptive streaming in browsers without native HLS, or uptime guarantees. Keep the existing free-only constraint: do not add a paid provider, API, or service without explicit approval.

Build and run:

```sh
npm run build
NODE_ENV=production npm start
```

Set production secrets through the hosting provider's secret manager. Never use example credentials or a development session secret in a deployed service.
