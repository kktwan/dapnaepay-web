export interface UserProfile {
  id: number;
  nickname: string;
  profileImage?: string | null;
  defaultBankName?: string | null;
  defaultAccountNumber?: string | null;
  defaultAccountHolder?: string | null;
  defaultKakaopayLink?: string | null;
}

const TOKEN_KEY = 'dapnaepay_access_token_v1';
const USER_KEY = 'dapnaepay_user_v1';

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(token: string, user: UserProfile) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function setStoredUser(user: UserProfile) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}
