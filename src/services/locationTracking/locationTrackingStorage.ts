import AsyncStorage from '@react-native-async-storage/async-storage';
import { Auth } from '../../utils/auth';
import { LocationTrackingConsent, LocationTrackingDebugState, QueuedLocationPoint } from './locationTrackingTypes';

const QUEUE_KEY = '@trellisco_location_tracking_queue';
const CONSENT_KEY = '@trellisco_location_tracking_consent';
const DEBUG_KEY = '@trellisco_location_tracking_debug';
export const MAX_LOCATION_QUEUE_SIZE = 200;
export const LOCATION_QUEUE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
let queueMutationPromise: Promise<void> = Promise.resolve();
let debugMutationPromise: Promise<void> = Promise.resolve();

function normalizeAccount(account?: string | null): string | null {
  const value = account?.trim();
  return value ? value : null;
}

function defaultDebugState(account: string | null): LocationTrackingDebugState {
  return {
    account,
    updated_at: null,
    task_registered: false,
    task_running: false,
    foreground_permission: null,
    background_permission: null,
    consent: null,
    consent_source: 'none',
    last_consent_checked_at: null,
    last_reconcile_at: null,
    last_reconcile_result: null,
    last_start_at: null,
    last_start_result: null,
    last_stop_at: null,
    last_stop_reason: null,
    last_capture_at: null,
    last_capture_latitude: null,
    last_capture_longitude: null,
    last_capture_accuracy_meters: null,
    last_enqueue_at: null,
    last_background_task_invocation_at: null,
    last_flush_at: null,
    last_flush_result: null,
    last_sent_at: null,
    last_sent_count: 0,
    last_background_post_attempt_at: null,
    last_background_post_result: null,
    last_background_post_status: null,
    last_background_post_error: null,
    last_background_next_update_at: null,
    last_foreground_post_attempt_at: null,
    last_foreground_post_result: null,
    last_foreground_post_status: null,
    last_foreground_post_error: null,
    last_foreground_next_update_at: null,
    queue_size: 0,
    last_error: null,
  };
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

async function loadQueuedLocationPoints(): Promise<{ points: QueuedLocationPoint[]; changed: boolean }> {
  const parsed = await readJson<unknown[]>(QUEUE_KEY, []);
  if (!Array.isArray(parsed)) return { points: [], changed: true };
  const cutoff = Date.now() - LOCATION_QUEUE_RETENTION_MS;
  const validPoints = parsed
    .filter((item): item is QueuedLocationPoint =>
      !!item && typeof item === 'object' &&
      typeof (item as any).account === 'string' &&
      typeof (item as any).latitude === 'number' &&
      typeof (item as any).longitude === 'number' &&
      typeof (item as any).captured_at === 'string',
    )
    .filter((item) => {
      const t = new Date(item.captured_at).getTime();
      return Number.isFinite(t) && t >= cutoff;
    });
  const newestByAccount = new Map<string, QueuedLocationPoint>();
  for (const point of validPoints) {
    const current = newestByAccount.get(point.account);
    if (!current) {
      newestByAccount.set(point.account, point);
      continue;
    }
    const newest = new Date(point.captured_at).getTime() > new Date(current.captured_at).getTime() ? point : current;
    const retryTimes = [Date.parse(current.next_retry_at), Date.parse(point.next_retry_at)].filter(Number.isFinite);
    newestByAccount.set(point.account, {
      ...newest,
      retry_count: Math.max(current.retry_count, point.retry_count),
      next_retry_at: retryTimes.length ? new Date(Math.max(...retryTimes)).toISOString() : newest.next_retry_at,
    });
  }
  const points = Array.from(newestByAccount.values());
  return { points, changed: JSON.stringify(parsed) !== JSON.stringify(points) };
}

export async function getQueuedLocationPoints(): Promise<QueuedLocationPoint[]> {
  const operation = queueMutationPromise.then(async () => {
    const loaded = await loadQueuedLocationPoints();
    if (loaded.changed) await saveQueuedLocationPoints(loaded.points);
    return loaded.points;
  });
  queueMutationPromise = operation.then(() => undefined, () => undefined);
  return operation;
}

async function saveQueuedLocationPoints(points: QueuedLocationPoint[]): Promise<void> {
  await writeJson(QUEUE_KEY, points.slice(-MAX_LOCATION_QUEUE_SIZE));
}

export async function getQueueSize(account?: string | null): Promise<number> {
  const queue = await getQueuedLocationPoints();
  const acct = normalizeAccount(account);
  return acct ? queue.filter((item) => item.account === acct).length : queue.length;
}

export async function enqueueLocationPoint(
  point: Omit<QueuedLocationPoint, 'id' | 'retry_count' | 'next_retry_at'>,
  options: { retryImmediately?: boolean } = {},
): Promise<boolean> {
  const account = normalizeAccount(Auth.getUser()?.username) ?? normalizeAccount(point.account);
  if (!account || account !== point.account) return false;

  const enqueueResult = await mutateQueuedLocationPoints((queue) => {
    const newest = queue.find((item) => item.account === account);
    const capturedAt = new Date(point.captured_at).getTime();
    const newestCapturedAt = newest ? new Date(newest.captured_at).getTime() : -Infinity;
    if (newest && capturedAt <= newestCapturedAt) {
      return {
        points: queue,
        result: { enqueued: false, queueSize: queue.filter((item) => item.account === account).length },
      };
    }

    const retryAt = options.retryImmediately
      ? Date.now()
      : (newest ? new Date(newest.next_retry_at).getTime() : Date.now());
    const nextPoint: QueuedLocationPoint = {
      ...point,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
      retry_count: newest?.retry_count ?? 0,
      next_retry_at: new Date(Math.max(Date.now(), Number.isFinite(retryAt) ? retryAt : 0)).toISOString(),
    };
    return {
      points: [...queue.filter((item) => item.account !== account), nextPoint],
      result: { enqueued: true, queueSize: 1 },
    };
  });
  await updateLocationTrackingDebug(account, {
    last_enqueue_at: enqueueResult.enqueued ? new Date().toISOString() : undefined,
    queue_size: enqueueResult.queueSize,
  });
  return enqueueResult.enqueued;
}

export async function clearLocationQueue(account?: string): Promise<void> {
  const acct = normalizeAccount(account);
  if (!acct) {
    const operation = queueMutationPromise.then(() => AsyncStorage.removeItem(QUEUE_KEY));
    queueMutationPromise = operation.then(() => undefined, () => undefined);
    await operation;
    return;
  }
  await mutateQueuedLocationPoints((queue) => ({
    points: queue.filter((item) => item.account !== acct),
    result: undefined,
  }));
  await updateLocationTrackingDebug(acct, { queue_size: 0 });
}

export async function mutateQueuedLocationPoints<T>(
  mutate: (points: QueuedLocationPoint[]) => { points: QueuedLocationPoint[]; result: T },
): Promise<T> {
  const operation = queueMutationPromise.then(async () => {
    const current = (await loadQueuedLocationPoints()).points;
    const updated = mutate(current);
    await saveQueuedLocationPoints(updated.points);
    return updated.result;
  });
  queueMutationPromise = operation.then(() => undefined, () => undefined);
  return operation;
}

type ConsentCache = Record<string, { consent: LocationTrackingConsent; updated_at: string }>;

export async function cacheLocationTrackingConsent(account: string, consent: LocationTrackingConsent): Promise<void> {
  const acct = normalizeAccount(account);
  if (!acct) return;
  const cache = await readJson<ConsentCache>(CONSENT_KEY, {});
  cache[acct] = { consent, updated_at: new Date().toISOString() };
  await writeJson(CONSENT_KEY, cache);
}

export async function getCachedLocationTrackingConsent(account?: string | null): Promise<LocationTrackingConsent | null> {
  const acct = normalizeAccount(account ?? Auth.getUser()?.username);
  if (!acct) return null;
  const cache = await readJson<ConsentCache>(CONSENT_KEY, {});
  return cache[acct]?.consent ?? null;
}

type DebugCache = Record<string, LocationTrackingDebugState>;

export async function getLocationTrackingDebug(account?: string | null): Promise<LocationTrackingDebugState> {
  const acct = normalizeAccount(account ?? Auth.getUser()?.username);
  const cache = await readJson<DebugCache>(DEBUG_KEY, {});
  const base = defaultDebugState(acct);
  if (!acct) return base;
  const existing = cache[acct];
  return existing ? { ...base, ...existing, account: acct } : base;
}

export function updateLocationTrackingDebug(
  account: string | null | undefined,
  patch: Partial<LocationTrackingDebugState>,
): Promise<LocationTrackingDebugState> {
  const operation = debugMutationPromise.then(async () => {
    const acct = normalizeAccount(account ?? Auth.getUser()?.username);
    const cache = await readJson<DebugCache>(DEBUG_KEY, {});
    const current = acct ? (cache[acct] ? { ...defaultDebugState(acct), ...cache[acct], account: acct } : defaultDebugState(acct)) : defaultDebugState(null);
    const next: LocationTrackingDebugState = {
      ...current,
      ...patch,
      account: acct,
      updated_at: new Date().toISOString(),
    };
    if (acct) {
      cache[acct] = next;
      await writeJson(DEBUG_KEY, cache);
    }
    return next;
  });
  debugMutationPromise = operation.then(() => undefined, () => undefined);
  return operation;
}
