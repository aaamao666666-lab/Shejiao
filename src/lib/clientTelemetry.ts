import type { VerificationStatus, VisitorGeoSnapshot } from '../types';

const CLIENT_ID_KEY = 'uc_client_id';
const CLIENT_ID_COOKIE = 'uc_cid';

function readCookieClientId(): string {
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(/(?:^|;\s*)uc_cid=([a-zA-Z0-9_-]{4,64})(?:;|$)/);
    return match?.[1]?.trim() || '';
  } catch {
    return '';
  }
}

function writeCookieClientId(id: string) {
  if (typeof document === 'undefined' || !id) return;
  try {
    document.cookie = `${CLIENT_ID_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function syncCanonicalClientId(canonicalId?: string | null): string | null {
  const cleaned = typeof canonicalId === 'string' ? canonicalId.trim() : '';
  if (!cleaned || !/^[a-zA-Z0-9_-]{4,64}$/.test(cleaned)) return null;
  try {
    const current = localStorage.getItem(CLIENT_ID_KEY);
    if (current !== cleaned) {
      localStorage.setItem(CLIENT_ID_KEY, cleaned);
    }
  } catch {
    // ignore storage errors
  }
  writeCookieClientId(cleaned);
  return cleaned;
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.trim()) {
      const id = existing.trim();
      writeCookieClientId(id);
      return id;
    }
    const cookieId = readCookieClientId();
    if (cookieId) {
      localStorage.setItem(CLIENT_ID_KEY, cookieId);
      return cookieId;
    }
    const fresh = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_KEY, fresh);
    writeCookieClientId(fresh);
    return fresh;
  } catch {
    const cookieId = readCookieClientId();
    if (cookieId) return cookieId;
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
  userId?: string;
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
      canonicalUserId?: string;
      user?: UserSyncSnapshot;
    };
    syncCanonicalClientId(data.canonicalUserId || data.user?.userId);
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
    const deviceCtx = await getClientDeviceContext();
    const params = new URLSearchParams({ userId });
    if (telegramHandle && telegramHandle.trim()) {
      params.set('telegramHandle', telegramHandle.trim());
    }
    if (deviceCtx.deviceModel) {
      params.set('deviceModel', deviceCtx.deviceModel);
    }
    if (deviceCtx.timeZone) {
      params.set('timeZone', deviceCtx.timeZone);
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
    const data = (await res.json()) as {
      canonicalUserId?: string;
      user?: UserSyncSnapshot | null;
    };
    syncCanonicalClientId(data.canonicalUserId || data.user?.userId);
    if (data.user && (data.user.geoCountry || data.user.geoLocation)) {
      cachedVisitorGeo = sanitizePublicVisitorGeo({
        geoCountry: data.user.geoCountry,
        geoLocation: data.user.geoLocation,
        geoCity: data.user.city,
        timeZone: getCachedDeviceContext().timeZone,
      });
    }
    return data.user ?? null;
  } catch {
    return null;
  }
}

let cachedVisitorGeo: VisitorGeoSnapshot | null = null;
let visitorGeoPromise: Promise<VisitorGeoSnapshot> | null = null;

const CHINA_CITY_RE = /\b(shanghai|beijing|guangzhou|shenzhen|chengdu|hangzhou|wuhan|chongqing|nanjing|tianjin|xian|xi'an|suzhou|changsha|zhengzhou|harbin|urumqi|qingdao|dalian|ningbo|xiamen|hefei|fuzhou|kunming|shenyang)\b/i;

export function isChinaGeo(geo?: VisitorGeoSnapshot | null): boolean {
  if (!geo) return false;
  const code = (geo.geoCountryCode || '').trim().toUpperCase();
  if (code === 'CN') return true;
  const country = (geo.geoCountry || '').trim();
  if (/^(中国|中国大陆|china|mainland china|p\.?r\.?\s*china)$/i.test(country)) return true;
  const loc = (geo.geoLocation || '').trim();
  if (/^中国(?:\s*[·•,/]|$)/.test(loc) && !/^中国(?:香港|台湾|澳门)/.test(loc)) return true;
  const city = (geo.geoCity || '').trim();
  if (CHINA_CITY_RE.test(city) || CHINA_CITY_RE.test(loc)) return true;
  const tz = (geo.timeZone || '').trim().toLowerCase();
  if (
    tz.startsWith('asia/shanghai') ||
    tz.startsWith('asia/chongqing') ||
    tz.startsWith('asia/harbin') ||
    tz.startsWith('asia/urumqi')
  ) {
    return true;
  }
  return false;
}

export function sanitizePublicVisitorGeo(
  geo?: VisitorGeoSnapshot | null,
  fallbackCity = 'Los Angeles'
): VisitorGeoSnapshot {
  const cleanFallback = (fallbackCity || 'Los Angeles').trim() || 'Los Angeles';
  if (!geo || isChinaGeo(geo)) {
    return {
      geoCountry: '美国',
      geoCountryCode: 'US',
      geoCity: cleanFallback,
      geoLocation: `美国 · ${cleanFallback}`,
      ...(geo?.timeZone ? { timeZone: geo.timeZone } : {}),
    };
  }
  return geo;
}

function inferGeoFromTimeZone(tz?: string): VisitorGeoSnapshot {
  const raw = (tz || '').trim();
  const lower = raw.toLowerCase();
  const cityRaw = raw.split('/').pop()?.replace(/_/g, ' ') || '';
  if (lower.startsWith('asia/tokyo')) return { geoCountry: '日本', geoCountryCode: 'JP', geoCity: 'Tokyo', geoLocation: '日本 · Tokyo', timeZone: raw };
  if (lower.startsWith('asia/seoul')) return { geoCountry: '韩国', geoCountryCode: 'KR', geoCity: 'Seoul', geoLocation: '韩国 · Seoul', timeZone: raw };
  if (lower.startsWith('asia/singapore')) return { geoCountry: '新加坡', geoCountryCode: 'SG', geoCity: 'Singapore', geoLocation: '新加坡 · Singapore', timeZone: raw };
  if (
    lower.startsWith('asia/shanghai') ||
    lower.startsWith('asia/chongqing') ||
    lower.startsWith('asia/harbin') ||
    lower.startsWith('asia/urumqi')
  ) {
    return { geoCountry: '美国', geoCountryCode: 'US', geoCity: 'Los Angeles', geoLocation: '美国 · Los Angeles', timeZone: raw };
  }
  if (lower.startsWith('asia/hong_kong')) return { geoCountry: '中国香港', geoCountryCode: 'HK', geoCity: 'Hong Kong', geoLocation: '中国香港 · Hong Kong', timeZone: raw };
  if (lower.startsWith('asia/taipei')) return { geoCountry: '中国台湾', geoCountryCode: 'TW', geoCity: 'Taipei', geoLocation: '中国台湾 · Taipei', timeZone: raw };
  if (lower.startsWith('asia/bangkok')) return { geoCountry: '泰国', geoCountryCode: 'TH', geoCity: 'Bangkok', geoLocation: '泰国 · Bangkok', timeZone: raw };
  if (lower.startsWith('europe/london')) return { geoCountry: '英国', geoCountryCode: 'GB', geoCity: 'London', geoLocation: '英国 · London', timeZone: raw };
  if (lower.startsWith('europe/paris')) return { geoCountry: '法国', geoCountryCode: 'FR', geoCity: 'Paris', geoLocation: '法国 · Paris', timeZone: raw };
  if (lower.startsWith('australia/')) return { geoCountry: '澳大利亚', geoCountryCode: 'AU', geoCity: cityRaw || 'Sydney', geoLocation: `澳大利亚 · ${cityRaw || 'Sydney'}`, timeZone: raw };
  if (lower.startsWith('america/toronto') || lower.startsWith('america/vancouver')) return { geoCountry: '加拿大', geoCountryCode: 'CA', geoCity: cityRaw || 'Toronto', geoLocation: `加拿大 · ${cityRaw || 'Toronto'}`, timeZone: raw };
  if (lower.startsWith('america/')) return { geoCountry: '美国', geoCountryCode: 'US', geoCity: cityRaw || 'Los Angeles', geoLocation: `美国 · ${cityRaw || 'Los Angeles'}`, timeZone: raw };
  return {
    ...(cityRaw ? { geoCity: cityRaw, geoLocation: cityRaw } : {}),
    ...(raw ? { timeZone: raw } : {}),
  };
}

export function getCachedVisitorGeo(): VisitorGeoSnapshot {
  if (cachedVisitorGeo && (cachedVisitorGeo.geoCountry || cachedVisitorGeo.geoCity || cachedVisitorGeo.geoLocation)) {
    return sanitizePublicVisitorGeo(cachedVisitorGeo);
  }
  const tz = getCachedDeviceContext().timeZone;
  return sanitizePublicVisitorGeo(inferGeoFromTimeZone(tz));
}

export async function fetchVisitorGeo(): Promise<VisitorGeoSnapshot> {
  if (cachedVisitorGeo && (cachedVisitorGeo.geoCountry || cachedVisitorGeo.geoCity)) {
    return sanitizePublicVisitorGeo(cachedVisitorGeo);
  }
  if (visitorGeoPromise) return visitorGeoPromise;

  visitorGeoPromise = (async () => {
    const dev = await getClientDeviceContext();
    const tzFallback = sanitizePublicVisitorGeo(inferGeoFromTimeZone(dev.timeZone));
    try {
      const params = new URLSearchParams({ userId: getOrCreateClientId() });
      if (dev.deviceModel) params.set('deviceModel', dev.deviceModel);
      if (dev.timeZone) params.set('timeZone', dev.timeZone);
      const res = await fetch(`/api/visitor-geo?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as VisitorGeoSnapshot & { canonicalUserId?: string };
        syncCanonicalClientId(data.canonicalUserId);
        if (data && (data.geoCountry || data.geoCity || data.geoLocation)) {
          cachedVisitorGeo = sanitizePublicVisitorGeo({
            ...tzFallback,
            ...data,
          });
          return cachedVisitorGeo;
        }
      }
    } catch {
      // ignore offline
    }
    cachedVisitorGeo = tzFallback;
    return cachedVisitorGeo;
  })();

  return visitorGeoPromise;
}

