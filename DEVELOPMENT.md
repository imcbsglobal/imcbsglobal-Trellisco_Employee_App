# TrellisCo — Developer Guide

Setup, day-to-day commands, build & release, and a map of "where to change X".

---

## 1. Prerequisites

- Node.js **>= 18** and npm
- Expo CLI: `npm install -g expo-cli`
- EAS CLI for builds: `npm install -g eas-cli`
- Android Studio (SDK + emulator) for Android
- Xcode for iOS (macOS only)
- A device or emulator to run the app

## 2. Install & run

```bash
npm install

npm start            # Expo dev server (Metro)
npm run android      # build & launch on Android  (expo run:android)
npm run ios          # build & launch on iOS      (expo run:ios)
npm run web          # launch web version          (expo start --web)
```

Demo login:

```
Client ID : TRELLISCO-DEMO
Username  : demo@trellisco.app
Password  : demo@2026
```

> The demo branch (and its fake 600ms delay) is hardcoded in `src/screens/login.tsx`.

## 3. Project structure

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full map. Quick orientation:

| Path | What lives here |
|---|---|
| `App.tsx` | Root: restore auth/license, route decisions, update modal, offline banner |
| `src/screens/` | The 4 registered routes + the Home tab screens (monolithic) |
| `src/utils/` | Business logic & singletons: `auth`, `license`, `settings`, `notifications`, `cache`, `offlineQueue`, `updateChecker` |
| `src/components/` | Presentational UI: skeleton, error/empty states, banners, modals |
| `src/hooks/` | `useNetwork` |
| `plugins/withFirebaseInit.js` | Expo config plugin injecting Firebase into native Android |

## 4. Where to change things

| I want to… | File(s) |
|---|---|
| Bump app version | `package.json` (version), `app.json` (`expo.version`, `ios.buildNumber`, `android.versionCode`) |
| Change the base HRMS API URL | `src/utils/api.ts`, `auth.ts`, `settings.ts`, `src/screens/{homescreen,requestscreen,calendarscreen,profilescreen,login}.tsx` — currently duplicated |
| Change brand colors | per-screen `const C = {...}` palette objects (there are two families: blue `#2563EB` on auth screens, indigo `#5D6ECC` on dashboard screens) |
| Add a request type | mirror a submit/cancel/list block in `requestscreen.tsx` (five near-identical blocks exist) |
| Change office geo-fence/settings logic | `settings.ts` + punch code in `homescreen.tsx` (`doPunch`) |
| Change push/FCM | `src/utils/notifications.ts` (projectId hardcoded at line 31), `google-services.json`, `app.json` plugins |
| Change update checker | `src/utils/updateChecker.ts` (URL, compare logic) |
| Change license/activation server | `src/utils/license.ts` (base URL, demo key) |
| Onboarding tour content/steps | `src/screens/onboardingTour.tsx` (steps array, `targetY` coords tied to Home layout) |
| Loop feed content | `src/screens/loopscreen.tsx` (`MOCK_POSTS` — it is 100% mock data) |

## 5. Config files

- **`app.json`** — name, slug `TaskHRMSPro`, icon/splash, bundle id `com.trellisco.app`, Android versionCode, Expo plugins (secure-store, datetimepicker, notifications, Firebase init, build-properties), EAS `projectId`.
- **`google-services.json`** — Firebase project config (required for Android FCM).
- **`@trellisco__TaskHRMSPro.jks`** — Android release signing keystore.
- **`eas.json`** — build profiles:
  - `preview` → Android APK via `:app:assembleRelease`
  - `production` → Android App Bundle (AAB)

## 6. Building a release

```bash
# Android APK (distribution/testing)
eas build --platform android --profile preview

# Android App Bundle (Play Store)
eas build --platform android --profile production
```

`eas build` requires you to be logged in to Expo (`eas login`) and have the project registered (`eas init` if not already, projectId `38387079-233f-4b89-95ba-8b3682d7ebc3` is in `app.json`).

## 7. Type checks & known baseline

```bash
npx tsc --noEmit
```

Baseline (v4.0.0) has **one** pre-existing TypeScript error:
`src/screens/requestscreen.tsx:834` — the `timePickerStyles` `buttonContainer.alignItems` value is typed `string` instead of a `FlexAlignType`. The app still bundles/runs (JS), but CI/type checks will flag it.

## 8. Backend endpoints

See [`API-CONTRACT.md`](./API-CONTRACT.md) for the full client-side contract. Summary:

- `https://trellisco.in/api` — HRMS (login, attendance, breaks, requests, profile, announcements, holidays, settings, FCM)
- `https://activate.imcbs.com/mobileapp/api/project/trellisco/` — license activation
- `https://ship.imcbs.com/api/v1/trellisco/` — version/update check

## 9. Common gotchas

- **Dormant feature:** `AttendanceCalendarModal` (exported from `requestscreen.tsx`, rendered in `homescreen.tsx`) is never opened by any trigger.
- **`filterOwnRecords`:** scopes attendance to the current user. The username is resolved from `GET /profile/` via `fetchOwnUsername()` and passed into the filter (the login `username` is unreliable for admin roles); returns `[]` when identity is unknown. `homescreen.tsx`, `calendarscreen.tsx` and the `AttendanceCalendarModal` in `requestscreen.tsx` use it; `requestscreen.tsx` request-list fetching does not.
- **Offline queue:** `src/utils/offlineQueue.ts` exists but is not wired into screens.
- **`src/utils/api.ts`** (typed fetch wrapper) is imported by no screen; screens use `fetchWithAuth` directly.
- **Loop screen** is mock-only; don't expect live data there.


