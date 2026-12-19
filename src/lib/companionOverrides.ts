import { useEffect, useState } from 'react';
import type { CompanionProfile } from '../data/profiles';
import type { CompanionOverridesMap } from '../types';

let cachedOverrides: CompanionOverridesMap = {};
let initialized = false;
const listeners = new Set<(map: CompanionOverridesMap) => void>();

function notifyAll() {
  for (const fn of listeners) {
    fn(cachedOverrides);
  }
}

export function setCompanionOverrides(next: CompanionOverridesMap) {
  cachedOverrides = next && typeof next === 'object' ? next : {};
  initialized = true;
  notifyAll();
}

export function getCompanionOverridesSnapshot(): CompanionOverridesMap {
  return cachedOverrides;
}

export function resolveCompanionAvatar(
  profile: CompanionProfile,
  overrides: CompanionOverridesMap = cachedOverrides
): string | undefined {
  const raw = overrides?.[profile.id]?.avatarUrl ?? profile.img;
  if (!raw) return undefined;
  if (raw.startsWith('/') && typeof window !== 'undefined') {
    return `${window.location.origin}${raw}`;
  }
  return raw;
}

export function getWabotChatAttrs(
  profile: CompanionProfile,
  overrides: CompanionOverridesMap = cachedOverrides
): {
  'data-wabot-id': string;
  'data-wabot-name': string;
  'data-wabot-avatar'?: string;
} {
  const avatar = resolveCompanionAvatar(profile, overrides);
  return {
    'data-wabot-id': profile.id,
    'data-wabot-name': profile.name,
    ...(avatar ? { 'data-wabot-avatar': avatar } : {}),
  };
}

export function isWabotActive(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { __wabotChat?: unknown }).__wabotChat);
}

export function openWabotForProfile(profile: CompanionProfile): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    __wabotChat?: unknown;
    WabotChat?: { open?: (c: { id: string; name: string; avatar?: string }) => void };
  };
  if (w.WabotChat?.open) {
    w.WabotChat.open({
      id: profile.id,
      name: profile.name,
      avatar: resolveCompanionAvatar(profile),
    });
    return true;
  }
  return Boolean(w.__wabotChat);
}

export async function refreshCompanionOverrides(): Promise<CompanionOverridesMap> {
  try {
    const res = await fetch('/api/companions/overrides');
    if (!res.ok) return cachedOverrides;
    const data = (await res.json()) as { overrides?: CompanionOverridesMap };
    if (data.overrides && typeof data.overrides === 'object') {
      setCompanionOverrides(data.overrides);
    }
  } catch {
    // ignore offline error
  }
  return cachedOverrides;
}

export function useCompanionOverrides(): CompanionOverridesMap {
  const [map, setMap] = useState<CompanionOverridesMap>(cachedOverrides);

  useEffect(() => {
    listeners.add(setMap);
    if (!initialized) {
      void refreshCompanionOverrides();
    } else {
      setMap(cachedOverrides);
    }
    return () => {
      listeners.delete(setMap);
    };
  }, []);

  return map;
}
