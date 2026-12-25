import { useEffect, useState } from 'react';
import type { SiteSupportConfig, SupportEntryKey, TelegramSupportLinkItem } from '../types';

export const DEFAULT_SUPPORT_TELEGRAM = '@Wendy990031';

export const SUPPORT_ENTRY_META: Array<{
  key: SupportEntryKey;
  zhLabel: string;
  enLabel: string;
  zhHint: string;
  enHint: string;
}> = [
  {
    key: 'default',
    zhLabel: '全局默认入口',
    enLabel: 'Global Default',
    zhHint: '未单独指定时全站通用的主客服接待号',
    enHint: 'Default fallback across the entire site',
  },
  {
    key: 'chat',
    zhLabel: '聊天窗与解锁入口',
    enLabel: 'In-Chat & Unlock Gate',
    zhHint: '聊天内申请联系方式、解锁窗口、VIP 弹窗',
    enHint: 'Chat unlock gate, membership modal & in-chat concierge card',
  },
  {
    key: 'travel',
    zhLabel: '行程规划与 8 折预订',
    enLabel: 'Travel & 20% OFF Booking',
    zhHint: '机票 / 酒店 / 餐厅 / 礼物行程确认入口',
    enHint: 'Flights, suites, dining & booking confirmation',
  },
  {
    key: 'verify',
    zhLabel: '身份认证与登录入口',
    enLabel: 'Login & Verification',
    zhHint: '登录弹窗、自拍身份核验弹窗客服入口',
    enHint: 'Login dialog & identity verification support',
  },
  {
    key: 'matchmaker',
    zhLabel: '私人顾问与答疑入口',
    enLabel: 'Advisor & FAQ Entry',
    zhHint: '私人选人顾问、服务保障与常见问答客服',
    enHint: 'Private Advisor drawer & guarantee FAQ desk',
  },
];

export function createDefaultTelegramLinks(primaryHandle = DEFAULT_SUPPORT_TELEGRAM): TelegramSupportLinkItem[] {
  return [
    {
      id: 'tg-1',
      label: '1 号主接待客服',
      telegramHandle: primaryHandle,
      note: '全站主接待 / 优先对接',
      enabled: true,
    },
    {
      id: 'tg-2',
      label: '2 号对话与解锁客服',
      telegramHandle: '',
      note: '聊天窗口 / 会员开通',
      enabled: false,
    },
    {
      id: 'tg-3',
      label: '3 号行程与礼宾客服',
      telegramHandle: '',
      note: '8 折行程 / 餐厅订座',
      enabled: false,
    },
    {
      id: 'tg-4',
      label: '4 号身份认证客服',
      telegramHandle: '',
      note: '人工核验 / VIP 审核',
      enabled: false,
    },
    {
      id: 'tg-5',
      label: '5 号备用应急客服',
      telegramHandle: '',
      note: '分流接待 / 备用路线',
      enabled: false,
    },
  ];
}

function normalizeTelegramLinksList(
  raw: unknown,
  fallbackPrimary: string
): TelegramSupportLinkItem[] {
  const defaults = createDefaultTelegramLinks(fallbackPrimary);
  if (!Array.isArray(raw)) return defaults;
  return defaults.map((def, idx) => {
    const item = raw[idx] as Partial<TelegramSupportLinkItem> | undefined;
    if (!item || typeof item !== 'object') return def;
    const handle =
      typeof item.telegramHandle === 'string' ? item.telegramHandle.trim() : def.telegramHandle;
    const label =
      typeof item.label === 'string' && item.label.trim() ? item.label.trim() : def.label;
    const note = typeof item.note === 'string' ? item.note.trim() : def.note;
    const enabled =
      typeof item.enabled === 'boolean' ? item.enabled && Boolean(handle) : Boolean(handle);
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : def.id,
      label,
      telegramHandle: handle,
      note,
      enabled,
    };
  });
}

