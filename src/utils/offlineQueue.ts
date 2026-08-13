import AsyncStorage from '@react-native-async-storage/async-storage';

const QUEUE_KEY = 'offline_request_queue';

interface QueuedRequest {
  id: string;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body: unknown;
  createdAt: string;
  retryCount: number;
}

type QueueListener = (queue: QueuedRequest[]) => void;

let _listeners: QueueListener[] = [];

function notify() {
  getQueue().then((q) => _listeners.forEach((l) => l(q)));
}

export const offlineQueue = {
  async add(request: Omit<QueuedRequest, 'id' | 'createdAt' | 'retryCount'>): Promise<void> {
    const queue = await getQueue();
    queue.push({
      ...request,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      createdAt: new Date().toISOString(),
      retryCount: 0,
    });
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    notify();
  },

  async remove(id: string): Promise<void> {
    const queue = await getQueue();
    const filtered = queue.filter((r) => r.id !== id);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(filtered));
    notify();
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(QUEUE_KEY);
    notify();
  },

  async incrementRetry(id: string): Promise<void> {
    const queue = await getQueue();
    const item = queue.find((r) => r.id === id);
    if (item) {
      item.retryCount += 1;
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
      notify();
    }
  },

  async getAll(): Promise<QueuedRequest[]> {
    return getQueue();
  },

  async getCount(): Promise<number> {
    const queue = await getQueue();
    return queue.length;
  },

  subscribe(listener: QueueListener): () => void {
    _listeners.push(listener);
    return () => {
      _listeners = _listeners.filter((l) => l !== listener);
    };
  },
};

async function getQueue(): Promise<QueuedRequest[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
