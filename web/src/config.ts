const STORAGE_GAS_URL_KEY = 'wm_gas_url';
const STORAGE_PASSCODE_KEY = 'wm_passcode';
const STORAGE_MY_MEMBER_KEY = 'wm_my_member_id';
const STORAGE_REMEMBER_IDENTITY_KEY = 'wm_remember_identity';
const STORAGE_THEME_KEY = 'wm_theme';
const STORAGE_SETTLED_KEY = 'wm_settled_transfers';
const STORAGE_READ_MSG_IDS_KEY = 'wm_read_board_ids';
const STORAGE_NOTIFY_ENABLED_KEY = 'wm_notify_enabled';
const STORAGE_TRIP_PROFILES_KEY = 'wm_trip_profiles';

export const ENV_GAS_URL: string = (import.meta.env.VITE_GAS_URL || '').trim();

export interface TripProfile {
  id: string;
  name: string;
  gasUrl: string;
  passcode: string;
  savedAt: string;
}

export function getSavedGasUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_GAS_URL_KEY);
    if (saved !== null) return saved.trim();
  } catch {
    // ignore
  }
  return ENV_GAS_URL;
}

export function saveGasUrl(url: string): void {
  try {
    localStorage.setItem(STORAGE_GAS_URL_KEY, url.trim());
  } catch {
    // ignore
  }
}

export function getSavedPasscode(): string {
  try {
    return (localStorage.getItem(STORAGE_PASSCODE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function savePasscode(code: string): void {
  try {
    localStorage.setItem(STORAGE_PASSCODE_KEY, code.trim());
  } catch {
    // ignore
  }
}

export function getSavedRememberIdentity(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_REMEMBER_IDENTITY_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function getSavedMyMemberId(): string {
  try {
    const fromLocal = localStorage.getItem(STORAGE_MY_MEMBER_KEY);
    if (fromLocal) return fromLocal;
    const fromSession = sessionStorage.getItem(STORAGE_MY_MEMBER_KEY);
    if (fromSession) return fromSession;
  } catch {
    // ignore
  }
  return '';
}

export function saveMyMemberId(id: string, remember = true): void {
  try {
    localStorage.setItem(STORAGE_REMEMBER_IDENTITY_KEY, String(remember));
    if (!id) {
      localStorage.removeItem(STORAGE_MY_MEMBER_KEY);
      sessionStorage.removeItem(STORAGE_MY_MEMBER_KEY);
      return;
    }
    if (remember) {
      localStorage.setItem(STORAGE_MY_MEMBER_KEY, id);
      sessionStorage.removeItem(STORAGE_MY_MEMBER_KEY);
    } else {
      sessionStorage.setItem(STORAGE_MY_MEMBER_KEY, id);
      localStorage.removeItem(STORAGE_MY_MEMBER_KEY);
    }
  } catch {
    // ignore
  }
}

export type ThemePreference = 'system' | 'light' | 'dark';

export function getSavedTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(STORAGE_THEME_KEY);
    if (val === 'dark' || val === 'light' || val === 'system') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function getSavedSettledTransfers(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_SETTLED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSettledTransfers(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(STORAGE_SETTLED_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getSavedReadMessageIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_READ_MSG_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveReadMessageIds(ids: string[]): void {
  try {
    const trimmed = Array.from(new Set(ids)).slice(-500);
    localStorage.setItem(STORAGE_READ_MSG_IDS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export function getSavedNotificationsEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_NOTIFY_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveNotificationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_NOTIFY_ENABLED_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export function getSavedTripProfiles(): TripProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_TRIP_PROFILES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTripProfiles(profiles: TripProfile[]): void {
  try {
    localStorage.setItem(STORAGE_TRIP_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // ignore
  }
}

export function clearSensitiveLocalStorage(clearProfiles = false): void {
  try {
    localStorage.removeItem(STORAGE_PASSCODE_KEY);
    localStorage.removeItem(STORAGE_MY_MEMBER_KEY);
    localStorage.removeItem(STORAGE_SETTLED_KEY);
    localStorage.removeItem(STORAGE_READ_MSG_IDS_KEY);
    sessionStorage.removeItem(STORAGE_MY_MEMBER_KEY);
    if (clearProfiles) {
      localStorage.removeItem(STORAGE_TRIP_PROFILES_KEY);
    }
  } catch {
    // ignore
  }
}
