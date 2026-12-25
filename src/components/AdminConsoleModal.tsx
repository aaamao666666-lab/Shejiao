import { Component, useCallback, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  Eye,
  Flower2,
  Gift,
  Globe,
  Headset,
  ImagePlus,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  Mic,
  Pause,
  Pencil,
  Phone,
  Plane,
  Play,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  UserX,
  Utensils,
  Volume2,
  Webhook,
  X,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, pickLang, type Lang } from '../catalog/i18n';
import {
  PROFILES,
  TRAVEL_FLIGHTS,
  TRAVEL_FLOWERS,
  TRAVEL_GIFTS,
  getHotelsForCity,
  getRestaurantsForCity,
  profileJob,
  type CompanionProfile,
} from '../catalog/profiles';
import type {
  AdminAnalyticsSummary,
  AdminUserRecord,
  AutoReplySettings,
  BackendOrderRecord,
  ChatMessage,
  ChatThread,
  CompanionChatSession,
  CompanionOverridesMap,
  CustomCompanionRecord,
  CustomerQuality,
  ShareOrderCategory,
  ShareOrderMode,
  ShareOrderStatus,
  SiteSupportConfig,
  SupportEntryKey,
  TelegramSubmissionRecord,
  TelegramSupportLinkItem,
  VoicePackRecord,
} from '../types';
import {
  ZODIAC_PERSONALITY_PRESETS,
  getDefaultVoicePlanForProfile,
  getDefaultZodiacForProfile,
  getZodiacPreset,
  type ZodiacSignKey,
} from '../catalog/zodiacPersonas';
import { EditorialPortrait } from './EditorialPortrait';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import {
  resolveCompanionVoicePlan,
  resolveCompanionZodiac,
  setCompanionOverrides,
  setCustomCompanions,
  useCompanions,
} from '../lib/companionOverrides';
import {
  DEFAULT_SUPPORT_TELEGRAM,
  SUPPORT_ENTRY_META,
  buildTelegramUrl,
  buildWhatsappUrl,
  createDefaultTelegramLinks,
  getActiveTelegramSupportLinks,
  setSiteSupportConfig,
} from '../lib/siteSupport';
import {
  AdminVoiceManagerPanel,
  CompanionVoiceSelector,
  DEFAULT_BUILTIN_VOICES,
  type BuiltinVoiceOption,
  type CloneAccountVoiceOption,
} from './AdminVoiceManagerPanel';
import { AdminAutoReplyPanel } from './AdminAutoReplyPanel';
import { AdminDailyCompanionStats } from './AdminDailyCompanionStats';
import { getTelegramUrlForHandle } from '../lib/telegramAuth';

interface AdminConsoleModalProps {
  lang: Lang;
  open: boolean;
  standalone?: boolean;
  onSelectLang?: (lang: Lang) => void;
  localThreads: Record<string, ChatThread>;
  onClose: () => void;
  onAdminDispatchedMessage: (
    profile: CompanionProfile,
    nextThread: ChatThread,
    latestMessage: ChatMessage
  ) => void;
  onAdminOrderStatusChanged: (
    profileId: string,
    orderId: string,
    nextStatus: ShareOrderStatus
  ) => void;
}

type AdminTab = 'analytics' | 'verifications' | 'telegrams' | 'orders' | 'chat' | 'companions';

interface OrderPresetItem {
  id: string;
  en: string;
  zh: string;
  descEn: string;
  descZh: string;
  price: number;
  image?: string;
  provider?: string;
}

async function compressImageFileToDataUrl(file: File, maxDim = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(rawUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outputType, 0.88));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function formatShortDateTime(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

const ADMIN_TOKEN_STORAGE_KEY = 'uc_admin_token';

function readAdminSessionToken(): string | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    return raw && raw.includes('.') ? raw : null;
  } catch {
    return null;
  }
}

function saveAdminSessionToken(tok: string) {
  try {
    sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, tok);
  } catch {
    // ignore storage errors
  }
}

