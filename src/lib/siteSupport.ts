import { useEffect, useState } from 'react';
import type { SiteSupportConfig } from '../types';

export const DEFAULT_SUPPORT_TELEGRAM = '@Wendy990031';

let cachedSupportConfig: SiteSupportConfig = {
  telegramHandle: DEFAULT_SUPPORT_TELEGRAM,
  whatsapp: '',
  displayName: '官方客服',
  updatedAt: 0,
};
let cachedSupportJson = JSON.stringify(cachedSupportConfig);
let supportInitialized = false;
const supportListeners = new Set<(cfg: SiteSupportConfig) => void>();

function notifySupportListeners() {
  for (const fn of supportListeners) {
    fn(cachedSupportConfig);
  }
}

export function setSiteSupportConfig(next: Partial<SiteSupportConfig> | undefined | null) {
  if (!next || typeof next !== 'object') return;
  const merged: SiteSupportConfig = {
    telegramHandle:
      typeof next.telegramHandle === 'string' && next.telegramHandle.trim()
        ? next.telegramHandle.trim()
        : cachedSupportConfig.telegramHandle || DEFAULT_SUPPORT_TELEGRAM,
    whatsapp: typeof next.whatsapp === 'string' ? next.whatsapp.trim() : '',
    displayName:
      typeof next.displayName === 'string' && next.displayName.trim()
        ? next.displayName.trim()
        : '官方客服',
    updatedAt: typeof next.updatedAt === 'number' ? next.updatedAt : Date.now(),
  };
  let nextJson = '';
  try {
    nextJson = JSON.stringify(merged);
  } catch {
    nextJson = '';
  }
  const changed = !supportInitialized || !nextJson || nextJson !== cachedSupportJson;
  cachedSupportConfig = merged;
  if (nextJson) cachedSupportJson = nextJson;
  supportInitialized = true;
  if (changed) {
    notifySupportListeners();
  }
}

export function getSiteSupportConfigSnapshot(): SiteSupportConfig {
  return cachedSupportConfig;
}

export async function refreshSiteSupportConfig(): Promise<SiteSupportConfig> {
  try {
    const res = await fetch('/api/support-config');
    if (!res.ok) return cachedSupportConfig;
    const data = (await res.json()) as { supportConfig?: SiteSupportConfig };
    if (data.supportConfig) {
      setSiteSupportConfig(data.supportConfig);
    }
  } catch {
    // ignore offline error
  }
  return cachedSupportConfig;
}

export function useSiteSupportConfig(): SiteSupportConfig {
  const [cfg, setCfg] = useState<SiteSupportConfig>(cachedSupportConfig);

  useEffect(() => {
    supportListeners.add(setCfg);
    if (!supportInitialized) {
      void refreshSiteSupportConfig();
    } else {
      setCfg(cachedSupportConfig);
    }
    return () => {
      supportListeners.delete(setCfg);
    };
  }, []);

  return cfg;
}

export function buildTelegramUrl(handleRaw?: string): string {
  const raw = (handleRaw || DEFAULT_SUPPORT_TELEGRAM).trim();
  if (!raw) return 'https://t.me/';
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.replace(/^@+/, '').replace(/\s+/g, '');
  if (clean.startsWith('+')) {
    return `https://t.me/${clean}`;
  }
  return `https://t.me/${clean}`;
}

export function buildWhatsappUrl(waRaw?: string): string {
  const raw = (waRaw || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length >= 6) {
    return `https://wa.me/${digits}`;
  }
  return '';
}

export function formatSupportContactLabel(cfg: SiteSupportConfig): string {
  const parts = [cfg.telegramHandle, cfg.whatsapp ? `WhatsApp ${cfg.whatsapp}` : ''].filter(
    Boolean
  );
  return parts.join(' / ') || DEFAULT_SUPPORT_TELEGRAM;
}

export function applyDynamicSupportHandle(text: string, cfg: SiteSupportConfig): string {
  const handle = (cfg.telegramHandle || DEFAULT_SUPPORT_TELEGRAM).trim();
  if (!text || handle === DEFAULT_SUPPORT_TELEGRAM) return text;
  return text.replace(/@Wendy990031/g, handle);
}
