import { fetchWithAuth } from './auth';

const BASE_URL = 'https://trellisco.in/api';
const SITE_URL = 'https://trellisco.in';

export interface CompanySettings {
  client_id: string;
  setup_completed: boolean;
  name: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  logo: string;
  primaryColor: string;
  currency: string;
  timezone: string;
}

let _cached: CompanySettings | null = null;

export function getCachedCompanySettings(): CompanySettings | null {
  return _cached;
}

export function resolveCompanyLogo(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const logo = raw.trim();
  if (!logo) return null;
  if (logo.startsWith('data:') || /^https?:\/\//i.test(logo)) return logo;
  return `${SITE_URL}${logo.startsWith('/') ? '' : '/'}${logo}`;
}

export async function fetchCompanySettings(): Promise<CompanySettings | null> {
  try {
    const res = await fetchWithAuth(`${BASE_URL}/company-settings/current/`);
    if (!res || !res.ok) return _cached;
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') return _cached;
    _cached = data as CompanySettings;
    return _cached;
  } catch {
    return _cached;
  }
}