function normalizeEntryHandles(
  raw: unknown
): Partial<Record<SupportEntryKey, string>> {
  const out: Partial<Record<SupportEntryKey, string>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const meta of SUPPORT_ENTRY_META) {
    const val = obj[meta.key];
    if (typeof val === 'string' && val.trim()) {
      out[meta.key] = val.trim();
    }
  }
  return out;
}

let cachedSupportConfig: SiteSupportConfig = {
  telegramHandle: DEFAULT_SUPPORT_TELEGRAM,
  whatsapp: '',
  displayName: '官方客服',
  telegramLinks: createDefaultTelegramLinks(DEFAULT_SUPPORT_TELEGRAM),
  entryHandles: {},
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
  const primaryHandle =
    typeof next.telegramHandle === 'string' && next.telegramHandle.trim()
      ? next.telegramHandle.trim()
      : cachedSupportConfig.telegramHandle || DEFAULT_SUPPORT_TELEGRAM;
  const merged: SiteSupportConfig = {
    telegramHandle: primaryHandle,
    whatsapp: typeof next.whatsapp === 'string' ? next.whatsapp.trim() : '',
    displayName:
      typeof next.displayName === 'string' && next.displayName.trim()
        ? next.displayName.trim()
        : '官方客服',
    telegramLinks: normalizeTelegramLinksList(next.telegramLinks, primaryHandle),
    entryHandles: normalizeEntryHandles(next.entryHandles),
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

export function getSupportHandleForEntry(
  cfg: SiteSupportConfig,
  entry: SupportEntryKey = 'default'
): string {
  const specific = cfg.entryHandles?.[entry]?.trim();
  if (specific) return specific;
  const def = cfg.entryHandles?.default?.trim();
  if (def) return def;
  return (cfg.telegramHandle || DEFAULT_SUPPORT_TELEGRAM).trim() || DEFAULT_SUPPORT_TELEGRAM;
}

export function getActiveTelegramSupportLinks(cfg: SiteSupportConfig): TelegramSupportLinkItem[] {
  const list = Array.isArray(cfg.telegramLinks) ? cfg.telegramLinks : [];
  const active = list.filter((item) => item.enabled && Boolean(item.telegramHandle?.trim()));
  if (active.length > 0) return active;
  return [
    {
      id: 'tg-1',
      label: cfg.displayName || '官方客服',
      telegramHandle: (cfg.telegramHandle || DEFAULT_SUPPORT_TELEGRAM).trim(),
      enabled: true,
    },
  ];
}

export function formatTelegramDisplay(handleRaw?: string): string {
  const raw = (handleRaw || DEFAULT_SUPPORT_TELEGRAM).trim();
  if (!raw) return DEFAULT_SUPPORT_TELEGRAM;
  const tmeMatch = /^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/(.+)$/i.exec(raw);
  if (tmeMatch && tmeMatch[1]) {
    const slug = tmeMatch[1].split(/[/?#]/)[0]?.trim() || '';
    if (slug && !slug.startsWith('+') && !slug.startsWith('joinchat')) {
      return `@${slug.replace(/^@+/, '')}`;
    }
    return raw;
  }
  return raw;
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

export function formatSupportContactLabel(cfg: SiteSupportConfig, entry: SupportEntryKey = 'default'): string {
  const tg = getSupportHandleForEntry(cfg, entry);
  const parts = [tg, cfg.whatsapp ? `WhatsApp ${cfg.whatsapp}` : ''].filter(Boolean);
  return parts.join(' / ') || DEFAULT_SUPPORT_TELEGRAM;
}

export function applyDynamicSupportHandle(
  text: string,
  cfg: SiteSupportConfig,
  entry: SupportEntryKey = 'default'
): string {
  const handle = formatTelegramDisplay(getSupportHandleForEntry(cfg, entry));
  if (!text || handle === DEFAULT_SUPPORT_TELEGRAM) return text;
  return text.replace(/@Wendy990031/g, handle);
}
