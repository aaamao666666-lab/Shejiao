import { en } from './locales/en';
import { zh } from './locales/zh';
import { ko } from './locales/ko';
import { ja } from './locales/ja';
import { fr } from './locales/fr';

export type Lang = 'en' | 'zh' | 'ko' | 'ja' | 'fr';

export const SUPPORTED_LANGUAGES: Array<{
  code: Lang;
  label: string;
  short: string;
  shortLabel: string;
}> = [
  { code: 'zh', label: '简体中文', short: '中文', shortLabel: '中文' },
  { code: 'en', label: 'English', short: 'EN', shortLabel: 'EN' },
  { code: 'ko', label: '한국어', short: '한국', shortLabel: '한국' },
  { code: 'ja', label: '日本語', short: '日本', shortLabel: '日本' },
  { code: 'fr', label: 'Français', short: 'FR', shortLabel: 'FR' },
];

const DICTS: Record<Lang, Record<string, string>> = {
  en,
  zh,
  ko,
  ja,
  fr,
};

export function isValidLang(value: string | null | undefined): value is Lang {
  return value === 'en' || value === 'zh' || value === 'ko' || value === 'ja' || value === 'fr';
}

export function pickLang<T>(lang: Lang, map: { en: T; zh: T } & Partial<Record<Lang, T>>): T {
  return map[lang] ?? map.en;
}

export function translate(
  lang: Lang,
  key: string,
  vars?: Record<string, string | number>
): string {
  const dict = DICTS[lang] ?? en;
  let template = dict[key] ?? en[key] ?? zh[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}
