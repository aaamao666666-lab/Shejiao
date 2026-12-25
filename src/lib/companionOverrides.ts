import { useEffect, useState } from 'react';
import { PROFILES, type CompanionProfile } from '../catalog/profiles';
import { setSiteSupportConfig } from './siteSupport';
import type {
  CompanionOverridesMap,
  CustomCompanionRecord,
  SiteSupportConfig,
} from '../types';

let cachedOverrides: CompanionOverridesMap = {};
let cachedOverridesJson = '{}';
let cachedCustomCompanions: CustomCompanionRecord[] = [];
let cachedCustomCompanionsJson = '[]';
let cachedMergedCompanions: CompanionProfile[] = PROFILES;
let initialized = false;

const listeners = new Set<(map: CompanionOverridesMap) => void>();
const companionListeners = new Set<(list: CompanionProfile[]) => void>();

function toMergedProfile(
  base: CompanionProfile,
  ov?: CompanionOverridesMap[string]
): CompanionProfile {
  if (!ov) return base;
  return {
    ...base,
    name: ov.name?.trim() ? ov.name.trim() : base.name,
    firstName: ov.firstName?.trim()
      ? ov.firstName.trim()
      : ov.name?.trim()
        ? ov.name.trim().split(/\s+/)[0] || base.firstName
        : base.firstName,
    age: typeof ov.age === 'number' && ov.age >= 18 && ov.age <= 99 ? ov.age : base.age,
    city: ov.city?.trim() ? ov.city.trim() : base.city,
    state: ov.state?.trim() ? ov.state.trim() : base.state,
    job: ov.job?.trim() ? ov.job.trim() : base.job,
    jobZh: ov.jobZh?.trim() ? ov.jobZh.trim() : base.jobZh,
    about: ov.about?.trim() ? ov.about.trim() : base.about,
    aboutZh: ov.aboutZh?.trim() ? ov.aboutZh.trim() : base.aboutZh,
    tags: Array.isArray(ov.tags) && ov.tags.length > 0 ? ov.tags : base.tags,
    tagsZh: Array.isArray(ov.tagsZh) && ov.tagsZh.length > 0 ? ov.tagsZh : base.tagsZh,
    greeting: ov.greeting?.trim() ? ov.greeting.trim() : base.greeting,
    greetingZh: ov.greetingZh?.trim() ? ov.greetingZh.trim() : base.greetingZh,
    featured: typeof ov.featured === 'boolean' ? ov.featured : base.featured,
    img: ov.avatarUrl?.trim() ? ov.avatarUrl.trim() : base.img,
  };
}

function customRecordToProfile(
  rec: CustomCompanionRecord,
  ov?: CompanionOverridesMap[string]
): CompanionProfile {
  const base: CompanionProfile = {
    id: rec.id,
    name: rec.name,
    firstName: rec.firstName || rec.name.split(/\s+/)[0] || rec.name,
    age: rec.age || 28,
    city: rec.city || 'Los Angeles',
    state: rec.state || 'California',
    coordinates: rec.coordinates || '34.0522° N, 118.2437° W',
    atelierTone: rec.atelierTone || 'from-[#F2ECE3] to-[#E2D6C5]',
    img: rec.img || '',
    featured: Boolean(rec.featured),
    job: rec.job || 'Lifestyle Companion',
    jobZh: rec.jobZh || '同城生活伙伴',
    tags: Array.isArray(rec.tags) && rec.tags.length > 0 ? rec.tags : ['Fine Dining', 'Travel'],
    tagsZh: Array.isArray(rec.tagsZh) && rec.tagsZh.length > 0 ? rec.tagsZh : ['精致晚餐', '同城漫步'],
    about: rec.about || '',
    aboutZh: rec.aboutZh || rec.about || '',
    greeting: rec.greeting,
    greetingZh: rec.greetingZh,
    moments: [],
    comments: [],
  };
  return toMergedProfile(base, ov);
}

function recomputeMergedCompanions() {
  const customFirst: CompanionProfile[] = cachedCustomCompanions.map((rec) =>
    customRecordToProfile(rec, cachedOverrides[rec.id])
  );
  const builtInMerged: CompanionProfile[] = PROFILES.map((p) =>
    toMergedProfile(p, cachedOverrides[p.id])
  );
  // Put newly uploaded custom companions at the front so admin additions immediately shine on home & discover
  cachedMergedCompanions = [...customFirst, ...builtInMerged];
}

function notifyAll() {
  recomputeMergedCompanions();
  for (const fn of listeners) {
    fn(cachedOverrides);
  }
  for (const fn of companionListeners) {
    fn(cachedMergedCompanions);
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

export function setCustomCompanions(list: CustomCompanionRecord[]) {
  const normalized = Array.isArray(list) ? list : [];
  let nextJson = '[]';
  try {
    nextJson = JSON.stringify(normalized);
  } catch {
    nextJson = '';
  }
  const changed = !initialized || !nextJson || nextJson !== cachedCustomCompanionsJson;
  cachedCustomCompanions = normalized;
  if (nextJson) cachedCustomCompanionsJson = nextJson;
  initialized = true;
  if (changed) {
    notifyAll();
  }
}

export function getCompanionOverridesSnapshot(): CompanionOverridesMap {
  return cachedOverrides;
}

export function getCustomCompanionsSnapshot(): CustomCompanionRecord[] {
  return cachedCustomCompanions;
}

export function getAllCompanionsSnapshot(): CompanionProfile[] {
  return cachedMergedCompanions;
}

export function findCompanionById(id?: string | null): CompanionProfile | undefined {
  if (!id) return undefined;
  return cachedMergedCompanions.find((p) => p.id === id);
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
      customCompanions?: CustomCompanionRecord[];
      supportConfig?: SiteSupportConfig;
    };
    let shouldNotify = false;
    if (data.overrides && typeof data.overrides === 'object') {
      const nextJson = JSON.stringify(data.overrides);
      if (nextJson !== cachedOverridesJson) {
        cachedOverrides = data.overrides;
        cachedOverridesJson = nextJson;
        shouldNotify = true;
      }
    }
    if (Array.isArray(data.customCompanions)) {
      const nextCustomJson = JSON.stringify(data.customCompanions);
      if (nextCustomJson !== cachedCustomCompanionsJson) {
        cachedCustomCompanions = data.customCompanions;
        cachedCustomCompanionsJson = nextCustomJson;
        shouldNotify = true;
      }
    }
    initialized = true;
    if (shouldNotify) {
      notifyAll();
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

export function useCompanions(): CompanionProfile[] {
  const [list, setList] = useState<CompanionProfile[]>(cachedMergedCompanions);

  useEffect(() => {
    companionListeners.add(setList);
    if (!initialized) {
      void refreshCompanionOverrides();
    } else {
      setList(cachedMergedCompanions);
    }
    return () => {
      companionListeners.delete(setList);
    };
  }, []);

  return list;
}
