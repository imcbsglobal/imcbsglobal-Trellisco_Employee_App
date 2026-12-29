import { fetchWithAuth } from './auth';
import { createBackgroundSafeFetch } from './backgroundSafeFetch';

const BASE_URL = 'https://trellisco.in/api';

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
  status: number;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeout?: number;
  signal?: AbortSignal;
  /** Set for requests that must also complete while the app is in the background. */
  backgroundSafe?: boolean;
}

async function request<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const { body, timeout = 15000, backgroundSafe = false, ...fetchOptions } = options;
  const url = `${BASE_URL}${endpoint}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const combinedSignal = options.signal
    ? combineSignals(options.signal, controller.signal)
    : controller.signal;

  try {
    const res = await fetchWithAuth(url, {
      method: fetchOptions.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(fetchOptions.headers as Record<string, string>),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: combinedSignal,
    }, backgroundSafe ? createBackgroundSafeFetch(timeout) : undefined);

    clearTimeout(timeoutId);

    if (!res) {
      return { data: null, error: 'Session expired. Please login again.', status: 401 };
    }

    const text = await res.text();
    let parsed: T | null = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      return { data: null, error: 'Invalid server response', status: res.status };
    }

    if (!res.ok) {
      const message =
        (parsed as Record<string, unknown>)?.detail as string ??
        (parsed as Record<string, unknown>)?.message as string ??
        `Request failed with status ${res.status}`;
      return { data: null, error: message, status: res.status };
    }

    return { data: parsed, error: null, status: res.status };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    // DOMException is not a global in React Native, so compare by name.
    if ((err as { name?: string } | null)?.name === 'AbortError') {
      return { data: null, error: 'Request timed out', status: 0 };
    }
    const message =
      err instanceof Error ? err.message : 'An unknown network error occurred';
    return { data: null, error: `Network error: ${message}`, status: 0 };
  }
}

function combineSignals(...signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      return controller.signal;
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

export const api = {
  get<T>(endpoint: string, options?: RequestOptions) {
    return request<T>(endpoint, { ...options, method: 'GET' });
  },
  post<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return request<T>(endpoint, { ...options, method: 'POST', body });
  },
  put<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return request<T>(endpoint, { ...options, method: 'PUT', body });
  },
  patch<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return request<T>(endpoint, { ...options, method: 'PATCH', body });
  },
  delete<T>(endpoint: string, options?: RequestOptions) {
    return request<T>(endpoint, { ...options, method: 'DELETE' });
  },
};
