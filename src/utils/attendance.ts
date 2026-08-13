// ── attendance.ts ──────────────────────────────────────────────
// Helpers for attendance records.
// Admin users receive all employees' records from the attendance
// endpoints; these helpers keep only the logged-in user's records.

import { Auth } from './auth';

export function filterOwnRecords<T extends { user_username?: string | null }>(list: T[]): T[] {
  const u = Auth.getUser()?.username ?? null;
  if (!u) return list;
  return list.filter((r) =>
    r.user_username && String(r.user_username).toLowerCase() === u.toLowerCase()
  );
}
