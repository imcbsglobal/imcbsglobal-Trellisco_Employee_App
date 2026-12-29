// React Native's built-in fetch() delivers its result through setTimeout(..., 0).
// Android stops all JS timers while the app is in the background, so a normal
// fetch() started there never settles until the app is opened again.
//
// This version settles directly from the XMLHttpRequest events and uses the
// native request timeout, so it also works while the app is minimized or the
// screen is locked. It supports string bodies and text/JSON responses only.

export type FetchFunction = (url: string, options?: RequestInit) => Promise<Response>;

export function createBackgroundSafeFetch(timeoutMs = 15000): FetchFunction {
  return (url, options = {}) => new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(options.method ?? 'GET', url, true);
    xhr.timeout = timeoutMs;

    for (const [name, value] of Object.entries((options.headers ?? {}) as Record<string, string>)) {
      xhr.setRequestHeader(name, value);
    }

    xhr.onload = () => {
      resolve(new Response(xhr.responseText, { status: xhr.status, statusText: xhr.statusText }));
    };
    xhr.onerror = () => reject(new TypeError('Network request failed'));
    xhr.ontimeout = () => reject(new TypeError('Network request timed out'));
    xhr.onabort = () => reject(new TypeError('Network request aborted'));

    xhr.send((options.body as string | undefined) ?? null);
  });
}
