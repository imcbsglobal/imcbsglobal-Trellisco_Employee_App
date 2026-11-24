# TrellisCo — API Contract

> This is the **client-side contract**: every backend endpoint the app calls, with the exact request/response fields the app reads. Generated from `src/` (verified against source as of v4.0.0).
> Conventions may be approximate for response fields the app treats defensively (`data.results ?? data.attendance ?? data.data ?? []`).

Three independent backends:

| Server | Base URL | Purpose |
|---|---|---|
| HRMS | `https://trellisco.in/api` | login, attendance, breaks, requests, profile, announcements, holidays, settings, FCM |
| License | `https://activate.imcbs.com/mobileapp/api/project/trellisco/` | license activation / logout |
| Update | `https://ship.imcbs.com/api/v1/trellisco/` | app version check |

Auth scheme: `Authorization: Bearer <accessToken>` for all HRMS endpoints except login/refresh. Tokens are obtained at login; access tokens are silently refreshed on 401 via `POST /token/refresh/`.

---

## 1. HRMS API — `https://trellisco.in/api`

### 1.1 Auth

#### `POST /login/` — Sign in
Public (no auth). Used by `login.tsx:145`.

Request body:
```json
{ "username": "string", "password": "string", "client_id": "string" }
```

Response fields read by the app:
- `access` — access token (required; if missing, session not created)
- `refresh` — refresh token
- `username`
- `role`

Errors: `detail`, `message`, `non_field_errors[0]`.

#### `POST /token/refresh/` — Refresh access token
Public. Used by `auth.ts:59` inside `Auth.refreshAccessToken()`.

Request body:
```json
{ "refresh": "string" }
```

Response:
- `access` — new access token (required)
- `refresh` — optionally rotated refresh token

#### `POST /change-password/` — Change password
Auth required. Used by `profilescreen.tsx:194`.

Request body:
```json
{ "current_password": "string", "new_password": "string", "confirm_password": "string" }
```

Errors: `current_password[0]`, `new_password[0]`, `error`, `detail`, `message`.

#### `GET /profile/` — Current user profile
Auth required. Used by `profilescreen.tsx:257`, `homescreen.tsx`, and `fetchOwnUsername()` (`src/utils/attendance.ts`).

Response fields read:
- `username`, `email`, `role`, `profile_image`, `work_location`

`username` is the authoritative value compared against attendance records' `user_username` (see `filterOwnRecords`); the login response's `username` is not relied upon.

#### `POST /fcm-token/` — Register FCM push token
Auth required. Used by `notifications.ts:61`.

Request body:
```json
{ "fcm_token": "string" }
```

---

### 1.2 Attendance

#### `GET /attendance/today/` — Today's attendance record
Auth required. Used by `homescreen.tsx:95`, fallback for break status.

Response may be a single object or `{ attendance: [...] }` / array. Fields read:
- `has_checked_in: boolean`
- `has_checked_out: boolean`
- `check_in_time_formatted` / `check_in_formatted` / `check_in_time` / `check_in` (ISO)
- `check_out_time_formatted` / `check_out_formatted` / `check_out_time` / `check_out` (ISO)
- `status` / `is_present` / `user_username` (for `filterOwnRecords`)

#### `GET /attendance/?year=<YYYY>&month=<MM>` — Monthly attendance list
Auth required. Used by `homescreen.tsx:73,208`, `requestscreen.tsx:1712`, `calendarscreen.tsx:121,143`.
Month is 1-indexed in the query string (app adds `+1` to JS month).

Response: array or `{ results | attendance: [...] }`. Records filtered via `filterOwnRecords(list, ownUsername)` where `ownUsername` comes from `fetchOwnUsername()` (`GET /profile/`). Fields read: `date`, `status`, `has_checked_in`, `has_checked_out`, `check_in_*`, `check_out_*`, `user_username`.

#### `POST /attendance/check-in/` — Punch in
Auth required. Used by `homescreen.tsx:855`.

Request body:
```json
{ "latitude": 10.123456, "longitude": 76.654321 }
```

