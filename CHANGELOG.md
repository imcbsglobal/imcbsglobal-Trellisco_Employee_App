# Changelog

All notable changes to **TrellisCo (TaskHRMSPro)**.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Versions are semver; app version is maintained in `package.json` / `app.json`.

## [5.3.0] — 2026-12

### Changed
- Bumped app version to 5.3.0 with increased build numbers (Android versionCode 25, iOS buildNumber 25).

## [5.2.0] — 2026-12

### Changed
- Bumped app version to 5.2.0 with increased build numbers (Android versionCode 24, iOS buildNumber 24).

## [4.9.0] — 2026-12

### Changed
- Bumped app version to 4.9.0 with increased build numbers (Android versionCode 21, iOS buildNumber 21).

## [4.8.0] — 2026-11

### Changed
- Bumped app version to 4.8.0 with increased build numbers (Android versionCode 20, iOS buildNumber 20).
- Added a branded startup loader with a breathing logo and rotating italic HRMS greetings for Expo Go and built apps.

## [4.7.0] — 2026-11

### Changed
- Bumped app version to 4.7.0 with increased build numbers (Android versionCode 19, iOS buildNumber 19).
- Home header now shows the company logo and name from `/company-settings/current/`, with responsive name sizing.
- Added a branded loading screen before Home and reused the Profile sign-out sheet on the Home screen.

## [4.6.0] — 2026-10

### Changed
- Bumped app version to 4.6.0 with increased build numbers (Android versionCode 18, iOS buildNumber 18).
- Scoped attendance and request list endpoints to the logged-in user's `username` so admin accounts no longer see other employees' records in the calendar or Home "My Requests" counts.
- Calendar now maps `status: "leave"` to violet and leaves days with no matching user record unmarked (no first-record fallback).

## [4.5.0] — 2026-10

### Changed
- Bumped app version to 4.5.0 with increased build numbers (Android versionCode 17, iOS buildNumber 17).

## [4.4.0] — 2026-10

### Changed
- Client ID is no longer forced to uppercase on the login screen. Typed and QR-scanned values are now sent to the API exactly as entered (matching the behavior of client IDs coming from activated licenses); the demo-login branch still compares case-insensitively.
- Bumped app version to 4.4.0 with increased build numbers (Android versionCode 16, iOS buildNumber 16).

## [4.3.0] — 2026-09

### Changed
- Bumped app version to 4.3.0 with increased build numbers (Android versionCode 15, iOS buildNumber 15).

## [4.2.0] — 2026-09

### Fixed
- Date picker calendar in the request forms now renders correctly on all devices: day cells use exact integer sizing (guaranteed 7 columns without sub-pixel wrapping) and the day-selection circle scales with the cell instead of a fixed 36px, fixing misalignment on small screens and large tablets. The calendar card is capped at 420px width and centered on tablets, and now responds to window size changes (rotation / multi-window).

### Changed
- Bumped app version to 4.2.0 with increased build numbers (Android versionCode 14, iOS buildNumber 14).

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