function clearLegacyAdminToken() {
  try {
    sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function safeLower(val: unknown): string {
  return typeof val === 'string' ? val.toLowerCase() : '';
}

function safeArr<T>(val: T[] | null | undefined): T[] {
  return Array.isArray(val) ? val : [];
}

class AdminTabErrorBoundary extends Component<
  { isZh: boolean; tabKey: string; onRecover?: () => void; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { isZh: boolean; tabKey: string; onRecover?: () => void; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Isolated tab fallback keeps standalone /admin from crashing to root
  }

  componentDidUpdate(prevProps: { tabKey: string }) {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 min-h-0 flex items-center justify-center p-6 bg-[#F8F7F4]">
          <div className="max-w-[380px] w-full rounded-2xl bg-white border border-[#E6E1D8] p-5 text-center space-y-3 shadow-xs">
            <p className="text-[14px] font-semibold text-[#171614]">
              {this.props.isZh ? '当前面板渲染遇到临时波动' : 'Panel encountered a temporary display issue'}
            </p>
            <p className="text-[12.5px] text-[#6B655D]">
              {this.props.isZh
                ? '后台登录与数据均保持正常，点击下方按钮即可原地恢复显示。'
                : 'Your admin session and data remain intact. Tap below to restore this view.'}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onRecover?.();
              }}
              className="h-9 px-4 rounded-xl bg-[#171614] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              {this.props.isZh ? '恢复当前面板' : 'Restore Panel'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function AdminConsoleModal({
  lang,
  open,
  standalone = false,
  onSelectLang,
  localThreads: _localThreads,
  onClose,
  onAdminDispatchedMessage,
  onAdminOrderStatusChanged,
}: AdminConsoleModalProps) {
  const [token, setTokenState] = useState<string | null>(() => readAdminSessionToken());
  const setToken = useCallback((next: string | null) => {
    if (next) {
      saveAdminSessionToken(next);
    } else {
      clearLegacyAdminToken();
    }
    setTokenState(next);
  }, []);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  // Console tabs & data
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [mobileChatPane, setMobileChatPane] = useState<'list' | 'thread'>('list');
  const [mobileCustomerInfoOpen, setMobileCustomerInfoOpen] = useState(false);
  const companions = useCompanions();
  const [selectedProfileId, setSelectedProfileId] = useState<string>(PROFILES[0].id);
  const [selectedChatUserId, setSelectedChatUserId] = useState<string | null>(null);
  const [chatCustomerFilter, setChatCustomerFilter] = useState<
    'all' | 'today' | 'certified' | 'useless' | 'blocked'
  >('all');
  const [orders, setOrders] = useState<BackendOrderRecord[]>([]);
  const [serverThreads, setServerThreads] = useState<Record<string, ChatThread>>({});
  const [userThreads, setUserThreads] = useState<CompanionChatSession[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [telegramSubmissions, setTelegramSubmissions] = useState<TelegramSubmissionRecord[]>([]);
  const [telegramSearch, setTelegramSearch] = useState('');
  const [copiedTgId, setCopiedTgId] = useState<string | null>(null);
  const [updatingTgId, setUpdatingTgId] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary>({
    totalUsers: 0,
    validUsers: 0,
    activeTodayUsers: 0,
    todayUniqueVisitors: 0,
    onlineUsers: 0,
    totalPageViews: 0,
    todayPageViews: 0,
    todayNewUsers: 0,
    todayChatUsers: 0,
    todayChatSessions: 0,
    openedChatUsers: 0,
    todayOpenedChatUsers: 0,
    todayCertifiedChatUsers: 0,
    todayCertifiedUsers: 0,
    totalChatUsers: 0,
    totalChatSessions: 0,
    totalChatMessages: 0,
    totalUserMessages: 0,
    todayUserMessages: 0,
    certifiedUsers: 0,
    verifiedPhotoUsers: 0,
    blockedUsersCount: 0,
    uselessUsersCount: 0,
    totalPurchases: 0,
    totalRevenue: 0,
    pendingVerificationOrders: 0,
    submittedTelegramsCount: 0,
    verifiedTelegramsCount: 0,
    todayStartMs: 0,
    companionStats: [],
  });
  const [overrides, setOverrides] = useState<CompanionOverridesMap>({});
  const [supportConfig, setSupportConfig] = useState<SiteSupportConfig>({
    telegramHandle: DEFAULT_SUPPORT_TELEGRAM,
    whatsapp: '',
    displayName: '官方客服',
    telegramLinks: createDefaultTelegramLinks(DEFAULT_SUPPORT_TELEGRAM),
    entryHandles: {},
    updatedAt: 0,
  });
  const [supportTgDraft, setSupportTgDraft] = useState(DEFAULT_SUPPORT_TELEGRAM);
  const [supportWaDraft, setSupportWaDraft] = useState('');
  const [supportNameDraft, setSupportNameDraft] = useState('官方客服');
  const [supportLinksDraft, setSupportLinksDraft] = useState<TelegramSupportLinkItem[]>(() =>
    createDefaultTelegramLinks(DEFAULT_SUPPORT_TELEGRAM)
  );
  const [supportEntryHandlesDraft, setSupportEntryHandlesDraft] = useState<
    Partial<Record<SupportEntryKey, string>>
  >({});
  const [copiedSupportLinkId, setCopiedSupportLinkId] = useState<string | null>(null);
  const [supportDirty, setSupportDirty] = useState(false);
  const [savingSupportConfig, setSavingSupportConfig] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState('');

  const [companionContactDrafts, setCompanionContactDrafts] = useState<
    Record<string, { telegramHandle: string; whatsapp: string }>
  >({});
  const [dirtyCompanionContactIds, setDirtyCompanionContactIds] = useState<Record<string, boolean>>({});
  const [savingCompanionContactId, setSavingCompanionContactId] = useState<string | null>(null);
  const [companionContactFeedback, setCompanionContactFeedback] = useState<Record<string, string>>({});

  const [autoReplySettings, setAutoReplySettings] = useState<AutoReplySettings>({
    autoReplyEnabled: true,
    minDelaySec: 8,
    maxDelaySec: 12,
    maxRepliesPerMinute: 6,
    maxRepliesPerSession: 24,
    updatedAt: 0,
  });
  const [loadingData, setLoadingData] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<number | null>(null);

  // Users filter, identity verification review, useless customer screening & profile editor
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<
    'all' | 'today_chat' | 'valid' | 'certified' | 'useless' | 'blocked'
  >('all');
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNotice, setBatchNotice] = useState('');
  const [verifyFilter, setVerifyFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [verifyNoteDrafts, setVerifyNoteDrafts] = useState<Record<string, string>>({});
  const [previewVerifyPhoto, setPreviewVerifyPhoto] = useState<{ url: string; name: string } | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [cityDraft, setCityDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [quotaInputDrafts, setQuotaInputDrafts] = useState<Record<string, string>>({});

  // Orders filter & search
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSourceFilter, setOrderSourceFilter] = useState<
    'all' | 'travel_cart' | 'chat' | 'booking' | 'verify'
  >('all');

  // Chat composer + identical product order sharing sheet
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [sendingVoiceReply, setSendingVoiceReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [playingAdminMsgId, setPlayingAdminMsgId] = useState<string | null>(null);
  const adminAudioRef = useRef<HTMLAudioElement | null>(null);
  const [orderPanelOpen, setOrderPanelOpen] = useState(false);
  const [orderCat, setOrderCat] = useState<ShareOrderCategory>('restaurant');
  const [orderMode, setOrderMode] = useState<ShareOrderMode>('split');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('260');
  const [orderDateLabel, setOrderDateLabel] = useState('2026-12-24 19:30');
  const [orderNote, setOrderNote] = useState('');

  // Companion photo upload, custom upload & profile edit state
  const [uploadingPhotoKey, setUploadingPhotoKey] = useState<string | null>(null);
  const [photoFeedback, setPhotoFeedback] = useState<string>('');
  const [newCompOpen, setNewCompOpen] = useState(false);
  const [newCompSaving, setNewCompSaving] = useState(false);
  const [newCompError, setNewCompError] = useState('');
  const [newCompAvatarDataUrl, setNewCompAvatarDataUrl] = useState('');
  const [newCompGalleryDataUrls, setNewCompGalleryDataUrls] = useState<string[]>([]);
  const [newCompForm, setNewCompForm] = useState({
    name: '',
    age: '26',
    city: 'Los Angeles',
    state: 'California',
    jobZh: '精品艺术策展人',
    job: 'Fine Art Curator',
    aboutZh: '',
    about: '',
    tagsZh: '精致晚餐, 艺术展览, 私人旅伴',
    tags: 'Fine Dining, Art Galleries, Travel',
    greetingZh: '',
    telegramHandle: '',
    whatsapp: '',
    zodiacKey: 'auto' as 'auto' | ZodiacSignKey,
    personalityNote: '',
    voiceEnabled: true,
    voiceTriggerTurn: 2,
    featured: true,
  });
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editCompSaving, setEditCompSaving] = useState(false);
  const [editCompError, setEditCompError] = useState('');
  const [editCompForm, setEditCompForm] = useState({
    name: '',
    age: '28',
    city: '',
    state: '',
    jobZh: '',
    job: '',
    aboutZh: '',
    about: '',
    tagsZh: '',
    tags: '',
    greetingZh: '',
    zodiacKey: 'aries' as ZodiacSignKey,
    personalityNote: '',
    voiceEnabled: false,
    voiceTriggerTurn: 2,
    featured: true,
  });
  const [deletingCompId, setDeletingCompId] = useState<string | null>(null);
  const [voicePacks, setVoicePacks] = useState<VoicePackRecord[]>([]);
  const [builtinVoices, setBuiltinVoices] = useState<BuiltinVoiceOption[]>(DEFAULT_BUILTIN_VOICES);
  const [cloneAccountVoices, setCloneAccountVoices] = useState<CloneAccountVoiceOption[]>([]);

  // External auto-chat website connection state
  const [botPanelOpen, setBotPanelOpen] = useState(false);
  const [botEnabled, setBotEnabled] = useState(false);
  const [botEndpoint, setBotEndpoint] = useState('');
  const [botApiKey, setBotApiKey] = useState('');
  const [botHasApiKey, setBotHasApiKey] = useState(false);
  const [botApiKeyMask, setBotApiKeyMask] = useState('');
  const [botModel, setBotModel] = useState('');
  const [botLastStatus, setBotLastStatus] = useState<'ok' | 'error' | 'untested'>('untested');
  const [botLastError, setBotLastError] = useState('');
  const [botSaving, setBotSaving] = useState(false);
  const [botTesting, setBotTesting] = useState(false);
  const [botTestResult, setBotTestResult] = useState<{
    ok: boolean;
    message: string;
    preview?: string;
  } | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const { viewportStyle } = useMobileViewportLock(standalone || open, {
    lockBody: !standalone,
    trackOffsetTop: !standalone,
  });
  const isZh = lang === 'zh';

  const selectedProfile =
    companions.find((p) => p.id === selectedProfileId) ?? companions[0] ?? PROFILES[0];

  const usersById = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    users.forEach((u) => map.set(u.userId, u));
    return map;
  }, [users]);

  const companionStatMap = useMemo(() => {
    const map = new Map<string, NonNullable<AdminAnalyticsSummary['companionStats']>[number]>();
    (analytics.companionStats ?? []).forEach((s) => map.set(s.profileId, s));
    return map;
  }, [analytics.companionStats]);

  const isUserLowQuality = useCallback((u: AdminUserRecord): boolean => {
    if (u.customerQuality === 'useless') return true;
    if (u.customerQuality === 'high' || u.isCertifiedMember || u.isPhotoVerified || u.ordersCount > 0) {
      return false;
    }
    return !u.telegramHandle && !u.whatsapp && !u.email && u.messagesSent <= 1;
  }, []);

  const usTodayStartMs = useMemo(() => {
    if (analytics.todayStartMs && analytics.todayStartMs > 0) {
      return analytics.todayStartMs;
    }
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [analytics.todayStartMs]);

  // Live cross-companion visitor chat feed sorted newest-first (real visitors who sent >= 1 message)
  const liveIncomingSessions = useMemo<CompanionChatSession[]>(() => {
    return [...userThreads]
      .filter((s) => s.userCount > 0 || safeArr(s.messages).some((m) => m.sender === 'user'))
      .sort((a, b) => (b.lastUserMessageAt ?? b.updatedAt) - (a.lastUserMessageAt ?? a.updatedAt));
  }, [userThreads]);

  // All independent customer chat sessions for the currently selected companion (real visitor chats first)
  const selectedCompanionSessions = useMemo<CompanionChatSession[]>(() => {
    const fromServer = userThreads
      .filter((s) => s.profileId === selectedProfile.id)
      .sort((a, b) => {
        const aUser = a.userCount > 0 || safeArr(a.messages).some((m) => m.sender === 'user');
        const bUser = b.userCount > 0 || safeArr(b.messages).some((m) => m.sender === 'user');
        if (aUser !== bUser) return aUser ? -1 : 1;
        return (b.lastUserMessageAt ?? b.updatedAt) - (a.lastUserMessageAt ?? a.updatedAt);
      });
    if (fromServer.length > 0) return fromServer;
    const fallbackThread = serverThreads[selectedProfile.id];
    const fallbackMsgs = safeArr(fallbackThread?.messages);
    if (fallbackThread && fallbackMsgs.length > 0) {
      const uid = fallbackThread.userMeta?.userId || `visitor-${selectedProfile.id}`;
      return [
        {
          sessionKey: `${selectedProfile.id}::${uid}`,
          profileId: selectedProfile.id,
          userId: uid,
          messages: fallbackMsgs,
          userCount: fallbackThread.userCount,
          firstMessageAt: fallbackMsgs[0]?.ts || fallbackThread.updatedAt,
          updatedAt: fallbackThread.updatedAt,
          lastUserMessageAt: [...fallbackMsgs]
            .reverse()
            .find((m) => m.sender === 'user')?.ts,
          userMeta: fallbackThread.userMeta,
        },
      ];
    }
    return [];
  }, [userThreads, serverThreads, selectedProfile.id]);

  const filteredCompanionSessions = useMemo(() => {
    return selectedCompanionSessions.filter((sess) => {
      const uRec = usersById.get(sess.userId);
      const isCert = Boolean(uRec?.isCertifiedMember || sess.userMeta?.isCertifiedMember);
      const isBlk = Boolean(uRec?.isBlocked);
      const isUseless = uRec
        ? isUserLowQuality(uRec)
        : sess.userCount <= 1 && !sess.userMeta?.telegramHandle && !sess.userMeta?.whatsapp;
      if (chatCustomerFilter === 'today') {
        const hasRealUserMsg =
          sess.userCount > 0 || safeArr(sess.messages).some((m) => m.sender === 'user');
        return hasRealUserMsg && (sess.lastUserMessageAt ?? 0) >= usTodayStartMs;
      }
      if (chatCustomerFilter === 'certified') return isCert;
      if (chatCustomerFilter === 'blocked') return isBlk;
      if (chatCustomerFilter === 'useless') return isUseless && !isBlk;
      return true;
    });
  }, [selectedCompanionSessions, usersById, chatCustomerFilter, isUserLowQuality, usTodayStartMs]);

  const activeSession = useMemo(() => {
    if (selectedChatUserId) {
      const exact = selectedCompanionSessions.find((s) => s.userId === selectedChatUserId);
      if (exact) return exact;
    }
    return filteredCompanionSessions[0] ?? selectedCompanionSessions[0] ?? null;
  }, [selectedChatUserId, selectedCompanionSessions, filteredCompanionSessions]);

  const activeChatUserRecord = activeSession ? usersById.get(activeSession.userId) ?? null : null;
  const messages = activeSession?.messages ?? [];

  const presets = useMemo<OrderPresetItem[]>(() => {
    const cityLabel = `${selectedProfile.city}, ${selectedProfile.state}`;
    if (orderCat === 'restaurant') {
      return getRestaurantsForCity(selectedProfile.city).map((r) => ({
        id: r.id,
        en: r.en,
        zh: r.zh,
        descEn: r.descEn,
        descZh: r.descZh,
        price: r.price,
        image: r.image,
        provider: cityLabel,
      }));
    }
    if (orderCat === 'hotel') {
      return getHotelsForCity(selectedProfile.city).map((h) => ({
        id: h.id,
        en: h.en,
        zh: h.zh,
        descEn: h.descEn,
        descZh: h.descZh,
        price: h.price,
        image: h.image,
        provider: cityLabel,
      }));
    }
    if (orderCat === 'flower') {
      return TRAVEL_FLOWERS.map((f) => ({
        id: f.id,
        en: f.en,
        zh: f.zh,
        descEn: f.descEn,
        descZh: f.descZh,
        price: f.price,
        image: f.image,
        provider: isZh ? f.shopZh : f.shopEn,
      }));
    }
    if (orderCat === 'flight') {
      return TRAVEL_FLIGHTS.map((fl) => ({
        id: fl.id,
        en: fl.en,
        zh: fl.zh,
        descEn: fl.descEn,
        descZh: fl.descZh,
        price: fl.price,
        image: fl.image,
        provider: fl.officialBrand,
      }));
    }
    return TRAVEL_GIFTS.map((g) => ({
      id: g.id,
      en: g.en,
      zh: g.zh,
      descEn: g.descEn,
      descZh: g.descZh,
      price: g.price,
      image: g.image,
      provider: g.officialBrand,
    }));
  }, [orderCat, selectedProfile.city, selectedProfile.state, isZh]);

  const fetchOverview = useCallback(async (authToken: string, silent = false) => {
    if (!silent) setLoadingData(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        orders?: BackendOrderRecord[];
        threads?: Record<string, ChatThread>;
        userThreads?: CompanionChatSession[];
        users?: AdminUserRecord[];
        telegramSubmissions?: TelegramSubmissionRecord[];
        companionOverrides?: CompanionOverridesMap;
        customCompanions?: CustomCompanionRecord[];
        supportConfig?: SiteSupportConfig;
        autoReplySettings?: AutoReplySettings;
        analytics?: AdminAnalyticsSummary;
      };
      if (Array.isArray(data.orders)) setOrders(data.orders);
      if (data.threads && typeof data.threads === 'object') setServerThreads(data.threads);
      if (Array.isArray(data.userThreads)) setUserThreads(data.userThreads);
      if (Array.isArray(data.users)) setUsers(data.users);
      if (Array.isArray(data.telegramSubmissions)) {
        setTelegramSubmissions(data.telegramSubmissions);
      }
      if (data.analytics) setAnalytics(data.analytics);
      if (data.autoReplySettings) setAutoReplySettings(data.autoReplySettings);
      if (data.supportConfig) {
        setSupportConfig(data.supportConfig);
        setSiteSupportConfig(data.supportConfig);
        if (!supportDirty) {
          const primaryHandle = data.supportConfig.telegramHandle || DEFAULT_SUPPORT_TELEGRAM;
          setSupportTgDraft(primaryHandle);
          setSupportWaDraft(data.supportConfig.whatsapp || '');
          setSupportNameDraft(data.supportConfig.displayName || '官方客服');
          setSupportLinksDraft(
            Array.isArray(data.supportConfig.telegramLinks) &&
              data.supportConfig.telegramLinks.length > 0
              ? data.supportConfig.telegramLinks
              : createDefaultTelegramLinks(primaryHandle)
          );
          setSupportEntryHandlesDraft(data.supportConfig.entryHandles ?? {});
        }
      }
      if (Array.isArray(data.customCompanions)) {
        setCustomCompanions(data.customCompanions);
      }
      if (data.companionOverrides) {
        const nextOverrides = data.companionOverrides;
        setOverrides(nextOverrides);
        setCompanionOverrides(nextOverrides);
        const idsToSeed = new Set<string>([
          ...PROFILES.map((p) => p.id),
          ...(Array.isArray(data.customCompanions) ? data.customCompanions.map((c) => c.id) : []),
        ]);
        setCompanionContactDrafts((prev) => {
          const next = { ...prev };
          for (const pid of idsToSeed) {
            if (!dirtyCompanionContactIds[pid]) {
              const ov = nextOverrides[pid];
              next[pid] = {
                telegramHandle: ov?.telegramHandle || '',
                whatsapp: ov?.whatsapp || '',
              };
            }
          }
          return next;
        });
      }
      setLastLiveSyncAt(Date.now());
    } catch {
      // ignore
    } finally {
      if (!silent) setLoadingData(false);
    }
  }, [supportDirty, dirtyCompanionContactIds]);

  const fetchBotConfig = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/admin/bot-config', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const d = (await res.json()) as {
        enabled?: boolean;
        endpoint?: string;
        hasApiKey?: boolean;
        apiKeyMask?: string;
        model?: string;
        lastStatus?: 'ok' | 'error' | 'untested';
        lastError?: string;
      };
      setBotEnabled(Boolean(d.enabled));
      setBotEndpoint(d.endpoint || '');
      setBotHasApiKey(Boolean(d.hasApiKey));
      setBotApiKeyMask(d.apiKeyMask || '');
      setBotModel(d.model || '');
      setBotLastStatus(d.lastStatus || 'untested');
      setBotLastError(d.lastError || '');
    } catch {
      // ignore
    }
  }, []);

  const fetchVoicePacks = useCallback(async (authToken: string) => {
    try {
      const [res, cloneRes] = await Promise.all([
        fetch('/api/admin/voice-packs', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch('/api/admin/clone-voices', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      if (res.ok) {
        const d = (await res.json()) as {
          voicePacks?: VoicePackRecord[];
          builtinVoices?: BuiltinVoiceOption[];
        };
        if (Array.isArray(d.voicePacks)) setVoicePacks(d.voicePacks);
        if (Array.isArray(d.builtinVoices) && d.builtinVoices.length > 0) {
          setBuiltinVoices(d.builtinVoices);
        }
      }
      if (cloneRes.ok) {
        const cd = (await cloneRes.json()) as {
          voices?: CloneAccountVoiceOption[];
        };
        if (Array.isArray(cd.voices)) setCloneAccountVoices(cd.voices);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setSseConnected(false);
      return;
    }
    if (token) {
      void fetchOverview(token);
      void fetchBotConfig(token);
      void fetchVoicePacks(token);

      let syncDebounceTimer: number | null = null;
      const triggerCoalescedSync = () => {
        if (syncDebounceTimer !== null) return;
        syncDebounceTimer = window.setTimeout(() => {
          syncDebounceTimer = null;
          void fetchOverview(token, true);
        }, 160);
      };

      let es: EventSource | null = null;
      if (typeof EventSource !== 'undefined') {
        try {
          es = new EventSource(`/api/admin/events?token=${encodeURIComponent(token)}`);
          es.addEventListener('connected', () => {
            setSseConnected(true);
            setLastLiveSyncAt(Date.now());
          });
          es.addEventListener('admin_update', () => {
            setSseConnected(true);
            triggerCoalescedSync();
          });
          es.addEventListener('companions_updated', () => {
            setSseConnected(true);
            triggerCoalescedSync();
          });
          es.addEventListener('support_config_updated', () => {
            setSseConnected(true);
            triggerCoalescedSync();
          });
          es.onerror = () => {
            setSseConnected(false);
          };
        } catch {
          setSseConnected(false);
        }
      }

      const pollMs = activeTab === 'chat' ? 2000 : 4000;
      const timer = window.setInterval(() => {
        if (!document.hidden) {
          void fetchOverview(token, true);
        }
      }, pollMs);

      const onWake = () => {
        if (!document.hidden) {
          void fetchOverview(token, true);
        }
      };
      window.addEventListener('focus', onWake);
      document.addEventListener('visibilitychange', onWake);

      return () => {
        window.clearInterval(timer);
        if (syncDebounceTimer !== null) window.clearTimeout(syncDebounceTimer);
        window.removeEventListener('focus', onWake);
        document.removeEventListener('visibilitychange', onWake);
        if (es) es.close();
        setSseConnected(false);
      };
    }
    setCheckingAuth(true);
    setAuthError('');
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d: { needsSetup?: boolean; envConfigured?: boolean }) => {
        setNeedsSetup(Boolean(d.needsSetup));
        setEnvConfigured(Boolean(d.envConfigured));
      })
      .catch(() => {
        setNeedsSetup(false);
        setEnvConfigured(false);
      })
      .finally(() => setCheckingAuth(false));
  }, [open, token, activeTab, fetchOverview, fetchBotConfig, fetchVoicePacks]);

  const handleSaveBotConfig = async (runTest = false) => {
    if (!token) return;
    const trimmedUrl = botEndpoint.trim();
    if (runTest) setBotTesting(true);
    else setBotSaving(true);
    setBotTestResult(null);

    try {
      const saveRes = await fetch('/api/admin/bot-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          enabled: runTest ? true : botEnabled,
          endpoint: trimmedUrl,
          apiKey: botApiKey.trim() || undefined,
          model: botModel.trim(),
        }),
      });
      if (saveRes.ok) {
        const saved = (await saveRes.json()) as {
          enabled?: boolean;
          endpoint?: string;
          hasApiKey?: boolean;
          lastStatus?: 'ok' | 'error' | 'untested';
        };
        setBotEnabled(Boolean(saved.enabled));
        setBotHasApiKey(Boolean(saved.hasApiKey));
        if (saved.lastStatus) setBotLastStatus(saved.lastStatus);
        try {
          localStorage.setItem('uc_bot_endpoint', trimmedUrl);
          localStorage.setItem('uc_bot_enabled', saved.enabled ? '1' : '0');
          if (botApiKey.trim()) localStorage.setItem('uc_bot_key', botApiKey.trim());
        } catch {
          // ignore
        }
      }

      if (!runTest) {
        setBotTestResult({
          ok: true,
          message: isZh
            ? trimmedUrl
              ? '自动聊天网站配置已保存并全站生效。'
              : '已保存配置（当前使用内置智能对话引擎）。'
            : trimmedUrl
              ? 'Auto-chat website config saved & active.'
              : 'Saved (using built-in smart chat engine).',
        });
        return;
      }

      const testRes = await fetch('/api/admin/bot-config/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          endpoint: trimmedUrl,
          apiKey: botApiKey.trim() || undefined,
          model: botModel.trim(),
        }),
      });
      const td = (await testRes.json()) as {
        ok?: boolean;
        latencyMs?: number;
        replyPreview?: string;
        error?: string;
      };
      if (td.ok) {
        setBotLastStatus('ok');
        setBotLastError('');
        setBotEnabled(true);
        setBotTestResult({
          ok: true,
          message: isZh
            ? `连接成功（${td.latencyMs ?? 0}ms）`
            : `Connected (${td.latencyMs ?? 0}ms)`,
          preview: td.replyPreview,
        });
      } else {
        setBotLastStatus('error');
        setBotLastError(td.error || 'Connection failed');
        setBotTestResult({
          ok: false,
          message: isZh
            ? `连接失败：${td.error || '请检查网址或接口返回格式'}`
            : `Failed: ${td.error || 'Check URL or response format'}`,
        });
      }
    } finally {
      setBotSaving(false);
      setBotTesting(false);
    }
  };

  useEffect(() => {
    const preset = presets[selectedPresetIdx] ?? presets[0];
    if (preset) {
      setCustomTitle(isZh ? preset.zh : preset.en);
      setCustomPrice(String(preset.price));
    }
  }, [presets, selectedPresetIdx, isZh]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length, selectedProfileId, activeTab]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [langMenuOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (langMenuOpen) {
          setLangMenuOpen(false);
        } else if (!standalone) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, langMenuOpen, standalone, onClose]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (
        userFilter === 'today_chat' &&
        !((u.lastChatAt ?? 0) >= usTodayStartMs && (u.messagesSent ?? 0) > 0)
      ) {
        return false;
      }
      if (userFilter === 'valid' && !u.isValidUser) return false;
      if (userFilter === 'certified' && !u.isCertifiedMember) return false;
      if (userFilter === 'useless' && (u.isBlocked || !isUserLowQuality(u))) return false;
      if (userFilter === 'blocked' && !u.isBlocked) return false;
      if (!q) return true;
      return (
        safeLower(u.name).includes(q) ||
        safeLower(u.verifiedRealName).includes(q) ||
        safeLower(u.userId).includes(q) ||
        safeLower(u.telegramHandle).includes(q) ||
        safeLower(u.whatsapp).includes(q) ||
        safeLower(u.telegramSupportMessage).includes(q) ||
        safeLower(u.email).includes(q) ||
        safeLower(u.lastIp).includes(q) ||
        safeLower(u.geoCountry).includes(q) ||
        safeLower(u.geoLocation).includes(q) ||
        safeLower(u.deviceModel).includes(q) ||
        safeLower(u.deviceLabel).includes(q) ||
        safeLower(u.loginProvider).includes(q) ||
        safeLower(u.city).includes(q)
      );
    });
  }, [users, userSearch, userFilter, isUserLowQuality, usTodayStartMs]);

  const filteredTelegrams = useMemo(() => {
    const q = telegramSearch.trim().toLowerCase();
    if (!q) return telegramSubmissions;
    return telegramSubmissions.filter((s) => {
      const uRec = usersById.get(s.userId);
      return (
        safeLower(s.telegramHandle).includes(q) ||
        safeLower(s.whatsapp).includes(q) ||
        safeLower(s.supportMessage).includes(q) ||
        safeLower(s.targetProfileName).includes(q) ||
        safeLower(uRec?.verifiedRealName).includes(q) ||
        safeLower(uRec?.name).includes(q) ||
        safeLower(uRec?.lastIp).includes(q) ||
        safeLower(s.userId).includes(q)
      );
    });
  }, [telegramSubmissions, telegramSearch, usersById]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderSourceFilter === 'verify') {
        if (o.status !== 'verification_required' && o.status !== 'pending') return false;
      } else if (orderSourceFilter !== 'all') {
        if ((o.source ?? 'chat') !== orderSourceFilter) return false;
      }
      if (!q) return true;
      return (
        safeLower(o.orderNo).includes(q) ||
        safeLower(o.titleZh).includes(q) ||
        safeLower(o.titleEn).includes(q) ||
        safeLower(o.city).includes(q) ||
        safeLower(o.profileName).includes(q) ||
        safeLower(o.userTelegram).includes(q) ||
        safeLower(o.userWhatsapp).includes(q) ||
        safeLower(o.userId).includes(q)
      );
    });
  }, [orders, orderSourceFilter, orderSearch]);

  if (!open) return null;

  const activeLangMeta =
    SUPPORTED_LANGUAGES.find((item) => item.code === lang) ?? SUPPORTED_LANGUAGES[0];

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = passcodeInput.trim();
    if (cleaned.length < 4) {
      setAuthError(
        pickLang(lang, {
          en: 'Please enter at least 4 characters',
          zh: '请输入至少 4 位管理密码',
          ko: '최소 4자 이상 입력하세요',
          ja: '4文字以上で入力してください',
          fr: 'Veuillez saisir au moins 4 caractères',
        })
      );
      return;
    }
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: cleaned }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        if (res.status === 401) {
          setAuthError(
            isZh
              ? envConfigured
                ? '管理密码错误。当前环境已通过 ADMIN_PASSCODE 环境变量设置密码，请核对或修改该环境变量。'
                : '管理密码错误，请使用首次设置时的后台密码（如需重置，可在服务器环境变量中设置 ADMIN_PASSCODE）。'
              : envConfigured
                ? 'Invalid admin passcode. Passcode is currently enforced by the server ADMIN_PASSCODE environment variable.'
                : 'Invalid admin passcode. Enter your claimed passcode (or set ADMIN_PASSCODE in server variables to reset).'
          );
        } else {
          setAuthError(data.error || (isZh ? '验证失败，请检查密码' : 'Authentication failed'));
        }
        return;
      }
      setToken(data.token);
      setNeedsSetup(false);
      setPasscodeInput('');
      void fetchOverview(data.token);
    } catch {
      setAuthError(isZh ? '连接服务器失败' : 'Unable to reach server');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminSignOut = () => {
    clearLegacyAdminToken();
    setToken(null);
  };

  const handleToggleUserCertified = async (u: AdminUserRecord) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isCertifiedMember: !u.isCertifiedMember }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleToggleUserPhotoVerified = async (u: AdminUserRecord) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isPhotoVerified: !u.isPhotoVerified }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleReviewUserIdentity = async (
    u: AdminUserRecord,
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const noteText = (verifyNoteDrafts[u.userId] ?? '').trim();
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          verificationStatus: nextStatus,
          verificationNote:
            noteText ||
            (nextStatus === 'rejected'
              ? isZh
                ? '照片不够清晰，请重新拍摄正面清晰自拍照。'
                : 'Please retake a clearer selfie for verification.'
              : isZh
                ? '个人资料与实拍认证已通过，已自动开通认证会员。'
                : 'Identity approved & VIP membership activated.'),
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleUpdateUserQuota = async (
    u: AdminUserRecord,
    opts: {
      maxChatCompanions?: number;
      vipUnlimited?: boolean;
      resetUnlockedCompanions?: boolean;
    }
  ) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(opts),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      if (typeof data.user.maxChatCompanions === 'number') {
        setQuotaInputDrafts((prev) => ({
          ...prev,
          [u.userId]: String(data.user.maxChatCompanions),
        }));
      }
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const renderUserQuotaControls = (u: AdminUserRecord, compact = false) => {
    const currentLimit = u.maxChatCompanions ?? 1;
    const isUnlimited = Boolean(u.vipUnlimited);
    const unlockedCount = u.unlockedCompanionIds?.length ?? 0;
    const draftVal = quotaInputDrafts[u.userId] ?? String(currentLimit);

    return (
      <div
        className={`rounded-xl border border-[#E6E1D8] bg-[#FAF9F6] ${
          compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
        } space-y-1.5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#171614] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#8A7452]" />
            <span>
              {isZh
                ? isUnlimited
                  ? `VIP 可聊人数：不限对象（已聊 ${unlockedCount} 位）`
                  : `VIP 可聊人数上限：${currentLimit} 位（已占用 ${unlockedCount}/${currentLimit}）`
                : isUnlimited
                  ? `VIP Chat Quota: Unlimited (${unlockedCount} active)`
                  : `Chat Quota: ${currentLimit} companion${currentLimit > 1 ? 's' : ''} (${unlockedCount}/${currentLimit})`}
            </span>
          </span>
          {unlockedCount > 0 && (
            <button
              type="button"
              disabled={savingUserId === u.userId}
              onClick={() => void handleUpdateUserQuota(u, { resetUnlockedCompanions: true })}
              className="text-[10.5px] font-semibold text-[#0369A1] hover:underline cursor-pointer disabled:opacity-50"
            >
              {isZh ? '清空已绑对象' : 'Reset slots'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {[1, 2, 3, 5].map((preset) => {
            const active = !isUnlimited && currentLimit === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={savingUserId === u.userId}
                onClick={() =>
                  void handleUpdateUserQuota(u, {
                    maxChatCompanions: preset,
                    vipUnlimited: false,
                  })
                }
                className={`h-6.5 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                  active
                    ? 'bg-[#171614] text-white'
                    : 'bg-white border border-[#D7D1C6] text-[#4D4943] hover:border-[#171614]'
                }`}
              >
                {isZh ? (preset === 1 ? '仅1位' : `${preset}位`) : `${preset}`}
              </button>
            );
          })}

          <button
            type="button"
            disabled={savingUserId === u.userId}
            onClick={() => void handleUpdateUserQuota(u, { vipUnlimited: true })}
            className={`h-6.5 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
              isUnlimited
                ? 'bg-[#059669] text-white'
                : 'bg-white border border-[#A7F3D0] text-[#065F46] hover:bg-[#ECFDF5]'
            }`}
          >
            {isZh ? 'VIP不限人数' : 'VIP Unlimited'}
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Math.max(1, Math.min(50, Math.round(Number(draftVal) || 1)));
              void handleUpdateUserQuota(u, {
                maxChatCompanions: parsed,
                vipUnlimited: false,
              });
            }}
            className="inline-flex items-center gap-1 ml-auto"
          >
            <input
              type="number"
              min={1}
              max={50}
              value={draftVal}
              onChange={(e) =>
                setQuotaInputDrafts((prev) => ({
                  ...prev,
                  [u.userId]: e.target.value,
                }))
              }
              className="w-12 h-6.5 px-1.5 rounded-md border border-[#D7D1C6] bg-white text-[11px] text-center font-mono-tabular text-[#171614] focus:outline-none focus:border-[#171614]"
            />
            <button
              type="submit"
              disabled={savingUserId === u.userId}
              className="h-6.5 px-2 rounded-md bg-[#8A7452] hover:bg-[#735F42] text-white text-[10.5px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isZh ? '设人数' : 'Set'}
            </button>
          </form>
        </div>
      </div>
    );
  };

  const handleSaveUserProfile = async (u: AdminUserRecord) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: nameDraft.trim() || u.name,
          city: cityDraft.trim(),
          notes: noteDraft,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      setEditingNoteId(null);
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleToggleUserBlocked = async (u: AdminUserRecord, alsoBlockIp = false) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const nextBlocked = !u.isBlocked;
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isBlocked: nextBlocked,
          blockIp: nextBlocked ? alsoBlockIp : false,
          blockedReason: nextBlocked
            ? isZh
              ? '经平台管理员筛选，您的平台访问权限已关闭。'
              : 'Your platform access has been closed by the administrator.'
            : undefined,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleSetUserQuality = async (u: AdminUserRecord, nextQuality: CustomerQuality) => {
    if (!token) return;
    setSavingUserId(u.userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ customerQuality: nextQuality }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { user: AdminUserRecord };
      setUsers((prev) => prev.map((x) => (x.userId === u.userId ? data.user : x)));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleBatchUserAction = async (
    action: 'block_useless' | 'delete_useless' | 'unblock_all'
  ) => {
    if (!token || batchBusy) return;
    setBatchBusy(true);
    setBatchNotice('');
    try {
      const res = await fetch('/api/admin/users/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) return;
      const d = (await res.json()) as { affected?: number };
      const count = d.affected ?? 0;
      setBatchNotice(
        action === 'block_useless'
          ? isZh
            ? `已关闭 ${count} 位无用客户的平台访问权限。`
            : `Blocked ${count} low-intent customers from accessing the platform.`
          : action === 'delete_useless'
            ? isZh
              ? `已清理 ${count} 条无用访客记录。`
              : `Removed ${count} low-intent visitor records.`
            : isZh
              ? `已恢复 ${count} 位用户的平台访问权限。`
              : `Restored access for ${count} users.`
      );
      void fetchOverview(token, true);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!token) return;
    setSavingUserId(userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      setUsers((prev) => prev.filter((x) => x.userId !== userId));
      setUserThreads((prev) => prev.filter((s) => s.userId !== userId));
      void fetchOverview(token, true);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleToggleTelegramVerified = async (sub: TelegramSubmissionRecord) => {
    if (!token) return;
    setUpdatingTgId(sub.submissionId);
    try {
      const res = await fetch(
        `/api/admin/telegrams/${encodeURIComponent(sub.submissionId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ verifiedByAdmin: !sub.verifiedByAdmin }),
        }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { submission: TelegramSubmissionRecord };
      setTelegramSubmissions((prev) =>
        prev.map((x) => (x.submissionId === sub.submissionId ? data.submission : x))
      );
      void fetchOverview(token, true);
    } finally {
      setUpdatingTgId(null);
    }
  };

  const handleDeleteTelegramSubmission = async (submissionId: string) => {
    if (!token) return;
    setUpdatingTgId(submissionId);
    try {
      const res = await fetch(`/api/admin/telegrams/${encodeURIComponent(submissionId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      setTelegramSubmissions((prev) => prev.filter((x) => x.submissionId !== submissionId));
      void fetchOverview(token, true);
    } finally {
      setUpdatingTgId(null);
    }
  };

  const stopAdminAudio = useCallback(() => {
    if (adminAudioRef.current) {
      try {
        adminAudioRef.current.pause();
        adminAudioRef.current.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      adminAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPlayingAdminMsgId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAdminAudio();
    };
  }, [stopAdminAudio]);

  const toggleAdminVoicePlayback = (msg: ChatMessage) => {
    if (playingAdminMsgId === msg.id) {
      stopAdminAudio();
      return;
    }
    stopAdminAudio();

    if (msg.voice?.audioUrl) {
      const audio = new Audio(msg.voice.audioUrl);
      adminAudioRef.current = audio;
      setPlayingAdminMsgId(msg.id);
      audio.onended = () => {
        if (adminAudioRef.current === audio) {
          adminAudioRef.current = null;
          setPlayingAdminMsgId(null);
        }
      };
      audio.onerror = () => {
        if (adminAudioRef.current === audio) {
          adminAudioRef.current = null;
          setPlayingAdminMsgId(null);
        }
      };
      void audio.play().catch(() => {
        if (adminAudioRef.current === audio) {
          adminAudioRef.current = null;
        }
        setPlayingAdminMsgId(null);
      });
      return;
    }

    const spokenText = msg.voice?.transcript || msg.text;
    if (spokenText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.lang = /[\u4e00-\u9fa5]/.test(spokenText) ? 'zh-CN' : 'en-US';
      utter.rate = 0.96;
      setPlayingAdminMsgId(msg.id);
      utter.onend = () => setPlayingAdminMsgId(null);
      utter.onerror = () => setPlayingAdminMsgId(null);
      window.speechSynthesis.speak(utter);
    }
  };

  const dispatchAdminReply = async (sendAsVoice: boolean) => {
    if (!token || !replyText.trim() || sendingReply || sendingVoiceReply) return;
    setReplyError('');
    if (sendAsVoice) {
      setSendingVoiceReply(true);
    } else {
      setSendingReply(true);
    }
    try {
      const res = await fetch('/api/admin/reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          profileId: selectedProfile.id,
          userId: activeSession?.userId,
          profileName: selectedProfile.name,
          text: replyText.trim(),
          sendAsVoice,
          lang,
        }),
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const payload = (await res.json().catch(() => ({}))) as {
        message?: ChatMessage;
        thread?: ChatThread;
        session?: CompanionChatSession;
        error?: string;
      };
      if (!res.ok || !payload.message || !payload.thread) {
        setReplyError(
          payload.error ||
            (isZh ? '发送失败，请稍后重试或改用文字发送' : 'Failed to send reply, please retry')
        );
        return;
      }
      setReplyText('');
      setReplyError('');
      setServerThreads((prev) => ({ ...prev, [selectedProfile.id]: payload.thread! }));
      if (payload.session) {
        setUserThreads((prev) => [
          payload.session!,
          ...prev.filter((s) => s.sessionKey !== payload.session!.sessionKey),
        ]);
        setSelectedChatUserId(payload.session.userId);
      }
      onAdminDispatchedMessage(selectedProfile, payload.thread, payload.message);
    } catch {
      setReplyError(
        isZh ? '网络异常，请检查连接后重试' : 'Network error, please try again'
      );
    } finally {
      setSendingReply(false);
      setSendingVoiceReply(false);
    }
  };

  const handleSendTextReply = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchAdminReply(false);
  };

  const handlePushCompanionOrder = async (overrideOrder?: BackendOrderRecord) => {
    if (!token || sendingReply) return;
    const preset = presets[selectedPresetIdx] ?? presets[0];

    const targetProfile = overrideOrder
      ? companions.find((p) => p.id === overrideOrder.profileId) ?? selectedProfile
      : selectedProfile;
    const targetUserId = overrideOrder?.userId || activeSession?.userId;

    const category = overrideOrder ? overrideOrder.category : orderCat;
    const mode = overrideOrder ? overrideOrder.mode : orderMode;
    const customTitleClean = customTitle.trim();
    const titleEnVal = overrideOrder
      ? overrideOrder.titleEn
      : !isZh && customTitleClean
        ? customTitleClean
        : preset
          ? preset.en
          : customTitleClean || 'Chef’s Tasting Dinner for Two';
    const titleZhVal = overrideOrder
      ? overrideOrder.titleZh
      : isZh && customTitleClean
        ? customTitleClean
        : preset?.zh || customTitleClean || '主厨双人品鉴晚餐';
    const origPrice = overrideOrder
      ? overrideOrder.originalPrice
      : Math.max(20, Math.round(Number(customPrice) || preset?.price || 240));
    const noteVal = overrideOrder
      ? overrideOrder.note ||
        (isZh
          ? `为你同步这份商品订单分享「${titleZhVal}」，平台享 8 折！`
          : `Sharing "${titleEnVal}" with 20% platform savings!`)
      : orderNote.trim() ||
        replyText.trim() ||
        (mode === 'split'
          ? isZh
            ? `我选了这家「${titleZhVal}」，平台 8 折，我们一起买单去体验一下好不好？`
            : `I picked "${titleEnVal}" at 20% OFF — want to split the bill together?`
          : isZh
            ? `这份「${titleZhVal}」送给你，希望你喜欢～`
            : `A little gift for you: "${titleEnVal}"!`);

    setSendingReply(true);
    try {
      const res = await fetch('/api/admin/reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          profileId: targetProfile.id,
          userId: targetUserId,
          profileName: targetProfile.name,
          text: noteVal,
          order: {
            category,
            mode,
            titleEn: titleEnVal,
            titleZh: titleZhVal,
            subtitleEn: overrideOrder?.subtitleEn || preset?.descEn || `${targetProfile.city} Curated Selection`,
            subtitleZh: overrideOrder?.subtitleZh || preset?.descZh || `${targetProfile.city} 精选商户`,
            city: overrideOrder?.city || `${targetProfile.city}, ${targetProfile.state}`,
            dateLabel: overrideOrder?.dateLabel || orderDateLabel.trim() || '2026-12-24 19:30',
            originalPrice: origPrice,
            provider: overrideOrder?.provider || preset?.provider || `${targetProfile.city} Official`,
            image: overrideOrder?.image || preset?.image,
            note: noteVal,
          },
        }),
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        message: ChatMessage;
        order?: BackendOrderRecord;
        thread: ChatThread;
        session?: CompanionChatSession;
      };
      setReplyText('');
      setOrderNote('');
      setOrderPanelOpen(false);
      setSelectedProfileId(targetProfile.id);
      if (data.session) {
        setUserThreads((prev) => [
          data.session!,
          ...prev.filter((s) => s.sessionKey !== data.session!.sessionKey),
        ]);
        setSelectedChatUserId(data.session.userId);
      }
      setActiveTab('chat');
      setServerThreads((prev) => ({ ...prev, [targetProfile.id]: data.thread }));
      if (data.order) {
        setOrders((prev) => [data.order!, ...prev.filter((o) => o.orderId !== data.order!.orderId)]);
      }
      onAdminDispatchedMessage(targetProfile, data.thread, data.message);
    } finally {
      setSendingReply(false);
    }
  };

  const handleUpdateOrderStatus = async (order: BackendOrderRecord, nextStatus: ShareOrderStatus) => {
    if (!token) return;
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.orderId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    if (!res.ok) return;
    setOrders((prev) =>
      prev.map((o) => (o.orderId === order.orderId ? { ...o, status: nextStatus } : o))
    );
    onAdminOrderStatusChanged(order.profileId, order.orderId, nextStatus);
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    if (!res.ok) return;
    setOrders((prev) => prev.filter((o) => o.orderId !== orderId));
    void fetchOverview(token, true);
  };

  const handleClearThread = async (profileId: string, userId?: string) => {
    if (!token) return;
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`/api/admin/threads/${encodeURIComponent(profileId)}${qs}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    if (!res.ok) return;
    if (userId) {
      const sk = `${profileId}::${userId}`;
      setUserThreads((prev) => prev.filter((s) => s.sessionKey !== sk));
      if (selectedChatUserId === userId) {
        setSelectedChatUserId(null);
      }
    } else {
      setServerThreads((prev) => {
        const next = { ...prev };
        delete next[profileId];
        return next;
      });
    }
    void fetchOverview(token, true);
  };

  const handleCompanionPhotoUpload = async (
    profileId: string,
    target: 'avatar' | 'gallery',
    file: File | null
  ) => {
    if (!token || !file) return;
    const opKey = `${profileId}-${target}`;
    setUploadingPhotoKey(opKey);
    setPhotoFeedback('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1200);
      const res = await fetch(`/api/admin/companions/${encodeURIComponent(profileId)}/photo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dataUrl, target }),
      });
      const data = (await res.json()) as {
        overrides?: CompanionOverridesMap;
        error?: string;
      };
      if (!res.ok || !data.overrides) {
        setPhotoFeedback(data.error || (isZh ? '上传失败，请重试' : 'Upload failed'));
        return;
      }
      setOverrides(data.overrides);
      setCompanionOverrides(data.overrides);
      setPhotoFeedback(
        isZh
          ? `已更新照片并同步至前台全站展示`
          : `Photo uploaded and synced live across the site`
      );
    } catch {
      setPhotoFeedback(isZh ? '上传处理失败' : 'Failed to process image');
    } finally {
      setUploadingPhotoKey(null);
    }
  };

  const handleResetCompanionPhoto = async (profileId: string, galleryUrl?: string) => {
    if (!token) return;
    const opKey = `${profileId}-reset`;
    setUploadingPhotoKey(opKey);
    try {
      const qs = galleryUrl ? `?galleryUrl=${encodeURIComponent(galleryUrl)}` : '';
      const res = await fetch(`/api/admin/companions/${encodeURIComponent(profileId)}/photo${qs}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { overrides?: CompanionOverridesMap };
      if (data.overrides) {
        setOverrides(data.overrides);
        setCompanionOverrides(data.overrides);
      }
    } finally {
      setUploadingPhotoKey(null);
    }
  };

  const handleSaveSupportConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || savingSupportConfig) return;
    setSavingSupportConfig(true);
    setSupportFeedback('');
    try {
      const cleanedLinks = supportLinksDraft.slice(0, 5).map((item, idx) => ({
        id: item.id || `tg-${idx + 1}`,
        label: item.label.trim() || `${idx + 1} 号客服`,
        telegramHandle:
          idx === 0 && !item.telegramHandle.trim()
            ? supportTgDraft.trim()
            : item.telegramHandle.trim(),
        note: item.note?.trim() || '',
        enabled: item.enabled && Boolean((idx === 0 && !item.telegramHandle.trim() ? supportTgDraft.trim() : item.telegramHandle.trim())),
      }));
      const res = await fetch('/api/admin/support-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          telegramHandle: supportTgDraft.trim(),
          whatsapp: supportWaDraft.trim(),
          displayName: supportNameDraft.trim(),
          telegramLinks: cleanedLinks,
          entryHandles: supportEntryHandlesDraft,
        }),
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        supportConfig?: SiteSupportConfig;
        error?: string;
      };
      if (!res.ok || !data.supportConfig) {
        setSupportFeedback(data.error || (isZh ? '保存失败，请检查格式' : 'Save failed'));
        return;
      }
      setSupportConfig(data.supportConfig);
      setSiteSupportConfig(data.supportConfig);
      setSupportTgDraft(data.supportConfig.telegramHandle);
      setSupportWaDraft(data.supportConfig.whatsapp || '');
      setSupportNameDraft(data.supportConfig.displayName || '官方客服');
      setSupportLinksDraft(
        Array.isArray(data.supportConfig.telegramLinks) &&
          data.supportConfig.telegramLinks.length > 0
          ? data.supportConfig.telegramLinks
          : createDefaultTelegramLinks(data.supportConfig.telegramHandle)
      );
      setSupportEntryHandlesDraft(data.supportConfig.entryHandles ?? {});
      setSupportDirty(false);
      const activeCount = getActiveTelegramSupportLinks(data.supportConfig).length;
      setSupportFeedback(
        isZh
          ? `已保存主客服 ${data.supportConfig.telegramHandle} 与 ${activeCount} 条启用飞机客服连接及各入口接待分配，全站已同步！`
          : `Saved ${data.supportConfig.telegramHandle} + ${activeCount} Telegram lines & entry routing live across site`
      );
      window.setTimeout(() => setSupportFeedback(''), 5000);
    } catch {
      setSupportFeedback(isZh ? '网络异常，请重试' : 'Network error');
    } finally {
      setSavingSupportConfig(false);
    }
  };

  const handleCreateCustomCompanion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || newCompSaving) return;
    if (!newCompForm.name.trim()) {
      setNewCompError(isZh ? '请填写人物名称' : 'Companion name is required');
      return;
    }
    setNewCompSaving(true);
    setNewCompError('');
    try {
      const res = await fetch('/api/admin/companions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newCompForm.name.trim(),
          age: Number(newCompForm.age) || 26,
          city: newCompForm.city.trim() || 'Los Angeles',
          state: newCompForm.state.trim() || 'California',
          jobZh: newCompForm.jobZh.trim() || '同城生活伙伴',
          job: newCompForm.job.trim() || newCompForm.jobZh.trim() || 'Lifestyle Companion',
          aboutZh: newCompForm.aboutZh.trim(),
          about: newCompForm.about.trim() || newCompForm.aboutZh.trim(),
          tagsZh: newCompForm.tagsZh,
          tags: newCompForm.tags,
          greetingZh: newCompForm.greetingZh.trim() || undefined,
          telegramHandle: newCompForm.telegramHandle.trim() || undefined,
          whatsapp: newCompForm.whatsapp.trim() || undefined,
          zodiacKey: newCompForm.zodiacKey === 'auto' ? undefined : newCompForm.zodiacKey,
          personalityNote: newCompForm.personalityNote.trim() || undefined,
          voiceEnabled: newCompForm.voiceEnabled,
          voiceTriggerTurn: Math.max(1, Math.min(8, Number(newCompForm.voiceTriggerTurn) || 2)),
          featured: newCompForm.featured,
          avatarDataUrl: newCompAvatarDataUrl || undefined,
          galleryDataUrls: newCompGalleryDataUrls,
        }),
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        companion?: CustomCompanionRecord;
        customCompanions?: CustomCompanionRecord[];
        overrides?: CompanionOverridesMap;
        error?: string;
      };
      if (!res.ok || !data.companion) {
        setNewCompError(data.error || (isZh ? '上传人物失败，请检查输入' : 'Failed to create companion'));
        return;
      }
      if (Array.isArray(data.customCompanions)) setCustomCompanions(data.customCompanions);
      if (data.overrides) {
        setOverrides(data.overrides);
        setCompanionOverrides(data.overrides);
      }
      setPhotoFeedback(
        isZh
          ? `已上传新人物「${data.companion.name}」，前台与后台即时生效！`
          : `Uploaded companion "${data.companion.name}" live across site!`
      );
      window.setTimeout(() => setPhotoFeedback(''), 4000);
      setNewCompOpen(false);
      setNewCompAvatarDataUrl('');
      setNewCompGalleryDataUrls([]);
      setNewCompForm({
        name: '',
        age: '26',
        city: 'Los Angeles',
        state: 'California',
        jobZh: '精品艺术策展人',
        job: 'Fine Art Curator',
        aboutZh: '',
        about: '',
        tagsZh: '精致晚餐, 艺术展览, 私人旅伴',
        tags: 'Fine Dining, Art Galleries, Travel',
        greetingZh: '',
        telegramHandle: '',
        whatsapp: '',
        zodiacKey: 'auto',
        personalityNote: '',
        voiceEnabled: true,
        voiceTriggerTurn: 2,
        featured: true,
      });
    } catch {
      setNewCompError(isZh ? '网络异常，请稍后重试' : 'Network error');
    } finally {
      setNewCompSaving(false);
    }
  };

  const handleStartEditCompanion = (p: CompanionProfile) => {
    const resolvedZodiac = resolveCompanionZodiac(p.id, overrides);
    const resolvedVoice = resolveCompanionVoicePlan(p.id, overrides);
    const ov = overrides[p.id];
    setEditingCompId(p.id);
    setEditCompError('');
    setEditCompForm({
      name: p.name,
      age: String(p.age),
      city: p.city,
      state: p.state,
      jobZh: p.jobZh,
      job: p.job,
      aboutZh: p.aboutZh,
      about: p.about,
      tagsZh: safeArr(p.tagsZh).join(', '),
      tags: safeArr(p.tags).join(', '),
      greetingZh: p.greetingZh || p.greeting || '',
      zodiacKey: resolvedZodiac.key,
      personalityNote: ov?.personalityNote || p.personalityNote || '',
      voiceEnabled: resolvedVoice.voiceEnabled,
      voiceTriggerTurn: resolvedVoice.voiceTriggerTurn,
      featured: p.featured,
    });
  };

  const handleSaveCompanionProfileEdit = async (profileId: string) => {
    if (!token || editCompSaving) return;
    if (!editCompForm.name.trim()) {
      setEditCompError(isZh ? '人物名称不能为空' : 'Name is required');
      return;
    }
    setEditCompSaving(true);
    setEditCompError('');
    try {
      const res = await fetch(`/api/admin/companions/${encodeURIComponent(profileId)}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editCompForm.name.trim(),
          age: Number(editCompForm.age) || 28,
          city: editCompForm.city.trim(),
          state: editCompForm.state.trim(),
          jobZh: editCompForm.jobZh.trim(),
          job: editCompForm.job.trim(),
          aboutZh: editCompForm.aboutZh.trim(),
          about: editCompForm.about.trim(),
          tagsZh: editCompForm.tagsZh,
          tags: editCompForm.tags,
          greetingZh: editCompForm.greetingZh.trim(),
          zodiacKey: editCompForm.zodiacKey,
          personalityNote: editCompForm.personalityNote.trim(),
          voiceEnabled: editCompForm.voiceEnabled,
          voiceTriggerTurn: Math.max(1, Math.min(8, Number(editCompForm.voiceTriggerTurn) || 2)),
          featured: editCompForm.featured,
        }),
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        customCompanions?: CustomCompanionRecord[];
        overrides?: CompanionOverridesMap;
        error?: string;
      };
      if (!res.ok) {
        setEditCompError(data.error || (isZh ? '保存失败' : 'Save failed'));
        return;
      }
      if (Array.isArray(data.customCompanions)) setCustomCompanions(data.customCompanions);
      if (data.overrides) {
        setOverrides(data.overrides);
        setCompanionOverrides(data.overrides);
      }
      setEditingCompId(null);
      setPhotoFeedback(
        isZh ? `已更新「${editCompForm.name.trim()}」的人物资料！` : `Updated "${editCompForm.name.trim()}"!`
      );
      window.setTimeout(() => setPhotoFeedback(''), 3500);
    } catch {
      setEditCompError(isZh ? '网络异常，请重试' : 'Network error');
    } finally {
      setEditCompSaving(false);
    }
  };

  const handleDeleteCustomCompanion = async (profileId: string, name: string) => {
    if (!token || deletingCompId) return;
    setDeletingCompId(profileId);
    try {
      const res = await fetch(`/api/admin/companions/${encodeURIComponent(profileId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        customCompanions?: CustomCompanionRecord[];
        overrides?: CompanionOverridesMap;
        error?: string;
      };
      if (!res.ok) {
        setPhotoFeedback(data.error || (isZh ? '删除失败' : 'Delete failed'));
        return;
      }
      if (Array.isArray(data.customCompanions)) setCustomCompanions(data.customCompanions);
      if (data.overrides) {
        setOverrides(data.overrides);
        setCompanionOverrides(data.overrides);
      }
      if (editingCompId === profileId) setEditingCompId(null);
      setPhotoFeedback(isZh ? `已删除自定义人物「${name}」` : `Deleted "${name}"`);
      window.setTimeout(() => setPhotoFeedback(''), 3500);
    } finally {
      setDeletingCompId(null);
    }
  };

  const handleSaveCompanionContacts = async (profileId: string) => {
    if (!token || savingCompanionContactId) return;
    const draft = companionContactDrafts[profileId] ?? {
      telegramHandle: overrides[profileId]?.telegramHandle || '',
      whatsapp: overrides[profileId]?.whatsapp || '',
    };
    setSavingCompanionContactId(profileId);
    setCompanionContactFeedback((prev) => ({ ...prev, [profileId]: '' }));
    try {
      const res = await fetch(
        `/api/admin/companions/${encodeURIComponent(profileId)}/contacts`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            telegramHandle: draft.telegramHandle.trim(),
            whatsapp: draft.whatsapp.trim(),
          }),
        }
      );
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        override?: { telegramHandle?: string; whatsapp?: string } | null;
        overrides?: CompanionOverridesMap;
        telegramHandle?: string;
        whatsapp?: string;
        error?: string;
      };
      if (!res.ok || !data.overrides) {
        setCompanionContactFeedback((prev) => ({
          ...prev,
          [profileId]: data.error || (isZh ? '保存失败' : 'Save failed'),
        }));
        return;
      }
      const savedTg = data.override?.telegramHandle ?? data.telegramHandle ?? '';
      const savedWa = data.override?.whatsapp ?? data.whatsapp ?? '';
      setOverrides(data.overrides);
      setCompanionOverrides(data.overrides);
      setDirtyCompanionContactIds((prev) => ({ ...prev, [profileId]: false }));
      setCompanionContactDrafts((prev) => ({
        ...prev,
        [profileId]: {
          telegramHandle: savedTg,
          whatsapp: savedWa,
        },
      }));
      const hasAny = Boolean(savedTg || savedWa);
      setCompanionContactFeedback((prev) => ({
        ...prev,
        [profileId]: hasAny
          ? isZh
            ? '已保存 · 聊满 4 句系统将自动解锁并分享给用户添加'
            : 'Saved · Auto-unlocks & shares after 4 messages'
          : isZh
            ? '已清空直连号 · 聊满 4 句将弹窗提示联系客服或填写联系方式'
            : 'Cleared · 4-message prompt asks for Support or user TG/WS',
      }));
      window.setTimeout(() => {
        setCompanionContactFeedback((prev) => {
          const next = { ...prev };
          delete next[profileId];
          return next;
        });
      }, 3500);
    } catch {
      setCompanionContactFeedback((prev) => ({
        ...prev,
        [profileId]: isZh ? '保存失败，请重试' : 'Network error',
      }));
    } finally {
      setSavingCompanionContactId(null);
    }
  };

  const statusBadge = (status: ShareOrderStatus) => {
    const map: Record<ShareOrderStatus, { zh: string; en: string; cls: string }> = {
      pending: { zh: '待确认', en: 'Pending', cls: 'bg-[#FEF3C7] text-[#92400E]' },
      verification_required: {
        zh: '需会员验证',
        en: 'Verify Required',
        cls: 'bg-[#FEF3C7] text-[#B45309]',
      },
      accepted_split: {
        zh: '已按 AA 估算',
        en: 'AA Estimate',
        cls: 'bg-[#D1FAE5] text-[#065F46]',
      },
      accepted_full: { zh: '全额估算', en: 'Full Estimate', cls: 'bg-[#E0F2FE] text-[#075985]' },
      confirmed: { zh: '客服已记录', en: 'Logged', cls: 'bg-[#EDE9FE] text-[#5B21B6]' },
      paid: { zh: '已核对预算', en: 'Verified', cls: 'bg-[#10B981] text-white' },
    };
    const item = map[status] ?? map.pending;
    return (
      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${item.cls}`}>
        {isZh ? item.zh : item.en}
      </span>
    );
  };

  const activePreset = presets[selectedPresetIdx] ?? presets[0];

  const consoleShell = (
    <div
      onClick={(e) => e.stopPropagation()}
      style={standalone ? viewportStyle : sheetStyle}
      className={
        standalone
          ? 'fixed inset-0 w-full max-w-full bg-[#F8F7F4] overflow-hidden flex flex-col'
          : 'w-full max-w-full sm:max-w-[1160px] h-full sm:h-[92dvh] sm:max-h-[920px] bg-[#F8F7F4] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-[#E6E1D8] animate-sheet-up'
      }
    >
      {/* Top Header */}
      <div
        {...(standalone ? {} : handleProps)}
        className="bg-[#171614] text-white px-4 sm:px-6 py-3.5 shrink-0"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8.5 h-8.5 rounded-xl bg-[#8A7452]/25 border border-[#C5AE87]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 text-[#E5D4B3]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[16px] sm:text-[18px] font-semibold tracking-tight truncate">
                {pickLang(lang, {
                  en: 'City Life · Operations & Concierge Backend',
                  zh: '同城生活 · 运营与礼宾管理后台',
                  ko: 'City Life · 운영 및 컨시어지 백엔드',
                  ja: 'City Life · 運営・コンシェルジュ管理',
                  fr: 'City Life · Console Opérations & Conciergerie',
                })}
              </h3>
              <p className="text-[11.5px] text-white/60 truncate">
                {pickLang(lang, {
                  en: 'Valid user analytics, purchase ledger, companion photo uploads & live chat order sharing',
                  zh: '有效用户统计、用户资料、商品购买记录、聊天同款订单分享与人物照片上传',
                  ko: '유효 사용자 통계, 프로필, 상품 구매 기록, 채팅 상품 공유 및 사진 업로드',
                  ja: '有効ユーザー統計・プロフィール・購入履歴・チャット商品共有・写真アップロード',
                  fr: 'Statistiques utilisateurs valides, achats, chat et import photo des profils',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onSelectLang && (
              <div ref={langMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setLangMenuOpen((v) => !v)}
                  className="h-8.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#E5D4B3]" />
                  <span>{activeLangMeta.short}</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {langMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute right-0 mt-1.5 w-36 rounded-xl bg-white border border-[#E6E1D8] shadow-xl py-1 z-50 text-[#171614]"
                  >
                    {SUPPORTED_LANGUAGES.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          onSelectLang(opt.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[12.5px] flex items-center justify-between hover:bg-[#F4EFE6] cursor-pointer ${
                          opt.code === lang ? 'font-semibold text-[#171614]' : 'text-[#4D4943]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {opt.code === lang && <Check className="w-3.5 h-3.5 text-[#8A7452]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {token && (
              <>
                <span
                  title={lastLiveSyncAt ? new Date(lastLiveSyncAt).toLocaleTimeString() : undefined}
                  className="hidden sm:inline-flex items-center gap-1.5 h-8.5 px-2.5 rounded-lg bg-[#059669]/20 border border-[#10B981]/35 text-[11.5px] font-medium text-[#A7F3D0]"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sseConnected ? 'bg-[#34D399] animate-pulse' : 'bg-[#FBBF24]'
                    }`}
                  />
                  <span>
                    {isZh
                      ? sseConnected
                        ? '实时自动同步中'
                        : '轮询同步中'
                      : sseConnected
                        ? 'Live Sync'
                        : 'Syncing'}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={loadingData}
                  onClick={() => void fetchOverview(token)}
                  className="h-8.5 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{isZh ? '刷新同步' : 'Sync'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdminSignOut}
                  title={isZh ? '退出管理后台' : 'Lock Console'}
                  className="h-8.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-medium text-white/85 inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{isZh ? '退出' : 'Lock'}</span>
                </button>
              </>
            )}
            {standalone ? (
              <a
                href="/"
                className={`${token ? 'hidden sm:inline-flex' : 'inline-flex'} h-8.5 px-3 rounded-lg border border-white/20 hover:bg-white/10 text-[12px] font-medium text-white/85 items-center whitespace-nowrap`}
              >
                {isZh ? '打开前台' : 'Public Site'}
              </a>
            ) : (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close admin console"
                className="w-8.5 h-8.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auth Gate */}
      {!token ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-[400px] bg-white rounded-2xl border border-[#E6E1D8] p-6 shadow-sm space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/30 flex items-center justify-center text-[#8A7452]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-[18px] font-semibold text-[#171614]">
                {needsSetup
                  ? isZh
                    ? '首次设置后台管理密码'
                    : 'Set Initial Admin Passcode'
                  : isZh
                    ? '登录管理后台'
                    : 'Unlock Admin Backend'}
              </h4>
              <p className="mt-1 text-[13px] text-[#5C564E] leading-relaxed">
                {needsSetup
                  ? isZh
                    ? '请设置一个不少于 4 位的管理员密码（服务器加密保存），即可进入后台统计、订单与照片上传系统。'
                    : 'Create a 4+ character passcode (hashed on the server) to claim and open the backend console.'
                  : isZh
                    ? '请输入管理员密码以进入用户统计、购买记录、聊天分享与照片管理。'
                    : 'Enter your admin passcode to access analytics, orders, live chats & media uploads.'}
              </p>
            </div>

            {checkingAuth ? (
              <div className="py-4 flex items-center justify-center gap-2 text-[13px] text-[#7C766D]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isZh ? '正在校验后台状态…' : 'Checking backend status…'}</span>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <input
                  type="password"
                  autoFocus
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder={
                    needsSetup
                      ? isZh
                        ? '设置后台密码（至少 4 位）'
                        : 'Choose admin passcode (4+ chars)'
                      : isZh
                        ? '输入后台管理密码'
                        : 'Enter admin passcode'
                  }
                  className="w-full h-11 px-4 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[14px] text-[#171614] focus:outline-none focus:border-[#171614]"
                />
                {authError && (
                  <p className="text-[12.5px] font-medium text-[#DC2626] leading-relaxed">{authError}</p>
                )}
                {!needsSetup && (
                  <p className="text-[11.5px] text-[#7C766D] leading-relaxed">
                    {isZh
                      ? envConfigured
                        ? '提示：当前密码由服务器环境变量 ADMIN_PASSCODE 控制；如需改为自定义密码，请在部署环境变量或 Secrets 中更新 ADMIN_PASSCODE。'
                        : '提示：请输入首次初始化时设置的密码；如需覆盖重置，可在部署环境变量中配置 ADMIN_PASSCODE。'
                      : envConfigured
                        ? 'Note: Passcode is currently managed via the server ADMIN_PASSCODE environment variable.'
                        : 'Note: Enter your initial claimed passcode, or set ADMIN_PASSCODE in server variables to override.'}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full h-11 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {needsSetup
                      ? isZh
                        ? '完成设置并进入后台'
                        : 'Save & Enter Console'
                      : isZh
                        ? '进入管理后台'
                        : 'Unlock Console'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* 4-Module Navigation Bar */}
          <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-[#E6E1D8] flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{isZh ? '用户统计与资料' : 'Users & Analytics'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#059669] text-white font-mono-tabular text-[11px]">
                {analytics.validUsers}/{analytics.totalUsers}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('verifications')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'verifications'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <UserCheck className="w-4 h-4 text-[#059669]" />
              <span>{isZh ? '个人信息认证' : 'Identity Review'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#8A7452] text-white font-mono-tabular text-[11px]">
                {analytics.pendingIdentityReviews ??
                  users.filter(
                    (u) =>
                      u.verificationStatus === 'pending_review' ||
                      (u.isPhotoVerified &&
                        u.verificationStatus !== 'approved' &&
                        u.verificationStatus !== 'rejected')
                  ).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('telegrams')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'telegrams'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Send className="w-4 h-4 text-[#26A5E4]" />
              <span>{isZh ? '飞机 / WS 提交' : 'TG & WS Leads'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#26A5E4] text-white font-mono-tabular text-[11px]">
                {analytics.submittedTelegramsCount ?? telegramSubmissions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{isZh ? '商品购买记录' : 'Purchase Records'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#8A7452] text-white font-mono-tabular text-[11px]">
                {analytics.totalPurchases}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>{isZh ? '各人物独立聊天窗' : 'Companion Inboxes'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#171614]/80 text-white font-mono-tabular text-[11px]">
                {analytics.totalChatSessions ?? liveIncomingSessions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('companions')}
              className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'companions'
                  ? 'bg-[#171614] text-white'
                  : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>{isZh ? '人物资料与接待号' : 'Companions & Contacts'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-[#171614]/15 text-current font-mono-tabular text-[11px]">
                {companions.filter((p) => {
                  const ov = overrides[p.id];
                  return Boolean(ov?.telegramHandle || ov?.whatsapp);
                }).length}
                /{companions.length}
              </span>
            </button>
          </div>

          <AdminTabErrorBoundary
            isZh={isZh}
            tabKey={activeTab}
            onRecover={() => {
              if (token) void fetchOverview(token);
            }}
          >
          {/* TAB 1: DAILY ANALYTICS, RECEPTIONIST SETTINGS, PER-COMPANION BREAKDOWN, USER CRM */}
          {activeTab === 'analytics' && (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 sm:p-6 space-y-5">
              {/* Persistent Storage Advisory (only shown if persistent volume is not detected) */}
              {analytics.storageInfo && !analytics.storageInfo.persistentVolume && (
                <div className="px-4 py-3 rounded-2xl bg-[#FFFBEB] border border-[#F59E0B]/45 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#92400E]">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <span>
                      {isZh
                        ? `持久化提醒：当前数据存储在容器临时目录（${analytics.storageInfo.dataDir}），重新发布镜像会清空访问与聊天记录。请在 Railway 为服务挂载 Persistent Volume 到 /app/data（或配置 CONCIERGE_DATA_DIR）。`
                        : `Persistence advisory: store currently runs on ephemeral storage (${analytics.storageInfo.dataDir}). Mount a Railway Volume at /app/data so redeploys never wipe records.`}
                    </span>
                  </div>
                </div>
              )}

              {/* Top Executive Daily KPI Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#171614]/25">
                  <p className="text-[11.5px] font-medium text-[#6B655D]">
                    {isZh ? '全站访问量 (总 PV / 今日 PV)' : 'Total / Today Page Views'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#171614]">
                    {analytics.totalPageViews ?? 0}
                    <span className="text-[16px] font-semibold text-[#8A7452]">
                      {' '}/ {analytics.todayPageViews ?? 0}
                    </span>
                    <span className="ml-1.5 text-[12px] font-normal text-[#6B655D]">PV</span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#4D4943] font-mono-tabular">
                    {isZh
                      ? `独立访客 ${analytics.totalUsers} 人 · 今日活跃 ${analytics.todayUniqueVisitors ?? analytics.activeTodayUsers} · 5分钟在线 ${analytics.onlineUsers ?? 0}`
                      : `${analytics.totalUsers} unique · ${analytics.todayUniqueVisitors ?? analytics.activeTodayUsers} active today · ${analytics.onlineUsers ?? 0} online`}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#8A7452]/40">
                  <p className="text-[11.5px] font-medium text-[#6B655D]">
                    {isZh ? '实际使用聊天人数 (累计 / 今日)' : 'Active Chatters (Total / Today)'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#171614]">
                    {analytics.totalChatUsers ?? 0}
                    <span className="text-[16px] font-semibold text-[#8A7452]">
                      {' '}/ {analytics.todayChatUsers ?? 0}
                    </span>
                    <span className="ml-1.5 text-[12px] font-normal text-[#6B655D]">
                      {isZh ? '人' : 'users'}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#059669] font-medium font-mono-tabular">
                    {isZh
                      ? `仅开窗未发言 ${Math.max(0, (analytics.openedChatUsers ?? 0) - (analytics.totalChatUsers ?? 0))} 人 · 访客消息 ${analytics.totalUserMessages ?? 0} 条（今日 ${analytics.todayUserMessages ?? 0}）`
                      : `${Math.max(0, (analytics.openedChatUsers ?? 0) - (analytics.totalChatUsers ?? 0))} opened only · ${analytics.totalUserMessages ?? 0} visitor msgs (${analytics.todayUserMessages ?? 0} today)`}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#059669]/35">
                  <p className="text-[11.5px] font-medium text-[#065F46]">
                    {isZh ? '总认证会员 / 实拍核验' : 'Certified / Photo Verified'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#059669]">
                    {analytics.certifiedUsers}{' '}
                    <span className="text-[16px] font-normal text-[#7C766D]">
                      / {analytics.verifiedPhotoUsers}
                    </span>
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#5C564E] font-mono-tabular">
                    {isZh
                      ? `今日新增认证聊天 ${analytics.todayCertifiedChatUsers ?? 0} 人 · 待审 ${analytics.pendingIdentityReviews ?? 0} 人`
                      : `${analytics.todayCertifiedChatUsers ?? 0} today · ${analytics.pendingIdentityReviews ?? 0} pending`}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#FECACA]">
                  <p className="text-[11.5px] font-medium text-[#991B1B]">
                    {isZh ? '已关闭访问 / 疑似无用客户' : 'Blocked / Low-Intent Users'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#B91C1C]">
                    {analytics.blockedUsersCount ?? 0}{' '}
                    <span className="text-[16px] font-normal text-[#7C766D]">
                      / {analytics.uselessUsersCount ?? 0}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-[#5C564E] font-mono-tabular">
                    {isZh
                      ? `有效客户 ${analytics.validUsers} 人 · 今日新增访客 ${analytics.todayNewUsers ?? 0} 人`
                      : `${analytics.validUsers} valid · ${analytics.todayNewUsers ?? 0} new today`}
                  </p>
                </div>
              </div>

              {/* Official Support Receptionist Configuration Card */}
              <form
                onSubmit={(e) => void handleSaveSupportConfig(e)}
                className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E1D8] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8.5 h-8.5 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/30 flex items-center justify-center text-[#8A7452] shrink-0">
                      <Headset className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="text-[14.5px] font-semibold text-[#171614]">
                        {isZh ? '平台客服接待号配置（全站实时同步）' : 'Official Receptionist Support Settings'}
                      </h4>
                      <p className="text-[12px] text-[#6B655D]">
                        {isZh
                          ? '若人物未单独配置飞机或 WhatsApp，聊天时将自动引导访客联系此客服接待号申请联系方式，或由访客提交自己的联系号给客服。'
                          : 'Used across the site and automatically offered in chat whenever a companion has no direct Telegram/WhatsApp set.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11.5px] font-mono-tabular text-[#5C564E]">
                    {analytics.storageInfo && (
                      <span className="inline-flex items-center gap-1">
                        <Database className="w-3.5 h-3.5 text-[#8A7452]" />
                        <span>
                          {analytics.storageInfo.persistentVolume
                            ? isZh
                              ? '持久化卷已就绪'
                              : 'Persistent Volume'
                            : isZh
                              ? '临时容器存储'
                              : 'Ephemeral Store'}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                  <div className="md:col-span-3">
                    <label className="block text-[11.5px] font-semibold text-[#4D4943] mb-1">
                      {isZh ? '客服称呼 / 名称' : 'Receptionist Name'}
                    </label>
                    <input
                      type="text"
                      value={supportNameDraft}
                      onChange={(e) => {
                        setSupportDirty(true);
                        setSupportNameDraft(e.target.value);
                      }}
                      placeholder="官方客服"
                      className="w-full h-9.5 px-3 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[11.5px] font-semibold text-[#4D4943] mb-1">
                      {isZh ? '主客服 Telegram 飞机号 *' : 'Primary Support Telegram *'}
                    </label>
                    <input
                      type="text"
                      value={supportTgDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSupportDirty(true);
                        setSupportTgDraft(val);
                        setSupportLinksDraft((prev) =>
                          prev.map((item, idx) =>
                            idx === 0 ? { ...item, telegramHandle: val, enabled: Boolean(val.trim()) } : item
                          )
                        );
                      }}
                      placeholder={DEFAULT_SUPPORT_TELEGRAM}
                      className="w-full h-9.5 px-3 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] font-mono-tabular text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11.5px] font-semibold text-[#4D4943] mb-1">
                      {isZh ? '客服 WhatsApp 接待号（选填）' : 'Support WhatsApp (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={supportWaDraft}
                      onChange={(e) => {
                        setSupportDirty(true);
                        setSupportWaDraft(e.target.value);
                      }}
                      placeholder="+1 555-0199"
                      className="w-full h-9.5 px-3 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] font-mono-tabular text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingSupportConfig || !supportTgDraft.trim()}
                      className="w-full h-9.5 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingSupportConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isZh ? '保存全部配置' : 'Save All'}</span>
                    </button>
                  </div>
                </div>

                {/* 5 Telegram Receptionist Links */}
                <div className="pt-3 border-t border-[#EFECE6] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-[13px] font-semibold text-[#171614]">
                        {isZh
                          ? '5 条 Telegram 飞机客服接待连接（可独立开关、填 @飞机号 或 https://t.me/ 链接）'
                          : '5 Telegram Receptionist Links (Toggle & Route Multi-Line Support)'}
                      </h5>
                      <p className="text-[11.5px] text-[#6B655D]">
                        {isZh
                          ? '启用的飞机客服号会在前台客服面板、解锁引导与顾问窗口直接显示供访客一键跳转。'
                          : 'Enabled links appear across public support panels, unlock gates & concierge cards.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSupportDirty(true);
                        setSupportLinksDraft((prev) => {
                          const nextIdx = prev.findIndex((x) => !x.enabled || !x.telegramHandle.trim());
                          if (nextIdx === -1) return prev;
                          return prev.map((x, idx) =>
                            idx === nextIdx ? { ...x, enabled: true } : x
                          );
                        });
                      }}
                      className="h-8 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] hover:border-[#171614] text-[#171614] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#8A7452]" />
                      <span>{isZh ? '启用下一个飞机接待号' : 'Enable Next Line'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {supportLinksDraft.slice(0, 5).map((linkItem, idx) => {
                      const tgUrl = linkItem.telegramHandle.trim()
                        ? buildTelegramUrl(linkItem.telegramHandle)
                        : '';
                      return (
                        <div
                          key={linkItem.id || idx}
                          className={`p-3 rounded-xl border transition-colors space-y-2 ${
                            linkItem.enabled && linkItem.telegramHandle.trim()
                              ? 'bg-[#FAF8F4] border-[#C5AE87]/70'
                              : 'bg-white border-[#E6E1D8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={linkItem.enabled}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setSupportDirty(true);
                                  setSupportLinksDraft((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, enabled: checked } : x))
                                  );
                                }}
                                className="w-4 h-4 accent-[#171614] rounded cursor-pointer"
                              />
                              <span className="text-[12px] font-semibold text-[#171614]">
                                {isZh ? `飞机连接 #${idx + 1}` : `Line #${idx + 1}`}
                              </span>
                            </label>
                            <div className="flex items-center gap-1.5">
                              {tgUrl && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(tgUrl);
                                      setCopiedSupportLinkId(linkItem.id);
                                      window.setTimeout(() => setCopiedSupportLinkId(null), 1800);
                                    }}
                                    className="h-6.5 px-2 rounded-md border border-[#D7D1C6] bg-white text-[11px] text-[#4D4943] hover:text-[#171614] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {copiedSupportLinkId === linkItem.id ? (
                                      <Check className="w-3 h-3 text-[#059669]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                    <span>{isZh ? '复制链接' : 'Copy'}</span>
                                  </button>
                                  <a
                                    href={tgUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-6.5 px-2 rounded-md border border-[#D7D1C6] bg-white text-[11px] text-[#0284C7] hover:border-[#0284C7] inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>{isZh ? '测试' : 'Open'}</span>
                                  </a>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                            <input
                              type="text"
                              value={linkItem.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSupportDirty(true);
                                setSupportLinksDraft((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, label: val } : x))
                                );
                              }}
                              placeholder={isZh ? '接待线名称' : 'Label'}
                              className="sm:col-span-4 h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                            />
                            <input
                              type="text"
                              value={linkItem.telegramHandle}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSupportDirty(true);
                                setSupportLinksDraft((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? {
                                          ...x,
                                          telegramHandle: val,
                                          enabled: val.trim() ? true : x.enabled,
                                        }
                                      : x
                                  )
                                );
                                if (idx === 0 && val.trim()) {
                                  setSupportTgDraft(val);
                                }
                              }}
                              placeholder={isZh ? '@客服飞机号 或 https://t.me/...' : '@handle or https://t.me/...'}
                              className="sm:col-span-5 h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white font-mono-tabular text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                            />
                            <input
                              type="text"
                              value={linkItem.note || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSupportDirty(true);
                                setSupportLinksDraft((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, note: val } : x))
                                );
                              }}
                              placeholder={isZh ? '备注用途（选填）' : 'Note'}
                              className="sm:col-span-3 h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[11.5px] text-[#5C564E] focus:outline-none focus:border-[#171614]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Entrypoint Support Telegram Handle Assignment */}
                <div className="pt-3 border-t border-[#EFECE6] space-y-2.5">
                  <div>
                    <h5 className="text-[13px] font-semibold text-[#171614]">
                      {isZh
                        ? '不同入口的专属 Telegram 客服接待号（按功能场景自动分流）'
                        : 'Per-Entrypoint Telegram Support Handles'}
                    </h5>
                    <p className="text-[11.5px] text-[#6B655D]">
                      {isZh
                        ? '可为聊天解锁、8 折行程预订、登录认证、私人顾问等不同入口指定不同客服号；留空则自动使用主客服号。'
                        : 'Assign specific Telegram handles per page entry; blank falls back to primary support handle.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
                    {SUPPORT_ENTRY_META.map((meta) => {
                      const val = supportEntryHandlesDraft[meta.key] ?? '';
                      const configuredHandles = supportLinksDraft
                        .map((l) => ({
                          label: l.label,
                          handle: l.telegramHandle.trim(),
                        }))
                        .filter((l) => Boolean(l.handle));

                      return (
                        <div
                          key={meta.key}
                          className="p-3 rounded-xl border border-[#E6E1D8] bg-[#FAF8F4]/70 space-y-1.5"
                        >
                          <p className="text-[12px] font-semibold text-[#171614]">
                            {isZh ? meta.zhLabel : meta.enLabel}
                          </p>
                          <p className="text-[10.5px] text-[#7C766D] leading-snug min-h-[28px]">
                            {isZh ? meta.zhHint : meta.enHint}
                          </p>
                          {configuredHandles.length > 0 && (
                            <select
                              value={configuredHandles.some((c) => c.handle === val) ? val : ''}
                              onChange={(e) => {
                                const picked = e.target.value;
                                setSupportDirty(true);
                                setSupportEntryHandlesDraft((prev) => ({
                                  ...prev,
                                  [meta.key]: picked,
                                }));
                              }}
                              className="w-full h-7.5 px-2 rounded-lg border border-[#D7D1C6] bg-white text-[11px] text-[#4D4943] focus:outline-none focus:border-[#171614]"
                            >
                              <option value="">
                                {isZh ? '快速选择上方客服号…' : 'Pick from links…'}
                              </option>
                              {configuredHandles.map((c, idx) => (
                                <option key={`${meta.key}-opt-${idx}`} value={c.handle}>
                                  {c.label} ({c.handle})
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setSupportDirty(true);
                              setSupportEntryHandlesDraft((prev) => ({
                                ...prev,
                                [meta.key]: nextVal,
                              }));
                            }}
                            placeholder={supportTgDraft || DEFAULT_SUPPORT_TELEGRAM}
                            className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white font-mono-tabular text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6B655D]">
                  <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
                    <span>
                      {isZh ? '当前生效主号：' : 'Live Primary: '}
                        <a
                          href={buildTelegramUrl(supportConfig.telegramHandle || DEFAULT_SUPPORT_TELEGRAM)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#0284C7] hover:underline"
                        >
                          {supportConfig.telegramHandle || DEFAULT_SUPPORT_TELEGRAM}
                        </a>
                      </span>
                      <span>
                        · {isZh ? '已启用飞机线：' : 'Active TG Lines: '}
                        <strong className="text-[#171614]">
                          {getActiveTelegramSupportLinks(supportConfig).length}/5
                        </strong>
                      </span>
                      {supportConfig.whatsapp && (
                        <span>
                          · WhatsApp:{' '}
                          <a
                            href={buildWhatsappUrl(supportConfig.whatsapp) || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#059669] hover:underline"
                          >
                            {supportConfig.whatsapp}
                          </a>
                        </span>
                      )}
                    </div>
                    {supportFeedback && (
                      <p className="text-[12px] font-medium text-[#059669]">{supportFeedback}</p>
                    )}
                  </div>
                </form>

              {/* Per-Companion Today Chat & Certification Breakdown */}
              <AdminDailyCompanionStats
                lang={lang}
                companionStats={analytics.companionStats ?? []}
                onOpenCompanionChat={(p) => {
                  setSelectedProfileId(p.id);
                  setSelectedChatUserId(null);
                  setMobileChatPane('list');
                  setActiveTab('chat');
                }}
              />

              {/* Cross-Companion Live Visitor Chat Activity Feed */}
              <div className="p-4 rounded-2xl bg-white border border-[#8A7452]/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse shrink-0" />
                    <h4 className="text-[14px] font-semibold text-[#171614]">
                      {isZh
                        ? `全站实时来聊动态（${companions.length} 位人物汇总 · ${liveIncomingSessions.length} 个活跃对话）`
                        : `Live Incoming Visitor Chats Across All ${companions.length} Companions (${liveIncomingSessions.length})`}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileChatPane('list');
                      setActiveTab('chat');
                    }}
                    className="h-7.5 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    {isZh ? '进入对话工作台' : 'Open Chat Desk'}
                  </button>
                </div>

                {liveIncomingSessions.length === 0 ? (
                  <p className="text-[12.5px] text-[#7C766D] py-1">
                    {isZh
                      ? '当前暂无访客发言，系统已开启实时推送，一旦有访客进入并聊天将在此秒级显示。'
                      : `No visitor messages yet — live listener active for all ${companions.length} companions.`}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {liveIncomingSessions.slice(0, 6).map((sess) => {
                      const comp = companions.find((p) => p.id === sess.profileId);
                      const uRec = usersById.get(sess.userId);
                      const vName =
                        uRec?.verifiedRealName ||
                        uRec?.name ||
                        sess.userMeta?.name ||
                        sess.userMeta?.telegramHandle ||
                        sess.userId;
                      const vGeo =
                        uRec?.geoLocation ||
                        uRec?.geoCountry ||
                        sess.userMeta?.geoLocation ||
                        sess.userMeta?.geoCountry ||
                        uRec?.city;
                      const vDevice =
                        uRec?.deviceModel ||
                        sess.userMeta?.deviceModel ||
                        uRec?.deviceLabel ||
                        sess.userMeta?.deviceLabel;
                      const sessMsgs = safeArr(sess.messages);
                      const latestUserMsg = [...sessMsgs]
                        .reverse()
                        .find((m) => m.sender === 'user') ?? sessMsgs[sessMsgs.length - 1];
                      return (
                        <button
                          key={sess.sessionKey}
                          type="button"
                          onClick={() => {
                            setSelectedProfileId(sess.profileId);
                            setSelectedChatUserId(sess.userId);
                            setMobileChatPane('thread');
                            setActiveTab('chat');
                          }}
                          className="p-3 rounded-xl bg-[#FAF8F4] hover:bg-[#F4EFE6] border border-[#E6E1D8] text-left transition-colors cursor-pointer space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#171614] text-[#E5D4B3] text-[10.5px] font-semibold truncate">
                              {comp?.name || sess.profileId}
                            </span>
                            <span className="text-[10.5px] font-mono-tabular text-[#8D867B] shrink-0">
                              {formatShortDateTime(sess.lastUserMessageAt ?? sess.updatedAt)}
                            </span>
                          </div>
                          <p className="text-[12.5px] font-semibold text-[#171614] truncate">
                            {vName}{' '}
                            <span className="text-[11px] font-normal text-[#059669]">
                              ({sess.userCount} {isZh ? '句' : 'msgs'})
                            </span>
                          </p>
                          {(vGeo || vDevice) && (
                            <p className="text-[11px] font-mono-tabular text-[#6B655D] truncate">
                              {vGeo ? `📍${vGeo}` : ''}
                              {vGeo && vDevice ? ' · ' : ''}
                              {vDevice ? `📱${vDevice}` : ''}
                            </p>
                          )}
                          {latestUserMsg && (
                            <p className="text-[11.5px] text-[#4D4943] truncate">
                              “{latestUserMsg.text}”
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Customer Screening, Access Control & Search Toolbar */}
              <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8] space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: isZh ? `全部用户 (${users.length})` : `All (${users.length})` },
                        {
                          id: 'today_chat',
                          label: isZh
                            ? `今日来聊 (${analytics.todayChatUsers ?? 0})`
                            : `Chatted Today (${analytics.todayChatUsers ?? 0})`,
                        },
                        {
                          id: 'certified',
                          label: isZh
                            ? `已认证会员 (${analytics.certifiedUsers})`
                            : `Certified (${analytics.certifiedUsers})`,
                        },
                        {
                          id: 'valid',
                          label: isZh
                            ? `有效客户 (${analytics.validUsers})`
                            : `Valid (${analytics.validUsers})`,
                        },
                        {
                          id: 'useless',
                          label: isZh
                            ? `疑似无用客户 (${analytics.uselessUsersCount ?? 0})`
                            : `Useless (${analytics.uselessUsersCount ?? 0})`,
                        },
                        {
                          id: 'blocked',
                          label: isZh
                            ? `已关闭访问 (${analytics.blockedUsersCount ?? 0})`
                            : `Blocked (${analytics.blockedUsersCount ?? 0})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setUserFilter(f.id)}
                        className={`h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          userFilter === f.id
                            ? f.id === 'blocked'
                              ? 'bg-[#B91C1C] text-white'
                              : 'bg-[#171614] text-white'
                            : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full lg:w-64 shrink-0">
                    <Search className="w-3.5 h-3.5 text-[#7C766D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={isZh ? '搜姓名、ID、飞机号、IP、城市…' : 'Search name, ID, TG, IP, city…'}
                      className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                </div>

                {/* One-Click Useless Customer Screening Actions */}
                <div className="pt-2.5 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] text-[#6B655D]">
                    {batchNotice ? (
                      <span className="text-[#059669] font-semibold">{batchNotice}</span>
                    ) : isZh ? (
                      '筛选无用客户：未认证、未绑定联系方式且无实质互动的访客可一键禁止访问平台或清理记录。'
                    ) : (
                      'Screen out low-intent visitors (unverified, no contact, ≤1 msg) by blocking platform access or pruning records.'
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={batchBusy || (analytics.uselessUsersCount ?? 0) === 0}
                      onClick={() => void handleBatchUserAction('block_useless')}
                      className="h-8 px-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[#B91C1C] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>
                        {isZh
                          ? `一键关闭无用客户访问 (${analytics.uselessUsersCount ?? 0})`
                          : `Block Useless (${analytics.uselessUsersCount ?? 0})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={batchBusy || (analytics.uselessUsersCount ?? 0) === 0}
                      onClick={() => void handleBatchUserAction('delete_useless')}
                      className="h-8 px-3 rounded-lg border border-[#D7D1C6] bg-white hover:border-[#171614] text-[#4D4943] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isZh ? '清理无用记录' : 'Prune Useless'}</span>
                    </button>
                    {(analytics.blockedUsersCount ?? 0) > 0 && (
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => void handleBatchUserAction('unblock_all')}
                        className="h-8 px-3 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] hover:border-[#171614] text-[#171614] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-45"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>{isZh ? '全部解封' : 'Unblock All'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* User Profiles List */}
              {filteredUsers.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-dashed border-[#D7D1C6] text-center space-y-2">
                  <Users className="w-8 h-8 text-[#C5AE87] mx-auto" />
                  <p className="text-[14px] text-[#5C564E]">
                    {isZh
                      ? '暂无符合条件的用户记录。用户访问前台、验证拍照、聊天或下单后会自动统计进入此列表。'
                      : 'No tracked users match this filter yet. Public visitors, logins, chats & purchases sync automatically.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {filteredUsers.map((u) => {
                    const lowQuality = isUserLowQuality(u);
                    const chattedNames = (u.chattedProfiles ?? [])
                      .map((pid) => companions.find((p) => p.id === pid)?.firstName || pid)
                      .filter(Boolean);
                    const userAvatar = u.verificationPhotoUrl || u.avatarUrl;
                    return (
                    <div
                      key={u.userId}
                      className={`p-4 rounded-2xl bg-white border space-y-3 ${
                        u.isBlocked ? 'border-[#FCA5A5] bg-[#FFFBFB]' : 'border-[#E6E1D8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {userAvatar ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewVerifyPhoto({
                                  url: userAvatar,
                                  name: u.verifiedRealName || u.name || u.userId,
                                })
                              }
                              title={isZh ? '点击查看大图' : 'View avatar'}
                              className="w-11 h-11 rounded-full overflow-hidden border border-[#8A7452]/50 shrink-0 cursor-pointer hover:ring-2 hover:ring-[#8A7452]"
                            >
                              <img
                                src={userAvatar}
                                alt={u.verifiedRealName || u.name}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <div
                              className={`w-11 h-11 rounded-full font-display text-[18px] font-semibold flex items-center justify-center shrink-0 ${
                                u.isBlocked
                                  ? 'bg-[#B91C1C] text-white'
                                  : 'bg-[#171614] text-[#E5D4B3]'
                              }`}
                            >
                              {(u.verifiedRealName || u.name || u.userId).charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-[14.5px] font-semibold text-[#171614] truncate">
                                {u.verifiedRealName || u.name}
                              </span>
                              <span className="text-[11.5px] font-semibold">
                                {u.isBlocked ? (
                                  <span className="text-[#B91C1C]">
                                    {isZh ? '已关闭访问' : 'Blocked'}
                                  </span>
                                ) : u.isCertifiedMember ? (
                                  <span className="text-[#059669]">
                                    {isZh ? '已认证会员' : 'Certified'}
                                  </span>
                                ) : lowQuality ? (
                                  <span className="text-[#B45309]">
                                    {isZh ? '疑似无用客户' : 'Low-Intent'}
                                  </span>
                                ) : (
                                  <span className="text-[#6B655D]">
                                    {isZh ? '未认证' : 'Unverified'}
                                  </span>
                                )}
                              </span>
                              {u.isPhotoVerified && (
                                <span className="text-[11px] text-[#0369A1] font-medium">
                                  · {isZh ? '已实拍核验' : 'Photo Verified'}
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-semibold ${
                                  u.vipUnlimited || (u.maxChatCompanions ?? 1) > 1
                                    ? 'text-[#8A7452]'
                                    : 'text-[#7C766D]'
                                }`}
                              >
                                ·{' '}
                                {u.vipUnlimited
                                  ? isZh
                                    ? 'VIP不限人物'
                                    : 'VIP Unlimited'
                                  : isZh
                                    ? `可聊 ${u.maxChatCompanions ?? 1} 位`
                                    : `${u.maxChatCompanions ?? 1} slot${(u.maxChatCompanions ?? 1) > 1 ? 's' : ''}`}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-[#7C766D] font-mono-tabular truncate mt-0.5">
                              ID: {u.userId}
                              {u.email && u.email !== u.telegramHandle
                                ? ` · ${u.loginProvider === 'google' ? 'Google: ' : ''}${u.email}`
                                : ''}
                              {u.lastIp ? ` · IP: ${u.lastIp}` : ''}
                            </p>
                            {(u.geoLocation || u.geoCountry || u.deviceModel || u.deviceLabel) && (
                              <p className="mt-0.5 text-[11.5px] text-[#4D4943] font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                {(u.geoLocation || u.geoCountry) && (
                                  <span className="text-[#8A7452] font-medium">
                                    {isZh ? '国家/地址：' : 'Location: '}
                                    {u.geoLocation || u.geoCountry}
                                  </span>
                                )}
                                {(u.deviceModel || u.deviceLabel) && (
                                  <span className="text-[#5C564E]">
                                    {isZh ? '手机型号：' : 'Device: '}
                                    {u.deviceModel || u.deviceLabel}
                                  </span>
                                )}
                              </p>
                            )}
                            {(u.telegramHandle || u.whatsapp) && (
                              <p className="mt-1 text-[11.5px] font-mono-tabular font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                {u.telegramHandle && (
                                  <span className="text-[#0369A1]">
                                    {isZh ? '飞机号：' : 'Telegram: '}
                                    {u.telegramHandle}
                                    {u.telegramMessagedSupport
                                      ? isZh
                                        ? ' · 已联系客服'
                                        : ' · Messaged Support'
                                      : ''}
                                    {u.telegramVerifiedByAdmin
                                      ? isZh
                                        ? ' · 核验通过'
                                        : ' · Verified'
                                      : ''}
                                  </span>
                                )}
                                {u.whatsapp && (
                                  <span className="text-[#047857]">
                                    WhatsApp：{u.whatsapp}
                                  </span>
                                )}
                              </p>
                            )}
                            {chattedNames.length > 0 && (
                              <p className="mt-1 text-[11.5px] text-[#5C564E]">
                                {isZh ? '聊过人物：' : 'Chatted with: '}
                                <span className="font-medium text-[#171614]">
                                  {chattedNames.join('、')}
                                </span>
                              </p>
                            )}
                            {u.telegramSupportMessage && (
                              <p className="mt-1 text-[11px] text-[#4D4943] bg-[#F8F7F4] px-2 py-1 rounded-md border border-[#E6E1D8] line-clamp-1">
                                {isZh ? '给客服消息：' : 'Support msg: '}“{u.telegramSupportMessage}”
                              </p>
                            )}
                          </div>
                        </div>

                        {renderUserQuotaControls(u)}

                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={savingUserId === u.userId}
                            onClick={() => void handleToggleUserBlocked(u, true)}
                            title={
                              u.isBlocked
                                ? isZh
                                  ? '恢复该用户访问平台'
                                  : 'Restore platform access'
                                : isZh
                                  ? '关闭此用户访问平台权限（同时拦截当前设备与IP）'
                                  : 'Block user from accessing platform'
                            }
                            className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              u.isBlocked
                                ? 'bg-[#171614] hover:bg-[#2E2C28] text-white'
                                : 'bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
                            }`}
                          >
                            {u.isBlocked ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Ban className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {u.isBlocked
                                ? isZh
                                  ? '恢复访问'
                                  : 'Unblock'
                                : isZh
                                  ? '关闭访问'
                                  : 'Block'}
                            </span>
                          </button>

                          {!u.isBlocked && (
                            <button
                              type="button"
                              disabled={savingUserId === u.userId}
                              onClick={() =>
                                void handleSetUserQuality(
                                  u,
                                  u.customerQuality === 'useless' ? 'normal' : 'useless'
                                )
                              }
                              className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                                u.customerQuality === 'useless'
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : 'border border-[#E6E1D8] bg-[#F8F7F4] text-[#5C564E] hover:border-[#171614]'
                              }`}
                            >
                              <UserX className="w-3 h-3" />
                              <span>
                                {u.customerQuality === 'useless'
                                  ? isZh
                                    ? '已标无用'
                                    : 'Useless'
                                  : isZh
                                    ? '标无用'
                                    : 'Mark Useless'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={savingUserId === u.userId}
                            onClick={() => void handleToggleUserPhotoVerified(u)}
                            title={isZh ? '切换拍照核验状态' : 'Toggle photo verification'}
                            className={`h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              u.isPhotoVerified
                                ? 'bg-[#E0F2FE] text-[#075985]'
                                : 'border border-[#E6E1D8] bg-[#F8F7F4] text-[#5C564E] hover:border-[#171614]'
                            }`}
                          >
                            <Camera className="w-3 h-3" />
                            <span>{u.isPhotoVerified ? (isZh ? '已拍照' : 'Photo') : isZh ? '设已拍照' : 'Photo'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingUserId === u.userId}
                            onClick={() => void handleToggleUserCertified(u)}
                            className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                              u.isCertifiedMember
                                ? 'border border-[#D7D1C6] bg-[#F8F7F4] text-[#4D4943] hover:border-[#171614]'
                                : 'bg-[#059669] hover:bg-[#047857] text-white'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>
                              {u.isCertifiedMember
                                ? isZh
                                  ? '取消认证'
                                  : 'Revoke'
                                : isZh
                                  ? '开通认证'
                                  : 'Certify'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={savingUserId === u.userId}
                            onClick={() => void handleDeleteUser(u.userId)}
                            aria-label="Delete user"
                            title={isZh ? '删除此用户记录' : 'Delete user record'}
                            className="h-8 w-8 rounded-lg border border-[#E6E1D8] text-[#7C766D] hover:text-[#B3402F] hover:border-[#B3402F] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-[#F8F7F4] text-center">
                        <div>
                          <span className="block text-[10px] text-[#7C766D]">
                            {isZh ? '消息数' : 'Msgs'}
                          </span>
                          <span className="font-mono-tabular text-[13px] font-bold text-[#171614]">
                            {u.messagesSent}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#7C766D]">
                            {isZh ? '订单数' : 'Orders'}
                          </span>
                          <span className="font-mono-tabular text-[13px] font-bold text-[#171614]">
                            {u.ordersCount}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#7C766D]">
                            {isZh ? '消费总额' : 'Spent'}
                          </span>
                          <span className="font-mono-tabular text-[13px] font-bold text-[#8A7452]">
                            ${u.totalSpent}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#7C766D]">
                            {isZh ? '最近活跃' : 'Last Seen'}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-medium text-[#4D4943]">
                            {formatShortDateTime(u.lastActiveAt)}
                          </span>
                        </div>
                      </div>

                      {/* Concierge Profile Editor (Name, City & Notes) */}
                      {editingNoteId === u.userId ? (
                        <div className="space-y-2 p-2.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8]">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={nameDraft}
                              onChange={(e) => setNameDraft(e.target.value)}
                              placeholder={isZh ? '用户昵称' : 'Name'}
                              className="h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                            <input
                              type="text"
                              value={cityDraft}
                              onChange={(e) => setCityDraft(e.target.value)}
                              placeholder={isZh ? '所在城市' : 'City'}
                              className="h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder={isZh ? '填写用户偏好或客服对接备注…' : 'Add concierge note…'}
                              className="flex-1 h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveUserProfile(u)}
                              className="h-8 px-3 rounded-lg bg-[#171614] text-white text-[11.5px] font-semibold cursor-pointer"
                            >
                              {isZh ? '保存' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="h-8 px-2.5 rounded-lg border border-[#E6E1D8] bg-white text-[11.5px] text-[#5C564E] cursor-pointer"
                            >
                              {isZh ? '取消' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <p className="text-[#5C564E] truncate">
                            <span className="text-[#8A7452] font-medium">
                              {isZh ? '用户资料：' : 'Profile: '}
                            </span>
                            {u.city ? `${u.city} · ` : ''}
                            {u.notes || (isZh ? '暂无备注' : 'No concierge note')}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(u.userId);
                              setNameDraft(u.name || '');
                              setCityDraft(u.city || '');
                              setNoteDraft(u.notes || '');
                            }}
                            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#171614] hover:text-[#8A7452] shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{isZh ? '编辑资料' : 'Edit Profile'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 1B: PERSONAL IDENTITY VERIFICATION REVIEW QUEUE */}
          {activeTab === 'verifications' && (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#F59E0B]/40">
                  <p className="text-[11.5px] font-medium text-[#92400E]">
                    {isZh ? '待审核认证申请' : 'Pending Review'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#B45309]">
                    {
                      users.filter(
                        (u) =>
                          u.verificationStatus === 'pending_review' ||
                          (u.isPhotoVerified &&
                            u.verificationStatus !== 'approved' &&
                            u.verificationStatus !== 'rejected')
                      ).length
                    }
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#059669]/35">
                  <p className="text-[11.5px] font-medium text-[#065F46]">
                    {isZh ? '已认证通过 (VIP)' : 'Approved & VIP'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#059669]">
                    {users.filter((u) => u.verificationStatus === 'approved' || u.isCertifiedMember).length}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] font-medium text-[#7C766D]">
                    {isZh ? '已采集实拍认证照' : 'Selfie Photos Captured'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#171614]">
                    {users.filter((u) => Boolean(u.verificationPhotoUrl)).length}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] font-medium text-[#7C766D]">
                    {isZh ? '已驳回需重拍' : 'Rejected / Retry'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#B3402F]">
                    {users.filter((u) => u.verificationStatus === 'rejected').length}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-[#E6E1D8] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: isZh ? '全部用户' : 'All' },
                      { id: 'pending', label: isZh ? '待审核' : 'Pending' },
                      { id: 'approved', label: isZh ? '已通过' : 'Approved' },
                      { id: 'rejected', label: isZh ? '已驳回' : 'Rejected' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setVerifyFilter(f.id)}
                      className={`h-8 px-3 rounded-lg text-[12px] font-semibold cursor-pointer ${
                        verifyFilter === f.id
                          ? 'bg-[#171614] text-white'
                          : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <p className="text-[12px] text-[#5C564E]">
                  {isZh
                    ? '通过审核后自动激活前台认证会员权限，用户端几秒内自动同步解锁。'
                    : 'Approving immediately grants VIP member status and syncs live to user frontend.'}
                </p>
              </div>

              {(() => {
                const verifyList = users.filter((u) => {
                  const status =
                    u.verificationStatus ||
                    (u.isCertifiedMember ? 'approved' : u.isPhotoVerified ? 'pending_review' : 'unverified');
                  if (verifyFilter === 'pending') return status === 'pending_review';
                  if (verifyFilter === 'approved') return status === 'approved' || u.isCertifiedMember;
                  if (verifyFilter === 'rejected') return status === 'rejected';
                  return true;
                });

                if (verifyList.length === 0) {
                  return (
                    <div className="p-10 rounded-2xl bg-white border border-dashed border-[#D7D1C6] text-center space-y-2">
                      <ShieldCheck className="w-8 h-8 text-[#8A7452] mx-auto" />
                      <p className="text-[14px] text-[#5C564E]">
                        {isZh
                          ? '当前筛选下暂无个人信息认证记录。用户点击右上角「身份认证」或加好友飞机认证提交后会实时出现在这里。'
                          : 'No identity verification records match this filter yet.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {verifyList.map((u) => {
                      const status =
                        u.verificationStatus ||
                        (u.isCertifiedMember
                          ? 'approved'
                          : u.isPhotoVerified
                            ? 'pending_review'
                            : 'unverified');
                      const displayPhoto = u.verificationPhotoUrl || u.avatarUrl;

                      return (
                        <div
                          key={u.userId}
                          className="p-4 rounded-2xl bg-white border border-[#E6E1D8] space-y-3"
                        >
                          <div className="flex items-start gap-3.5">
                            {displayPhoto ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewVerifyPhoto({
                                    url: displayPhoto,
                                    name: u.verifiedRealName || u.name,
                                  })
                                }
                                className="relative w-20 h-24 rounded-xl overflow-hidden border border-[#E6E1D8] bg-[#171614] shrink-0 group cursor-pointer"
                              >
                                <img
                                  src={displayPhoto}
                                  alt={u.verifiedRealName || u.name}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                  <Eye className="w-4 h-4" />
                                </span>
                              </button>
                            ) : (
                              <div className="w-20 h-24 rounded-xl bg-[#F4EFE6] border border-[#E6E1D8] flex flex-col items-center justify-center text-[#8D867B] shrink-0">
                                <Camera className="w-5 h-5 mb-1" />
                                <span className="text-[10px]">
                                  {isZh ? '未传照片' : 'No Photo'}
                                </span>
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[15px] font-semibold text-[#171614]">
                                  {u.verifiedRealName || u.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                                    status === 'approved'
                                      ? 'bg-[#059669] text-white'
                                      : status === 'pending_review'
                                        ? 'bg-[#FEF3C7] text-[#92400E]'
                                        : status === 'rejected'
                                          ? 'bg-[#FEE2E2] text-[#991B1B]'
                                          : 'bg-[#F4EFE6] text-[#7C766D]'
                                  }`}
                                >
                                  {status === 'approved'
                                    ? isZh
                                      ? '已通过认证'
                                      : 'Approved'
                                    : status === 'pending_review'
                                      ? isZh
                                        ? '待审核'
                                        : 'Pending Review'
                                      : status === 'rejected'
                                        ? isZh
                                          ? '已驳回'
                                          : 'Rejected'
                                        : isZh
                                          ? '未提交认证'
                                          : 'Unverified'}
                                </span>
                                {u.verificationPhotoUrl && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] text-[10px] font-semibold">
                                    {isZh ? '实拍认证照已上传' : 'Selfie Uploaded'}
                                  </span>
                                )}
                              </div>

                              <p className="text-[12px] text-[#5C564E] font-mono-tabular">
                                ID: {u.userId}
                                {u.lastIp ? ` · IP: ${u.lastIp}` : ''}
                                {u.geoLocation || u.geoCountry ? ` · ${u.geoLocation || u.geoCountry}` : ''}
                                {u.deviceModel || u.deviceLabel ? ` · ${u.deviceModel || u.deviceLabel}` : ''}
                                {u.city ? ` · ${u.city}` : ''}
                                {u.email && u.email !== u.telegramHandle ? ` · ${u.email}` : ''}
                              </p>

                              {(u.telegramHandle || u.whatsapp) && (
                                <p className="text-[12px] font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {u.telegramHandle && (
                                    <span className="text-[#0369A1]">
                                      Telegram: {u.telegramHandle}
                                      {u.telegramMessagedSupport
                                        ? isZh
                                          ? '（已联系客服）'
                                          : ' (Messaged Support)'
                                        : ''}
                                    </span>
                                  )}
                                  {u.whatsapp && (
                                    <span className="text-[#047857]">
                                      WhatsApp: {u.whatsapp}
                                    </span>
                                  )}
                                </p>
                              )}

                              <p className="text-[11px] text-[#7C766D]">
                                {u.verificationSubmittedAt
                                  ? `${isZh ? '提交时间：' : 'Submitted: '}${formatShortDateTime(u.verificationSubmittedAt)}`
                                  : `${isZh ? '最近活跃：' : 'Last active: '}${formatShortDateTime(u.lastActiveAt)}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              type="text"
                              value={verifyNoteDrafts[u.userId] ?? u.verificationNote ?? ''}
                              onChange={(e) =>
                                setVerifyNoteDrafts((prev) => ({
                                  ...prev,
                                  [u.userId]: e.target.value,
                                }))
                              }
                              placeholder={
                                isZh ? '审核备注 / 驳回原因（选填，将同步给用户）' : 'Review note (optional)…'
                              }
                              className="flex-1 h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={savingUserId === u.userId}
                                onClick={() => void handleReviewUserIdentity(u, 'approved')}
                                className="h-8.5 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isZh ? '通过并开通会员' : 'Approve & VIP'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingUserId === u.userId}
                                onClick={() => void handleReviewUserIdentity(u, 'rejected')}
                                className="h-8.5 px-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {isZh ? '驳回重拍' : 'Reject'}
                              </button>
                            </div>
                          </div>

                          {renderUserQuotaControls(u, true)}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: SUBMITTED TELEGRAM & WHATSAPP CONTACTS + SUPPORT MESSAGE PROOF */}
          {activeTab === 'telegrams' && (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] font-medium text-[#7C766D]">
                    {isZh ? '已提交联系方式总数' : 'Submitted TG / WhatsApp'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#171614]">
                    {telegramSubmissions.length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    {isZh ? '含 Telegram 飞机、WhatsApp 与聊天中留号' : 'Telegram, WhatsApp & chat-shared contacts'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#059669]/35">
                  <p className="text-[11.5px] font-medium text-[#065F46]">
                    {isZh
                      ? `已给客服 (${supportConfig.telegramHandle}) 发过消息`
                      : `Messaged Support (${supportConfig.telegramHandle})`}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#059669]">
                    {telegramSubmissions.filter((s) => s.hasMessagedSupport).length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    {isZh ? '含留言或勾选联系客服申请联系方式' : 'Includes support note or direct inquiry'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] font-medium text-[#7C766D]">
                    {isZh ? '后台已核验通过' : 'Verified by Admin'}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[26px] font-bold text-[#26A5E4]">
                    {telegramSubmissions.filter((s) => s.verifiedByAdmin).length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#5C564E]">
                    {isZh ? '核验通过自动同步认证会员' : 'Auto-syncs VIP membership'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-[#E6E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#4D4943]">
                  {isZh
                    ? `客户在登录、解锁聊天或在对话内提交给客服 (${supportConfig.telegramHandle}) 的 Telegram 飞机号、WhatsApp 与留言均实时显示于此。`
                    : `Every Telegram, WhatsApp, and support note sent to ${supportConfig.telegramHandle} appears here in real time.`}
                </p>
                <div className="relative w-full sm:w-68 shrink-0">
                  <Search className="w-3.5 h-3.5 text-[#7C766D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={telegramSearch}
                    onChange={(e) => setTelegramSearch(e.target.value)}
                    placeholder={isZh ? '搜索 @飞机号、WS、消息、对象…' : 'Search @handle, WS, note, companion…'}
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
                  />
                </div>
              </div>

              {filteredTelegrams.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-dashed border-[#D7D1C6] text-center space-y-2">
                  <Send className="w-8 h-8 text-[#26A5E4] mx-auto" />
                  <p className="text-[14px] text-[#5C564E]">
                    {isZh
                      ? '暂无客户提交的飞机或 WhatsApp 记录。访客在登录、解锁对话或聊天中发送联系方式后，会立即出现在这里。'
                      : 'No Telegram or WhatsApp submissions yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTelegrams.map((sub) => {
                    const uRec = usersById.get(sub.userId);
                    const subTg = (sub.telegramHandle || '').trim();
                    const subWa = (sub.whatsapp || uRec?.whatsapp || '').trim();
                    const tgLink = subTg ? getTelegramUrlForHandle(subTg) : null;
                    const waLink = subWa ? buildWhatsappUrl(subWa) : '';
                    const copyTarget = subTg || subWa;
                    const subAvatar = uRec?.verificationPhotoUrl || uRec?.avatarUrl;
                    const subDisplayName = uRec?.verifiedRealName || uRec?.name || sub.userId;
                    return (
                      <div
                        key={sub.submissionId}
                        className="p-4 rounded-2xl bg-white border border-[#E6E1D8] flex flex-col md:flex-row md:items-center justify-between gap-3.5"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {subAvatar ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewVerifyPhoto({
                                  url: subAvatar,
                                  name: subDisplayName,
                                })
                              }
                              className="w-11 h-11 rounded-full overflow-hidden border border-[#8A7452]/50 shrink-0 cursor-pointer hover:ring-2 hover:ring-[#8A7452]"
                            >
                              <img
                                src={subAvatar}
                                alt={subDisplayName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-[#171614] text-[#E5D4B3] font-display text-[17px] font-semibold flex items-center justify-center shrink-0">
                              {subDisplayName.charAt(0).toUpperCase()}
                            </div>
                          )}

                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13.5px] font-semibold text-[#171614]">
                                {subDisplayName}
                              </span>
                              {subTg && (
                                <span className="px-2.5 py-1 rounded-lg bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] font-mono-tabular text-[13px] font-bold">
                                  TG: {subTg}
                                </span>
                              )}
                              {subWa && (
                                <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-mono-tabular text-[12.5px] font-semibold">
                                  WhatsApp: {subWa}
                                </span>
                              )}
                              {tgLink && (
                                <a
                                  href={tgLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11.5px] font-semibold text-[#0284C7] hover:underline inline-flex items-center gap-0.5"
                                >
                                  <span>{isZh ? '打开飞机主页' : 'Open TG'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {waLink && (
                                <a
                                  href={waLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11.5px] font-semibold text-[#059669] hover:underline inline-flex items-center gap-0.5"
                                >
                                  <span>{isZh ? '打开 WhatsApp' : 'Open WA'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {sub.hasMessagedSupport && (
                                <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-semibold">
                                  {isZh ? '已给客服留言' : 'Messaged Support'}
                                </span>
                              )}
                              {sub.verifiedByAdmin ? (
                                <span className="px-2 py-0.5 rounded-md bg-[#059669] text-white text-[11px] font-bold">
                                  {isZh ? '已核验通过' : 'Verified'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                                  {isZh ? '待客服核验' : 'Pending Review'}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-md bg-[#F4EFE6] text-[#8A7452] text-[10.5px] font-semibold">
                                {sub.source === 'login'
                                  ? isZh
                                    ? '登录验证'
                                    : 'Login'
                                  : sub.source === 'chat'
                                    ? isZh
                                      ? '聊天提交'
                                      : 'Chat Submit'
                                    : isZh
                                      ? '客服申请'
                                      : 'Concierge Apply'}
                              </span>
                            </div>

                            <div className="p-2.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] text-[12.5px] text-[#171614]">
                              {sub.supportMessage ? (
                                <>
                                  <span className="font-semibold text-[#065F46]">
                                    {isZh
                                      ? `给客服 (${supportConfig.telegramHandle}) 留言：`
                                      : `Message to ${supportConfig.telegramHandle}: `}
                                  </span>
                                  <span>{sub.supportMessage}</span>
                                </>
                              ) : (
                                <span className="text-[#6B655D]">
                                  {isZh
                                    ? `用户已提交联系方式（${subTg ? `飞机 ${subTg}` : ''}${subTg && subWa ? ' / ' : ''}${subWa ? `WhatsApp ${subWa}` : ''}），可联系客服 ${supportConfig.telegramHandle} 核验办理会员`
                                    : `Submitted contact (${subTg || subWa}); support ${supportConfig.telegramHandle} can verify`}
                                </span>
                              )}
                            </div>

                            <p className="text-[11.5px] text-[#7C766D] font-mono-tabular">
                              ID: {sub.userId}
                              {uRec?.lastIp ? ` · IP: ${uRec.lastIp}` : ''}
                              {uRec?.geoLocation || uRec?.geoCountry
                                ? ` · ${uRec.geoLocation || uRec.geoCountry}`
                                : ''}
                              {uRec?.deviceModel || uRec?.deviceLabel
                                ? ` · ${uRec.deviceModel || uRec.deviceLabel}`
                                : ''}
                              {sub.targetProfileName
                                ? ` · ${isZh ? '咨询对象：' : 'Companion: '}${sub.targetProfileName}`
                                : ''}
                              {' · '}
                              {formatShortDateTime(sub.updatedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {copyTarget && (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(copyTarget);
                                setCopiedTgId(sub.submissionId);
                                window.setTimeout(() => setCopiedTgId(null), 1800);
                              }}
                              className="h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] hover:border-[#171614] text-[11.5px] font-semibold text-[#171614] inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedTgId === sub.submissionId ? (
                                <Check className="w-3.5 h-3.5 text-[#059669]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[#8A7452]" />
                              )}
                              <span>
                                {copiedTgId === sub.submissionId
                                  ? isZh
                                    ? '已复制'
                                    : 'Copied'
                                  : isZh
                                    ? '复制账号'
                                    : 'Copy'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={updatingTgId === sub.submissionId}
                            onClick={() => void handleToggleTelegramVerified(sub)}
                            className={`h-8.5 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                              sub.verifiedByAdmin
                                ? 'border border-[#D7D1C6] bg-white text-[#4D4943] hover:border-[#171614]'
                                : 'bg-[#059669] hover:bg-[#047857] text-white'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {sub.verifiedByAdmin
                                ? isZh
                                  ? '取消核验'
                                  : 'Revoke'
                                : isZh
                                  ? '确认核验通过'
                                  : 'Verify Contact'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={updatingTgId === sub.submissionId}
                            onClick={() => void handleDeleteTelegramSubmission(sub.submissionId)}
                            aria-label="Delete contact submission"
                            title={isZh ? '删除联系记录' : 'Delete record'}
                            className="h-8.5 w-8.5 rounded-lg border border-[#E6E1D8] text-[#7C766D] hover:text-[#B3402F] hover:border-[#B3402F] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(() => {
                const subUserIds = new Set(telegramSubmissions.map((s) => s.userId));
                const whatsappOnlyUsers = users.filter(
                  (u) => Boolean(u.whatsapp && !u.telegramHandle && !subUserIds.has(u.userId))
                );
                if (whatsappOnlyUsers.length === 0) return null;
                return (
                  <div className="p-4 rounded-2xl bg-white border border-[#A7F3D0] space-y-2.5">
                    <h4 className="text-[13px] font-semibold text-[#065F46]">
                      {isZh
                        ? `其他留存 WhatsApp 客户 (${whatsappOnlyUsers.length})`
                        : `Additional WhatsApp Contacts (${whatsappOnlyUsers.length})`}
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {whatsappOnlyUsers.map((u) => {
                        const av = u.verificationPhotoUrl || u.avatarUrl;
                        return (
                          <div
                            key={u.userId}
                            className="p-3 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex items-center gap-3"
                          >
                            {av ? (
                              <img
                                src={av}
                                alt={u.verifiedRealName || u.name}
                                className="w-10 h-10 rounded-full object-cover border border-[#8A7452]/50 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-[#171614] text-[#E5D4B3] text-[15px] font-semibold flex items-center justify-center shrink-0">
                                {(u.verifiedRealName || u.name || u.userId).charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-semibold text-[#171614] truncate">
                                {u.verifiedRealName || u.name}
                              </p>
                              <p className="text-[12px] font-mono-tabular font-semibold text-[#047857] truncate">
                                WhatsApp: {u.whatsapp}
                              </p>
                              <p className="text-[11px] font-mono-tabular text-[#7C766D] truncate">
                                ID: {u.userId}
                                {u.lastIp ? ` · IP: ${u.lastIp}` : ''}
                                {u.geoLocation || u.geoCountry ? ` · ${u.geoLocation || u.geoCountry}` : ''}
                                {u.deviceModel || u.deviceLabel ? ` · ${u.deviceModel || u.deviceLabel}` : ''}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: PRODUCT PURCHASE & ORDER RECORDS */}
          {activeTab === 'orders' && (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 sm:p-6 space-y-4">
              {(() => {
                const commercialOrders = orders.filter((o) => !o.orderNo.startsWith('UC-TG-'));
                return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] text-[#7C766D]">{isZh ? '商业购买 / 预估单' : 'Commercial Orders'}</p>
                  <p className="mt-1 font-mono-tabular text-[22px] font-bold text-[#171614]">
                    {commercialOrders.length}
                    {orders.length > commercialOrders.length && (
                      <span className="ml-1.5 text-[12px] font-normal text-[#7C766D]">
                        ({orders.length} {isZh ? '含申请记录' : 'incl. logs'})
                      </span>
                    )}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] text-[#7C766D]">{isZh ? '行程商城商品单' : 'Travel Store Orders'}</p>
                  <p className="mt-1 font-mono-tabular text-[22px] font-bold text-[#8A7452]">
                    {commercialOrders.filter((o) => o.source === 'travel_cart').length}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] text-[#7C766D]">{isZh ? '聊天赠送/AA买单' : 'Chat Orders'}</p>
                  <p className="mt-1 font-mono-tabular text-[22px] font-bold text-[#059669]">
                    {commercialOrders.filter((o) => !o.source || o.source === 'chat').length}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8]">
                  <p className="text-[11.5px] text-[#7C766D]">{isZh ? '累计预估金额 / 待核验' : 'Est. Total / Verify'}</p>
                  <p className="mt-1 font-mono-tabular text-[22px] font-bold text-[#B45309]">
                    ${analytics.totalRevenue}
                    <span className="ml-1.5 text-[13px] font-semibold text-[#7C766D]">
                      · {orders.filter((o) => o.status === 'verification_required' || o.status === 'pending').length}
                    </span>
                  </p>
                </div>
              </div>
                );
              })()}

              {/* Filter Chips & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: isZh ? '全部记录' : 'All' },
                      { id: 'travel_cart', label: isZh ? '旅行商城购买' : 'Store Cart' },
                      { id: 'chat', label: isZh ? '聊天窗订单' : 'Chat Orders' },
                      { id: 'booking', label: isZh ? '预约协调单' : 'Bookings' },
                      { id: 'verify', label: isZh ? '待验证 / 待确认' : 'Needs Verify' },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setOrderSourceFilter(chip.id)}
                      className={`h-8 px-3 rounded-lg text-[12px] font-semibold cursor-pointer ${
                        orderSourceFilter === chip.id
                          ? 'bg-[#171614] text-white'
                          : 'bg-white border border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#7C766D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder={isZh ? '搜索订单号、商品、城市、TG…' : 'Search order #, item, city…'}
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
                  />
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-dashed border-[#D7D1C6] text-center space-y-2">
                  <ReceiptText className="w-8 h-8 text-[#C5AE87] mx-auto" />
                  <p className="text-[14px] font-medium text-[#4D4943]">
                    {isZh
                      ? '暂无商品购买记录。用户在旅行行程选购付款、聊天窗赠送或提交预约后，都会实时记录在此。'
                      : 'No purchase records match this filter yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.orderId}
                      className="p-4 rounded-2xl bg-white border border-[#E6E1D8] flex flex-col md:flex-row md:items-center justify-between gap-3.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {order.image && (
                          <img
                            src={order.image}
                            alt={isZh ? order.titleZh : order.titleEn}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-xl object-cover border border-[#E6E1D8] shrink-0"
                          />
                        )}
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-tabular text-[12px] font-bold text-[#171614]">
                              {order.orderNo}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#F4EFE6] text-[#8A7452] text-[10.5px] font-semibold">
                              {order.source === 'travel_cart'
                                ? isZh
                                  ? '商城选购单'
                                  : 'Store Purchase'
                                : order.source === 'booking'
                                  ? isZh
                                    ? '预约单'
                                    : 'Booking'
                                  : order.initiatedBy === 'companion'
                                    ? isZh
                                      ? `女方 (${order.profileName}) 发起`
                                      : `From ${order.profileName}`
                                    : isZh
                                      ? `聊天下单 · ${order.profileName}`
                                      : `Chat · ${order.profileName}`}
                            </span>
                            {statusBadge(order.status)}
                          </div>
                          <p className="text-[15px] font-semibold text-[#171614] truncate">
                            {isZh ? order.titleZh : order.titleEn}
                          </p>
                          {(order.itemsSummary || order.subtitleZh || order.subtitleEn) && (
                            <p className="text-[12px] text-[#5C564E] line-clamp-1">
                              {order.itemsSummary || (isZh ? order.subtitleZh : order.subtitleEn)}
                            </p>
                          )}
                          <p className="text-[12px] text-[#5C564E] font-mono-tabular">
                            {order.city} · {order.dateLabel} ·{' '}
                            <span className="line-through text-[#8D867B]">${order.originalPrice}</span>{' '}
                            <strong className="text-[#8A7452]">${order.discountedPrice}</strong>
                            {order.userTelegram ? ` · TG: ${order.userTelegram}` : ''}
                            {order.userWhatsapp ? ` · WA: ${order.userWhatsapp}` : ''}
                            {order.userId ? ` · ID: ${order.userId}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handlePushCompanionOrder(order)}
                          className="h-8.5 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-[#E5D4B3]" />
                          <span>{isZh ? '分享到聊天窗' : 'Share in Chat'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateOrderStatus(order, 'verification_required')}
                          className="h-8.5 px-2.5 rounded-lg border border-[#F59E0B]/50 bg-[#FEF3C7]/60 hover:bg-[#FEF3C7] text-[12px] font-semibold text-[#92400E] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{isZh ? '需验证' : 'Verify'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateOrderStatus(order, 'confirmed')}
                          className="h-8.5 px-3 rounded-lg border border-[#D7D1C6] hover:border-[#171614] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#8A7452]" />
                          <span>{isZh ? '确认接单' : 'Confirm'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateOrderStatus(order, 'paid')}
                          className="h-8.5 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isZh ? '标记已核对' : 'Mark Verified'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOrder(order.orderId)}
                          aria-label="Delete order"
                          title={isZh ? '删除订单记录' : 'Delete order'}
                          className="h-8.5 w-8.5 rounded-lg border border-[#E6E1D8] text-[#7C766D] hover:text-[#B3402F] hover:border-[#B3402F] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INDEPENDENT PER-COMPANION × PER-CUSTOMER CHAT WORKSPACE */}
          {activeTab === 'chat' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {token && (
                <div
                  className={`${
                    mobileChatPane === 'thread' ? 'hidden md:block' : 'block'
                  } px-3 sm:px-4 py-2.5 bg-[#F8F7F4] border-b border-[#E6E1D8] space-y-2 shrink-0`}
                >
                  <AdminAutoReplyPanel
                    token={token}
                    lang={lang}
                    settings={autoReplySettings}
                    onSettingsUpdated={setAutoReplySettings}
                    onAuthExpired={() => {
                      setToken(null);
                    }}
                    compact
                  />
                  {/* Live cross-companion incoming visitor chat bar */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#065F46] whitespace-nowrap shrink-0">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      <span>
                        {isZh
                          ? `实时来聊 (${liveIncomingSessions.length})`
                          : `Live Chats (${liveIncomingSessions.length})`}
                      </span>
                    </span>
                    {liveIncomingSessions.length === 0 ? (
                      <span className="text-[11.5px] text-[#7C766D] whitespace-nowrap">
                        {isZh
                          ? `当前暂无访客聊天，实时监听 ${companions.length} 位人物窗口中…`
                          : `Waiting for incoming visitor messages across all ${companions.length} companions…`}
                      </span>
                    ) : (
                      liveIncomingSessions.slice(0, 8).map((sess) => {
                        const comp = companions.find((p) => p.id === sess.profileId);
                        const uRec = usersById.get(sess.userId);
                        const vName =
                          uRec?.verifiedRealName ||
                          uRec?.name ||
                          sess.userMeta?.name ||
                          sess.userMeta?.telegramHandle ||
                          sess.userId;
                        const isSelectedNow =
                          selectedProfile.id === sess.profileId &&
                          activeSession?.userId === sess.userId;
                        const sessMsgs = safeArr(sess.messages);
                        const latestMsg = [...sessMsgs]
                          .reverse()
                          .find((m) => m.sender === 'user') ?? sessMsgs[sessMsgs.length - 1];
                        return (
                          <button
                            key={sess.sessionKey}
                            type="button"
                            onClick={() => {
                              setSelectedProfileId(sess.profileId);
                              setSelectedChatUserId(sess.userId);
                              setMobileChatPane('thread');
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-left inline-flex items-center gap-2 shrink-0 max-w-[260px] transition-colors cursor-pointer ${
                              isSelectedNow
                                ? 'bg-[#171614] border-[#171614] text-white'
                                : 'bg-white border-[#E6E1D8] hover:border-[#8A7452] text-[#171614]'
                            }`}
                          >
                            <span
                              className={`text-[10.5px] font-semibold shrink-0 ${
                                isSelectedNow ? 'text-[#E5D4B3]' : 'text-[#8A7452]'
                              }`}
                            >
                              {comp?.firstName || sess.profileId}
                            </span>
                            <span className="text-[11px] font-semibold truncate">{vName}</span>
                            {latestMsg && (
                              <span
                                className={`text-[10.5px] truncate ${
                                  isSelectedNow ? 'text-white/75' : 'text-[#6B655D]'
                                }`}
                              >
                                · {latestMsg.text}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
              <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 overflow-hidden">
              {/* COLUMN 1: Independent Companion Windows with Daily Chat & Certified Counts */}
              <div
                className={`${
                  mobileChatPane === 'thread' ? 'hidden md:flex' : 'flex'
                } md:col-span-3 border-b md:border-b-0 md:border-r border-[#E6E1D8] bg-white md:flex-col overflow-x-auto md:overflow-y-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
              >
                <div className="hidden md:flex items-center justify-between px-3.5 py-2.5 border-b border-[#EFECE6] bg-[#FAF8F4] shrink-0">
                  <span className="text-[11.5px] font-semibold text-[#5C564E]">
                    {isZh ? `${companions.length} 位人物独立窗口` : `Companions (${companions.length})`}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#8A7452]">
                    {isZh
                      ? `今日 ${analytics.todayChatUsers ?? 0} 人`
                      : `${analytics.todayChatUsers ?? 0} today`}
                  </span>
                </div>
                {companions.map((p) => {
                  const active = p.id === selectedProfile.id;
                  const pStat = companionStatMap.get(p.id);
                  const pSessions = userThreads.filter((s) => s.profileId === p.id);
                  const todayUsers = pStat?.todayChatUsers ?? 0;
                  const totalUsers = Math.max(pStat?.totalChatUsers ?? 0, pSessions.length);
                  const certUsers = pStat?.totalCertifiedUsers ?? 0;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfileId(p.id);
                        setSelectedChatUserId(null);
                      }}
                      className={`p-3 md:px-3.5 md:py-3 text-left border-r md:border-r-0 md:border-b border-[#EFECE6] flex items-center gap-2.5 shrink-0 md:w-full transition-colors cursor-pointer ${
                        active ? 'bg-[#F4EFE6]' : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-[#C5AE87]/50 shrink-0">
                        <EditorialPortrait profile={p} compact className="w-full h-full" />
                      </div>
                      <div className="min-w-0 flex-1 max-w-[125px] md:max-w-none">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-[13px] font-semibold text-[#171614] truncate">
                            {p.name}
                          </p>
                          {todayUsers > 0 && (
                            <span className="text-[11px] font-mono-tabular font-bold text-[#059669] shrink-0">
                              +{todayUsers}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#7C766D] font-mono-tabular truncate mt-0.5">
                          {isZh
                            ? `今日 ${todayUsers} · 总 ${totalUsers} · 认证 ${certUsers}`
                            : `Today ${todayUsers} · ${totalUsers} total · ${certUsers} cert`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* COLUMN 2: Independent Customers Talking to the Selected Companion */}
              <div
                className={`${
                  mobileChatPane === 'thread' ? 'hidden md:flex' : 'flex'
                } flex-1 md:flex-none md:col-span-3 border-b md:border-b-0 md:border-r border-[#E6E1D8] bg-[#FAF8F4] flex-col min-h-0 overflow-hidden`}
              >
                <div className="px-3 py-2.5 bg-white border-b border-[#EFECE6] space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-[#171614] truncate">
                      {isZh
                        ? `${selectedProfile.firstName} 的客户列表 (${selectedCompanionSessions.length})`
                        : `${selectedProfile.firstName}'s Chats (${selectedCompanionSessions.length})`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMobileChatPane('thread')}
                      className="md:hidden h-7 px-2.5 rounded-lg bg-[#171614] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>{isZh ? '打开聊天窗' : 'Open Chat'}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {(
                      [
                        { id: 'all', zh: '全部', en: 'All' },
                        { id: 'today', zh: '今日', en: 'Today' },
                        { id: 'certified', zh: '已认证', en: 'Cert' },
                        { id: 'useless', zh: '无用', en: 'Useless' },
                        { id: 'blocked', zh: '已封禁', en: 'Blocked' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setChatCustomerFilter(f.id)}
                        className={`h-6.5 px-2 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          chatCustomerFilter === f.id
                            ? 'bg-[#171614] text-white'
                            : 'bg-[#F4EFE6] text-[#5C564E] hover:text-[#171614]'
                        }`}
                      >
                        {isZh ? f.zh : f.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain divide-y divide-[#EFECE6]">
                  {filteredCompanionSessions.length === 0 ? (
                    <div className="p-5 text-center text-[12px] text-[#7C766D] space-y-2">
                      <p>
                        {isZh
                          ? `${selectedProfile.firstName} 窗口暂无符合筛选的来聊客户`
                          : `No customer threads for ${selectedProfile.firstName} in this filter`}
                      </p>
                      <button
                        type="button"
                        onClick={() => setMobileChatPane('thread')}
                        className="md:hidden h-8 px-3 rounded-lg bg-[#171614] text-white text-[11.5px] font-semibold cursor-pointer"
                      >
                        {isZh ? '进入对话窗口' : 'Open Chat Window'}
                      </button>
                    </div>
                  ) : (
                    filteredCompanionSessions.map((sess) => {
                      const isSel = activeSession?.sessionKey === sess.sessionKey;
                      const uRec = usersById.get(sess.userId);
                      const displayName =
                        uRec?.verifiedRealName ||
                        uRec?.name ||
                        sess.userMeta?.name ||
                        sess.userMeta?.telegramHandle ||
                        sess.userId;
                      const sessAvatar =
                        uRec?.verificationPhotoUrl ||
                        uRec?.avatarUrl ||
                        sess.userMeta?.verificationPhotoUrl ||
                        sess.userMeta?.avatarUrl;
                      const sessIp = uRec?.lastIp || sess.userMeta?.lastIp;
                      const sessGeo =
                        uRec?.geoLocation ||
                        uRec?.geoCountry ||
                        sess.userMeta?.geoLocation ||
                        sess.userMeta?.geoCountry;
                      const sessDevice =
                        uRec?.deviceModel ||
                        sess.userMeta?.deviceModel ||
                        uRec?.deviceLabel ||
                        sess.userMeta?.deviceLabel;
                      const sessMsgs = safeArr(sess.messages);
                      const hasUserSpoken =
                        sess.userCount > 0 || sessMsgs.some((m) => m.sender === 'user');
                      const isCert = Boolean(
                        uRec?.isCertifiedMember || sess.userMeta?.isCertifiedMember
                      );
                      const isBlk = Boolean(uRec?.isBlocked);
                      const lastMsg = sessMsgs[sessMsgs.length - 1];
                      return (
                        <button
                          key={sess.sessionKey}
                          type="button"
                          onClick={() => {
                            setSelectedChatUserId(sess.userId);
                            setMobileChatPane('thread');
                          }}
                          className={`w-full px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            isSel ? 'bg-white' : 'hover:bg-white/60'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            {sessAvatar ? (
                              <img
                                src={sessAvatar}
                                alt={displayName}
                                className="w-8 h-8 rounded-full object-cover border border-[#8A7452]/50 shrink-0 mt-0.5"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#171614] text-[#E5D4B3] text-[12px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                                {displayName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`text-[12.5px] font-semibold truncate ${
                                    isBlk ? 'text-[#B91C1C] line-through' : 'text-[#171614]'
                                  }`}
                                >
                                  {displayName}
                                </span>
                                <span className="text-[10.5px] font-mono-tabular text-[#8D867B] shrink-0">
                                  {formatShortDateTime(sess.updatedAt)}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] font-mono-tabular">
                                {hasUserSpoken && (
                                  <span className="px-1.5 py-0.2 rounded bg-[#ECFDF5] text-[#059669] font-semibold">
                                    {isZh ? '有来聊' : 'Active'}
                                  </span>
                                )}
                                {isBlk ? (
                                  <span className="text-[#B91C1C] font-semibold">
                                    {isZh ? '已封禁' : 'Blocked'}
                                  </span>
                                ) : isCert ? (
                                  <span className="text-[#059669] font-semibold">
                                    {isZh ? '已认证' : 'Certified'}
                                  </span>
                                ) : (
                                  <span className="text-[#8D867B]">
                                    {isZh ? '未认证' : 'Unverified'}
                                  </span>
                                )}
                                <span className="text-[#D7D1C6]">·</span>
                                <span className="text-[#6B655D]">
                                  {sessMsgs.length} {isZh ? '条' : 'msgs'}
                                </span>
                                {sessGeo && (
                                  <>
                                    <span className="text-[#D7D1C6]">·</span>
                                    <span className="text-[#8A7452] truncate">
                                      {sessGeo}
                                    </span>
                                  </>
                                )}
                                {sessDevice && (
                                  <>
                                    <span className="text-[#D7D1C6]">·</span>
                                    <span className="text-[#5C564E] truncate">
                                      {sessDevice}
                                    </span>
                                  </>
                                )}
                                {sessIp && (
                                  <>
                                    <span className="text-[#D7D1C6]">·</span>
                                    <span className="text-[#7C766D] truncate">
                                      IP:{sessIp}
                                    </span>
                                  </>
                                )}
                                {(uRec?.telegramHandle || sess.userMeta?.telegramHandle) && (
                                  <>
                                    <span className="text-[#D7D1C6]">·</span>
                                    <span className="text-[#0369A1] truncate">
                                      {uRec?.telegramHandle || sess.userMeta?.telegramHandle}
                                    </span>
                                  </>
                                )}
                                {(uRec?.whatsapp || sess.userMeta?.whatsapp) && (
                                  <>
                                    <span className="text-[#D7D1C6]">·</span>
                                    <span className="text-[#047857] truncate">
                                      WA: {uRec?.whatsapp || sess.userMeta?.whatsapp}
                                    </span>
                                  </>
                                )}
                              </div>
                              {lastMsg && (
                                <p className="mt-1 text-[11.5px] text-[#6B655D] truncate">
                                  {lastMsg.text}
                                </p>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* COLUMN 3: Selected Companion × Selected Customer Isolated Chat Window + Customer Profile Bar */}
              <div
                className={`${
                  mobileChatPane === 'list' ? 'hidden md:flex' : 'flex'
                } md:col-span-6 flex-1 min-h-0 flex-col bg-[#F8F7F4] overflow-hidden`}
              >
                <div className="px-3 sm:px-4 py-2 bg-white border-b border-[#E6E1D8] space-y-2 shrink-0">
                  <div className="flex md:hidden items-center justify-between gap-2 pb-1.5 border-b border-[#EFECE6]">
                    <button
                      type="button"
                      onClick={() => setMobileChatPane('list')}
                      className="h-7.5 px-2.5 rounded-lg bg-[#F4EFE6] text-[#171614] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isZh ? '返回客户列表' : 'Back'}</span>
                    </button>
                    {activeSession && (
                      <button
                        type="button"
                        onClick={() => setMobileCustomerInfoOpen((v) => !v)}
                        className="h-7.5 px-2.5 rounded-lg border border-[#E6E1D8] bg-white text-[#4D4943] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5 text-[#8A7452]" />
                        <span>
                          {mobileCustomerInfoOpen
                            ? isZh
                              ? '收起资料'
                              : 'Hide Info'
                            : isZh
                              ? '客户资料/权限'
                              : 'Customer Info'}
                        </span>
                        {mobileCustomerInfoOpen ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden border border-[#C5AE87]/60 shrink-0">
                        <EditorialPortrait
                          profile={selectedProfile}
                          compact
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#171614] truncate">
                          {selectedProfile.name}{' '}
                          <span className="text-[11.5px] font-normal text-[#8A7452]">
                            · {profileJob(selectedProfile, lang)}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6B655D] truncate font-mono-tabular">
                          {isZh
                            ? `今日来聊 ${companionStatMap.get(selectedProfile.id)?.todayChatUsers ?? 0} 人 · 已认证 ${companionStatMap.get(selectedProfile.id)?.todayCertifiedUsers ?? 0} 人`
                            : `Today: ${companionStatMap.get(selectedProfile.id)?.todayChatUsers ?? 0} chatters · ${companionStatMap.get(selectedProfile.id)?.todayCertifiedUsers ?? 0} certified`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setBotPanelOpen((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                          botEnabled && botEndpoint && botLastStatus !== 'error'
                            ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                            : botLastStatus === 'error'
                              ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                              : 'bg-white border-[#E6E1D8] text-[#171614] hover:border-[#8A7452]'
                        }`}
                      >
                        <Webhook className="w-3.5 h-3.5" />
                        <span>{isZh ? '自动聊天' : 'Auto-Chat'}</span>
                      </button>
                      {messages.length > 0 && activeSession && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleClearThread(selectedProfile.id, activeSession.userId)
                          }
                          title={isZh ? '清空当前客户对话' : 'Clear this customer chat'}
                          className="h-8 px-2 rounded-lg border border-[#E6E1D8] text-[#7C766D] hover:text-[#B3402F] hover:border-[#B3402F] text-[11.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isZh ? '清空' : 'Clear'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOrderPanelOpen((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          orderPanelOpen
                            ? 'bg-[#8A7452] text-white'
                            : 'bg-[#171614] text-white hover:bg-[#2E2C28]'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{isZh ? '分享商品订单' : 'Share Order'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Customer Info & Direct Access Control Strip */}
                  {activeSession && (
                    <div
                      className={`${
                        mobileCustomerInfoOpen ? 'flex' : 'hidden md:flex'
                      } pt-2 border-t border-[#EFECE6] flex-wrap items-center justify-between gap-2 text-[11.5px] max-h-[38dvh] md:max-h-none overflow-y-auto md:overflow-visible`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {(activeChatUserRecord?.verificationPhotoUrl ||
                          activeChatUserRecord?.avatarUrl ||
                          activeSession.userMeta?.verificationPhotoUrl ||
                          activeSession.userMeta?.avatarUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewVerifyPhoto({
                                url: (activeChatUserRecord?.verificationPhotoUrl ||
                                  activeChatUserRecord?.avatarUrl ||
                                  activeSession.userMeta?.verificationPhotoUrl ||
                                  activeSession.userMeta?.avatarUrl)!,
                                name:
                                  activeChatUserRecord?.verifiedRealName ||
                                  activeChatUserRecord?.name ||
                                  activeSession.userMeta?.name ||
                                  activeSession.userId,
                              })
                            }
                            title={isZh ? '点击查看客户头像' : 'View avatar'}
                            className="w-8 h-8 rounded-full overflow-hidden border border-[#8A7452]/50 shrink-0 cursor-pointer"
                          >
                            <img
                              src={
                                activeChatUserRecord?.verificationPhotoUrl ||
                                activeChatUserRecord?.avatarUrl ||
                                activeSession.userMeta?.verificationPhotoUrl ||
                                activeSession.userMeta?.avatarUrl
                              }
                              alt="Customer avatar"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#171614]">
                            <span className="font-semibold">
                              {isZh ? '当前客户：' : 'Customer: '}
                              {activeChatUserRecord?.verifiedRealName ||
                                activeChatUserRecord?.name ||
                                activeSession.userMeta?.name ||
                                activeSession.userId}
                            </span>
                            <span className="font-mono-tabular text-[#7C766D]">
                              {activeSession.userId}
                            </span>
                            {(activeChatUserRecord?.telegramHandle ||
                              activeSession.userMeta?.telegramHandle) && (
                              <span className="font-mono-tabular text-[#0369A1] font-medium">
                                · {activeChatUserRecord?.telegramHandle || activeSession.userMeta?.telegramHandle}
                              </span>
                            )}
                            {(activeChatUserRecord?.whatsapp ||
                              activeSession.userMeta?.whatsapp) && (
                              <span className="font-mono-tabular text-[#047857] font-medium">
                                · WhatsApp: {activeChatUserRecord?.whatsapp || activeSession.userMeta?.whatsapp}
                              </span>
                            )}
                            {activeChatUserRecord?.email && (
                              <span className="text-[#5C564E]">· {activeChatUserRecord.email}</span>
                            )}
                          </div>
                        <p className="text-[11px] text-[#7C766D] font-mono-tabular">
                          {(activeChatUserRecord?.geoLocation ||
                            activeChatUserRecord?.geoCountry ||
                            activeSession.userMeta?.geoLocation ||
                            activeSession.userMeta?.geoCountry) && (
                            <span className="text-[#8A7452] font-semibold">
                              {isZh ? '国家/地址: ' : 'Location: '}
                              {activeChatUserRecord?.geoLocation ||
                                activeChatUserRecord?.geoCountry ||
                                activeSession.userMeta?.geoLocation ||
                                activeSession.userMeta?.geoCountry}
                              {' · '}
                            </span>
                          )}
                          {(activeChatUserRecord?.deviceModel ||
                            activeSession.userMeta?.deviceModel ||
                            activeChatUserRecord?.deviceLabel ||
                            activeSession.userMeta?.deviceLabel) && (
                            <span className="text-[#4D4943] font-medium">
                              {isZh ? '手机型号: ' : 'Device: '}
                              {activeChatUserRecord?.deviceModel ||
                                activeSession.userMeta?.deviceModel ||
                                activeChatUserRecord?.deviceLabel ||
                                activeSession.userMeta?.deviceLabel}
                              {' · '}
                            </span>
                          )}
                          {activeChatUserRecord?.city ? `${activeChatUserRecord.city} · ` : ''}
                          {(activeChatUserRecord?.lastIp || activeSession.userMeta?.lastIp)
                            ? `IP ${activeChatUserRecord?.lastIp || activeSession.userMeta?.lastIp} · `
                            : ''}
                          {isZh
                            ? `发消息 ${activeChatUserRecord?.messagesSent ?? activeSession.userCount} 条 · 消费 $${activeChatUserRecord?.totalSpent ?? 0}`
                            : `${activeChatUserRecord?.messagesSent ?? activeSession.userCount} msgs · $${activeChatUserRecord?.totalSpent ?? 0} spent`}
                        </p>
                        </div>
                      </div>

                      {activeChatUserRecord && (
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingUserId === activeChatUserRecord.userId}
                            onClick={() => void handleToggleUserCertified(activeChatUserRecord)}
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              activeChatUserRecord.isCertifiedMember
                                ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                : 'bg-[#059669] text-white hover:bg-[#047857]'
                            }`}
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>
                              {activeChatUserRecord.isCertifiedMember
                                ? isZh
                                  ? '已认证'
                                  : 'Certified'
                                : isZh
                                  ? '设为认证'
                                  : 'Certify'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={savingUserId === activeChatUserRecord.userId}
                            onClick={() =>
                              void handleSetUserQuality(
                                activeChatUserRecord,
                                activeChatUserRecord.customerQuality === 'useless'
                                  ? 'normal'
                                  : 'useless'
                              )
                            }
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              activeChatUserRecord.customerQuality === 'useless'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'border border-[#D7D1C6] bg-white text-[#5C564E] hover:border-[#171614]'
                            }`}
                          >
                            <UserX className="w-3 h-3" />
                            <span>
                              {activeChatUserRecord.customerQuality === 'useless'
                                ? isZh
                                  ? '已标无用'
                                  : 'Useless'
                                : isZh
                                  ? '标无用'
                                  : 'Useless'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={savingUserId === activeChatUserRecord.userId}
                            onClick={() =>
                              void handleToggleUserBlocked(activeChatUserRecord, true)
                            }
                            className={`h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              activeChatUserRecord.isBlocked
                                ? 'bg-[#171614] text-white'
                                : 'bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
                            }`}
                          >
                            {activeChatUserRecord.isBlocked ? (
                              <Unlock className="w-3 h-3" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            <span>
                              {activeChatUserRecord.isBlocked
                                ? isZh
                                  ? '恢复访问'
                                  : 'Unblock'
                                : isZh
                                  ? '禁止访问平台'
                                  : 'Block Access'}
                            </span>
                          </button>
                          </div>
                          {renderUserQuotaControls(activeChatUserRecord, true)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* External Auto-Chat Website Configuration Panel */}
                {botPanelOpen && (
                  <div className="px-4 py-3 bg-[#FAF8F3] border-b border-[#E6E1D8] space-y-2.5 shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12.5px] font-semibold text-[#171614] flex items-center gap-1.5">
                          <Webhook className="w-3.5 h-3.5 text-[#8A7452]" />
                          <span>
                            {isZh
                              ? '接入您的外部自动聊天网站（服务端直连，无跨域限制）'
                              : 'Connect Your External Auto-Chat Website (Server-Side Relay)'}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6B655D]">
                          {isZh
                            ? '支持自定义 POST 聊天接口或 OpenAI 兼容 /v1/chat/completions 地址；未配置或超时时自动由内置上下文智能引擎精准接管回复。'
                            : 'Supports custom JSON POST webhooks or OpenAI-compatible /chat/completions endpoints.'}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#171614] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={botEnabled}
                          onChange={(e) => setBotEnabled(e.target.checked)}
                          className="rounded border-[#C5AE87] text-[#171614]"
                        />
                        <span>{isZh ? '启用外部网站回复' : 'Enable External Site'}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="url"
                        autoComplete="off"
                        name="external_chat_endpoint_url"
                        value={botEndpoint}
                        onChange={(e) => setBotEndpoint(e.target.value)}
                        placeholder={
                          isZh
                            ? '输入自动聊天网站接口地址，如 https://your-chat-site.com/api/chat'
                            : 'https://your-auto-chat-site.com/api/chat'
                        }
                        className="sm:col-span-6 h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#8A7452]"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        name="external_chat_api_token"
                        value={botApiKey}
                        onChange={(e) => setBotApiKey(e.target.value)}
                        placeholder={
                          botHasApiKey
                            ? `${isZh ? '已保存密钥' : 'Saved'}: ${botApiKeyMask}`
                            : isZh
                              ? 'API Key / Token（选填）'
                              : 'API Key / Bearer Token (optional)'
                        }
                        className="sm:col-span-3 h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#8A7452]"
                      />
                      <input
                        type="text"
                        autoComplete="off"
                        name="external_chat_model"
                        value={botModel}
                        onChange={(e) => setBotModel(e.target.value)}
                        placeholder={isZh ? '模型名（选填）' : 'Model (optional)'}
                        className="sm:col-span-3 h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#8A7452]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11.5px] min-w-0 flex-1">
                        {botTestResult ? (
                          <span
                            className={
                              botTestResult.ok ? 'text-[#047857] font-medium' : 'text-[#B3402F] font-medium'
                            }
                          >
                            {botTestResult.message}
                            {botTestResult.preview ? ` · 「${botTestResult.preview.slice(0, 60)}」` : ''}
                          </span>
                        ) : botLastError ? (
                          <span className="text-[#B3402F]">
                            {isZh ? `上次连接异常：${botLastError}` : `Last error: ${botLastError}`}
                          </span>
                        ) : (
                          <span className="text-[#047857] font-medium">
                            {isZh
                              ? '当前已自动启用：本站内置人物性格 + 慢速真人情绪语音引擎（无需填写外站即可直接对话）。'
                              : 'Active: Built-in persona chat & natural emotional voice engine (no external site needed).'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={botSaving || botTesting}
                          onClick={() => void handleSaveBotConfig(false)}
                          className="h-8 px-3 rounded-lg border border-[#D7D1C6] bg-white hover:border-[#171614] text-[12px] font-semibold text-[#171614] cursor-pointer disabled:opacity-50"
                        >
                          {botSaving ? (isZh ? '保存中…' : 'Saving…') : isZh ? '保存' : 'Save'}
                        </button>
                        <button
                          type="button"
                          disabled={botSaving || botTesting || !botEndpoint.trim()}
                          onClick={() => void handleSaveBotConfig(true)}
                          className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {botTesting
                            ? isZh
                              ? '测试中…'
                              : 'Testing…'
                            : isZh
                              ? '保存并测试连接'
                              : 'Save & Test'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Messages Stream */}
                <div
                  ref={chatScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-4 py-4 space-y-2.5"
                >
                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10 text-[#7C766D]">
                      <MessageSquare className="w-8 h-8 mb-2 text-[#C5AE87]" />
                      <p className="text-[13.5px]">
                        {isZh
                          ? `与 ${selectedProfile.name} 暂无历史消息，可直接在下方发消息或推送同款商品订单卡片。`
                          : `No messages yet with ${selectedProfile.name}. Send a message or order card below.`}
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      if (m.sender === 'system') {
                        return (
                          <div key={m.id} className="flex justify-center">
                            <div className="max-w-[90%] px-3.5 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-[12px] text-center">
                              {m.text}
                            </div>
                          </div>
                        );
                      }

                      const isBot = m.sender === 'bot';
                      const userMeta = activeSession?.userMeta;
                      const userLabel =
                        activeChatUserRecord?.verifiedRealName ||
                        activeChatUserRecord?.name ||
                        userMeta?.name ||
                        userMeta?.telegramHandle ||
                        (isZh ? '男方用户' : 'User');

                      return (
                        <div
                          key={m.id}
                          className={`flex items-end gap-2 ${
                            isBot ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {!isBot && (
                            <div className="w-7.5 h-7.5 rounded-full overflow-hidden border border-[#E6E1D8] bg-[#171614] text-[#E5D4B3] text-[11px] font-semibold flex items-center justify-center shrink-0">
                              {userMeta?.avatarUrl ? (
                                <img
                                  src={userMeta.avatarUrl}
                                  alt={userLabel}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                userLabel.charAt(0).toUpperCase()
                              )}
                            </div>
                          )}

                          <div
                            className={`flex flex-col max-w-[78%] ${
                              isBot ? 'items-end' : 'items-start'
                            }`}
                          >
                            <span className="text-[10px] text-[#7C766D] mb-0.5 px-1">
                              {isBot
                                ? `${selectedProfile.firstName} (${isZh ? '女方/后台' : 'Companion'})`
                                : userLabel}
                              {' · '}
                              {formatShortDateTime(m.ts)}
                            </span>

                            <div
                              className={`px-3.5 py-2.5 rounded-2xl text-[13.5px] leading-relaxed ${
                                m.orderShare
                                  ? 'bg-white border border-[#8A7452]/45 text-[#171614] shadow-xs'
                                  : isBot
                                    ? 'bg-[#171614] text-white rounded-br-sm'
                                    : 'bg-white border border-[#E6E1D8] text-[#171614] rounded-bl-sm'
                              }`}
                            >
                              {m.orderShare ? (
                                <div className="space-y-2 min-w-[180px] sm:min-w-[230px] max-w-full">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-[11px] font-bold text-[#8A7452] inline-flex items-center gap-1">
                                      <Tag className="w-3 h-3" />
                                      {m.orderShare.orderNo}
                                    </span>
                                    {statusBadge(m.orderShare.status)}
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    {m.orderShare.image && (
                                      <img
                                        src={m.orderShare.image}
                                        alt={isZh ? m.orderShare.titleZh : m.orderShare.titleEn}
                                        referrerPolicy="no-referrer"
                                        className="w-12 h-12 rounded-lg object-cover border border-[#E6E1D8] shrink-0"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[13.5px] truncate">
                                        {isZh ? m.orderShare.titleZh : m.orderShare.titleEn}
                                      </p>
                                      <p className="text-[11.5px] text-[#5C564E] font-mono-tabular">
                                        ${m.orderShare.discountedPrice}{' '}
                                        {m.orderShare.splitBill
                                          ? `(${isZh ? 'AA 每人' : 'AA'} $${m.orderShare.perPersonPrice})`
                                          : `(${isZh ? '全额赠送' : 'Gift'})`}
                                      </p>
                                    </div>
                                  </div>
                                  {m.orderShare.note && (
                                    <p className="text-[12px] text-[#5C564E] bg-[#F8F7F4] rounded-lg px-2.5 py-1.5">
                                      “{m.orderShare.note}”
                                    </p>
                                  )}
                                </div>
                              ) : m.voice ? (
                                <div className="space-y-1.5 min-w-[180px]">
                                  <div className="flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => toggleAdminVoicePlayback(m)}
                                      disabled={!m.voice.audioUrl && !m.voice.transcript && !m.text}
                                      aria-label={playingAdminMsgId === m.id ? 'Pause voice' : 'Play voice'}
                                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-45 ${
                                        isBot
                                          ? 'bg-[#10B981] text-white hover:bg-[#059669]'
                                          : 'bg-[#171614] text-white hover:bg-[#2E2C28]'
                                      }`}
                                    >
                                      {playingAdminMsgId === m.id ? (
                                        <Pause className="w-3.5 h-3.5" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 ml-0.5" />
                                      )}
                                    </button>
                                    <div className="flex items-center gap-0.5 flex-1 min-w-[68px]">
                                      {(m.voice.waveform && m.voice.waveform.length > 0
                                        ? m.voice.waveform.slice(0, 14)
                                        : [0.35, 0.7, 0.5, 0.9, 0.6, 0.85, 0.45, 0.75, 0.55, 0.8, 0.4, 0.65]
                                      ).map((bar, idx) => {
                                        const norm = Number.isFinite(bar)
                                          ? bar > 1
                                            ? Math.min(1, bar / 100)
                                            : Math.max(0.15, bar)
                                          : 0.4;
                                        return (
                                          <span
                                            key={idx}
                                            className={`w-[2.5px] rounded-full transition-all ${
                                              playingAdminMsgId === m.id
                                                ? 'bg-[#10B981]'
                                                : isBot
                                                  ? 'bg-white/60'
                                                  : 'bg-[#8A7452]/70'
                                            }`}
                                            style={{
                                              height: `${Math.max(5, Math.min(24, Math.round(norm * 18)))}px`,
                                            }}
                                          />
                                        );
                                      })}
                                    </div>
                                    <span className="text-[11px] font-mono-tabular font-semibold shrink-0 inline-flex items-center gap-1">
                                      <Mic className="w-3 h-3 text-[#10B981]" />
                                      {m.voice.durationSec}"
                                    </span>
                                  </div>
                                  {m.voice.transcript && (
                                    <p className={`text-[12px] leading-relaxed ${isBot ? 'text-white/90' : 'text-[#4D4943]'}`}>
                                      “{m.voice.transcript}”
                                    </p>
                                  )}
                                </div>
                              ) : m.activityInvite ? (
                                <div className="space-y-1">
                                  <p className="text-[12.5px] font-semibold">
                                    {isZh ? m.activityInvite.titleZh : m.activityInvite.titleEn}
                                  </p>
                                  <p className={`text-[11.5px] ${isBot ? 'text-white/80' : 'text-[#5C564E]'}`}>
                                    {isZh ? m.activityInvite.subtitleZh : m.activityInvite.subtitleEn}
                                  </p>
                                </div>
                              ) : (
                                m.text
                              )}
                            </div>
                          </div>

                          {isBot && (
                            <div className="w-7.5 h-7.5 rounded-full overflow-hidden border border-[#C5AE87]/70 shrink-0 shadow-xs">
                              <EditorialPortrait
                                profile={selectedProfile}
                                compact
                                className="w-full h-full"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Identical Product Order Share Sheet inside Admin Chat */}
                {orderPanelOpen && (
                  <div className="px-4 py-3 bg-[#F4EFE6] border-t border-[#8A7452]/30 space-y-2.5 shrink-0 max-h-[340px] overflow-y-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {(
                          [
                            { id: 'restaurant', label: isZh ? '美食餐厅' : 'Dining', icon: Utensils },
                            { id: 'flower', label: isZh ? '鲜花花店' : 'Florists', icon: Flower2 },
                            { id: 'gift', label: isZh ? '精选礼物' : 'Gift', icon: Gift },
                            { id: 'hotel', label: isZh ? '奢华酒店' : 'Hotel', icon: Building2 },
                            { id: 'flight', label: isZh ? '往返机票' : 'Flight', icon: Plane },
                          ] as const
                        ).map((tab) => {
                          const Icon = tab.icon;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                setOrderCat(tab.id);
                                setSelectedPresetIdx(0);
                              }}
                              className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                                orderCat === tab.id
                                  ? 'bg-[#171614] text-white'
                                  : 'bg-white text-[#4D4943] border border-[#E6E1D8]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{tab.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setOrderMode('split')}
                          className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            orderMode === 'split'
                              ? 'bg-[#059669] text-white'
                              : 'bg-white text-[#4D4943] border border-[#E6E1D8]'
                          }`}
                        >
                          <Users className="w-3 h-3" />
                          <span>{isZh ? 'AA 一起买单' : 'Split 50/50'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderMode('gift')}
                          className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            orderMode === 'gift'
                              ? 'bg-[#8A7452] text-white'
                              : 'bg-white text-[#4D4943] border border-[#E6E1D8]'
                          }`}
                        >
                          <Gift className="w-3 h-3" />
                          <span>{isZh ? '赠送请客' : 'Gift'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Visual Product Cards with Official Thumbnails */}
                    <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                      {presets.map((p, idx) => {
                        const selected = selectedPresetIdx === idx;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPresetIdx(idx)}
                            className={`flex items-center gap-2 p-2 rounded-xl border text-left shrink-0 w-[220px] cursor-pointer transition-all ${
                              selected
                                ? 'bg-white border-[#171614] ring-1 ring-[#171614]/25'
                                : 'bg-white/90 border-[#E6E1D8] hover:border-[#8A7452]'
                            }`}
                          >
                            {p.image && (
                              <img
                                src={p.image}
                                alt={isZh ? p.zh : p.en}
                                className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[#E6E1D8]"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[12px] font-semibold text-[#171614] truncate">
                                {isZh ? p.zh : p.en}
                              </p>
                              <p className="text-[11px] font-mono-tabular text-[#8A7452] font-bold">
                                ${Math.round(p.price * 0.8)}{' '}
                                <span className="line-through text-[#8D867B] font-normal">
                                  ${p.price}
                                </span>
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder={isZh ? '商品/订单标题' : 'Order title'}
                        className="sm:col-span-5 h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                      />
                      <div className="sm:col-span-3 relative">
                        <Calendar className="w-3.5 h-3.5 text-[#8A7452] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={orderDateLabel}
                          onChange={(e) => setOrderDateLabel(e.target.value)}
                          placeholder="2026-12-24 19:30"
                          className="w-full h-8.5 pl-8 pr-2 rounded-lg border border-[#D7D1C6] bg-white text-[11.5px] font-mono-tabular text-[#171614]"
                        />
                      </div>
                      <input
                        type="number"
                        min={20}
                        max={50000}
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                        placeholder="260"
                        className="sm:col-span-2 h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] font-mono-tabular text-[#171614]"
                      />
                      <span className="sm:col-span-2 h-8.5 px-2 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center text-[11.5px] font-mono-tabular font-bold text-[#059669]">
                        8折 ${Math.round((Number(customPrice) || activePreset?.price || 240) * 0.8)}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={orderNote}
                        onChange={(e) => setOrderNote(e.target.value)}
                        placeholder={
                          isZh
                            ? '附言 / 贺卡内容（例如：这家很适合一起晚餐，8折 AA 好吗？）'
                            : 'Optional invitation or greeting card message…'
                        }
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                      />
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() => void handlePushCompanionOrder()}
                        className="h-9 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isZh ? '发送同款商品订单卡片' : 'Send Order Card'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Text & Text-to-Voice Reply Bar */}
                <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-white border-t border-[#E6E1D8] shrink-0 space-y-1.5">
                  {replyError && (
                    <p className="text-[11.5px] text-[#B3402F] font-medium px-1">
                      {replyError}
                    </p>
                  )}
                  <form onSubmit={handleSendTextReply} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => {
                        setReplyText(e.target.value);
                        if (replyError) setReplyError('');
                      }}
                      placeholder={
                        isZh
                          ? `以 ${selectedProfile.firstName} 身份输入文字或转语音发送…`
                          : `Reply as ${selectedProfile.firstName} (text or voice)…`
                      }
                      className="w-full sm:flex-1 h-10.5 px-3.5 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[16px] sm:text-[13.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    />
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                      <button
                        type="button"
                        disabled={sendingReply || sendingVoiceReply || !replyText.trim()}
                        onClick={() => void dispatchAdminReply(true)}
                        title={
                          isZh
                            ? '将输入框文字合成为该人物专属音色语音发送'
                            : 'Convert typed text into companion voice message'
                        }
                        className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 cursor-pointer"
                      >
                        {sendingVoiceReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {sendingVoiceReply
                            ? isZh
                              ? '语音生成中…'
                              : 'Synthesizing…'
                            : isZh
                              ? '转语音发送'
                              : 'Send Voice'}
                        </span>
                      </button>
                      <button
                        type="submit"
                        disabled={sendingReply || sendingVoiceReply || !replyText.trim()}
                        className="flex-1 sm:flex-none h-10 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 cursor-pointer"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isZh ? '发送文字' : 'Send'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB 4: COMPANION PORTRAIT, GALLERY & CLONED VOICE PACK STUDIO */}
          {activeTab === 'companions' && (
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 sm:p-6 space-y-4">
              {token && (
                <AdminAutoReplyPanel
                  token={token}
                  lang={lang}
                  settings={autoReplySettings}
                  onSettingsUpdated={setAutoReplySettings}
                  onAuthExpired={() => {
                    setToken(null);
                  }}
                />
              )}
              {token && (
                <AdminVoiceManagerPanel
                  token={token}
                  lang={lang}
                  voicePacks={voicePacks}
                  cloneAccountVoices={cloneAccountVoices}
                  onVoicePacksChanged={(packs, nextOverrides) => {
                    setVoicePacks(packs);
                    if (nextOverrides) {
                      setOverrides(nextOverrides);
                      setCompanionOverrides(nextOverrides);
                    }
                  }}
                  onAuthExpired={() => {
                    setToken(null);
                  }}
                />
              )}

              <div className="p-4 rounded-2xl bg-white border border-[#E6E1D8] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-[15px] font-semibold text-[#171614]">
                    {isZh ? '人物管理、自主上传、可编辑资料与专属接待号' : 'Companion Catalog, Upload, Editing & Contacts'}
                  </h4>
                  <p className="text-[12.5px] text-[#5C564E] mt-0.5">
                    {isZh
                      ? `支持直接上传全新人物或编辑现有每位人物的头像、相册、简介、城市及 Telegram/WS 接待号；修改即时同步全站与访客聊天。`
                      : `Upload new companions or edit any profile's portrait, bio, city, and Telegram/WS handle live across the site.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {photoFeedback && (
                    <span className="px-3 py-1.5 rounded-xl bg-[#D1FAE5] text-[#065F46] text-[12px] font-semibold">
                      {photoFeedback}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNewCompOpen((prev) => !prev);
                      setNewCompError('');
                    }}
                    className="h-9.5 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#E5D4B3]" />
                    <span>{newCompOpen ? (isZh ? '收起上传面板' : 'Close Form') : isZh ? '上传新人物' : 'Upload Companion'}</span>
                  </button>
                </div>
              </div>

              {newCompOpen && (
                <form
                  onSubmit={handleCreateCustomCompanion}
                  className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#171614]/20 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-[14.5px] font-semibold text-[#171614]">
                      {isZh ? '上传新人物档案（立即展示在前台首页与探索列表）' : 'Create & Upload New Companion'}
                    </h5>
                    <button
                      type="button"
                      onClick={() => setNewCompOpen(false)}
                      className="text-[12px] text-[#7C766D] hover:text-[#171614] cursor-pointer"
                    >
                      {isZh ? '取消' : 'Cancel'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-24 h-28 rounded-xl border border-[#D7D1C6] bg-[#F4EFE6] overflow-hidden flex items-center justify-center shrink-0">
                          {newCompAvatarDataUrl ? (
                            <img
                              src={newCompAvatarDataUrl}
                              alt="Avatar preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Camera className="w-6 h-6 text-[#8A7452]" />
                          )}
                        </div>
                        <div className="space-y-2">
                          <label className="h-8.5 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            <Camera className="w-3.5 h-3.5 text-[#E5D4B3]" />
                            <span>{isZh ? '选择主图头像' : 'Choose Portrait'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                const dataUrl = await compressImageFileToDataUrl(file, 900);
                                setNewCompAvatarDataUrl(dataUrl);
                              }}
                            />
                          </label>
                          <label className="h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] hover:border-[#171614] text-[#171614] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5 text-[#8A7452]" />
                            <span>
                              {isZh
                                ? `添加相册 (${newCompGalleryDataUrls.length})`
                                : `+ Gallery (${newCompGalleryDataUrls.length})`}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              multiple
                              className="hidden"
                              onChange={async (e) => {
                                const files = Array.from(e.target.files ?? []).slice(0, 6);
                                e.target.value = '';
                                if (files.length === 0) return;
                                const urls = await Promise.all(
                                  files.map((f) => compressImageFileToDataUrl(f, 900))
                                );
                                setNewCompGalleryDataUrls((prev) => [...prev, ...urls].slice(0, 8));
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      {newCompGalleryDataUrls.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                          {newCompGalleryDataUrls.map((url, idx) => (
                            <div
                              key={idx}
                              className="relative w-12 h-14 rounded-lg overflow-hidden border border-[#D7D1C6] shrink-0"
                            >
                              <img src={url} alt="" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() =>
                                  setNewCompGalleryDataUrls((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '人物名称 *' : 'Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={newCompForm.name}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder={isZh ? '例如：Chloe Vance' : 'e.g. Chloe Vance'}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '年龄' : 'Age'}
                        </label>
                        <input
                          type="number"
                          min={18}
                          max={75}
                          value={newCompForm.age}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, age: e.target.value }))}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] font-mono-tabular text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '所在城市' : 'City'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.city}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, city: e.target.value }))}
                          placeholder="Los Angeles"
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '州 / 地区' : 'State / Region'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.state}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, state: e.target.value }))}
                          placeholder="California"
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '职业头衔（中文）' : 'Job (ZH)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.jobZh}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, jobZh: e.target.value }))}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '职业头衔（英文）' : 'Job (EN)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.job}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, job: e.target.value }))}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '专属 Telegram 飞机号（选填）' : 'Direct Telegram (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.telegramHandle}
                          onChange={(e) =>
                            setNewCompForm((f) => ({ ...f, telegramHandle: e.target.value }))
                          }
                          placeholder="@handle"
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] font-mono-tabular text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '专属 WhatsApp（选填）' : 'Direct WhatsApp (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.whatsapp}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, whatsapp: e.target.value }))}
                          placeholder="+1 555..."
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] font-mono-tabular text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '特色标签（逗号分隔）' : 'Tags (comma separated)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.tagsZh}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, tagsZh: e.target.value }))}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12px] text-[#171614]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '12 星座性格人格' : 'Zodiac Personality'}
                        </label>
                        <select
                          value={newCompForm.zodiacKey}
                          onChange={(e) =>
                            setNewCompForm((f) => ({
                              ...f,
                              zodiacKey: e.target.value as 'auto' | ZodiacSignKey,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12px] text-[#171614]"
                        >
                          <option value="auto">
                            {isZh
                              ? `自动分配 (${getZodiacPreset(getDefaultZodiacForProfile(newCompForm.name || 'new')).nameZh})`
                              : 'Auto Assign'}
                          </option>
                          {ZODIAC_PERSONALITY_PRESETS.map((z) => (
                            <option key={z.key} value={z.key}>
                              {z.symbol} {isZh ? `${z.nameZh} · ${z.shortTagZh}` : `${z.nameEn} · ${z.shortTagEn}`}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '单句语音发送规则' : 'Voice Note Rule'}
                        </label>
                        <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4]">
                          <label className="inline-flex items-center gap-1 text-[11.5px] text-[#171614] cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={newCompForm.voiceEnabled}
                              onChange={(e) =>
                                setNewCompForm((f) => ({ ...f, voiceEnabled: e.target.checked }))
                              }
                              className="w-3.5 h-3.5 accent-[#171614]"
                            />
                            <span>{newCompForm.voiceEnabled ? (isZh ? '发1句语音' : '1 Voice') : isZh ? '纯文字' : 'Text Only'}</span>
                          </label>
                          {newCompForm.voiceEnabled && (
                            <select
                              value={newCompForm.voiceTriggerTurn}
                              onChange={(e) =>
                                setNewCompForm((f) => ({
                                  ...f,
                                  voiceTriggerTurn: Number(e.target.value) || 2,
                                }))
                              }
                              className="ml-auto h-6.5 px-1.5 rounded border border-[#D7D1C6] bg-white text-[11px] font-mono-tabular text-[#171614]"
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                                <option key={n} value={n}>
                                  {isZh ? `第${n}句` : `Turn ${n}`}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '聊天性格备注（选填）' : 'Persona Note (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.personalityNote}
                          onChange={(e) =>
                            setNewCompForm((f) => ({ ...f, personalityNote: e.target.value }))
                          }
                          placeholder={isZh ? '如：爱探日料店和美容院' : 'e.g. loves ramen & skincare'}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12px] text-[#171614]"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '人物简介与性格描述（中文）' : 'About / Bio (ZH)'}
                        </label>
                        <textarea
                          rows={2}
                          value={newCompForm.aboutZh}
                          onChange={(e) => setNewCompForm((f) => ({ ...f, aboutZh: e.target.value }))}
                          placeholder={isZh ? '介绍人物背景、兴趣爱好、陪伴风格…' : 'About bio...'}
                          className="w-full px-3 py-2 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#4D4943] mb-1">
                          {isZh ? '开场白问候语（访客点开聊天自动显示）' : 'Opening Greeting'}
                        </label>
                        <input
                          type="text"
                          value={newCompForm.greetingZh}
                          onChange={(e) =>
                            setNewCompForm((f) => ({ ...f, greetingZh: e.target.value }))
                          }
                          placeholder={isZh ? '很高兴认识你，今晚想聊点什么？' : 'Hi there...'}
                          className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] text-[12.5px] text-[#171614]"
                        />
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[12px] text-[#4D4943] cursor-pointer mb-2">
                          <input
                            type="checkbox"
                            checked={newCompForm.featured}
                            onChange={(e) =>
                              setNewCompForm((f) => ({ ...f, featured: e.target.checked }))
                            }
                            className="w-4 h-4 accent-[#171614]"
                          />
                          <span>{isZh ? '首页推荐' : 'Featured'}</span>
                        </label>
                        <button
                          type="submit"
                          disabled={newCompSaving || !newCompForm.name.trim()}
                          className="h-9 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {newCompSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{isZh ? '确认上传发布' : 'Publish'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  {newCompError && <p className="text-[12px] text-[#B3402F]">{newCompError}</p>}
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {companions.map((p) => {
                  const ov = overrides[p.id];
                  const isCustomCompanion = p.id.startsWith('c-');
                  const isEditingThis = editingCompId === p.id;
                  const isBusyAvatar = uploadingPhotoKey === `${p.id}-avatar`;
                  const isBusyGallery = uploadingPhotoKey === `${p.id}-gallery`;
                  const contactDraft = companionContactDrafts[p.id] ?? {
                    telegramHandle: ov?.telegramHandle || '',
                    whatsapp: ov?.whatsapp || '',
                  };
                  const hasConfiguredDirect = Boolean(ov?.telegramHandle || ov?.whatsapp);
                  const isSavingContacts = savingCompanionContactId === p.id;
                  const contactMsg = companionContactFeedback[p.id] || '';

                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-2xl bg-white border border-[#E6E1D8] flex flex-col gap-3.5"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-20 h-24 rounded-xl overflow-hidden border border-[#E6E1D8] bg-[#F4EFE6] shrink-0">
                          <EditorialPortrait profile={p} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-[15.5px] font-semibold text-[#171614] truncate">
                              {p.name} · <span className="font-mono-tabular text-[13px] font-normal text-[#6B655D]">{p.age}</span>
                            </h5>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isCustomCompanion && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F4EFE6] text-[#8A7452] text-[10.5px] font-semibold">
                                  {isZh ? '自主上传' : 'Uploaded'}
                                </span>
                              )}
                              {ov?.avatarUrl && (
                                <span className="text-[11px] font-semibold text-[#059669]">
                                  {isZh ? '已设主图' : 'Custom'}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[12px] text-[#5C564E] truncate">
                            {profileJob(p, lang)} · {p.city}, {p.state}
                          </p>
                          {(() => {
                            const z = resolveCompanionZodiac(p.id, overrides);
                            const vp = resolveCompanionVoicePlan(p.id, overrides);
                            return (
                              <p className="text-[11px] text-[#8A7452] truncate">
                                {z.symbol} {isZh ? `${z.nameZh} (${z.shortTagZh})` : z.nameEn} ·{' '}
                                {vp.voiceEnabled
                                  ? isZh
                                    ? `第 ${vp.voiceTriggerTurn} 句发 1 句语音`
                                    : `1 Voice on Turn ${vp.voiceTriggerTurn}`
                                  : isZh
                                    ? '纯文字聊天'
                                    : 'Text Only'}
                                {' · '}
                                {isZh
                                  ? `相册 ${ov?.galleryUrls?.length ?? 0} 张`
                                  : `Gallery ${ov?.galleryUrls?.length ?? 0}`}
                              </p>
                            );
                          })()}

                          <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                            <label className="h-8 px-2.5 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              {isBusyAvatar ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Camera className="w-3.5 h-3.5 text-[#E5D4B3]" />
                              )}
                              <span>{isZh ? '换头像' : 'Avatar'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = '';
                                  void handleCompanionPhotoUpload(p.id, 'avatar', f);
                                }}
                              />
                            </label>

                            <label className="h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] hover:border-[#171614] text-[#171614] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              {isBusyGallery ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ImagePlus className="w-3.5 h-3.5 text-[#8A7452]" />
                              )}
                              <span>{isZh ? '加生活照' : '+ Photo'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = '';
                                  void handleCompanionPhotoUpload(p.id, 'gallery', f);
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                isEditingThis ? setEditingCompId(null) : handleStartEditCompanion(p)
                              }
                              className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                isEditingThis
                                  ? 'bg-[#171614] text-white border-[#171614]'
                                  : 'border-[#D7D1C6] bg-white text-[#171614] hover:border-[#171614]'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{isEditingThis ? (isZh ? '收起' : 'Close') : isZh ? '编辑资料' : 'Edit'}</span>
                            </button>

                            {ov?.avatarUrl && !isCustomCompanion && (
                              <button
                                type="button"
                                onClick={() => void handleResetCompanionPhoto(p.id)}
                                title={isZh ? '恢复默认肖像' : 'Reset default portrait'}
                                className="h-8 px-2 rounded-lg border border-[#E6E1D8] text-[#7C766D] hover:text-[#B3402F] hover:border-[#B3402F] inline-flex items-center gap-1 text-[11px] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}

                            {isCustomCompanion && (
                              <button
                                type="button"
                                disabled={deletingCompId === p.id}
                                onClick={() => void handleDeleteCustomCompanion(p.id, p.name)}
                                title={isZh ? '删除上传人物' : 'Delete uploaded companion'}
                                className="h-8 px-2 rounded-lg border border-[#E6E1D8] text-[#B3402F] hover:bg-[#FEE2E2] inline-flex items-center gap-1 text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                {deletingCompId === p.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {isEditingThis && (
                        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#D7D1C6] space-y-2.5">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '名称' : 'Name'}
                              </label>
                              <input
                                type="text"
                                value={editCompForm.name}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, name: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '年龄' : 'Age'}
                              </label>
                              <input
                                type="number"
                                min={18}
                                max={75}
                                value={editCompForm.age}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, age: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white font-mono-tabular text-[12px] text-[#171614]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '城市' : 'City'}
                              </label>
                              <input
                                type="text"
                                value={editCompForm.city}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, city: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '州 / 地区' : 'State'}
                              </label>
                              <input
                                type="text"
                                value={editCompForm.state}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, state: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '职业（中文）' : 'Job (ZH)'}
                              </label>
                              <input
                                type="text"
                                value={editCompForm.jobZh}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, jobZh: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '职业（英文）' : 'Job (EN)'}
                              </label>
                              <input
                                type="text"
                                value={editCompForm.job}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, job: e.target.value }))
                                }
                                className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                              {isZh ? '个人简介（中文）' : 'Bio (ZH)'}
                            </label>
                            <textarea
                              rows={2}
                              value={editCompForm.aboutZh}
                              onChange={(e) =>
                                setEditCompForm((f) => ({ ...f, aboutZh: e.target.value }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                              {isZh ? '标签（逗号分隔）' : 'Tags (ZH)'}
                            </label>
                            <input
                              type="text"
                              value={editCompForm.tagsZh}
                              onChange={(e) =>
                                setEditCompForm((f) => ({ ...f, tagsZh: e.target.value }))
                              }
                              className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                              {isZh ? '聊天首句问候语' : 'Opening Greeting'}
                            </label>
                            <input
                              type="text"
                              value={editCompForm.greetingZh}
                              onChange={(e) =>
                                setEditCompForm((f) => ({ ...f, greetingZh: e.target.value }))
                              }
                              className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '星座性格人格' : 'Zodiac Personality'}
                              </label>
                              <select
                                value={editCompForm.zodiacKey}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({
                                    ...f,
                                    zodiacKey: e.target.value as ZodiacSignKey,
                                  }))
                                }
                                className="w-full h-8 px-2 rounded-lg border border-[#D7D1C6] bg-white text-[11.5px] text-[#171614]"
                              >
                                {ZODIAC_PERSONALITY_PRESETS.map((z) => (
                                  <option key={z.key} value={z.key}>
                                    {z.symbol}{' '}
                                    {isZh
                                      ? `${z.nameZh} · ${z.shortTagZh}`
                                      : `${z.nameEn} · ${z.shortTagEn}`}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                                {isZh ? '语音策略（每人最多1句）' : 'Voice Rule (Max 1 Note)'}
                              </label>
                              <div className="flex items-center gap-1.5 h-8 px-2 rounded-lg border border-[#D7D1C6] bg-white">
                                <label className="inline-flex items-center gap-1 text-[11px] text-[#171614] cursor-pointer whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={editCompForm.voiceEnabled}
                                    onChange={(e) =>
                                      setEditCompForm((f) => ({
                                        ...f,
                                        voiceEnabled: e.target.checked,
                                      }))
                                    }
                                    className="w-3.5 h-3.5 accent-[#171614]"
                                  />
                                  <span>
                                    {editCompForm.voiceEnabled
                                      ? isZh
                                        ? '开启1句语音'
                                        : '1 Voice Note'
                                      : isZh
                                        ? '纯文字不发语音'
                                        : 'Text Only'}
                                  </span>
                                </label>
                                {editCompForm.voiceEnabled && (
                                  <select
                                    value={editCompForm.voiceTriggerTurn}
                                    onChange={(e) =>
                                      setEditCompForm((f) => ({
                                        ...f,
                                        voiceTriggerTurn: Number(e.target.value) || 2,
                                      }))
                                    }
                                    className="ml-auto h-6 px-1 rounded border border-[#D7D1C6] bg-[#FAF8F4] text-[11px] font-mono-tabular text-[#171614]"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                                      <option key={n} value={n}>
                                        {isZh ? `第${n}句` : `Turn ${n}`}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-semibold text-[#5C564E] mb-0.5">
                              {isZh ? '性格 / 探店喜好补充（选填）' : 'Custom Persona Hint (Optional)'}
                            </label>
                            <input
                              type="text"
                              value={editCompForm.personalityNote}
                              onChange={(e) =>
                                setEditCompForm((f) => ({
                                  ...f,
                                  personalityNote: e.target.value,
                                }))
                              }
                              placeholder={
                                isZh
                                  ? `默认：${getDefaultVoicePlanForProfile(p.id).voiceEnabled ? '按第N句语音' : '纯文字'}，可写偏好餐厅或话题…`
                                  : 'Optional hobby / food preference...'
                              }
                              className="w-full h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614]"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#4D4943] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editCompForm.featured}
                                onChange={(e) =>
                                  setEditCompForm((f) => ({ ...f, featured: e.target.checked }))
                                }
                                className="w-3.5 h-3.5 accent-[#171614]"
                              />
                              <span>{isZh ? '首页推荐' : 'Featured'}</span>
                            </label>
                            <button
                              type="button"
                              disabled={editCompSaving}
                              onClick={() => void handleSaveCompanionProfileEdit(p.id)}
                              className="h-8 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {editCompSaving && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>{isZh ? '保存人物资料' : 'Save Profile'}</span>
                            </button>
                          </div>
                          {editCompError && (
                            <p className="text-[11px] text-[#B3402F]">{editCompError}</p>
                          )}
                        </div>
                      )}

                      {/* Uploaded Gallery Thumbnails */}
                      {(ov?.galleryUrls?.length ?? 0) > 0 && (
                        <div className="pt-2 border-t border-[#EFECE6] flex items-center gap-2 overflow-x-auto">
                          {ov?.galleryUrls?.map((url) => (
                            <div
                              key={url}
                              className="relative w-14 h-16 rounded-lg overflow-hidden border border-[#E6E1D8] shrink-0 group"
                            >
                              <img
                                src={url}
                                alt={p.firstName}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => void handleResetCompanionPhoto(p.id, url)}
                                aria-label="Remove photo"
                                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center opacity-85 hover:bg-[#B3402F] cursor-pointer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Per-Companion Direct Telegram & WhatsApp Receptionist Config */}
                      <div className="pt-2.5 border-t border-[#EFECE6] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-[#8A7452]" />
                            <span>{isZh ? '人物直连飞机 / WS（聊满 4 句自动解锁）' : 'Direct TG / WhatsApp (Unlocks at 4 Msgs)'}</span>
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              hasConfiguredDirect ? 'text-[#059669]' : 'text-[#8D867B]'
                            }`}
                          >
                            {hasConfiguredDirect
                              ? isZh
                                ? '已配置 · 4 句自动解锁'
                                : 'Auto-Unlock (4 msgs)'
                              : isZh
                                ? '未配置 · 4 句弹窗交友客服/留号'
                                : '4-Msg Concierge Popup'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={contactDraft.telegramHandle}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirtyCompanionContactIds((prev) => ({ ...prev, [p.id]: true }));
                              setCompanionContactDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...contactDraft, telegramHandle: val },
                              }));
                            }}
                            placeholder={isZh ? 'Telegram @飞机号（选填）' : 'Telegram @handle'}
                            className="h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] font-mono-tabular text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                          />
                          <input
                            type="text"
                            value={contactDraft.whatsapp}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirtyCompanionContactIds((prev) => ({ ...prev, [p.id]: true }));
                              setCompanionContactDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...contactDraft, whatsapp: val },
                              }));
                            }}
                            placeholder={isZh ? 'WhatsApp 号码（选填）' : 'WhatsApp number'}
                            className="h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#F8F7F4] font-mono-tabular text-[12px] text-[#171614] focus:outline-none focus:border-[#171614]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#059669] truncate">
                            {contactMsg ||
                              (hasConfiguredDirect
                                ? [
                                    ov?.telegramHandle ? `TG: ${ov.telegramHandle}` : '',
                                    ov?.whatsapp ? `WA: ${ov.whatsapp}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')
                                : '')}
                          </span>
                          <button
                            type="button"
                            disabled={isSavingContacts}
                            onClick={() => void handleSaveCompanionContacts(p.id)}
                            className="h-8 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                          >
                            {isSavingContacts && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{isZh ? '保存接待号' : 'Save Contact'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Per-Companion Voice Switcher & Live Preview */}
                      {token && (
                        <CompanionVoiceSelector
                          profileId={p.id}
                          profileName={p.firstName}
                          lang={lang}
                          token={token}
                          override={ov}
                          voicePacks={voicePacks}
                          builtinVoices={builtinVoices}
                          cloneAccountVoices={cloneAccountVoices}
                          onOverridesUpdated={(next) => {
                            setOverrides(next);
                            setCompanionOverrides(next);
                          }}
                          onAuthExpired={() => {
                            setToken(null);
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </AdminTabErrorBoundary>
        </>
      )}
    </div>
  );

  if (standalone) {
    return (
      <>
        {consoleShell}
        {previewVerifyPhoto && (
          <div
            className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPreviewVerifyPhoto(null)}
          >
            <div
              className="relative max-w-[460px] w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-[#171614] text-white flex items-center justify-between">
                <span className="text-[13.5px] font-semibold">
                  {previewVerifyPhoto.name} · {isZh ? '实拍认证照片' : 'Verification Photo'}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewVerifyPhoto(null)}
                  className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={previewVerifyPhoto.url}
                alt={previewVerifyPhoto.name}
                className="w-full max-h-[75dvh] object-contain bg-[#171614]"
              />
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div
        style={viewportStyle}
        className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:p-4 bg-[#171614]/65 backdrop-blur-xs"
        onClick={onClose}
      >
        {consoleShell}
      </div>
      {previewVerifyPhoto && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewVerifyPhoto(null)}
        >
          <div
            className="relative max-w-[460px] w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#171614] text-white flex items-center justify-between">
              <span className="text-[13.5px] font-semibold">
                {previewVerifyPhoto.name} · {isZh ? '实拍认证照片' : 'Verification Photo'}
              </span>
              <button
                type="button"
                onClick={() => setPreviewVerifyPhoto(null)}
                className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewVerifyPhoto.url}
              alt={previewVerifyPhoto.name}
              className="w-full max-h-[75dvh] object-contain bg-[#171614]"
            />
          </div>
        </div>
      )}
    </>
  );
}