Success response: single record — `attendance` object or the record itself; fields read: `check_in_time_formatted` / `check_in_formatted` / `check_in`.

Error handling in app: `non_field_errors[]` (checks for "already checked in"), `detail` (checks for "not checked in"), `error`, `message`.

#### `POST /attendance/check-out/` — Punch out
Auth required. Same as check-in. Success fields read: `check_out_time_formatted` / `check_out_formatted` / `check_out`. Errors: "already checked out", "not checked in".

#### `GET /attendance/settings/current/` — Attendance settings
Auth required. Polled every 3s by `homescreen.tsx`, fetched by `settings.ts:29`.

Response fields:
- `office_start_time`, `office_end_time`
- `grace_period_minutes`
- `minimum_hours_full_day`, `minimum_hours_half_day`
- `office_latitude`, `office_longitude`, `office_radius_meters`
- `face_punch_enabled`, `normal_checkin_enabled`
- `created_at`, `updated_at`, `id`

---

### 1.3 Breaks

#### `POST /attendance/breaks/start/` — Start break
Auth required. Used by `homescreen.tsx:928`. Request body: `{}` (empty object).

Errors: `non_field_errors[]` (checks "already on break"), `error`, `detail`, `message`.

#### `POST /attendance/breaks/end/` — End break
Auth required. Same shape. Errors: "not on break".

#### `GET /attendance/breaks/status/` — Current break status
Auth required. Used by `homescreen.tsx:120`.

Response: boolean-ish `on_break` (app reads `data.on_break`). If request fails, app falls back to `/attendance/today/`.

#### `GET /attendance/breaks/today/` — Today's break records
Auth required. Used by `homescreen.tsx:143`.

Response: array or `{ results | breaks | data }`. Fields read: `start_time`, `end_time`, `duration`, `status`, `user_username`.

---

### 1.4 Requests

All five request types share the same API shape and **same unwrap logic** (array or `results`/`data`/`attendance` envelope). Auth required.

| Type | Submit | Cancel | List |
|---|---|---|---|
| Leave | `POST /attendance/leave-requests/` | `DELETE /attendance/leave-requests/{id}/` | `GET /attendance/leave-requests/` |
| Late arrival | `POST /attendance/late-arrival-requests/` | `DELETE /attendance/late-arrival-requests/{id}/` | `GET /attendance/late-arrival-requests/` |
| Early departure | `POST /attendance/early-departure-requests/` | `DELETE /attendance/early-departure-requests/{id}/` | `GET /attendance/early-departure-requests/` |
| Work from home | `POST /attendance/wfh-requests/` | `DELETE /attendance/wfh-requests/{id}/` | `GET /attendance/wfh-requests/` |
| Salary advance | `POST /attendance/salary-advance-requests/` | `DELETE /attendance/salary-advance-requests/{id}/` | `GET /attendance/salary-advance-requests/` |

#### Submit payloads

**Leave** (`requestscreen.tsx:49`):
```json
{ "leave_type": "string", "leave_type_obj": "number (id from /master/leave-types/active/)", "start_date": "YYYY-MM-DD", "end_date": "YYYY-MM-DD", "reason": "string", "duration_type": "string (optional)" }
```

**Late arrival** (`:74`):
```json
{ "date": "YYYY-MM-DD", "expected_arrival_time": "string", "reason": "string" }
```

**Early departure** (`:97`):
```json
{ "date": "YYYY-MM-DD", "expected_departure_time": "string", "reason": "string" }
```

**Work from home** (`:119`):
```json
{ "date": "YYYY-MM-DD", "reason": "string" }
```

**Salary advance** (`:1550`):
```json
{ "amount": 5000, "reason": "string" }
```

Submit error keys read (in order): `non_field_errors[0]`, `detail`, `message`, and per-field keys `date[0]`, `expected_departure_time[0]`, `error`. On success, the app fires a local notification.

Cancel error keys: `error`, else `Error {status}`.

#### List response normalization (`normalise`, `requestscreen.tsx:254`)

Each raw record is mapped into a unified shape:

```
id, type ('Leave'|'Late'|'Early'|'WFH'|'Salary'),
subtype, status, from, to, days, reason, appliedOn, approvedBy
```

