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
  deviceModel?: string;
  timeZone?: string;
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
  avatarUrl?: string;
  verificationPhotoUrl?: string;
  verifiedRealName?: string;
  telegramHandle?: string;
  whatsapp?: string;
  city?: string;
  geoCountry?: string;
  geoLocation?: string;
  deviceModel?: string;
  telegramVerifiedByAdmin?: boolean;
  maxChatCompanions?: number;
  vipUnlimited?: boolean;
  unlockedCompanionIds?: string[];
  isBlocked?: boolean;
  blockedReason?: string;
}

interface ClientDeviceContext {
  deviceModel?: string;
  timeZone?: string;
}

let cachedDeviceContext: ClientDeviceContext | null = null;
let deviceContextPromise: Promise<ClientDeviceContext> | null = null;

function inferIosScreenModel(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent || '';
  if (!/iPhone|iPad/i.test(ua)) return '';
  const w = Math.min(window.screen?.width || 0, window.screen?.height || 0);
  const h = Math.max(window.screen?.width || 0, window.screen?.height || 0);
  const dpr = window.devicePixelRatio || 1;
  if (/iPad/i.test(ua)) {
    return w && h ? `iPad (${w}×${h})` : 'Apple iPad';
  }
  if (w === 440 && h === 956) return 'Apple iPhone 16 Pro Max';
  if (w === 402 && h === 874) return 'Apple iPhone 16 Pro';
  if (w === 430 && h === 932) return 'Apple iPhone 14/15/16 Pro Max / Plus';
  if (w === 393 && h === 852) return 'Apple iPhone 14 Pro / 15 / 16';
  if (w === 428 && h === 926) return 'Apple iPhone 12/13/14 Pro Max / Plus';
  if (w === 390 && h === 844) return 'Apple iPhone 12/13/14';
  if (w === 375 && h === 812) return 'Apple iPhone X/XS/11 Pro/12-13 mini';
  if (w === 414 && h === 896) return dpr >= 3 ? 'Apple iPhone XS Max / 11 Pro Max' : 'Apple iPhone XR / 11';
  if (w === 375 && h === 667) return 'Apple iPhone SE / 6-8';
  return w && h ? `Apple iPhone (${w}×${h})` : 'Apple iPhone';
}

export function getCachedDeviceContext(): ClientDeviceContext {
  if (cachedDeviceContext) return cachedDeviceContext;
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    timeZone = undefined;
  }
  const iosGuess = inferIosScreenModel();
  return {
    ...(iosGuess ? { deviceModel: iosGuess } : {}),
    ...(timeZone ? { timeZone } : {}),
  };
}

export async function getClientDeviceContext(): Promise<ClientDeviceContext> {
  if (cachedDeviceContext) return cachedDeviceContext;
  if (deviceContextPromise) return deviceContextPromise;

  deviceContextPromise = (async () => {
    const base = getCachedDeviceContext();
    let model = base.deviceModel || '';
    try {
      const navAny = navigator as Navigator & {
        userAgentData?: {
          model?: string;
          platform?: string;
          getHighEntropyValues?: (
            hints: string[]
          ) => Promise<{ model?: string; platform?: string; platformVersion?: string }>;
        };
      };
      if (navAny.userAgentData?.getHighEntropyValues) {
        const hi = await navAny.userAgentData
          .getHighEntropyValues(['model', 'platform', 'platformVersion'])
          .catch(() => ({} as { model?: string; platform?: string; platformVersion?: string }));
        const rawModel = (hi.model || navAny.userAgentData.model || '').trim();
        const plat = (hi.platform || navAny.userAgentData.platform || '').trim();
        const ver = (hi.platformVersion || '').split('.')[0]?.trim();
        if (rawModel) {
          model = plat && !rawModel.toLowerCase().includes(plat.toLowerCase())
            ? `${rawModel} (${plat}${ver ? ` ${ver}` : ''})`
            : rawModel;
        } else if (!model && plat) {
          model = ver ? `${plat} ${ver}` : plat;
        }
      }
    } catch {
      // ignore UA-CH failure
    }
    cachedDeviceContext = {
      ...(model ? { deviceModel: model } : {}),
      ...(base.timeZone ? { timeZone: base.timeZone } : {}),
    };
    return cachedDeviceContext;
  })();

  return deviceContextPromise;
}

export async function trackUserActivity(
  payload: TrackUserPayload
): Promise<UserSyncSnapshot | null> {
  try {
    const userId = payload.userId || getOrCreateClientId();
    const deviceCtx = await getClientDeviceContext();
    const res = await fetch('/api/users/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceModel: deviceCtx.deviceModel,
        timeZone: deviceCtx.timeZone,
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
