# Lumen

A cinematic streaming-platform prototype for content you own or are licensed to distribute. Lumen includes a member catalog, profiles, watchlists, playback progress, movie and series pages, episodes, and an administrator Studio.

## Run locally

1. Install Node.js 22 or newer and run `npm install`.
2. Copy `.env.example` to `.env`; configure a unique `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
3. Run `npm run dev` and open the Vite URL printed in the terminal (usually `http://localhost:5173`).
4. Sign in with the configured administrator credentials to use Studio.

Local SQLite data defaults to `.data/lumen.sqlite`. Render configuration uses a persistent `/var/data` disk and must set `DATABASE_FILE=/var/data/lumen.sqlite`; confirm the disk mount and environment variable match in the Render service settings. Local storage is not durable unless `DATABASE_FILE` points to persistent storage.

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
