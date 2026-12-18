/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { isValidLang, pickLang, translate, type Lang } from './data/i18n';
import { PROFILES, type CompanionProfile, type ProfileComment } from './data/profiles';
import type { AppPage, ChatThread, EntertainmentTab, SavedOrder } from './types';
import { refreshCompanionOverrides } from './lib/companionOverrides';
import { getOrCreateClientId, trackUserActivity } from './lib/clientTelemetry';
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
import { VerifyModal } from './components/VerifyModal';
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
const VERIFY_TTL_MS = 60 * 60 * 1000; // 1 hour validity per photo verification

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
    return p === '/admin' || p.startsWith('/admin/') || h === '#admin' || h === '#/admin';
  } catch {
    return false;
  }
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(detectAdminRoute);

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('uc_lang');
      return isValidLang(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const [activePage, setActivePage] = useState<AppPage>(pageFromHash);
  const [loungeTab, setLoungeTab] = useState<EntertainmentTab>('ktv');

  const [userEmail, setUserEmail] = useState<string | null>(() =>
    readStorage<string | null>('uc_member_email', null)
  );
  const [telegramAccount, setTelegramAccount] = useState<string | null>(() =>
    readStorage<string | null>('uc_telegram_account', null)
  );
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStorage<string[]>('uc_saved_ids', [])
  );
  const [customComments, setCustomComments] = useState<Record<string, ProfileComment[]>>(() =>
    readStorage<Record<string, ProfileComment[]>>('uc_comments', {})
  );
  const [chatThreads, setChatThreads] = useState<Record<string, ChatThread>>(() => {
    const raw = readStorage<Record<string, ChatThread>>('uc_chat_threads', {});
    const cleaned: Record<string, ChatThread> = {};
    for (const [pid, thread] of Object.entries(raw)) {
      if (!thread || !Array.isArray(thread.messages)) continue;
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

  // Active modals & verification flow (valid for 1 hour per photo)
  const [detailProfile, setDetailProfile] = useState<CompanionProfile | null>(null);
  const [chatProfile, setChatProfile] = useState<CompanionProfile | null>(null);
  const [pendingChatProfile, setPendingChatProfile] = useState<CompanionProfile | null>(null);
  const [verifiedAt, setVerifiedAt] = useState<number>(() =>
    readStorage<number>('uc_verified_at', 0)
  );
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRequireTelegram, setLoginRequireTelegram] = useState(false);

  // Pop up YouTube Live Match + Watch-Together Invite ~5s after entering the public site
  const [sportsOpen, setSportsOpen] = useState<boolean>(false);
  const [welcomeSportsShown, setWelcomeSportsShown] = useState<boolean>(false);
  const [cinemaPartySession, setCinemaPartySession] = useState<CinemaPartyPayload | null>(null);

  // Floating Green Notification Toast with Avatar (messages, likes, KTV duet, movie invite)
  const [floatingAlert, setFloatingAlert] = useState<FloatingMessageAlert | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [membershipGate, setMembershipGate] = useState<MembershipGateContext>({ open: false });
  const alertTimerRef = useRef<number | null>(null);
  const staggerIndexRef = useRef(0);
  const chatThreadsRef = useRef(chatThreads);
  chatThreadsRef.current = chatThreads;

  // Member certification flag (defaults to false until activated via concierge customer service or admin console)
  const [isCertifiedMember, setIsCertifiedMember] = useState<boolean>(() =>
    readStorage<boolean>('uc_certified_member', false)
  );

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

  useEffect(() => {
    void refreshCompanionOverrides();
    if (isAdminRoute) return;
    const totalMsgs = Object.values(chatThreadsRef.current).reduce(
      (sum, th) => sum + (th?.userCount ?? 0),
      0
    );
    void trackUserActivity({
      userId: getOrCreateClientId(),
      email: userEmail,
      telegramHandle: telegramAccount,
      lang,
      isPhotoVerified: verifiedAt > 0,
      messagesSent: totalMsgs,
      pageViewsDelta: 1,
    }).then((u) => {
      if (typeof u?.isCertifiedMember === 'boolean') {
        setIsCertifiedMember(u.isCertifiedMember);
        try {
          localStorage.setItem('uc_certified_member', JSON.stringify(u.isCertifiedMember));
        } catch {
          // ignore
        }
      }
    });
  }, [isAdminRoute]);

  useEffect(() => {
    void refreshCompanionOverrides();
    if (isAdminRoute) return;
    const totalMsgs = Object.values(chatThreadsRef.current).reduce(
      (sum, th) => sum + (th?.userCount ?? 0),
      0
    );
    void trackUserActivity({
      userId: getOrCreateClientId(),
      email: userEmail,
      telegramHandle: telegramAccount,
      lang,
      isPhotoVerified: verifiedAt > 0,
      messagesSent: totalMsgs,
      pageViewsDelta: 1,
    }).then((u) => {
      if (typeof u?.isCertifiedMember === 'boolean') {
        setIsCertifiedMember(u.isCertifiedMember);
        try {
          localStorage.setItem('uc_certified_member', JSON.stringify(u.isCertifiedMember));
        } catch {
          // ignore
        }
      }
    });
  }, [isAdminRoute]);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
    };
  }, []);

  // Show Live Sports Match + Watch-Together Invite popup ~5 seconds after entering the site
  useEffect(() => {
    if (isAdminRoute || welcomeSportsShown) return;
    const timer = window.setTimeout(() => {
      setWelcomeSportsShown(true);
      setSportsOpen(true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isAdminRoute, welcomeSportsShown]);

  // Staggered social notifications every ~30 seconds (never bursting all at once):
  // Cycles across likes, KTV singing team invites, movie watch invites, and messages
  useEffect(() => {
    if (isAdminRoute || !welcomeSportsShown) return;

    const dispatchNextStaggeredAlert = () => {
      if (sportsOpen || chatProfile || membershipGate.open) return;
      const featured = PROFILES.filter((p) => p.featured);
      const step = staggerIndexRef.current;
      staggerIndexRef.current += 1;

      const sender = featured[step % featured.length] ?? PROFILES[0];
      const kinds: NotificationKind[] = ['like', 'ktv', 'cinema', 'message'];
      const kind = kinds[step % kinds.length];

      const body = pickLang(lang, {
        en:
          kind === 'like'
            ? 'Liked your profile & City Garden updates ❤️'
            : kind === 'ktv'
              ? 'Invited you to a KTV Singing Team 🎤: "Care to join a duet?"'
              : kind === 'cinema'
                ? 'Invited you to Watch a Movie Together 🎬: "Join tonight\'s screening?"'
                : 'Sent a new message 💬: "Up for a quiet café or gallery chat this weekend?"',
        zh:
          kind === 'like'
            ? '赞了你的个人主页与同城庄园动态 ❤️'
            : kind === 'ktv'
              ? '发来 KTV 唱歌组队邀请 🎤：「点好了伴奏，一起来对唱一首吗？」'
              : kind === 'cinema'
                ? '发来看电影同步邀请 🎬：「今晚经典浪漫电影放映厅，一起看吗？」'
                : '发来一条新消息 💬：「周末想约美术馆或咖啡馆聊聊，有时间吗？」',
        ko:
          kind === 'like'
            ? '회원님의 프로필과 시티 가든 소식에 좋아요를 눌렀습니다 ❤️'
            : kind === 'ktv'
              ? 'KTV 노래 팀 초대를 보냈습니다 🎤: "함께 듀엣 부르실래요?"'
              : kind === 'cinema'
                ? '함께 영화 보기 초대를 보냈습니다 🎬: "오늘 밤 상영관 함께 보실래요?"'
                : '새 메시지를 보냈습니다 💬: "주말에 조용한 카페나 갤러리 어떠세요?"',
        ja:
          kind === 'like'
            ? 'プロフィールとシティガーデンの投稿にいいねしました ❤️'
            : kind === 'ktv'
              ? 'KTVデュエット招待が届きました 🎤：「一緒に一曲歌いませんか？」'
              : kind === 'cinema'
                ? '映画同時視聴の招待が届きました 🎬：「今夜のシネマ、一緒に観ませんか？」'
                : '新しいメッセージ 💬：「週末にカフェやギャラリーでお話ししませんか？」',
        fr:
          kind === 'like'
            ? 'A aimé votre profil et votre Jardin Urbain ❤️'
            : kind === 'ktv'
              ? 'Vous invite en duo KTV 🎤 : « On chante ensemble ? »'
              : kind === 'cinema'
                ? 'Vous invite au Cinéma Live 🎬 : « On regarde le film ce soir ? »'
                : 'Nouveau message 💬 : « Un café ou une galerie ce week-end ? »',
      });
      triggerFloatingAlert(sender, body, kind === 'cinema' ? 'sports' : 'chat', kind);
    };

    const interval = window.setInterval(dispatchNextStaggeredAlert, 30000);
    return () => window.clearInterval(interval);
  }, [
    isAdminRoute,
    welcomeSportsShown,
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
        const res = await fetch(`/api/chat-sync/${encodeURIComponent(watchedId)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { thread?: ChatThread | null };
        const serverThread = data.thread;
        if (!serverThread || !Array.isArray(serverThread.messages)) return;

        const localThread = chatThreadsRef.current[watchedId];
        const localLen = localThread?.messages.length ?? 0;
        const localLatestId = localThread?.messages[localLen - 1]?.id;
        const serverLen = serverThread.messages.length;
        const serverLatest = serverThread.messages[serverLen - 1];

        if (serverLen > localLen || (serverLatest && serverLatest.id !== localLatestId && serverThread.updatedAt > (localThread?.updatedAt ?? 0))) {
          setChatThreads((prev) => ({
            ...prev,
            [watchedId]: serverThread,
          }));
          if (serverLatest && serverLatest.sender === 'bot' && serverLatest.id.startsWith('adm-')) {
            const p = PROFILES.find((item) => item.id === watchedId);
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
      void poll();
    }, 5000);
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
      localStorage.setItem('uc_chat_threads', JSON.stringify(chatThreads));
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

  const handleUpdateThread = useCallback((profileId: string, nextThread: ChatThread) => {
    setChatThreads((prev) => {
      const updatedMap = {
        ...prev,
        [profileId]: nextThread,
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
      body: JSON.stringify({ profileId, thread: nextThread }),
    }).catch(() => {
      // ignore offline sync error
    });
  }, []);

  const handleLockExclusiveCompanion = useCallback((profileId: string, hardLock = false) => {
    setExclusiveCompanionId((prev) => prev ?? profileId);
    if (hardLock) {
      setExclusiveHardLocked(true);
    }
  }, []);

  const isVerificationFresh = () => verifiedAt > 0 && Date.now() - verifiedAt < VERIFY_TTL_MS;

  const openChatForProfile = (profile: CompanionProfile) => {
    setExclusiveCompanionId(profile.id);
    setFloatingAlert(null);
    setUnreadCount(0);
    if (isVerificationFresh()) {
      setChatProfile(profile);
    } else {
      setPendingChatProfile(profile);
    }
  };

  const handleRequestChat = (profile: CompanionProfile) => {
    if (exclusiveCompanionId && exclusiveCompanionId !== profile.id) {
      setExclusiveConflictProfile(profile);
      return;
    }
    openChatForProfile(profile);
  };

  const handleSwitchExclusive = (nextProfile: CompanionProfile) => {
    if (exclusiveHardLocked) return;
    setChatThreads({});
    setExclusiveCompanionId(nextProfile.id);
    setExclusiveConflictProfile(null);
    openChatForProfile(nextProfile);
  };

  const handleSignIn = (email: string) => {
    setUserEmail(email);
    try {
      localStorage.setItem('uc_member_email', JSON.stringify(email));
    } catch {
      // ignore
    }
    void trackUserActivity({
      userId: getOrCreateClientId(),
      email,
    });
  };

  const handleSignInTelegram = (handle: string) => {
    setTelegramAccount(handle);
    if (!userEmail) {
      setUserEmail(handle);
    }
    try {
      localStorage.setItem('uc_telegram_account', JSON.stringify(handle));
      if (!userEmail) {
        localStorage.setItem('uc_member_email', JSON.stringify(handle));
      }
    } catch {
      // ignore
    }
    void trackUserActivity({
      userId: getOrCreateClientId(),
      telegramHandle: handle,
      email: userEmail || handle,
    });
  };

  const handleSignOut = () => {
    setUserEmail(null);
    setTelegramAccount(null);
    try {
      localStorage.removeItem('uc_member_email');
      localStorage.removeItem('uc_telegram_account');
    } catch {
      // ignore
    }
  };

  const handleOpenTelegramLogin = () => {
    setLoginRequireTelegram(true);
    setLoginOpen(true);
  };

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
          window.location.href = '/';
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

  const t = (k: string) => translate(lang, k);
  const activeThreadsCount = exclusiveCompanionId ? 1 : 0;
  const lockedProfile = exclusiveCompanionId
    ? PROFILES.find((p) => p.id === exclusiveCompanionId) ?? null
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#171614]">
      <Navbar
        lang={lang}
        activePage={activePage}
        activeThreadsCount={activeThreadsCount}
        unreadCount={unreadCount}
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
        onOpenLogin={() => {
          setLoginRequireTelegram(false);
          setLoginOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      {/* Emerald Green Floating Notification Toast (Clicking requires Certified Membership) */}
      <MessageAlertToast
        lang={lang}
        alert={floatingAlert}
        onDismiss={() => setFloatingAlert(null)}
        onOpen={(alert) => {
          setFloatingAlert(null);
          setUnreadCount(0);
          if (!isCertifiedMember) {
            setMembershipGate({
              open: true,
              kind: alert.kind ?? (alert.source === 'sports' ? 'cinema' : 'message'),
              profile: alert.profile,
              previewText: alert.text,
            });
            return;
          }
          if (alert.source === 'sports') {
            navigate('cinema');
          } else {
            handleRequestChat(alert.profile);
          }
        }}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <HeroSection
            lang={lang}
            savedCount={savedIds.length}
            threadCount={activeThreadsCount}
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
            onToggleSave={handleToggleSave}
            onViewProfile={(profile) => setDetailProfile(profile)}
            onStartChat={handleRequestChat}
          />
        )}

        {activePage === 'travel' && (
          <TravelPlanSection
            lang={lang}
            telegramAccount={telegramAccount}
            isCertifiedMember={isCertifiedMember}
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
            onFriendMessageAlert={(profile, text) => {
              triggerFloatingAlert(profile, text, 'chat');
            }}
          />
        )}

        {activePage === 'messages' && (
          <MessagesHub
            lang={lang}
            savedIds={savedIds}
            chatThreads={chatThreads}
            exclusiveCompanionId={exclusiveCompanionId}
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
      <footer className="border-t border-[#E6E1D8] bg-[#F1EFEA] py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-2.5 text-[#171614] cursor-pointer"
            >
              <UrbanCompanionLogo size="sm" />
              <span className="font-display text-[19px] font-semibold tracking-tight">
                City Life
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
        open={Boolean(pendingChatProfile)}
        onCancel={() => setPendingChatProfile(null)}
        onVerified={() => {
          const now = Date.now();
          setVerifiedAt(now);
          try {
            localStorage.setItem('uc_verified_at', JSON.stringify(now));
          } catch {
            // ignore
          }
          void trackUserActivity({
            userId: getOrCreateClientId(),
            isPhotoVerified: true,
          });
          if (pendingChatProfile) {
            setExclusiveCompanionId(pendingChatProfile.id);
            setChatProfile(pendingChatProfile);
            setPendingChatProfile(null);
          }
        }}
      />

      <ChatModal
        lang={lang}
        profile={chatProfile}
        thread={chatProfile ? chatThreads[chatProfile.id] : undefined}
        lastOrder={lastOrder}
        telegramAccount={telegramAccount}
        isCertifiedMember={isCertifiedMember}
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
        onUpdateThread={handleUpdateThread}
        onBotMessageReceived={(profile, text) => {
          triggerFloatingAlert(profile, text, 'chat');
        }}
        onOpenTravel={() => {
          setChatProfile(null);
          navigate('travel');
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
        attemptedProfile={exclusiveConflictProfile}
        hardLocked={exclusiveHardLocked}
        onClose={() => setExclusiveConflictProfile(null)}
        onContinueLocked={(profile) => {
          setExclusiveConflictProfile(null);
          openChatForProfile(profile);
        }}
        onSwitchExclusive={handleSwitchExclusive}
      />

      <MatchmakerModal
        lang={lang}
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
      />

      <MembershipGateModal
        lang={lang}
        context={membershipGate}
        onClose={() => setMembershipGate({ open: false })}
      />
    </div>
  );
}
