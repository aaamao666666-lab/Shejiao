import { useEffect, useState } from 'react';
import type { CompanionProfile } from '../catalog/profiles';
import { setSiteSupportConfig } from './siteSupport';
import type { CompanionOverridesMap, SiteSupportConfig } from '../types';

let cachedOverrides: CompanionOverridesMap = {};
let cachedOverridesJson = '{}';
let initialized = false;
const listeners = new Set<(map: CompanionOverridesMap) => void>();

function notifyAll() {
  for (const fn of listeners) {
    fn(cachedOverrides);
  }
}

export function setCompanionOverrides(next: CompanionOverridesMap) {
  const normalized = next && typeof next === 'object' ? next : {};
  let nextJson = '{}';
  try {
    nextJson = JSON.stringify(normalized);
  } catch {
    nextJson = '';
  }
  const changed = !initialized || !nextJson || nextJson !== cachedOverridesJson;
  cachedOverrides = normalized;
  if (nextJson) cachedOverridesJson = nextJson;
  initialized = true;
  if (changed) {
    notifyAll();
  }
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
    const data = (await res.json()) as {
      overrides?: CompanionOverridesMap;
      supportConfig?: SiteSupportConfig;
    };
    if (data.overrides && typeof data.overrides === 'object') {
      setCompanionOverrides(data.overrides);
    }
    if (data.supportConfig && typeof data.supportConfig === 'object') {
      setSiteSupportConfig(data.supportConfig);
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
