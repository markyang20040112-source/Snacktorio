import { hashString64 } from '../core/dataHash';

export const ONBOARDING_STORAGE_KEY = 'snacktorio_onboarding_completed_v1';
export const SECRET_DOOR_SESSION_KEY = 'snacktorio_secret_door_unlocked_v1';

/** SHA/FNV-64 雜湊常數，避免在前端程式碼直接出現明文密碼 */
const SECRET_DOOR_PASSWORD_HASH = '7dd03602b7d1e5af';

export function hasCompletedOnboarding(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    }
  } catch {
    // 忽略隱私模式或配額限制
  }
}

export function resetOnboardingCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    }
  } catch {
    // 忽略例外
  }
}

export function verifySecretDoorPassword(input: string): boolean {
  const normalized = (input || '').trim();
  if (!normalized) return false;
  return hashString64(normalized) === SECRET_DOOR_PASSWORD_HASH;
}

export function isSecretDoorUnlocked(): boolean {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    return sessionStorage.getItem(SECRET_DOOR_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSecretDoorUnlocked(unlocked: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (unlocked) {
      sessionStorage.setItem(SECRET_DOOR_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(SECRET_DOOR_SESSION_KEY);
    }
  } catch {
    // 忽略例外
  }
}
