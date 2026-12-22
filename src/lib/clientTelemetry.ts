import type { VerificationStatus } from '../types';

const CLIENT_ID_KEY = 'uc_client_id';

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const fresh = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_KEY, fresh);
    return fresh;
  } catch {
    return `u-anon-${Date.now().toString(36)}`;
  }
}

export interface TrackUserPayload {
  userId?: string;
  name?: string;
  email?: string | null;
  telegramHandle?: string | null;
  whatsapp?: string | null;
  loginProvider?: 'google' | 'telegram' | 'email';
  avatarUrl?: string;
  telegramMessagedSupport?: boolean;
  telegramSupportMessage?: string;
  city?: string;
  lang?: string;
  isPhotoVerified?: boolean;
  isCertifiedMember?: boolean;
  messagesSent?: number;
  activeCompanionId?: string;
  pageViewsDelta?: number;
  orderDelta?: number;
  spentDelta?: number;
}

export interface UserSyncSnapshot {
  isCertifiedMember?: boolean;
  isPhotoVerified?: boolean;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  verificationPhotoUrl?: string;
  verifiedRealName?: string;
  telegramHandle?: string;
  whatsapp?: string;
  city?: string;
  telegramVerifiedByAdmin?: boolean;
  maxChatCompanions?: number;
  vipUnlimited?: boolean;
  unlockedCompanionIds?: string[];
  isBlocked?: boolean;
  blockedReason?: string;
}

export async function trackUserActivity(
  payload: TrackUserPayload
): Promise<UserSyncSnapshot | null> {
  try {
    const userId = payload.userId || getOrCreateClientId();
    const res = await fetch('/api/users/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        userId,
      }),
    });
    if (res.status === 403) {
      const blockedData = (await res.json().catch(() => ({}))) as {
        blocked?: boolean;
        blockedReason?: string;
      };
      return {
        isBlocked: true,
        blockedReason: blockedData.blockedReason,
      };
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: UserSyncSnapshot;
    };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function fetchMyProfileStatus(
  telegramHandle?: string | null
): Promise<UserSyncSnapshot | null> {
  try {
    const userId = getOrCreateClientId();
    const params = new URLSearchParams({ userId });
    if (telegramHandle && telegramHandle.trim()) {
      params.set('telegramHandle', telegramHandle.trim());
    }
    const res = await fetch(`/api/users/me?${params.toString()}`);
    if (res.status === 403) {
      const blockedData = (await res.json().catch(() => ({}))) as {
        blocked?: boolean;
        blockedReason?: string;
      };
      return {
        isBlocked: true,
        blockedReason: blockedData.blockedReason,
      };
    }
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: UserSyncSnapshot | null };
    return data.user ?? null;
  } catch {
    return null;
  }
}
