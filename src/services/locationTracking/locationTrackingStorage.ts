import AsyncStorage from '@react-native-async-storage/async-storage';
import { Auth } from '../../utils/auth';
import { QueuedLocationPoint } from './locationTrackingTypes';

const QUEUE_KEY = '@trellisco_location_tracking_queue';
export const MAX_LOCATION_QUEUE_SIZE = 200;
export const LOCATION_QUEUE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export async function getQueuedLocationPoints(): Promise<QueuedLocationPoint[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - LOCATION_QUEUE_RETENTION_MS;
    return parsed
      .filter((item): item is QueuedLocationPoint =>
        !!item && typeof item === 'object' &&
        typeof item.account === 'string' &&
        typeof item.latitude === 'number' &&
        typeof item.longitude === 'number',
      )
      .filter((item) => new Date(item.captured_at).getTime() >= cutoff);
  } catch {
    return [];
  }
}

async function saveQueuedLocationPoints(points: QueuedLocationPoint[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(points.slice(-MAX_LOCATION_QUEUE_SIZE)));
}

export async function enqueueLocationPoint(point: Omit<QueuedLocationPoint, 'id' | 'retry_count' | 'next_retry_at'>): Promise<void> {
  const account = Auth.getUser()?.username?.trim();
  if (!account || account !== point.account) return;

  const queue = await getQueuedLocationPoints();
  const timestamp = `${point.captured_at}_${point.latitude}_${point.longitude}`;
  if (queue.some((item) => `${item.captured_at}_${item.latitude}_${item.longitude}` === timestamp)) return;

  queue.push({
    ...point,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    retry_count: 0,
    next_retry_at: new Date().toISOString(),
  });
  await saveQueuedLocationPoints(queue);
}

export async function clearLocationQueue(account?: string): Promise<void> {
  if (!account) {
    await AsyncStorage.removeItem(QUEUE_KEY);
    return;
  }
  const queue = await getQueuedLocationPoints();
  await saveQueuedLocationPoints(queue.filter((item) => item.account !== account));
}

export async function updateQueuedLocationPoints(points: QueuedLocationPoint[]): Promise<void> {
  await saveQueuedLocationPoints(points);
}
