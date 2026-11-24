// ── attendance.ts ──────────────────────────────────────────────
// Helpers for attendance records.
// Admin users receive all employees' records from the attendance
// endpoints; these helpers keep only the logged-in user's records.
//
// The authoritative username comes from the POST /api/login/ response
// (`username`), which is stored on the Auth session and matches each record's
// `user_username`. Screens resolve it via fetchOwnUsername() and pass it in;
// when no identity can be determined the filter returns [] rather than
// leaking every employee's rows.

import { Auth, fetchWithAuth } from './auth';

const BASE_URL = 'https://trellisco.in/api';

export function filterOwnRecords<T extends { user_username?: string | null }>(
  list: T[],
  ownUsername?: string | null,
): T[] {
  const u =
    (ownUsername ?? '').trim() ||
    (Auth.getUser()?.username ?? '').trim() ||
    null;
  if (!u) return [];
  const target = u.toLowerCase();
  return list.filter((r) =>
    r.user_username && String(r.user_username).toLowerCase() === target
  );
}

// Resolve the current user's canonical username from the login session.
// This is the `username` returned by POST /api/login/ and stored via
// Auth.setTokens(). Returns null when unavailable — callers should then fall
// back to the Auth username (filterOwnRecords does this automatically).
export async function fetchOwnUsername(): Promise<string | null> {
  const u = Auth.getUser()?.username;
  return u && String(u).trim() ? String(u).trim() : null;
}

// ── Per-date attendance ───────────────────────────────────────
// The attendance list endpoint takes a single YYYY-MM-DD date, so month views
// (calendar, dashboard stats, request calendar) fetch one request per day.

const pad2 = (n: number) => String(n).padStart(2, '0');

// Builds the YYYY-MM-DD value the /attendance/?date= endpoint expects.
// `month` is JS 0-indexed (0 = January).
export const attendanceDateKey = (year: number, month: number, day: number): string =>
  `${year}-${pad2(month + 1)}-${pad2(day)}`;

// A `?date=` response can be a single object, a bare array, or an envelope.
// The endpoint returns every employee's row for that date, so keep only the
// logged-in user's. There is deliberately no fallback: when the user has no
// row for the date, the day stays unmarked rather than leaking another
// employee's record.
export function pickOwnAttendanceRecord(
  data: any,
  ownUsername?: string | null,
): any | null {
  const arr = Array.isArray(data)
    ? data
    : Array.isArray(data?.results) ? data.results
    : Array.isArray(data?.attendance) ? data.attendance
    : data?.attendance && typeof data.attendance === 'object' ? [data.attendance]
    : data && typeof data === 'object' ? [data]
    : [];
  if (arr.length === 0) return null;
  return filterOwnRecords(arr, ownUsername)[0] ?? null;
}

// Fetches the logged-in user's raw attendance record for a single date.
export async function fetchAttendanceForDate(
  year: number,
  month: number,
  day: number,
  ownUsername?: string | null,
): Promise<any | null> {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/attendance/?date=${attendanceDateKey(year, month, day)}`);
    if (!res || !res.ok) return null;
    const data = await res.json().catch(() => null);
    return pickOwnAttendanceRecord(data, ownUsername);
  } catch {
    return null;
  }
}

// Normalises a raw attendance record to a calendar status string.
// The `?date=` endpoint reports leave as `leave`, which renders violet;
// `absent` (including unpaid leave) renders red.
export function readAttendanceStatus(item: any): string | undefined {
  if (!item) return undefined;
  const status = String(item.status ?? '').toLowerCase();
  if (status === 'present' || item.is_present) return 'present';
  if (status === 'half_day' || status === 'half' || item.is_half_day) return 'half';
  if (status === 'late') return 'late';
  if (status === 'leave' || status === 'on_leave' || item.is_on_leave) return 'on_leave';
  if (status === 'unpaid_leave') return 'unpaid_leave';
  if (status === 'absent' || item.is_absent) return 'absent';
  return undefined;
}

// Builds a day-of-month -> status map for a month. Requests are capped so ~30
// single-date calls are not fired at once.
export async function fetchMonthlyAttendanceMap(
  year: number,
  month: number,
  ownUsername?: string | null,
): Promise<Record<number, string>> {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: Record<number, string> = {};
  let next = 1;
  const worker = async () => {
    while (next <= daysInMonth) {
      const day = next++;
      const rec = await fetchAttendanceForDate(year, month, day, ownUsername);
      const status = readAttendanceStatus(rec);
      if (status) days[day] = status;
    }
  };
  const CONCURRENCY = 6;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, daysInMonth) }, worker));
  return days;
}
