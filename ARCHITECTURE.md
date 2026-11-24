# TrellisCo — Architecture

> **App:** TrellisCo (TaskHRMSPro) · React Native 0.81.5 · Expo SDK 54 · TypeScript (strict)
> **Last verified:** v4.0.0

This document describes how the codebase is organized and how data flows through the app. It is a *description of the current implementation*, not a specification of an ideal state.

---

## 1. High-level flow

```
Launch
  │
  ├─ index.ts registers <App> wrapped in <ErrorBoundary>
  │
  └─ App.tsx
       ├─ Auth.restore()  ── read session (access/refresh tokens) from SecureStore
       ├─ License.restore() ─ read activated licenses from SecureStore
       │
       ├─ no license          → initialRoute = 'LicenseActivation'
       ├─ license, no session → initialRoute = 'Login'
       └─ license + session   → initialRoute = 'Home'
       │
       └─ NavigationContainer (native-stack, headerShown:false)
            ├─ LicenseActivation  → LicenseActivationScreen
            ├─ Login              → LoginScreen
            ├─ Home               → HomeScreen   (internal 5-tab router)
            └─ LicensesList       → LicensesListScreen
       │
       ├─ OfflineBanner (network status, global)
       └─ UpdateModal (shown when a newer version exists)
```

Routing decisions happen once at startup via `App.tsx` (see `App.tsx:25-46`).

---

## 2. Directory map

```
src/
├── screens/                # One file per screen/tab (large monolithic files today)
│   ├── licenseActivation.tsx    License key entry + device binding
│   ├── licensesListScreen.tsx   Manage multiple activated licenses
│   ├── login.tsx                Username/password sign-in (client-scoped)
│   ├── homescreen.tsx           Home tab router + dashboard (5 tabs, ~2,700 lines)
│   ├── requestscreen.tsx        Requests hub + forms + attendance calendar modal
│   ├── calendarscreen.tsx       Monthly attendance calendar tab
│   ├── loopscreen.tsx           "Loop" social feed (mock data)
│   ├── profilescreen.tsx        Profile, password change, FAQ, what's new, logout
│   └── onboardingTour.tsx       First-run guided tour overlay (component, not a route)
├── components/             # Reusable UI (mostly presentational)
│   ├── EmptyState.tsx      Empty/loading placeholder
│   ├── ErrorBoundary.tsx   Top-level error boundary
│   ├── ErrorState.tsx      Error placeholder
│   ├── Skeleton.tsx        Loading skeleton
│   ├── OfflineBanner.tsx   Global offline indicator
│   ├── UpdateModal.tsx     Update-available dialog
│   └── IndependenceDayModal.tsx  Aug-15 celebration modal
├── hooks/
│   └── useNetwork.ts       NetInfo subscription (isOnline/isInternetReachable)
└── utils/                  # Business logic, singletons, helpers
    ├── api.ts              Generic typed fetch wrapper (timeout, abort) — NOT wired up
    ├── auth.ts             Session singleton (JWT + silent refresh) + fetchWithAuth
    ├── license.ts          License singleton (register/logout/switch, SecureStore)
    ├── attendance.ts       filterOwnRecords helper (admin-record scoping)
    ├── settings.ts         AttendanceSettings fetch + cache
    ├── notifications.ts    FCM push registration + diagnostics
    ├── offlineQueue.ts     AsyncStorage-backed offline request queue
    ├── cache.ts            AsyncStorage TTL cache
    ├── updateChecker.ts    Version check against release server
    └── independenceDay.ts  Popup-should-show helper
```

---

## 3. Screen ownership

| Route / tab | File | Notes |
|---|---|---|
| LicenseActivation | `licenseActivation.tsx` | Calls `License.register()` |
| Login | `login.tsx` | Raw `fetch` to `/api/login/`; demo branch |
| LicensesList | `licensesListScreen.tsx` | `License.getAllLicenses()` / `removeLicense()` |
| **Home** (tab router) | `homescreen.tsx` | `activeTab` state renders one of 5 tabs |
| Home → dashboard tab | `homescreen.tsx` | Punch, breaks, attendance, requests grid, holidays |
| Home → Request tab | `requestscreen.tsx` | Rendered as `<RequestScreen key={requestInitialTab} …/>` (remount trick) |
| Home → Calendar tab | `calendarscreen.tsx` | |
| Home → Loop tab | `loopscreen.tsx` | |
| Home → Profile tab | `profilescreen.tsx` | |

Only three files are registered as navigation routes (`App.tsx`): `LicenseActivation`, `Login`, `Home`, `LicensesList`. The remaining screens are mounted/unmounted by `HomeScreen`'s tab state, so tab switching preserves lazy-mount behavior.

