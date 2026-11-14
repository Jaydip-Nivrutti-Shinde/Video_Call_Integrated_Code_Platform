Run `npm run test:unit` for video metadata regressions without any services.

Run `npm run test:integration` with `mongod` on PATH for real HTTP, JWT,
validation and MongoDB tests. The suite starts a temporary MongoDB instance;
it does not connect to the application's database.

Run `npm run test:browser` with Playwright and Chromium installed. To use an
existing installation, set `PLAYWRIGHT_MODULE` to the Playwright package path
and `CHROME_PATH` to the browser executable. This suite starts Vite and the
isolated backend, then checks create/update forms, route reloads, a simulated
30.11 MB chunk upload, failed chunk retries, metadata-only retries after a
refresh, editorial URLs, and deletion.

Redis's blocklist, Judge0 responses and Cloudinary calls are test doubles.
These tests verify application integration and failure handling; they do not
verify cloud credentials, Judge0 execution, or decoding a real uploaded video.

`npm test` also covers profiles, timezone-aware streaks, private fields, safe
profile editing, follow/unfollow idempotency, shared solves, contest validation,
registration, scoring, tied ranks, publication and stable result snapshots.

Run `npm run test:community-browser` with the same Playwright/Chrome environment
variables for profile editing, community follows, admin contest creation,
registration/withdrawal, editor submissions, ranks, published results, and mobile
overflow checks. Screenshots are written to `/tmp/codearena-*.png`.

`npm test` includes private profile visibility, discovery opt-out, blocking,
notification ownership/read receipts, admin subscription grants and expiry,
private video playback, legacy video migration, contest access bypass checks,
authenticated calls, and completion/validation tests for all ten game engines.
Games use server-validated moves and optimistic version checks; saved scores
and session data belong only to the signed-in account.

`npm run test:privacy-games-browser` plays all ten games through their actual UI
and checks persisted results, mobile overflow, privacy settings, notifications,
an exact admin-selected subscription expiry, and contest clipboard controls.
The test uses solution data from its isolated test database to exercise each
game's controls; production game responses never include those solutions.

Pro access is granted at `/admin/subscriptions`, with an exact expiry in the
admin's local timezone. Only admins can grant, extend, or revoke access. No
online payment is collected. Practice, submissions, contests and games stay free.

New video uploads use Cloudinary's authenticated delivery type. For existing
public uploads, use **Admin → Videos → Protect video**. The app checks entitlement
on each proxied video request and never returns storage URLs to normal users.
Cloudinary CDN invalidation of old public links can take a few minutes. No live
Cloudinary assets are migrated by these tests.

During a registered live contest, learning resources, AI, old submission code,
data export, calls and games are blocked by the backend. Removing the contest
URL parameter does not bypass exam mode. Browser clipboard, drag/drop and
shortcut controls are deterrents; this is not an OS lockdown browser and cannot
prevent screenshots, developer tools, or another device. Scheduled contest
problems and their learning resources stay reserved until the contest ends.

The game collection contains ten original math, memory and logic games inspired
by the Matiks-style brief. It is not an official Matiks integration or an asset
copy, and the exact ten-game Matiks list was not supplied.
