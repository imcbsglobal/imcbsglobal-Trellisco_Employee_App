// ── auth.ts ───────────────────────────────────────────────────
// Singleton token store using expo-secure-store.
// Session persists across app restarts, cleared only on logout.

import * as SecureStore from 'expo-secure-store';

const STORAGE_KEY = 'auth_session';

let _accessToken: string | null = null;
let _refreshToken: string | null = null;
let _user: { username: string; role: string } | null = null;

export const Auth = {
  setTokens(access: string, refresh: string, user: { username: string; role: string }) {
    _accessToken  = access;
    _refreshToken = refresh;
    _user         = user;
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

  getAccessToken(): string | null  { return _accessToken; },
  getRefreshToken(): string | null { return _refreshToken; },
  getUser()                        { return _user; },

  clear() {
    _accessToken  = null;
    _refreshToken = null;
    _user         = null;
    SecureStore.deleteItemAsync(STORAGE_KEY)
      .then(() => console.log('[Auth] Session cleared ✓'))
      .catch((e) => console.log('[Auth] Clear failed:', e));
  },

  isLoggedIn(): boolean { return !!_accessToken; },
};