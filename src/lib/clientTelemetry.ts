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
  loginProvider?: 'google' | 'telegram' | 'email';
  avatarUrl?: string;
  telegramMessagedSupport?: boolean;
  telegramSupportMessage?: string;
  city?: string;
  lang?: string;
  isPhotoVerified?: boolean;
  isCertifiedMember?: boolean;
  messagesSent?: number;
  pageViewsDelta?: number;
  orderDelta?: number;
  spentDelta?: number;
}

export async function trackUserActivity(payload: TrackUserPayload): Promise<{
  isCertifiedMember?: boolean;
} | null> {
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
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: { isCertifiedMember?: boolean };
    };
    return data.user ?? null;
  } catch {
    return null;
  }
}
