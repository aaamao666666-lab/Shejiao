/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isValidLang, pickLang, translate, type Lang } from './catalog/i18n';
import { PROFILES, type CompanionProfile, type ProfileComment } from './catalog/profiles';
import type { AppPage, ChatThread, EntertainmentTab, SavedOrder, VerificationStatus } from './types';
import {
  getAllCompanionsSnapshot,
  refreshCompanionOverrides,
  useCompanions,
} from './lib/companionOverrides';
import {
  getSiteSupportConfigSnapshot,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from './lib/siteSupport';
import {
  fetchMyProfileStatus,
  fetchVisitorGeo,
  getCachedDeviceContext,
  getOrCreateClientId,
  syncCanonicalClientId,
  trackUserActivity,
  type UserSyncSnapshot,
} from './lib/clientTelemetry';
import {
  computeHolographicWeather,
  getCurrentHourFloat,
  isChristmasSeason,
  mapWmoCodeToCondition,
  type WeatherCondition,
} from './lib/weatherSystem';
import { HolographicWeatherStage } from './components/HolographicWeatherStage';
import { Navbar } from './components/Navbar';
import { UrbanCompanionLogo } from './components/BrandLogos';
import { HeroSection } from './components/HeroSection';
import { DiscoverSection } from './components/DiscoverSection';
import { TravelPlanSection } from './components/TravelPlanSection';
import { CinemaLiveSection } from './components/CinemaLiveSection';
import { EntertainmentSection } from './components/EntertainmentSection';
import { MessagesHub } from './components/MessagesHub';
import { GuaranteeSection } from './components/GuaranteeSection';
import { BookingSection } from './components/BookingSection';
import { ProfileDetailModal } from './components/ProfileDetailModal';
import { VerifyModal, type VerifyIdentityPayload } from './components/VerifyModal';
import { ChatModal } from './components/ChatModal';
import { MatchmakerModal } from './components/MatchmakerModal';
import { LoginModal } from './components/LoginModal';
import { ExclusiveLockModal } from './components/ExclusiveLockModal';
import {
  MessageAlertToast,
  type FloatingMessageAlert,
  type NotificationKind,
} from './components/MessageAlertToast';
import {
  MembershipGateModal,
  type MembershipGateContext,
} from './components/MembershipGateModal';
import {
  SportsWatchPartyModal,
  type CinemaPartyPayload,
} from './components/SportsWatchPartyModal';
import { AdminConsoleModal } from './components/AdminConsoleModal';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const VALID_PAGES: AppPage[] = ['home', 'discover', 'travel', 'cinema', 'lounge', 'messages', 'booking'];

function pageFromHash(): AppPage {
  try {
    const raw = window.location.hash.replace(/^#/, '') as AppPage;
    return VALID_PAGES.includes(raw) ? raw : 'home';
  } catch {
    return 'home';
  }
}

function detectAdminRoute(): boolean {
  try {
    const p = window.location.pathname.toLowerCase();
    const h = window.location.hash.toLowerCase();
    const sp = new URLSearchParams(window.location.search);
    const qAdmin = sp.get('admin');
    return (
      p === '/admin' ||
      p.startsWith('/admin/') ||
      h === '#admin' ||
      h === '#/admin' ||
      qAdmin === '1' ||
      qAdmin === 'true'
    );
  } catch {
    return false;
  }
}

function detectInitialLang(isAdmin: boolean): Lang {
  try {
    const saved = localStorage.getItem('uc_lang');
    if (isValidLang(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof navigator !== 'undefined') {
    const raw = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
    if (raw.startsWith('zh')) return 'zh';
    if (raw.startsWith('ko')) return 'ko';
    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('fr')) return 'fr';
  }
  return isAdmin ? 'zh' : 'en';
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(detectAdminRoute);

  const [lang, setLang] = useState<Lang>(() => detectInitialLang(detectAdminRoute()));

  const [activePage, setActivePage] = useState<AppPage>(pageFromHash);
  const [loungeTab, setLoungeTab] = useState<EntertainmentTab>('ktv');
  const supportConfig = useSiteSupportConfig();

  const [userEmail, setUserEmail] = useState<string | null>(() =>
    readStorage<string | null>('uc_member_email', null)
  );
  const [telegramAccount, setTelegramAccount] = useState<string | null>(() =>
    readStorage<string | null>('uc_telegram_account', null)
  );
  const [whatsappAccount, setWhatsappAccount] = useState<string>(() =>
    readStorage<string>('uc_whatsapp_contact', '')
  );
  const [loginProvider, setLoginProvider] = useState<'google' | 'telegram' | 'email' | null>(() =>
    readStorage<'google' | 'telegram' | 'email' | null>('uc_login_provider', null)
  );
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(() =>
    readStorage<string | null>('uc_avatar_url', null)
  );
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStorage<string[]>('uc_saved_ids', [])
  );
  const [customComments, setCustomComments] = useState<Record<string, ProfileComment[]>>(() =>
    readStorage<Record<string, ProfileComment[]>>('uc_comments', {})
  );
  const [chatThreads, setChatThreads] = useState<Record<string, ChatThread>>(() => {
    const activeId = getOrCreateClientId();
    const ownerId = readStorage<string>('uc_threads_owner_id', '');
    if (ownerId && ownerId !== activeId) {
      return {};
    }
    const raw = readStorage<Record<string, ChatThread>>('uc_chat_threads', {});
    const cleaned: Record<string, ChatThread> = {};
    for (const [pid, thread] of Object.entries(raw)) {
      if (!thread || !Array.isArray(thread.messages)) continue;
      if (thread.userMeta?.userId && thread.userMeta.userId !== activeId) continue;
      const filtered =
        (thread.userCount ?? 0) === 0
          ? thread.messages.filter((m) => !m.id.startsWith('b-inv-') && !m.id.startsWith('greet-'))
          : thread.messages;
      if (filtered.length === 0) continue;
      cleaned[pid] = {
        ...thread,
        messages: filtered,
      };
    }
    return cleaned;
  });
  const [lastOrder, setLastOrder] = useState<SavedOrder | null>(() =>
    readStorage<SavedOrder | null>('uc_last_order', null)
  );

  // Exclusive 1-on-1 Companion Lock
  const [exclusiveCompanionId, setExclusiveCompanionId] = useState<string | null>(() => {
    const saved = readStorage<string | null>('uc_exclusive_companion_id', null);
    if (saved) return saved;
    const threads = readStorage<Record<string, ChatThread>>('uc_chat_threads', {});
    const existingIds = Object.keys(threads).filter((id) => (threads[id]?.userCount ?? 0) > 0);
    if (existingIds.length > 0) {
      existingIds.sort((a, b) => (threads[b]?.updatedAt ?? 0) - (threads[a]?.updatedAt ?? 0));
      return existingIds[0];
    }
    return null;
  });
  const [exclusiveHardLocked, setExclusiveHardLocked] = useState<boolean>(() =>
    readStorage<boolean>('uc_exclusive_hard_locked', false)
  );
  const [exclusiveConflictProfile, setExclusiveConflictProfile] =
    useState<CompanionProfile | null>(null);

  // Active modals & Telegram-friend camera verification flow (valid for 1 hour per photo)
  const [detailProfile, setDetailProfile] = useState<CompanionProfile | null>(null);
  const [chatProfile, setChatProfile] = useState<CompanionProfile | null>(null);
  const [verifyPromptOpen, setVerifyPromptOpen] = useState(false);
  const [verifyTargetName, setVerifyTargetName] = useState<string | null>(null);
  const verifyResolverRef = useRef<((verified: boolean) => void) | null>(null);
  const [verifiedAt, setVerifiedAt] = useState<number>(() =>
    readStorage<number>('uc_verified_at', 0)
  );
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRequireTelegram, setLoginRequireTelegram] = useState(false);

  // Live Match modal only opens when explicitly triggered by the user
  const [sportsOpen, setSportsOpen] = useState<boolean>(false);
  const [cinemaPartySession, setCinemaPartySession] = useState<CinemaPartyPayload | null>(null);

  // Floating Green Notification Toast with Avatar (messages, likes, KTV duet, movie invite)
  const [floatingAlert, setFloatingAlert] = useState<FloatingMessageAlert | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [membershipGate, setMembershipGate] = useState<MembershipGateContext>({ open: false });
  const alertTimerRef = useRef<number | null>(null);
  const staggerIndexRef = useRef(0);
  const chatThreadsRef = useRef(chatThreads);
  chatThreadsRef.current = chatThreads;

  // Member certification & identity verification state (synced live with backend /admin)
  const [isCertifiedMember, setIsCertifiedMember] = useState<boolean>(() =>
    readStorage<boolean>('uc_certified_member', false)
  );
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>(() =>
    readStorage<VerificationStatus>('uc_verification_status', 'unverified')
  );
  const [verificationNote, setVerificationNote] = useState<string>('');
  const [verificationPhotoUrl, setVerificationPhotoUrl] = useState<string | undefined>(undefined);
  const [verifiedRealName, setVerifiedRealName] = useState<string>(() =>
    readStorage<string>('uc_verified_name', '')
  );
  const [verifiedCity, setVerifiedCity] = useState<string>(() =>
    readStorage<string>('uc_verified_city', '')
  );
  const [maxChatCompanions, setMaxChatCompanions] = useState<number>(() =>
    Math.max(1, Number(readStorage<number>('uc_max_chat_companions', 1)) || 1)
  );
  const [vipUnlimited, setVipUnlimited] = useState<boolean>(() =>
    readStorage<boolean>('uc_vip_unlimited', false)
  );
  const [unlockedCompanionIds, setUnlockedCompanionIds] = useState<string[]>(() =>
    readStorage<string[]>('uc_unlocked_companions', [])
  );
  const [platformBlocked, setPlatformBlocked] = useState<boolean>(false);
  const [platformBlockReason, setPlatformBlockReason] = useState<string>('');
  const telegramAccountRef = useRef(telegramAccount);
  telegramAccountRef.current = telegramAccount;
  const initialTrackSentRef = useRef(false);

  // Unified Private Advisor Modal open state (launched from unified Weather + Concierge edge dock)
  const [advisorOpen, setAdvisorOpen] = useState(false);

  // Holographic Weather, Christmas Season & Diurnal Atmosphere (drives site-wide module/button harmony)
  const [christmasMode, setChristmasMode] = useState<boolean>(() => isChristmasSeason());
  const [weatherHour, setWeatherHour] = useState<number>(() => getCurrentHourFloat());
  const [weatherCondition, setWeatherCondition] = useState<WeatherCondition>(() =>
    isChristmasSeason() ? 'snow' : 'clear'
  );
  const [weatherTempC, setWeatherTempC] = useState<number>(() =>
    isChristmasSeason() ? -1 : 22
  );
  const [weatherAutoMode, setWeatherAutoMode] = useState<boolean>(true);

  const weather = useMemo(
    () =>
      computeHolographicWeather(
        weatherHour,
        weatherCondition,
        weatherTempC,
        weatherAutoMode,
        christmasMode
      ),
    [weatherHour, weatherCondition, weatherTempC, weatherAutoMode, christmasMode]
  );

  useEffect(() => {
    if (!weatherAutoMode) return;
    setWeatherHour(getCurrentHourFloat());
    const timer = window.setInterval(() => {
      setWeatherHour(getCurrentHourFloat());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [weatherAutoMode]);

  useEffect(() => {
    if (isAdminRoute || christmasMode) return;
    let cancelled = false;
    const fetchLiveWeather = async () => {
      try {
        const res = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=37.77&longitude=-122.42&current=temperature_2m,weather_code'
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          current?: { temperature_2m?: number; weather_code?: number };
        };
        if (cancelled || !data.current) return;
        if (typeof data.current.temperature_2m === 'number') {
          setWeatherTempC(Math.round(data.current.temperature_2m));
        }
        if (typeof data.current.weather_code === 'number') {
          setWeatherCondition(mapWmoCodeToCondition(data.current.weather_code));
        }
      } catch {
        // silently fall back to local diurnal sky
      }
    };
    void fetchLiveWeather();
    return () => {
      cancelled = true;
    };
  }, [isAdminRoute, christmasMode]);

  const triggerFloatingAlert = useCallback(
    (
      profile: CompanionProfile,
      text: string,
      source: 'chat' | 'sports' = 'chat',
      kind: NotificationKind = 'message'
    ) => {
      setUnreadCount((prev) => {
        const nextCount = prev + 1;
        setFloatingAlert({
          id: `alert-${Date.now()}`,
          profile,
          text,
          source,
          kind,
          unreadCount: nextCount,
          ts: Date.now(),
        });
        return nextCount;
      });
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
      alertTimerRef.current = window.setTimeout(() => {
        setFloatingAlert(null);
      }, 9000);
    },
    []
  );

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(detectAdminRoute());
      setActivePage(pageFromHash());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const applyServerUserSnapshot = useCallback((u: UserSyncSnapshot | null | undefined) => {
    if (!u) return;
    if (u.userId && u.userId !== getOrCreateClientId()) return;
    if (typeof u.isBlocked === 'boolean') {
      setPlatformBlocked(u.isBlocked);
      setPlatformBlockReason(u.blockedReason || '');
      if (u.isBlocked) {
        setChatProfile(null);
        setDetailProfile(null);
        setLoginOpen(false);
        return;
      }
    }
    if (typeof u.isCertifiedMember === 'boolean') {
      setIsCertifiedMember(u.isCertifiedMember);
      try {
        localStorage.setItem('uc_certified_member', JSON.stringify(u.isCertifiedMember));
      } catch {
        // ignore
      }
    }
    if (u.verificationStatus) {
      setVerificationStatus(u.verificationStatus);
      try {
        localStorage.setItem('uc_verification_status', JSON.stringify(u.verificationStatus));
      } catch {
        // ignore
      }
      if (u.verificationStatus === 'rejected') {
        setVerifiedAt(0);
        try {
          localStorage.removeItem('uc_verified_at');
        } catch {
          // ignore
        }
      }
    }
    if (typeof u.maxChatCompanions === 'number' && Number.isFinite(u.maxChatCompanions)) {
      const nextMax = Math.max(1, Math.min(50, Math.round(u.maxChatCompanions)));
      setMaxChatCompanions(nextMax);
      try {
        localStorage.setItem('uc_max_chat_companions', JSON.stringify(nextMax));
      } catch {
        // ignore
      }
    }
    if (typeof u.vipUnlimited === 'boolean') {
      setVipUnlimited(u.vipUnlimited);
      try {
        localStorage.setItem('uc_vip_unlimited', JSON.stringify(u.vipUnlimited));
      } catch {
        // ignore
      }
    }
    if (Array.isArray(u.unlockedCompanionIds)) {
      const cleanedIds = u.unlockedCompanionIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
      setUnlockedCompanionIds((prev) => {
        const merged = Array.from(new Set([...cleanedIds, ...prev]));
        try {
          localStorage.setItem('uc_unlocked_companions', JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      });
    }
    if (
      u.isCertifiedMember === true ||
      u.verificationStatus === 'approved' ||
      u.vipUnlimited === true ||
      (u.maxChatCompanions ?? 1) > 1
    ) {
      setExclusiveHardLocked(false);
      setExclusiveConflictProfile(null);
      try {
        localStorage.setItem('uc_exclusive_hard_locked', 'false');
      } catch {
        // ignore
      }
    }
    if (u.telegramHandle && !telegramAccountRef.current) {
      setTelegramAccount(u.telegramHandle);
      try {
        localStorage.setItem('uc_telegram_account', JSON.stringify(u.telegramHandle));
      } catch {
        // ignore
      }
    }
    if (u.whatsapp) {
      setWhatsappAccount(u.whatsapp);
      try {
        localStorage.setItem('uc_whatsapp_contact', JSON.stringify(u.whatsapp));
      } catch {
        // ignore
      }
    }
    setVerificationNote(u.verificationNote || '');
    const resolvedServerAvatar = u.verificationPhotoUrl || u.avatarUrl;
    if (u.verificationPhotoUrl) setVerificationPhotoUrl(u.verificationPhotoUrl);
    if (resolvedServerAvatar) {
      setUserAvatarUrl(resolvedServerAvatar);
      try {
        localStorage.setItem('uc_avatar_url', JSON.stringify(resolvedServerAvatar));
      } catch {
        // ignore
      }
    }
    if (u.verifiedRealName) {
      setVerifiedRealName(u.verifiedRealName);
      try {
        localStorage.setItem('uc_verified_name', JSON.stringify(u.verifiedRealName));
      } catch {
        // ignore
      }
    }
    if (u.city) {
      setVerifiedCity(u.city);
      try {
        localStorage.setItem('uc_verified_city', JSON.stringify(u.city));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    void refreshCompanionOverrides();
    if (isAdminRoute) return;
    void fetchVisitorGeo();
    if (!initialTrackSentRef.current) {
      initialTrackSentRef.current = true;
      const totalMsgs = Object.values(chatThreadsRef.current).reduce(
        (sum, th) => sum + (th?.userCount ?? 0),
        0
      );
      void trackUserActivity({
        userId: getOrCreateClientId(),
        email: userEmail,
        telegramHandle: telegramAccountRef.current,
        whatsapp: whatsappAccount || undefined,
        loginProvider: loginProvider ?? undefined,
        avatarUrl: userAvatarUrl ?? undefined,
        lang,
        isPhotoVerified: verifiedAt > 0,
        messagesSent: totalMsgs,
        pageViewsDelta: 1,
      }).then((u) => {
        applyServerUserSnapshot(u);
      });
    }

    const refreshStatus = () => {
      if (document.hidden) return;
      void fetchMyProfileStatus(telegramAccountRef.current).then((u) => applyServerUserSnapshot(u));
    };
    const onVisibility = () => {
      if (!document.hidden) refreshStatus();
    };
    window.addEventListener('focus', refreshStatus);
    document.addEventListener('visibilitychange', onVisibility);
    const pollMs = chatProfile || exclusiveConflictProfile || verifyPromptOpen ? 3000 : 6000;
    const syncInterval = window.setInterval(() => {
      if (document.hidden) return;
      refreshStatus();
      void refreshCompanionOverrides();
    }, pollMs);
    return () => {
      window.removeEventListener('focus', refreshStatus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(syncInterval);
    };
  }, [isAdminRoute, applyServerUserSnapshot, Boolean(chatProfile), Boolean(exclusiveConflictProfile), verifyPromptOpen]);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
    };
  }, []);

  // Finite curated notifications (max 4 per session: 1 system match, 1 singing, 1 message, 1 live match invite)
  useEffect(() => {
    if (isAdminRoute) return;

    const STAGGER_SEQUENCE: NotificationKind[] = ['match', 'ktv', 'message', 'cinema'];
    let intervalId: number | null = null;

    const dispatchNextStaggeredAlert = () => {
      if (staggerIndexRef.current >= STAGGER_SEQUENCE.length) {
        if (intervalId) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
        return;
      }
      if (sportsOpen || chatProfile || membershipGate.open) return;

      const allCompanions = getAllCompanionsSnapshot();
      const featuredRaw = allCompanions.filter((p) => p.featured);
      const featured = featuredRaw.length > 0 ? featuredRaw : allCompanions;
      const step = staggerIndexRef.current;
      staggerIndexRef.current += 1;

      const sender = featured[step % featured.length] ?? PROFILES[0];
      const kind = STAGGER_SEQUENCE[step];

      const body = pickLang(lang, {
        en:
          kind === 'match'
            ? 'System matched you with a nearby online local friend! Say hello~'
            : kind === 'ktv'
              ? 'Invited you to a KTV Singing Room 🎤: "Care to sing a duet together?"'
              : kind === 'cinema'
                ? 'Invite her to Watch Live Match Together ⚽: "Tonight\'s live broadcast is starting — join me?"'
                : 'Sent a new private message 💬: "Up for a quiet café or gallery chat this weekend?"',
        zh:
          kind === 'match'
            ? '系统为您匹配到附近在线的同城好友！现在正好同城在线，打个招呼吧～'
            : kind === 'ktv'
              ? '发来 KTV 唱歌邀请 🎤：「点好了伴奏，一起来对唱一首吗？」'
              : kind === 'cinema'
                ? '邀请她一起看球赛 ⚽：「今晚焦点赛事直播开始了，要一起连麦看球赛吗？」'
                : '发来一条新消息 💬：「周末想约美术馆或咖啡馆聊聊，有时间吗？」',
        ko:
          kind === 'match'
            ? '근처 온라인 로컬 친구를 매칭해 드렸습니다! 지금 인사를 건네보세요~'
            : kind === 'ktv'
              ? 'KTV 노래 초대를 보냈습니다 🎤: "함께 듀엣 부르실래요?"'
              : kind === 'cinema'
                ? '함께 경기 라이브 보기 초대 ⚽: "오늘 밤 생중계 같이 볼래요?"'
                : '새 메시지를 보냈습니다 💬: "주말에 조용한 카페나 갤러리 어떠세요?"',
        ja:
          kind === 'match'
            ? '近くのオンライン地元フレンドとマッチングしました！ぜひ挨拶してみましょう～'
            : kind === 'ktv'
              ? 'KTVデュエット招待が届きました 🎤：「一緒に一曲歌いませんか？」'
              : kind === 'cinema'
                ? 'スポーツライブ観戦への招待 ⚽：「今夜の生中継、一緒に観ませんか？」'
                : '新しいメッセージ 💬：「週末にカフェやギャラリーでお話ししませんか？」',
        fr:
          kind === 'match'
            ? 'Une amie locale en ligne à proximité vous correspond ! Dites bonjour~'
            : kind === 'ktv'
              ? 'Vous invite en duo KTV 🎤 : « On chante ensemble ? »'
              : kind === 'cinema'
                ? 'Regardez le match en direct ensemble ⚽ : « On regarde ce soir ? »'
                : 'Nouveau message 💬 : « Un café ou une galerie ce week-end ? »',
      });
      triggerFloatingAlert(sender, body, kind === 'cinema' ? 'sports' : 'chat', kind);

      if (staggerIndexRef.current >= STAGGER_SEQUENCE.length && intervalId) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const initialTimer = window.setTimeout(() => {
      dispatchNextStaggeredAlert();
      intervalId = window.setInterval(dispatchNextStaggeredAlert, 24000);
    }, 9000);

    return () => {
      window.clearTimeout(initialTimer);
      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, [
    isAdminRoute,
    sportsOpen,
    chatProfile,
    membershipGate.open,
    lang,
    triggerFloatingAlert,
  ]);

  // Poll server sync for active companion so messages/orders pushed from the separate /admin backend arrive live in frontend
  useEffect(() => {
    if (isAdminRoute) return;
    const watchedId = chatProfile?.id || exclusiveCompanionId;
    if (!watchedId) return;

    const poll = async () => {
      try {
        const clientId = getOrCreateClientId();
        const dev = getCachedDeviceContext();
        const qs = new URLSearchParams({ userId: clientId });
        if (dev.deviceModel) qs.set('deviceModel', dev.deviceModel);
        if (dev.timeZone) qs.set('timeZone', dev.timeZone);
        const res = await fetch(
          `/api/chat-sync/${encodeURIComponent(watchedId)}?${qs.toString()}`
        );
        if (res.status === 403) {
          const blockedData = (await res.json().catch(() => ({}))) as {
            blockedReason?: string;
          };
          setPlatformBlocked(true);
          setPlatformBlockReason(blockedData.blockedReason || '');
          setChatProfile(null);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          canonicalUserId?: string;
          thread?: ChatThread | null;
          clearedAt?: number;
        };
        if (data.canonicalUserId) {
          syncCanonicalClientId(data.canonicalUserId);
        }
        const serverThread = data.thread;
        const localThread = chatThreadsRef.current[watchedId];

        if (!serverThread) {
          if (data.clearedAt && localThread && data.clearedAt > (localThread.updatedAt ?? 0)) {
            setChatThreads((prev) => {
              const next = { ...prev };
              delete next[watchedId];
              return next;
            });
          }
          return;
        }
        if (!Array.isArray(serverThread.messages)) return;

        const localLen = localThread?.messages.length ?? 0;
        const localLatestId = localThread?.messages[localLen - 1]?.id;
        const serverLen = serverThread.messages.length;
        const serverLatest = serverThread.messages[serverLen - 1];

        if (
          serverLen > localLen ||
          (serverLatest &&
            serverLatest.id !== localLatestId &&
            serverThread.updatedAt > (localThread?.updatedAt ?? 0))
        ) {
          setChatThreads((prev) => ({
            ...prev,
            [watchedId]: serverThread,
          }));
          if (serverLatest && serverLatest.sender === 'bot' && serverLatest.id.startsWith('adm-')) {
            const p = getAllCompanionsSnapshot().find((item) => item.id === watchedId);
            if (p) {
              triggerFloatingAlert(
                p,
                serverLatest.orderShare
                  ? `${p.firstName}：${lang === 'zh' ? serverLatest.orderShare.titleZh : serverLatest.orderShare.titleEn}`
                  : serverLatest.text,
                'chat'
              );
            }
          }
        }
      } catch {
        // ignore offline polling errors
      }
    };

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void poll();
      }
    }, 3500);
    return () => window.clearInterval(interval);
  }, [isAdminRoute, chatProfile?.id, exclusiveCompanionId, lang, triggerFloatingAlert]);

  const navigate = useCallback((page: AppPage) => {
    setActivePage(page);
    try {
      if (window.location.hash !== `#${page}`) {
        window.history.pushState(null, '', `#${page}`);
      }
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    try {
      localStorage.setItem('uc_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem('uc_saved_ids', JSON.stringify(savedIds));
    } catch {
      // ignore
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      localStorage.setItem('uc_comments', JSON.stringify(customComments));
    } catch {
      // ignore
    }
  }, [customComments]);

  useEffect(() => {
    try {
      const compactThreads: Record<string, ChatThread> = {};
      for (const [pid, th] of Object.entries(chatThreads)) {
        if (!th) continue;
        compactThreads[pid] = {
          ...th,
          messages: (th.messages ?? []).slice(-120).map((m) =>
            m.voice?.audioUrl && (m.voice.audioUrl.startsWith('blob:') || m.voice.audioUrl.length > 4000)
              ? { ...m, voice: { ...m.voice, audioUrl: undefined } }
              : m
          ),
        };
      }
      localStorage.setItem('uc_chat_threads', JSON.stringify(compactThreads));
      localStorage.setItem('uc_threads_owner_id', JSON.stringify(getOrCreateClientId()));
    } catch {
      // ignore
    }
  }, [chatThreads]);

  useEffect(() => {
    try {
      if (exclusiveCompanionId) {
        localStorage.setItem('uc_exclusive_companion_id', JSON.stringify(exclusiveCompanionId));
      } else {
        localStorage.removeItem('uc_exclusive_companion_id');
      }
    } catch {
      // ignore
    }
  }, [exclusiveCompanionId]);

  useEffect(() => {
    try {
      localStorage.setItem('uc_exclusive_hard_locked', JSON.stringify(exclusiveHardLocked));
    } catch {
      // ignore
    }
  }, [exclusiveHardLocked]);

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddComment = (profileId: string, text: string) => {
    const author =
      telegramAccount ||
      (userEmail ? userEmail.split('@')[0] : lang === 'zh' ? '会员' : 'Member');
    const nextComment: ProfileComment = {
      id: `user-${Date.now()}`,
      who: author,
      text,
    };
    setCustomComments((prev) => ({
      ...prev,
      [profileId]: [nextComment, ...(prev[profileId] ?? [])],
    }));
  };

  const handleUpdateThread = useCallback(
    (profileId: string, nextThread: ChatThread) => {
      const enrichedThread: ChatThread = {
        ...nextThread,
        userMeta: {
          userId: getOrCreateClientId(),
          name:
            verifiedRealName ||
            telegramAccount ||
            (userEmail ? userEmail.split('@')[0] : undefined),
          telegramHandle: telegramAccount ?? undefined,
          whatsapp: whatsappAccount || undefined,
          avatarUrl: userAvatarUrl ?? verificationPhotoUrl ?? undefined,
          isPhotoVerified: verifiedAt > 0 || Boolean(verificationPhotoUrl),
          isCertifiedMember,
          verificationStatus,
        },
      };
      setChatThreads((prev) => {
        const updatedMap = {
          ...prev,
          [profileId]: enrichedThread,
        };
        const totalMsgs = Object.values(updatedMap).reduce(
          (sum, th) => sum + (th?.userCount ?? 0),
          0
        );
        void trackUserActivity({
          userId: getOrCreateClientId(),
          messagesSent: totalMsgs,
        });
        return updatedMap;
      });
      void fetch('/api/chat-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          userId: getOrCreateClientId(),
          thread: enrichedThread,
          ...getCachedDeviceContext(),
        }),
      })
        .then(async (res) => {
          if (res.status === 403) {
            const d = (await res.json().catch(() => ({}))) as { blockedReason?: string };
            setPlatformBlocked(true);
            setPlatformBlockReason(d.blockedReason || '');
            setChatProfile(null);
            return;
          }
          if (res.ok) {
            const d = (await res.json().catch(() => ({}))) as { canonicalUserId?: string };
            if (d.canonicalUserId) syncCanonicalClientId(d.canonicalUserId);
          }
        })
        .catch(() => {
          // ignore offline sync error
        });
    },
    [
      verifiedRealName,
      telegramAccount,
      whatsappAccount,
      userEmail,
      userAvatarUrl,
      verificationPhotoUrl,
      verifiedAt,
      isCertifiedMember,
      verificationStatus,
    ]
  );

  const handleLockExclusiveCompanion = useCallback((profileId: string, hardLock = false) => {
    setExclusiveCompanionId((prev) => prev ?? profileId);
    if (hardLock && !isCertifiedMember && verificationStatus !== 'approved') {
      setExclusiveHardLocked(true);
    }
  }, [isCertifiedMember, verificationStatus]);

  const isAdminApproved =
    isCertifiedMember ||
    verificationStatus === 'approved' ||
    vipUnlimited ||
    maxChatCompanions > 1;

  const effectiveUnlockedIds = useMemo(() => {
    const activeThreadIds = Object.keys(chatThreads).filter((id) => (chatThreads[id]?.userCount ?? 0) > 0);
    const combined = [
      ...unlockedCompanionIds,
      ...(exclusiveCompanionId ? [exclusiveCompanionId] : []),
      ...activeThreadIds,
    ];
    return Array.from(new Set(combined));
  }, [unlockedCompanionIds, exclusiveCompanionId, chatThreads]);

  const allowedCompanionLimit = vipUnlimited ? Infinity : Math.max(1, maxChatCompanions);

  const canChatWithProfile = useCallback(
    (_profileId: string) => true,
    []
  );

  const openChatForProfile = (profile: CompanionProfile) => {
    void refreshCompanionOverrides();
    void fetchVisitorGeo();
    void fetchMyProfileStatus(telegramAccount).then((u) => applyServerUserSnapshot(u));
    setUnlockedCompanionIds((prev) => {
      if (prev.includes(profile.id)) return prev;
      const next = [...prev, profile.id];
      try {
        localStorage.setItem('uc_unlocked_companions', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (!exclusiveCompanionId) {
      setExclusiveCompanionId(profile.id);
    }
    void trackUserActivity({
      userId: getOrCreateClientId(),
      telegramHandle: telegramAccount,
      activeCompanionId: profile.id,
    });
    setFloatingAlert(null);
    setUnreadCount(0);
    setChatProfile(profile);
  };

  const handleRequestChat = (profile: CompanionProfile) => {
    openChatForProfile(profile);
  };

  const handleSwitchExclusive = (_nextProfile: CompanionProfile) => {
    // Switching / unlocking extra companions is exclusively controlled by Admin VIP quota
    return;
  };

  const handleSignIn = (email: string) => {
    setUserEmail(email);
    setLoginProvider('email');
    try {
      localStorage.setItem('uc_member_email', JSON.stringify(email));
      localStorage.setItem('uc_login_provider', JSON.stringify('email'));
    } catch {
      // ignore
    }
    void trackUserActivity({
      userId: getOrCreateClientId(),
      email,
      loginProvider: 'email',
    });
  };

  const handleSignInGoogle = (payload: {
    email: string;
    name: string;
    avatarUrl?: string;
  }) => {
    setUserEmail(payload.email);
    setLoginProvider('google');
    setUserAvatarUrl(payload.avatarUrl ?? null);
    try {
      localStorage.setItem('uc_member_email', JSON.stringify(payload.email));
      localStorage.setItem('uc_login_provider', JSON.stringify('google'));
      if (payload.avatarUrl) {
        localStorage.setItem('uc_avatar_url', JSON.stringify(payload.avatarUrl));
      }
    } catch {
      // ignore
    }
    void trackUserActivity({
      userId: getOrCreateClientId(),
      name: payload.name,
      email: payload.email,
      loginProvider: 'google',
      avatarUrl: payload.avatarUrl ?? undefined,
      pageViewsDelta: 1,
    });
  };

  const handleSignInTelegram = (
    handle: string,
    meta?: { supportMessage?: string; userId?: string; whatsapp?: string }
  ) => {
    setTelegramAccount(handle);
    if (!userEmail) {
      setUserEmail(handle);
      setLoginProvider('telegram');
    }
    if (meta?.whatsapp) {
      setWhatsappAccount(meta.whatsapp);
      try {
        localStorage.setItem('uc_whatsapp_contact', JSON.stringify(meta.whatsapp));
      } catch {
        // ignore
      }
    }
    if (meta?.userId) {
      try {
        localStorage.setItem('uc_client_id', meta.userId);
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem('uc_telegram_account', JSON.stringify(handle));
      if (!userEmail) {
        localStorage.setItem('uc_member_email', JSON.stringify(handle));
        localStorage.setItem('uc_login_provider', JSON.stringify('telegram'));
      }
    } catch {
      // ignore
    }
    void trackUserActivity({
      userId: meta?.userId || getOrCreateClientId(),
      telegramHandle: handle,
      whatsapp: meta?.whatsapp || whatsappAccount || undefined,
      email: userEmail || handle,
      loginProvider: loginProvider ?? 'telegram',
      telegramMessagedSupport: true,
      telegramSupportMessage: meta?.supportMessage,
    });
  };

  const handleSignOut = () => {
    setUserEmail(null);
    setTelegramAccount(null);
    setWhatsappAccount('');
    setLoginProvider(null);
    setUserAvatarUrl(null);
    setChatThreads({});
    setExclusiveCompanionId(null);
    setVerifiedRealName('');
    setVerifiedCity('');
    setVerifiedAt(0);
    setVerificationPhotoUrl(undefined);
    setIsCertifiedMember(false);
    setVerificationStatus('unverified');
    try {
      localStorage.removeItem('uc_member_email');
      localStorage.removeItem('uc_telegram_account');
      localStorage.removeItem('uc_whatsapp_contact');
      localStorage.removeItem('uc_login_provider');
      localStorage.removeItem('uc_avatar_url');
      localStorage.removeItem('uc_chat_threads');
      localStorage.removeItem('uc_threads_owner_id');
      localStorage.removeItem('uc_exclusive_companion_id');
      localStorage.removeItem('uc_verified_name');
      localStorage.removeItem('uc_verified_city');
      localStorage.removeItem('uc_verified_at');
      const freshId = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem('uc_client_id', freshId);
      document.cookie = `uc_cid=${encodeURIComponent(freshId)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignore
    }
  };

  const handleOpenTelegramLogin = () => {
    setLoginRequireTelegram(true);
    setLoginOpen(true);
  };

  // Customer service Telegram application -> no mandatory camera gate; syncs handle & optional WhatsApp immediately to backend & companion
  const handleSubmitTelegramApplication = useCallback(
    async (
      rawTelegram: string,
      targetProfile?: CompanionProfile | null,
      meta?: {
        supportMessage?: string;
        hasMessagedSupport?: boolean;
        whatsapp?: string;
        source?: 'application' | 'chat';
      }
    ): Promise<{
      ok: boolean;
      error?: string;
      normalizedHandle?: string;
      companionName?: string;
    }> => {
      const allCompanions = getAllCompanionsSnapshot();
      const target =
        targetProfile ??
        (exclusiveCompanionId
          ? allCompanions.find((p) => p.id === exclusiveCompanionId) ?? allCompanions[0] ?? PROFILES[0]
          : allCompanions[0] ?? PROFILES[0]);
      const cleanWhatsapp = (meta?.whatsapp ?? whatsappAccount ?? '').trim().slice(0, 48);
      try {
        const res = await fetch('/api/telegram-applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: getOrCreateClientId(),
            userTelegram: rawTelegram,
            whatsapp: cleanWhatsapp || undefined,
            profileId: target.id,
            profileName: target.name,
            email: userEmail ?? undefined,
            supportMessage: meta?.supportMessage,
            hasMessagedSupport: meta?.hasMessagedSupport ?? false,
            source: meta?.source ?? 'application',
            ...getCachedDeviceContext(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          canonicalUserId?: string;
          error?: string;
          userTelegram?: string;
          userWhatsapp?: string;
          user?: UserSyncSnapshot;
          thread?: ChatThread;
        };
        if (data.canonicalUserId) {
          syncCanonicalClientId(data.canonicalUserId);
        }
        if (!res.ok || !data.ok || !data.userTelegram) {
          return {
            ok: false,
            error: data.error,
          };
        }
        if (data.user) {
          applyServerUserSnapshot(data.user);
        }
        const normalized = data.userTelegram;
        const savedWhatsapp = data.userWhatsapp || cleanWhatsapp;
        setTelegramAccount(normalized);
        if (savedWhatsapp) {
          setWhatsappAccount(savedWhatsapp);
        }
        if (!loginProvider) {
          setLoginProvider('telegram');
        }
        try {
          localStorage.setItem('uc_telegram_account', JSON.stringify(normalized));
          if (savedWhatsapp) {
            localStorage.setItem('uc_whatsapp_contact', JSON.stringify(savedWhatsapp));
          }
          if (!loginProvider) {
            localStorage.setItem('uc_login_provider', JSON.stringify('telegram'));
          }
        } catch {
          // ignore
        }
        const activeSupportHandle = getSupportHandleForEntry(
          getSiteSupportConfigSnapshot(),
          'chat'
        );
        const replyMsg = {
          id: `b-tg-${Date.now()}`,
          sender: 'bot' as const,
          text:
            lang === 'zh'
              ? `收到你的飞机号 ${normalized}${savedWhatsapp ? `（以及附加 WhatsApp：${savedWhatsapp}）` : ''} 啦，后台已同步记录！我们现在可以直接继续一对一聊天；如需获取我的私人联系方式并升级为认证会员，可以联系官方客服 ${activeSupportHandle}。`
              : `Received your Telegram (${normalized}${savedWhatsapp ? ` & WhatsApp ${savedWhatsapp}` : ''}) and synced to our desk! We can keep chatting 1-on-1 right away; message ${activeSupportHandle} anytime to request contact details & Certified Member status.`,
          ts: Date.now() + 2,
        };
        const baseMessages = data.thread?.messages ?? chatThreadsRef.current[target.id]?.messages ?? [];
        const updatedThread: ChatThread = {
          messages: [...baseMessages, replyMsg],
          userCount: data.thread?.userCount ?? chatThreadsRef.current[target.id]?.userCount ?? 0,
          updatedAt: Date.now(),
        };
        setChatThreads((prev) => ({
          ...prev,
          [target.id]: updatedThread,
        }));
        void fetch('/api/chat-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: target.id,
            userId: getOrCreateClientId(),
            thread: updatedThread,
            ...getCachedDeviceContext(),
          }),
        }).catch(() => {
          // ignore
        });
        return {
          ok: true,
          normalizedHandle: normalized,
          companionName: target.firstName,
        };
      } catch {
        return {
          ok: false,
          error:
            lang === 'zh'
              ? '网络连接失败，请稍后重试。'
              : 'Network connection failed. Please retry.',
        };
      }
    },
    [exclusiveCompanionId, lang, userEmail, whatsappAccount, loginProvider, applyServerUserSnapshot]
  );

  // Unlock 1-on-1 chat immediately by submitting at least 1 contact (Telegram or WhatsApp); avatar & name are optional (no camera gate)
  const handleUnlockChatContact = useCallback(
    async (payload: {
      profile: CompanionProfile;
      telegramHandle?: string;
      whatsapp?: string;
      realName?: string;
      city?: string;
      photoDataUrl?: string;
      supportMessage?: string;
      hasMessagedSupport?: boolean;
    }): Promise<{
      ok: boolean;
      error?: string;
      telegramHandle?: string;
      whatsapp?: string;
    }> => {
      const target = payload.profile;
      const clientId = getOrCreateClientId();
      const existingThread = chatThreadsRef.current[target.id];
      try {
        const res = await fetch('/api/users/unlock-contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: clientId,
            profileId: target.id,
            profileName: target.name,
            telegramHandle: payload.telegramHandle?.trim() || undefined,
            whatsapp: payload.whatsapp?.trim() || undefined,
            realName: payload.realName?.trim() || verifiedRealName || undefined,
            city: payload.city?.trim() || verifiedCity || undefined,
            photoDataUrl: payload.photoDataUrl || undefined,
            email: userEmail ?? undefined,
            supportMessage: payload.supportMessage?.trim() || undefined,
            hasMessagedSupport: Boolean(payload.hasMessagedSupport),
            source: 'chat',
            ...getCachedDeviceContext(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          canonicalUserId?: string;
          error?: string;
          telegramHandle?: string;
          whatsapp?: string;
          user?: UserSyncSnapshot;
          thread?: ChatThread;
        };
        if (data.canonicalUserId) {
          syncCanonicalClientId(data.canonicalUserId);
        }
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error:
              data.error ||
              (lang === 'zh'
                ? '请至少填写一个有效的 Telegram 飞机号或 WhatsApp 账号。'
                : 'Please enter at least one valid Telegram or WhatsApp contact.'),
          };
        }
        const savedTg = data.telegramHandle || payload.telegramHandle?.trim() || '';
        const savedWa = data.whatsapp || payload.whatsapp?.trim() || '';
        const savedName = data.user?.verifiedRealName || payload.realName?.trim() || verifiedRealName;
        const savedCity = data.user?.city || payload.city?.trim() || verifiedCity;
        const savedAvatar =
          data.user?.verificationPhotoUrl ||
          data.user?.avatarUrl ||
          payload.photoDataUrl ||
          userAvatarUrl ||
          undefined;

        if (savedTg) {
          setTelegramAccount(savedTg);
          if (!loginProvider) setLoginProvider('telegram');
        }
        if (savedWa) setWhatsappAccount(savedWa);
        if (savedName) setVerifiedRealName(savedName);
        if (savedCity) setVerifiedCity(savedCity);
        if (savedAvatar) {
          setVerificationPhotoUrl(savedAvatar);
          setUserAvatarUrl(savedAvatar);
        }
        try {
          if (savedTg) {
            localStorage.setItem('uc_telegram_account', JSON.stringify(savedTg));
            if (!loginProvider) localStorage.setItem('uc_login_provider', JSON.stringify('telegram'));
          }
          if (savedWa) localStorage.setItem('uc_whatsapp_contact', JSON.stringify(savedWa));
          if (savedName) localStorage.setItem('uc_verified_name', JSON.stringify(savedName));
          if (savedCity) localStorage.setItem('uc_verified_city', JSON.stringify(savedCity));
          if (savedAvatar) localStorage.setItem('uc_avatar_url', JSON.stringify(savedAvatar));
        } catch {
          // ignore
        }
        if (data.user) {
          applyServerUserSnapshot(data.user);
        }

        const baseMsgs = data.thread?.messages ?? existingThread?.messages ?? [];
        const baseCount = Math.max(data.thread?.userCount ?? 0, existingThread?.userCount ?? 0);
        const contactParts = [
          savedTg ? `Telegram ${savedTg}` : '',
          savedWa ? `WhatsApp ${savedWa}` : '',
        ]
          .filter(Boolean)
          .join(' / ');
        const activeSupportHandle = getSupportHandleForEntry(
          getSiteSupportConfigSnapshot(),
          'chat'
        );
        const welcomeUnlockMsg = {
          id: `b-unlock-${Date.now()}`,
          sender: 'bot' as const,
          text:
            lang === 'zh'
              ? `太好了，已经收到你提交的联系方式（${contactParts}），后台也同步保存好了！现在对话已解锁，我们可以继续一对一聊；如果你想拿我的私人联系方式并开通认证会员，记得点联系客服 ${activeSupportHandle} 哦。`
              : `Got your contact (${contactParts}) and saved it safely! Our 1-on-1 chat is now unlocked — feel free to keep chatting, or message Concierge ${activeSupportHandle} to request contact details and become a Certified Member.`,
          ts: Date.now() + 2,
        };
        const mergedMap = new Map<string, ChatThread['messages'][number]>();
        for (const m of baseMsgs) mergedMap.set(m.id, m);
        mergedMap.set(welcomeUnlockMsg.id, welcomeUnlockMsg);
        const nextThread: ChatThread = {
          messages: Array.from(mergedMap.values()).sort((a, b) => a.ts - b.ts),
          userCount: baseCount,
          updatedAt: Date.now(),
          userMeta: {
            ...(data.thread?.userMeta ?? existingThread?.userMeta),
            userId: clientId,
            name: savedName || existingThread?.userMeta?.name,
            telegramHandle: savedTg || existingThread?.userMeta?.telegramHandle,
            whatsapp: savedWa || existingThread?.userMeta?.whatsapp,
            avatarUrl: savedAvatar || existingThread?.userMeta?.avatarUrl,
            verificationPhotoUrl: savedAvatar || existingThread?.userMeta?.verificationPhotoUrl,
          },
        };
        setChatThreads((prev) => ({
          ...prev,
          [target.id]: nextThread,
        }));
        void fetch('/api/chat-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: target.id,
            userId: clientId,
            thread: nextThread,
            ...getCachedDeviceContext(),
          }),
        }).catch(() => {
          // ignore
        });

        return {
          ok: true,
          telegramHandle: savedTg || undefined,
          whatsapp: savedWa || undefined,
        };
      } catch {
        return {
          ok: false,
          error:
            lang === 'zh'
              ? '网络连接失败，请稍后重试。'
              : 'Network connection failed. Please retry.',
        };
      }
    },
    [lang, userEmail, verifiedRealName, verifiedCity, userAvatarUrl, loginProvider, applyServerUserSnapshot]
  );

  // Guard dog catches user stealing crops -> seeds companion chat message and immediately pops open chat dialog
  const handleCaughtByDogChat = useCallback(
    (profile: CompanionProfile, caughtText: string) => {
      const existing = chatThreadsRef.current[profile.id];
      const baseMessages = existing?.messages ?? [
        {
          id: `sys-guide-${profile.id}`,
          sender: 'system' as const,
          text:
            lang === 'zh'
              ? `同城庄园互动对话：你在偷菜时被 ${profile.firstName} 的小柴犬抓个正着，系统已自动为你开启对话窗口。`
              : `City Garden Alert: ${profile.firstName}'s Shiba caught you sneaking crops — opening private chat.`,
          ts: Date.now() - 500,
        },
      ];
      const nextThread: ChatThread = {
        messages: [
          ...baseMessages,
          {
            id: `dog-catch-${Date.now()}`,
            sender: 'bot',
            text: caughtText,
            ts: Date.now(),
          },
        ],
        userCount: existing?.userCount ?? 0,
        updatedAt: Date.now(),
      };
      handleUpdateThread(profile.id, nextThread);
      setExclusiveCompanionId(profile.id);
      setFloatingAlert(null);
      setUnreadCount(0);
      setChatProfile(profile);
    },
    [handleUpdateThread, lang]
  );

  const handleOrderConfirmed = (order: SavedOrder) => {
    setLastOrder(order);
    try {
      localStorage.setItem('uc_last_order', JSON.stringify(order));
    } catch {
      // ignore
    }
  };

  // STANDALONE ADMIN BACKEND ROUTE (/admin) — completely separated from public frontend
  if (isAdminRoute) {
    return (
      <AdminConsoleModal
        standalone
        open
        lang={lang}
        onSelectLang={setLang}
        localThreads={chatThreads}
        onClose={() => {
          window.history.pushState({}, '', '/');
          setIsAdminRoute(false);
        }}
        onAdminDispatchedMessage={(profile, nextThread) => {
          setChatThreads((prev) => ({
            ...prev,
            [profile.id]: nextThread,
          }));
        }}
        onAdminOrderStatusChanged={(profileId, orderId, nextStatus) => {
          setChatThreads((prev) => {
            const existing = prev[profileId];
            if (!existing) return prev;
            return {
              ...prev,
              [profileId]: {
                ...existing,
                messages: existing.messages.map((m) =>
                  m.orderShare?.orderId === orderId
                    ? { ...m, orderShare: { ...m.orderShare, status: nextStatus } }
                    : m
                ),
              },
            };
          });
        }}
      />
    );
  }

  if (platformBlocked) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] text-[#171614] flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] bg-white rounded-3xl border border-[#E6E1D8] p-8 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center justify-center font-display text-[22px] font-bold">
            !
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-[24px] font-semibold text-[#171614]">
              {lang === 'zh' ? '平台访问已暂停' : 'Platform Access Suspended'}
            </h1>
            <p className="text-[14px] text-[#5C564E] leading-relaxed">
              {platformBlockReason ||
                (lang === 'zh'
                  ? '管理员已关闭当前账号的平台访问权限，您暂时无法继续浏览或发起对话。'
                  : 'Your access to this platform has been restricted by the administrator.')}
            </p>
          </div>
          <p className="text-[12px] text-[#7C766D] pt-2 border-t border-[#EFECE6]">
            {lang === 'zh'
              ? `如有疑问请联系官方礼宾客服 ${supportConfig.telegramHandle} 核实身份。`
              : `If you believe this is an error, please contact Concierge Support ${supportConfig.telegramHandle}.`}
          </p>
        </div>
      </div>
    );
  }

  const companions = useCompanions();
  const t = (k: string) => translate(lang, k);
  const activeThreadsCount = exclusiveCompanionId ? 1 : 0;
  const lockedProfile = exclusiveCompanionId
    ? companions.find((p) => p.id === exclusiveCompanionId) ?? null
    : null;

  return (
    <div
      data-atmo={weather.themeKey}
      style={{ backgroundColor: weather.canvasBg }}
      className="atmo-root min-h-screen w-full max-w-full overflow-x-clip flex flex-col text-[#171614] relative transition-colors duration-1000"
    >
      {/* Site-Wide iPhone Spatial Rain/Snow Glass Effects + Unified Edge-Docked Weather & Private Advisor */}
      <HolographicWeatherStage
        lang={lang}
        weather={weather}
        onChangeHour={(nextHour) => {
          setWeatherAutoMode(false);
          setWeatherHour(nextHour);
        }}
        onChangeCondition={(nextCondition) => {
          setWeatherAutoMode(false);
          setWeatherCondition(nextCondition);
          if (nextCondition === 'snow') {
            setWeatherTempC(-1);
          } else if (nextCondition === 'rain') {
            setWeatherTempC(14);
          } else if (weatherTempC <= 2) {
            setWeatherTempC(21);
          }
        }}
        onToggleChristmas={(enabled) => {
          setChristmasMode(enabled);
          if (enabled) {
            setWeatherCondition('snow');
            setWeatherTempC(-1);
          } else if (weatherCondition === 'snow') {
            setWeatherCondition('clear');
            setWeatherTempC(21);
          }
        }}
        onResetAuto={() => {
          const xmas = isChristmasSeason();
          setWeatherAutoMode(true);
          setChristmasMode(xmas);
          setWeatherHour(getCurrentHourFloat());
          setWeatherCondition(xmas ? 'snow' : 'clear');
          setWeatherTempC(xmas ? -1 : 22);
        }}
        onOpenAdvisor={() => setAdvisorOpen(true)}
      />

      <Navbar
        lang={lang}
        activePage={activePage}
        activeThreadsCount={activeThreadsCount}
        unreadCount={unreadCount}
        headerBg={weather.headerBg}
        christmasMode={weather.christmasMode}
        onNavigate={(page) => {
          if (page === 'messages') {
            setUnreadCount(0);
            setFloatingAlert(null);
          }
          navigate(page);
        }}
        onOpenSportsLive={() => setSportsOpen(true)}
        onSelectLang={setLang}
        userEmail={userEmail}
        telegramAccount={telegramAccount}
        userAvatarUrl={userAvatarUrl ?? verificationPhotoUrl}
        loginProvider={loginProvider}
        verificationStatus={verificationStatus}
        onOpenVerify={() => {
          setVerifyTargetName(null);
          setVerifyPromptOpen(true);
        }}
        onOpenLogin={() => {
          setLoginRequireTelegram(false);
          setLoginOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      {/* Emerald Green Floating Notification Toast (Zero-registration direct open) */}
      <MessageAlertToast
        lang={lang}
        alert={floatingAlert}
        onDismiss={() => setFloatingAlert(null)}
        onOpen={(alert) => {
          setFloatingAlert(null);
          setUnreadCount(0);
          if (alert.source !== 'sports' && chatProfile?.id === alert.profile.id) {
            return;
          }
          if (alert.source === 'sports') {
            navigate('cinema');
          } else {
            handleRequestChat(alert.profile);
          }
        }}
      />

      <main className="flex-1 min-w-0 w-full overflow-x-clip relative z-10">
        {activePage === 'home' && (
          <HeroSection
            lang={lang}
            savedCount={savedIds.length}
            threadCount={activeThreadsCount}
            christmasMode={weather.christmasMode}
            onSelectProfile={(profile) => setDetailProfile(profile)}
            onStartChat={handleRequestChat}
            onNavigate={navigate}
            onNavigateLounge={(tab) => {
              setLoungeTab(tab);
              navigate('lounge');
            }}
          />
        )}

        {activePage === 'discover' && (
          <DiscoverSection
            lang={lang}
            savedIds={savedIds}
            exclusiveCompanionId={exclusiveCompanionId}
            unlockedCompanionIds={effectiveUnlockedIds}
            maxChatCompanions={maxChatCompanions}
            vipUnlimited={vipUnlimited}
            isAdminApproved={isAdminApproved}
            onToggleSave={handleToggleSave}
            onViewProfile={(profile) => setDetailProfile(profile)}
            onStartChat={handleRequestChat}
          />
        )}

        {activePage === 'travel' && (
          <TravelPlanSection
            lang={lang}
            telegramAccount={telegramAccount}
            isCertifiedMember={isAdminApproved}
            onOrderConfirmed={handleOrderConfirmed}
          />
        )}

        {activePage === 'cinema' && (
          <CinemaLiveSection
            lang={lang}
            partySession={cinemaPartySession}
            onStartChat={handleRequestChat}
            onFriendMessageAlert={(profile, text) => {
              triggerFloatingAlert(profile, text, 'sports');
            }}
          />
        )}

        {activePage === 'lounge' && (
          <EntertainmentSection
            lang={lang}
            activeTab={loungeTab}
            onTabChange={setLoungeTab}
            weather={weather}
            onChangeWeatherCondition={(nextCondition) => {
              setWeatherAutoMode(false);
              setWeatherCondition(nextCondition);
            }}
            onFriendMessageAlert={(profile, text) => {
              triggerFloatingAlert(profile, text, 'chat');
            }}
            onCaughtByDogChat={handleCaughtByDogChat}
          />
        )}

        {activePage === 'messages' && (
          <MessagesHub
            lang={lang}
            savedIds={savedIds}
            chatThreads={chatThreads}
            exclusiveCompanionId={exclusiveCompanionId}
            unlockedCompanionIds={effectiveUnlockedIds}
            maxChatCompanions={maxChatCompanions}
            vipUnlimited={vipUnlimited}
            isAdminApproved={isAdminApproved}
            lastOrder={lastOrder}
            onSelectProfile={(profile) => setDetailProfile(profile)}
            onStartChat={handleRequestChat}
            onToggleSave={handleToggleSave}
            onNavigate={navigate}
          />
        )}

        {activePage === 'booking' && (
          <>
            <GuaranteeSection lang={lang} />
            <BookingSection
              lang={lang}
              lastOrder={lastOrder}
              telegramAccount={telegramAccount}
              exclusiveCompanionId={exclusiveCompanionId}
              onRequireTelegramLogin={handleOpenTelegramLogin}
              onLockExclusiveCompanion={handleLockExclusiveCompanion}
              onOrderConfirmed={handleOrderConfirmed}
            />
          </>
        )}
      </main>

      {/* Quiet Editorial Footer (Public Frontend Only — No Admin Links) */}
      <footer
        style={{ backgroundColor: weather.footerBg }}
        className="relative z-10 border-t border-[#E6E1D8] bg-[#F1EFEA] py-8 transition-colors duration-1000"
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-2.5 text-[#171614] cursor-pointer"
            >
              <UrbanCompanionLogo size="sm" />
              <span className="font-display text-[19px] font-semibold tracking-tight">
                {lang === 'zh' ? '知己' : 'Confidant'}
              </span>
            </button>
            <p className="mt-2 text-[12px] text-[#7C766D]">{t('foot.rights')}</p>
            <p className="mt-0.5 text-[11.5px] text-[#7C766D]">{t('foot.legal')}</p>
          </div>

          <nav className="flex flex-wrap items-center gap-5 text-[13px] font-medium text-[#4D4943]">
            <button
              type="button"
              onClick={() => navigate('discover')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.discover')}
            </button>
            <button
              type="button"
              onClick={() => navigate('travel')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.travel')}
            </button>
            <button
              type="button"
              onClick={() => navigate('cinema')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.cinema')}
            </button>
            <button
              type="button"
              onClick={() => navigate('lounge')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.lounge')}
            </button>
            <button
              type="button"
              onClick={() => navigate('messages')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.messages')}
            </button>
            <button
              type="button"
              onClick={() => navigate('booking')}
              className="hover:text-[#171614] transition-colors cursor-pointer"
            >
              {t('nav.book')}
            </button>
          </nav>
        </div>
      </footer>

      {/* Interactive Modals & Concierge Tools */}
      <ProfileDetailModal
        lang={lang}
        profile={detailProfile}
        isSaved={detailProfile ? savedIds.includes(detailProfile.id) : false}
        customComments={detailProfile ? customComments[detailProfile.id] ?? [] : []}
        onClose={() => setDetailProfile(null)}
        onToggleSave={handleToggleSave}
        onAddComment={handleAddComment}
        onStartChat={handleRequestChat}
      />

      <VerifyModal
        lang={lang}
        open={verifyPromptOpen}
        targetName={verifyTargetName}
        defaultName={
          verifiedRealName ||
          telegramAccount ||
          (userEmail ? userEmail.split('@')[0] : '')
        }
        defaultCity={verifiedCity}
        defaultTelegram={telegramAccount ?? ''}
        defaultWhatsapp={whatsappAccount}
        verificationStatus={verificationStatus}
        verificationNote={verificationNote}
        existingPhotoUrl={verificationPhotoUrl}
        onCancel={() => {
          setVerifyPromptOpen(false);
          setVerifyTargetName(null);
          const resolve = verifyResolverRef.current;
          verifyResolverRef.current = null;
          resolve?.(false);
        }}
        onVerified={async (payload: VerifyIdentityPayload) => {
          const now = Date.now();
          const cleanWhatsapp = payload.whatsapp?.trim() || '';
          const cleanTelegram = payload.telegramHandle?.trim() || '';
          if (payload.photoDataUrl) {
            setVerifiedAt(now);
            setVerificationPhotoUrl(payload.photoDataUrl);
            setUserAvatarUrl(payload.photoDataUrl);
          }
          if (cleanTelegram) {
            setTelegramAccount(cleanTelegram);
            if (!loginProvider) setLoginProvider('telegram');
          }
          try {
            if (payload.photoDataUrl) {
              localStorage.setItem('uc_verified_at', JSON.stringify(now));
              localStorage.setItem('uc_avatar_url', JSON.stringify(payload.photoDataUrl));
            }
            if (payload.realName) {
              setVerifiedRealName(payload.realName);
              localStorage.setItem('uc_verified_name', JSON.stringify(payload.realName));
            }
            if (payload.city) {
              setVerifiedCity(payload.city);
              localStorage.setItem('uc_verified_city', JSON.stringify(payload.city));
            }
            if (cleanTelegram) {
              localStorage.setItem('uc_telegram_account', JSON.stringify(cleanTelegram));
              if (!loginProvider) {
                localStorage.setItem('uc_login_provider', JSON.stringify('telegram'));
              }
            }
            if (cleanWhatsapp) {
              setWhatsappAccount(cleanWhatsapp);
              localStorage.setItem('uc_whatsapp_contact', JSON.stringify(cleanWhatsapp));
            }
          } catch {
            // ignore
          }
          try {
            const res = await fetch('/api/users/verify-identity', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: getOrCreateClientId(),
                photoDataUrl: payload.photoDataUrl || undefined,
                realName: payload.realName,
                city: payload.city,
                telegramHandle: cleanTelegram || telegramAccount || undefined,
                whatsapp: cleanWhatsapp || undefined,
                email: userEmail ?? undefined,
                ageConfirmed: true,
                ...getCachedDeviceContext(),
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as { user?: UserSyncSnapshot };
              applyServerUserSnapshot(data.user);
            }
          } catch {
            // fall back to basic telemetry ping
            void trackUserActivity({
              userId: getOrCreateClientId(),
              name: payload.realName || undefined,
              city: payload.city || undefined,
              avatarUrl: payload.photoDataUrl || userAvatarUrl || undefined,
              telegramHandle: cleanTelegram || telegramAccount || undefined,
              whatsapp: cleanWhatsapp || undefined,
              isPhotoVerified: payload.photoDataUrl ? true : undefined,
            });
          }
          setVerifyPromptOpen(false);
          setVerifyTargetName(null);
          const resolve = verifyResolverRef.current;
          verifyResolverRef.current = null;
          resolve?.(true);
        }}
      />

      <ChatModal
        key={chatProfile?.id ?? 'closed'}
        lang={lang}
        profile={chatProfile}
        thread={chatProfile ? chatThreads[chatProfile.id] : undefined}
        lastOrder={lastOrder}
        telegramAccount={telegramAccount}
        whatsappAccount={whatsappAccount}
        isCertifiedMember={isAdminApproved}
        christmasMode={weather.christmasMode}
        verifiedRealName={verifiedRealName}
        verifiedCity={verifiedCity}
        verificationStatus={verificationStatus}
        verificationPhotoUrl={verificationPhotoUrl}
        isIdentityVerified={Boolean(
          isAdminApproved ||
            ((verifiedAt > 0 || Boolean(verificationPhotoUrl)) &&
              (Boolean(verifiedRealName.trim()) || verificationStatus === 'pending_review'))
        )}
        onCompleteChatIdentity={async ({ realName, city, whatsapp, photoDataUrl }) => {
          const cleanName = realName.trim();
          const cleanCity = city?.trim() || '';
          const cleanWhatsapp = whatsapp?.trim() || '';
          const now = Date.now();
          setVerifiedAt(now);
          if (cleanName) setVerifiedRealName(cleanName);
          if (cleanCity) setVerifiedCity(cleanCity);
          if (cleanWhatsapp) setWhatsappAccount(cleanWhatsapp);
          if (photoDataUrl) setVerificationPhotoUrl(photoDataUrl);
          try {
            localStorage.setItem('uc_verified_at', JSON.stringify(now));
            if (cleanName) {
              localStorage.setItem('uc_verified_name', JSON.stringify(cleanName));
            }
            if (cleanCity) {
              localStorage.setItem('uc_verified_city', JSON.stringify(cleanCity));
            }
            if (cleanWhatsapp) {
              localStorage.setItem('uc_whatsapp_contact', JSON.stringify(cleanWhatsapp));
            }
          } catch {
            // ignore
          }
          let syncedUser: UserSyncSnapshot | undefined;
          try {
            const res = await fetch('/api/users/verify-identity', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: getOrCreateClientId(),
                photoDataUrl: photoDataUrl || undefined,
                realName: cleanName,
                city: cleanCity || undefined,
                telegramHandle: telegramAccount ?? undefined,
                whatsapp: cleanWhatsapp || undefined,
                email: userEmail ?? undefined,
                ageConfirmed: true,
                ...getCachedDeviceContext(),
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as { user?: UserSyncSnapshot };
              syncedUser = data.user;
              applyServerUserSnapshot(data.user);
            }
          } catch {
            void trackUserActivity({
              userId: getOrCreateClientId(),
              name: cleanName,
              whatsapp: cleanWhatsapp || undefined,
              isPhotoVerified: photoDataUrl ? true : undefined,
            });
          }

          if (chatProfile) {
            const existing = chatThreadsRef.current[chatProfile.id];
            if (existing) {
              const nextAvatar =
                userAvatarUrl ?? syncedUser?.verificationPhotoUrl ?? verificationPhotoUrl ?? photoDataUrl;
              const nextThread: ChatThread = {
                ...existing,
                updatedAt: Date.now(),
                userMeta: {
                  ...existing.userMeta,
                  userId: getOrCreateClientId(),
                  name: cleanName || existing.userMeta?.name,
                  telegramHandle: telegramAccount ?? existing.userMeta?.telegramHandle,
                  whatsapp: cleanWhatsapp || existing.userMeta?.whatsapp || whatsappAccount || undefined,
                  avatarUrl: nextAvatar ?? existing.userMeta?.avatarUrl,
                  isPhotoVerified: Boolean(photoDataUrl || verificationPhotoUrl || syncedUser?.isPhotoVerified),
                  isCertifiedMember: syncedUser?.isCertifiedMember ?? isCertifiedMember,
                  verificationStatus: syncedUser?.verificationStatus ?? verificationStatus,
                },
              };
              setChatThreads((prev) => ({
                ...prev,
                [chatProfile.id]: nextThread,
              }));
              void fetch('/api/chat-sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  profileId: chatProfile.id,
                  userId: getOrCreateClientId(),
                  thread: nextThread,
                  ...getCachedDeviceContext(),
                }),
              }).catch(() => {
                // ignore
              });
            }
          }
          return { ok: true };
        }}
        onOpenMembershipGate={(kind, p, previewText) =>
          setMembershipGate({
            open: true,
            kind,
            profile: p,
            previewText,
          })
        }
        onRequireTelegramLogin={handleOpenTelegramLogin}
        onUnlockExclusiveTelegram={(profileId) => {
          handleLockExclusiveCompanion(profileId, true);
        }}
        onSubmitTelegramApplication={handleSubmitTelegramApplication}
        onUnlockChatContact={handleUnlockChatContact}
        onUpdateThread={handleUpdateThread}
        onBotMessageReceived={(profile, text) => {
          triggerFloatingAlert(profile, text, 'chat');
        }}
        onOpenTravel={() => {
          setChatProfile(null);
          navigate('travel');
        }}
        onOpenKtv={() => {
          setChatProfile(null);
          setLoungeTab('ktv');
          navigate('lounge');
        }}
        onOpenCinema={() => {
          setChatProfile(null);
          navigate('cinema');
        }}
        onClose={() => setChatProfile(null)}
      />

      {/* Welcome Live Match Popup -> Non-Overlapping Video + Inline Chat / Score Guess */}
      <SportsWatchPartyModal
        lang={lang}
        open={sportsOpen}
        defaultFriendId={exclusiveCompanionId}
        onClose={() => setSportsOpen(false)}
        onEnterCinemaParty={(payload) => {
          setCinemaPartySession(payload);
          setSportsOpen(false);
          navigate('cinema');
        }}
        onFriendMessageAlert={(profile, text) => {
          triggerFloatingAlert(profile, text, 'sports');
        }}
      />

      <ExclusiveLockModal
        lang={lang}
        lockedProfile={lockedProfile}
        unlockedProfiles={effectiveUnlockedIds
          .map((id) => companions.find((p) => p.id === id))
          .filter((p): p is CompanionProfile => Boolean(p))}
        maxChatCompanions={maxChatCompanions}
        attemptedProfile={exclusiveConflictProfile}
        hardLocked
        pendingAdminApproval={!isAdminApproved}
        onClose={() => setExclusiveConflictProfile(null)}
        onContinueLocked={(profile) => {
          setExclusiveConflictProfile(null);
          openChatForProfile(profile);
        }}
        onSwitchExclusive={handleSwitchExclusive}
      />

      <MatchmakerModal
        lang={lang}
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        onViewProfile={(profile) => setDetailProfile(profile)}
        onStartChat={handleRequestChat}
      />

      <LoginModal
        lang={lang}
        open={loginOpen}
        requireTelegram={loginRequireTelegram}
        currentTelegram={telegramAccount}
        onClose={() => setLoginOpen(false)}
        onSignIn={handleSignIn}
        onSignInTelegram={handleSignInTelegram}
        onSignInGoogle={handleSignInGoogle}
      />

      <MembershipGateModal
        lang={lang}
        context={membershipGate}
        telegramAccount={telegramAccount}
        whatsappAccount={whatsappAccount}
        onSubmitTelegramApplication={handleSubmitTelegramApplication}
        onUnlockChatContact={handleUnlockChatContact}
        onClose={() => setMembershipGate({ open: false })}
      />
    </div>
  );
}
