import { useEffect, useState } from 'react';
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
