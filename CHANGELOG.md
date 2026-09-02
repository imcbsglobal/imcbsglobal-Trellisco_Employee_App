# Changelog

All notable changes to **TrellisCo (TaskHRMSPro)**.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Versions are semver; app version is maintained in `package.json` / `app.json`.

## [4.0.0] — 2026-08

### Fixed
- Break button now correctly shows **RESUME WORK** (instead of **START BREAK**) after app restart/refresh when a break is still active — the button state is now derived from today's ongoing break records as the source of truth.

### Changed
- Bumped app version to 4.0.0 with increased build numbers (Android versionCode 12, iOS buildNumber 12).

## [3.9.0] — 2026-08

### Changed
- Bumped app version to 3.9.0 with increased build numbers (Android versionCode 11, iOS buildNumber 11).

## [3.7.0] — 2026-08

### Added
- "Coming Soon" popup on the Loop tab (custom animated card, shown on every visit).
- Onam full-screen experience: pookalam bloom, center flower bloom, falling petals, Pacifico greeting — triggered by an announcement titled/content exactly "Happy Onam"; plays once per session; flower-burst celebration on the Home screen after Continue.

## [3.6.0] — 2026-08

### Added
- Employee HRMS app for iOS & Android (React Native / Expo SDK 54).
- License-based activation with multi-license switching and a built-in demo license.
- Secure JWT authentication (access/refresh tokens, silent auto-refresh).
- Location-based geo-fenced check-in / check-out.
- Break management (start/end, live status, break history, total break time).
- Attendance dashboard with monthly statistics and interactive calendar.
- Employee requests: leave, late arrival, early departure, work-from-home, salary advance — submit, list, cancel, approval-status tracking.
- Company feed & announcements: hero banner carousel, announcements feed, upcoming holidays.
- Push notifications (FCM token registration + local notifications on punch/break/request actions).
- Offline resilience: cached daily punch state, offline request queue utility, network status banner.
- Update checker against the release server with in-app update prompt.
- Extras: onboarding tour, Independence Day celebration modal, profile screen (FAQ, password change, what's new), "Loop" social feed.

## Notes / known quirks (as of 3.6.0)

Documented in the repo root docs; none are blockers:

- `AttendanceCalendarModal` (exported from `requestscreen.tsx`) is never triggered anywhere.
- The Loop screen is driven entirely by mock data.
- Demo login is hardcoded in `login.tsx` with a simulated delay.
- `src/utils/api.ts` (typed fetch wrapper) is currently unused by screens.
- One pre-existing TS error at `src/screens/requestscreen.tsx:834` (style type) — see `DEVELOPMENT.md`.
