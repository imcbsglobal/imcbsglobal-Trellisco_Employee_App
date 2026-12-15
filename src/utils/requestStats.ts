// ── requestStats.ts ────────────────────────────────────────────
// Single source of truth for employee request lists and for the
// Total / Approved / Pending / Rejected counters derived from them.
//
// Both the Home dashboard ("My Requests") and the Requests screen
// read from here so their numbers can never drift apart. All six
// request types are always fetched: the old Home-only fetcher
// queried just leave / late / early and silently dropped WFH,
// salary advance and regularisation requests from its totals.

import { fetchWithAuth } from './auth';
import { filterOwnRecords, fetchOwnUsername } from './attendance';

const BASE_URL = 'https://trellisco.in/api';

const REQUEST_ENDPOINTS = {
  Leave:      '/attendance/leave-requests/',
  Late:       '/attendance/late-arrival-requests/',
  Early:      '/attendance/early-departure-requests/',
  WFH:        '/attendance/wfh-requests/',
  Salary:     '/attendance/salary-advance-requests/',
  Regularize: '/attendance/regularization-requests/',
} as const;

export type RequestType = keyof typeof REQUEST_ENDPOINTS;

export interface NormalisedRequest {
  id: number | string;
  type: RequestType;
  durationType: string | null;
  subtype: string;
  status: string;
  from: string;
  to: string;
  days: number | string | null;
  reason: string;
  appliedOn: string;
  approvedBy: string | null;
  checkIn: string | null;
  checkOut: string | null;
}

export interface RequestCounts {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

// Handles: plain array, { results: [] }, { data: [] }, { attendance: [] },
// { attendance: {} }, and a bare single object.
const toArray = (data: any): any[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.attendance)) return data.attendance;
  if (data?.attendance && typeof data.attendance === 'object') return [data.attendance];
  if (data?.id) return [data];
  return [];
};

const readStatus = (item: any, type: RequestType): string => {
  if (type === 'Late')  return capitalise(item?.late_request_status ?? item?.status ?? 'Pending');
  if (type === 'Early') return capitalise(item?.early_departure_status ?? item?.status ?? 'Pending');
  return capitalise(item?.status ?? 'Pending');
};

const readSubtype = (item: any, type: RequestType): string => {
  switch (type) {
    case 'Leave':      return item?.leave_type_display ?? item?.leave_type ?? 'Leave';
    case 'Late':       return 'Late Arrival';
    case 'Early':      return 'Early Departure';
    case 'WFH':        return 'Work From Home';
    case 'Salary':     return `Salary Advance – ${item?.amount_display ?? item?.amount ?? ''}`;
    case 'Regularize': return item?.request_type_display ?? item?.request_type ?? item?.correction_type ?? 'Regularize Attendance';
  }
};

const normalise = (items: any[], type: RequestType): NormalisedRequest[] =>
  items.map((item: any, i: number) => {
    const createdDay = item?.created_at?.split('T')[0] ?? '';
    return {
      id:         item?.id ?? `${type[0]}${i + 1}`,
      type,
      durationType: type === 'Leave' ? item?.duration_type ?? null : null,
      subtype:    readSubtype(item, type),
      status:     readStatus(item, type),
      from:       item?.start_date ?? item?.date ?? createdDay,
      to:         item?.end_date ?? item?.date ?? createdDay,
      days:       item?.total_days ?? item?.days_count ?? null,
      reason:
        type === 'Late'
          ? item?.late_request_reason ?? item?.reason ?? ''
          : item?.reason ?? '',
      appliedOn:  item?.applied_on ?? createdDay,
      approvedBy:
        type === 'Late'
          ? item?.late_approved_by_name ?? null
          : item?.reviewed_by_name ?? item?.approved_by ?? null,
      checkIn:    type === 'Regularize' ? item?.check_in_time_formatted ?? item?.check_in_time ?? null : null,
      checkOut:   type === 'Regularize' ? item?.check_out_time_formatted ?? item?.check_out_time ?? null : null,
    };
  });

// Admin accounts receive every employee's rows from these request endpoints,
// so each list is scoped to the logged-in user before counting — otherwise the
// Home "My Requests" totals include other people's requests. Rows only carry
// `user_username` on some backends, so the filter is applied only when the
// field is actually present (otherwise behaviour is unchanged).
export const fetchAllRequests = async (): Promise<NormalisedRequest[]> => {
  const entries = Object.entries(REQUEST_ENDPOINTS) as Array<[RequestType, string]>;

  const own = await fetchOwnUsername();

  const responses = await Promise.all(
    entries.map(([, path]) => fetchWithAuth(`${BASE_URL}${path}`)),
  );

  const lists = await Promise.all(
    responses.map(async (res) => {
      if (!res || !res.ok) return [];
      const raw = toArray(await res.json().catch(() => null));
      const hasOwner = raw.some(
        (r: any) => r && typeof r.user_username === 'string' && r.user_username,
      );
      return hasOwner ? filterOwnRecords(raw, own) : raw;
    }),
  );

  const all: NormalisedRequest[] = [];
  lists.forEach((items, i) => { all.push(...normalise(items, entries[i][0])); });
  return all;
};

export const countByStatus = (requests: NormalisedRequest[]): RequestCounts => ({
  total:    requests.length,
  approved: requests.filter((r) => r.status === 'Approved').length,
  pending:  requests.filter((r) => r.status === 'Pending').length,
  rejected: requests.filter((r) => r.status === 'Rejected').length,
});