---

## 4. State management

There is no global state library. State lives in three places:

1. **Module singletons** (`src/utils/auth.ts`, `src/utils/license.ts`) — hold in-memory state, persisted to **expo-secure-store**:
   - `Auth`: access token, refresh token, user `{ username, role }`.
   - `License`: list of `LicenseEntry`, active index, current client/device ids.
2. **React component state** — each screen owns its local `useState`/`useRef`/`useEffect`. `HomeScreen` is the extreme case (~35 `useState`, ~13 `useRef`).
3. **AsyncStorage** — non-sensitive caches and queues:
   - `cache_<key>` — TTL cache (`src/utils/cache.ts`).
   - `offline_request_queue` — offline request queue (`src/utils/offlineQueue.ts`).
   - `punch_<YYYY-MM-DD>` — cached daily punch state (set on punch, read on launch).
   - `push_token_<deviceId>` — last push token per device.
   - `onboarding_tour_done_v1` — tour completion flag.
   - `@hrms_client_id` — last used client id (login).

### Token refresh flow

`fetchWithAuth` (in `auth.ts`) attaches `Authorization: Bearer <access>`. On a `401` it calls `Auth.refreshAccessToken()` once (deduplicated via `_refreshPromise`) against `/api/token/refresh/`, retries the original request, and returns `null` if refresh fails — screens then show "Session expired" and reset navigation to `Login`.

---

## 5. Data layer

`src/utils/api.ts` provides a generic typed wrapper (`api.get/post/put/patch/delete` with timeout + abort + normalized `ApiResponse<T>`), but **no screen currently uses it**. In practice every screen calls:

- `fetchWithAuth(url, opts)` — for authenticated endpoints (most HRMS endpoints).
- raw `fetch(...)` — only public endpoints: `/api/login/` (login.tsx), `/api/token/refresh/` (auth.ts), and the license/update servers (license.ts, updateChecker.ts).

Base URL `https://trellisco.in/api` is currently hardcoded in multiple files (`auth.ts`, `utils/api.ts`, `settings.ts`, `homescreen.tsx`, `requestscreen.tsx`, `calendarscreen.tsx`, `profilescreen.tsx`, `login.tsx`).

### Response shape conventions

Most HRMS list endpoints accept multiple envelopes. Screens defensively unwrap with a pattern like:

```ts
Array.isArray(data) ? data : (data.results ?? data.attendance ?? data.data ?? [])
```

`filterOwnRecords()` (`src/utils/attendance.ts`) keeps only the logged-in user's records when the API returns all employees' records. Screens resolve the authoritative username from `GET /profile/` (via `fetchOwnUsername()`) once per load and pass it in; the login response's `username` is unreliable for admin roles. When no identity can be determined, the filter returns `[]` rather than leaking other employees' rows.

### Known quirks (documented behavior, not a roadmap)

- `src/utils/api.ts` is orphaned (imported nowhere).
- `requestscreen.tsx` `fetchRequests` does **not** call `filterOwnRecords` (unlike `homescreen.tsx`).
- `AttendanceCalendarModal` (exported from `requestscreen.tsx`, rendered in `homescreen.tsx`) has no trigger anywhere — dormant feature.
- `loopscreen.tsx` is 100% mock data with simulated delays.
- Login and license activation embed demo credentials with fake delays.

---

## 6. Notifications & lifecycle

- **Push (FCM):** `PushNotifications.register(deviceId)` requests permission, obtains an Expo push token, stores it, and posts to `/api/fcm-token/`. Called on Home mount.
- **Local notifications:** punch/break/request actions schedule immediate local notifications (`Notifications.scheduleNotificationAsync`).
- **Foreground handler:** `Notifications.setNotificationHandler` in `homescreen.tsx:41-49` shows banners/alerts/list in foreground.
- **AppState:** Home re-polls attendance settings when the app returns to foreground.
- **Polling:** Home polls `attendance/settings/current/` every 3s.

---

## 7. Offline behavior

- `OfflineBanner` (top-level in `App.tsx`) shows when the network is unreachable via `useNetwork()`.
- `offlineQueue` exists as a utility (AsyncStorage queue + listeners) but is **not wired into any screen flow**.
- Daily punch state is cached in AsyncStorage and restored on app launch.

---

## 8. Build & release

See `DEVELOPMENT.md`. EAS profiles live in `eas.json`:
- `preview` → Android release APK (`:app:assembleRelease`)
- `production` → Android App Bundle

Custom Expo config plugin `plugins/withFirebaseInit.js` injects Firebase init into native Android. `google-services.json` is required for FCM.
