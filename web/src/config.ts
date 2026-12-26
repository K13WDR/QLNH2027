const STORAGE_GAS_URL_KEY = 'wm_gas_url';
const STORAGE_PASSCODE_KEY = 'wm_passcode';
const STORAGE_MY_MEMBER_KEY = 'wm_my_member_id';
const STORAGE_THEME_KEY = 'wm_theme';
const STORAGE_SETTLED_KEY = 'wm_settled_transfers';

export const ENV_GAS_URL: string = (import.meta.env.VITE_GAS_URL || '').trim();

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

export function getSavedMyMemberId(): string {
  try {
    return localStorage.getItem(STORAGE_MY_MEMBER_KEY) || '';
  } catch {
    return '';
  }
}

export function saveMyMemberId(id: string): void {
  try {
    localStorage.setItem(STORAGE_MY_MEMBER_KEY, id);
  } catch {
    // ignore
  }
}

export function getSavedTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(STORAGE_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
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
