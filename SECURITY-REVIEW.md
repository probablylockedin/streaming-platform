# Lumen Security Review

## Scope and status

This review examined authentication, sessions, authorization, catalog and playback APIs, database migrations, and the health endpoint. The fixes below are committed on `main`. The running Render service could not be verified because its URL and dashboard access were unavailable.

## Findings

| # | Severity | File | Finding | Status |
|---|---|---|---|---|
| 1 | HIGH | `server/index.ts` | The password-reset request endpoint returned a live reset token to an unauthenticated caller, enabling account takeover. | Fixed: token issuance and response were removed; reset delivery clearly reports that no email is sent until an email provider is configured. Migration 3 invalidates previously issued tokens. |
| 2 | MEDIUM | `server/index.ts` | Public title and episode responses exposed administrator-supplied playback URLs, including URLs that could be private or signed. | Fixed: public APIs return playback availability only; authenticated playback endpoints return the URL. |
| 3 | LOW | `server/index.ts` | The unauthenticated health response exposed the database's absolute local path. | Fixed: it now reports whether a database path is configured without returning the path. |

No passwords, session secrets, reset tokens, or member-private data are intentionally returned by the reviewed APIs. Public/private playback behavior and reset-token non-exposure have regression tests.

## Security controls observed

- Passwords are bcrypt-hashed, production requires a long session secret, cookies are HTTP-only and same-site, and login/registration/reset-request routes are rate-limited.
- Login and registration regenerate sessions; administrator APIs enforce authorization server-side.
- Member watchlists and playback progress are scoped to the authenticated user.
- Production mutation requests reject cross-origin `Origin` headers.
- Public catalog responses omit playback URLs; administration APIs remain protected.

## Remaining prototype limitations

- Rate limits are held in a process-local map. They reset when the process restarts and are not shared across multiple instances; use a shared/persistent limiter before scaling or commercial launch.
- Password-reset delivery and email verification are not implemented. Email changes are immediate and unverified; the UI/API explicitly do not claim that email was sent.
- The reset-confirm endpoint remains for compatibility with existing tokens, but migration 3 invalidates previously issued tokens and no current endpoint issues new ones.
- This review did not have access to the actual Render service, its environment, attached disk, or production database. Deployment and persistence are therefore unverified.

## Validation

- `npm test`: passed (API and legacy-migration tests).
- `npm run typecheck`: passed.
- `npm run build`: passed.
- Manual browser checks covered the local UI at desktop and mobile widths, including the title-detail My List add/remove flow. They do not substitute for production verification.
