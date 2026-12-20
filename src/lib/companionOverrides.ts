import { useEffect, useState } from 'react';
import type { CompanionProfile } from '../catalog/profiles';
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
  _profile: CompanionProfile,
  _overrides: CompanionOverridesMap = cachedOverrides
): Record<string, never> {
  return {};
}

export function isWabotActive(): boolean {
  return false;
}

export function openWabotForProfile(_profile: CompanionProfile): boolean {
  return false;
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