Fields read from raw records:
- Leave: `leave_type_display` / `leave_type`, `leave_type_obj`, `leave_type_payment_status` (`"paid"` / `"unpaid"`, set per leave type by admin), `start_date`, `end_date`, `total_days` / `days_count`, `status` (lowercase, e.g. `"approved"`)
- Late: `late_request_status` / `status`, `late_request_reason` / `reason`, `late_approved_by_name`
- Early: `early_departure_status` / `status`
- WFH: `status`
- Salary: `amount_display` / `amount`
- Shared: `date`, `created_at` (uses `T`-split date), `applied_on`, `reviewed_by_name` / `approved_by`, `id`, `reason`

> Note: app falls back to synthetic ids like `L1` when `id` is missing.

#### `GET /master/leave-types/active/` — Active leave types
Auth required. Used by `requestscreen.tsx:199`.

Response: array or `{ results | data | leave_types }`. Each row: `{ id, name (display label), category (e.g. "casual_leave"), category_display, payment_status, is_active }`. Mapping: `label = name ?? category_display ?? category`; `value = category` with the trailing `_leave` stripped (`casual_leave` → `casual`) — the POST `/attendance/leave-requests/` choices are suffix-less. Rows without a `category` are skipped; duplicate values are fine (selection is tracked by index, picker keys index-suffixed).

---

### 1.5 Announcements & holidays

#### `GET /master/announcements/` — Announcement list
Auth required. Used by `homescreen.tsx:301`.

Response: array or `{ results | data | announcements }`. Fields read: `id`, `title`, `message`, `content`, `image`, `image_url`, `created_at`, `expires_at`, `is_active`.

#### `GET /master/holidays/` — Holiday list
Auth required. Used by `homescreen.tsx:256`, `calendarscreen.tsx:174`.

Response: array or `{ results | data | holidays }`. Fields read: `id`, `name`, `title`, `date`, `is_recurring`.

---

## 2. License API — `https://activate.imcbs.com/mobileapp/api/project/trellisco/`

### `GET /` (base) — Lookup license keys
Used by `license.ts:132`. Response: `{ customers: [{ client_id, license_key }] }`. The app searches `customers` for a matching `license_key`.

### `POST license/register/` — Register a device against a license
Used by `license.ts:140`.

Request body:
```json
{
  "client_id": "string",
  "license_key": "string",
  "device_id": "string",
  "device_name": "string",
  "user_name": "string"
}
```

Response: `message` (and `detail`/`error` on failure).

### `POST logout/` — Release a license from a device
Used by `license.ts:191,253`.

Request body:
```json
{ "client_id": "string", "license_key": "string", "device_id": "string", "device_name": "string" }
```

Response: `message`.

Device identity: Android uses `expo-application` AndroidId; iOS uses `getIosIdForVendorAsync`.

---

## 3. Update API — `https://ship.imcbs.com/api/v1/trellisco/`

### `GET /` — Version check
Used by `updateChecker.ts:47` (appends `?t=<cacheBuster>`). Not authenticated.

Response:
```json
{
  "status": "success",
  "message": "string",
  "data": {
    "android": { "latest_version": "4.0.0", "min_version": "3.0.0", "store_url": "string" },
    "ios":     { "latest_version": "4.0.0", "min_version": "3.0.0", "store_url": "string" },
    "release_notes": "string"
  }
}
```

The app compares `latest_version` against its current `Constants.expoConfig.version` (semver-ish 3-part compare). An update modal is shown when `latest > current`.

---

## 4. Error handling conventions

- **Session expiry:** `fetchWithAuth` returns `null` after a failed refresh. Screens detect this and reset navigation to `Login` after clearing `Auth`.
- **Network errors:** most screens surface a generic "Connection Issue / check your internet" message.
- **Timeout:** `src/utils/api.ts` (unused by screens) applies a 15s timeout + abort.
- **Envelope unwrap:** list endpoints are read defensively as `Array.isArray(data) ? data : data.results ?? data.attendance ?? data.data ?? []`.
