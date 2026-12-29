// ── auth.ts ───────────────────────────────────────────────────
// Singleton token store using expo-secure-store.
// Session persists across app restarts, cleared only on logout.

import * as SecureStore from 'expo-secure-store';
import { createBackgroundSafeFetch, FetchFunction } from './backgroundSafeFetch';

const STORAGE_KEY  = 'auth_session';
const REFRESH_URL  = 'https://trellisco.in/api/token/refresh/';

// Background location uploads can wait on this refresh, so it must not depend on JS timers.
const refreshFetch = createBackgroundSafeFetch(15000);

const DEMO_USER = { username: 'demo@trellisco.app', role: 'Tester' };

let _accessToken:  string | null = null;
let _refreshToken: string | null = null;
let _user: { username: string; role: string } | null = null;

// Prevent multiple simultaneous refresh calls
let _refreshPromise: Promise<boolean> | null = null;
type LogoutListener = () => void;
type AccountChangeListener = (previousAccount: string | null, nextAccount: string | null) => void;
const _logoutListeners: LogoutListener[] = [];
const _accountChangeListeners: AccountChangeListener[] = [];

export const Auth = {
  setTokens(access: string, refresh: string, user: { username: string; role: string }) {
    const previousAccount = _user?.username?.trim().toLowerCase() ?? null;
    const nextAccount = user.username?.trim().toLowerCase() || null;
    _accessToken  = access;
    _refreshToken = refresh;
    _user         = user;
    if (previousAccount !== nextAccount) {
      _accountChangeListeners.forEach((listener) => listener(previousAccount, nextAccount));
    }
    SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify({ access, refresh, user }))
      .then(() => console.log('[Auth] Session saved ✓'))
      .catch((e) => console.log('[Auth] Save failed:', e));
  },

  async restore(): Promise<void> {
    try {
      console.log('[Auth] Restoring session...');
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (raw) {
        const { access, refresh, user } = JSON.parse(raw);
        _accessToken  = access;
        _refreshToken = refresh;
        _user         = user;
        console.log('[Auth] Session restored ✓ isLoggedIn:', !!_accessToken);
      } else {
        console.log('[Auth] No saved session found.');
      }
    } catch (e) {
      console.log('[Auth] restore() error:', e);
    }
  },

  // ── Refresh access token using refresh token ──────────────
  async refreshAccessToken(): Promise<boolean> {
    // Deduplicate concurrent refresh calls
    if (_refreshPromise) return _refreshPromise;

    _refreshPromise = (async () => {
      try {
        if (!_refreshToken) {
          console.log('[Auth] No refresh token available.');
          return false;
        }
        console.log('[Auth] Refreshing access token...');
        const res = await refreshFetch(REFRESH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: _refreshToken }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access) {
          console.log('[Auth] Token refresh failed:', res.status, data);
          return false;
        }
        _accessToken = data.access;
        // Some servers also rotate the refresh token
        if (data.refresh) _refreshToken = data.refresh;
        // Persist updated tokens
        await SecureStore.setItemAsync(
          STORAGE_KEY,
          JSON.stringify({ access: _accessToken, refresh: _refreshToken, user: _user }),
        );
        console.log('[Auth] Token refreshed ✓');
        return true;
      } catch (e) {
        console.log('[Auth] refreshAccessToken error:', e);
        return false;
      } finally {
        _refreshPromise = null;
      }
    })();

    return _refreshPromise;
  },

  getAccessToken(): string | null  { return _accessToken; },
  getRefreshToken(): string | null { return _refreshToken; },
  getUser()                        { return _user; },

  setDemoMode() {
    this.setTokens('demo-access-token', 'demo-refresh-token', DEMO_USER);
  },

  isDemoUser(): boolean {
    return _user?.username === DEMO_USER.username;
  },

  clear() {
    const account = _user?.username?.trim().toLowerCase() ?? null;
    _accessToken  = null;
    _refreshToken = null;
    _user         = null;
    _refreshPromise = null;
    _logoutListeners.forEach((listener) => listener());
    _accountChangeListeners.forEach((listener) => listener(account, null));
    SecureStore.deleteItemAsync(STORAGE_KEY)
      .then(() => console.log('[Auth] Session cleared ✓'))
      .catch((e) => console.log('[Auth] Clear failed:', e));
  },

  isLoggedIn(): boolean { return !!_accessToken; },
  onLogout(listener: LogoutListener): () => void {
    _logoutListeners.push(listener);
    return () => {
      const index = _logoutListeners.indexOf(listener);
      if (index >= 0) _logoutListeners.splice(index, 1);
    };
  },
  onAccountChange(listener: AccountChangeListener): () => void {
    _accountChangeListeners.push(listener);
    return () => {
      const index = _accountChangeListeners.indexOf(listener);
      if (index >= 0) _accountChangeListeners.splice(index, 1);
    };
  },
};

// ── fetchWithAuth ─────────────────────────────────────────────
// Drop-in replacement for fetch() that auto-refreshes on 401.
// Returns null if refresh also fails (caller should redirect to login).
export async function fetchWithAuth(
  url: string,
  options: RequestInit = {},
  request: FetchFunction = fetch,
): Promise<Response | null> {
  const makeHeaders = () => ({
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(Auth.getAccessToken() ? { Authorization: `Bearer ${Auth.getAccessToken()}` } : {}),
    ...(options.headers as Record<string, string> ?? {}),
  });

  // First attempt
  let res = await request(url, { ...options, headers: makeHeaders() });

  // On 401 try to refresh once and retry
  if (res.status === 401) {
    console.log('[fetchWithAuth] 401 — attempting token refresh...');
    const refreshed = await Auth.refreshAccessToken();
    if (!refreshed) {
      console.log('[fetchWithAuth] Refresh failed — session expired.');
      return null; // caller should navigate to Login
    }
    res = await request(url, { ...options, headers: makeHeaders() });
  }

  return res;
}
