import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Flame,
  Flower2,
  Gift,
  Heart,
  Lock,
  MapPin,
  Plane,
  Send,
  ShieldAlert,
  Store,
  Tag,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../data/i18n';
import {
  profileAbout,
  profileJob,
  profileTags,
  type CompanionProfile,
} from '../data/profiles';
import type {
  ChatMessage,
  ChatThread,
  SavedOrder,
  ShareOrderCategory,
  ShareOrderMode,
  SharedOrderCardData,
} from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { InterestsDrawer } from './InterestsDrawer';
import { TelegramLogo } from './BrandLogos';
import { ChatOrderShareSheet } from './ChatOrderShareSheet';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { getOrCreateClientId } from '../lib/clientTelemetry';

interface ChatModalProps {
  lang: Lang;
  profile: CompanionProfile | null;
  thread: ChatThread | undefined;
  lastOrder: SavedOrder | null;
  telegramAccount: string | null;
  isCertifiedMember?: boolean;
  onOpenMembershipGate?: (
    kind: 'partner_chat' | 'message',
    profile: CompanionProfile,
    previewText: string
  ) => void;
  onRequireTelegramLogin: () => void;
  onUnlockExclusiveTelegram: (profileId: string) => void;
  onUpdateThread: (profileId: string, nextThread: ChatThread) => void;
  onBotMessageReceived?: (profile: CompanionProfile, text: string) => void;
  onOpenTravel: () => void;
  onClose: () => void;
}

const GATE_LIMIT = 5;

function generateLocalReply(
  text: string,
  profile: CompanionProfile,
  lang: Lang
): string {
  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(lang, k, vars);
  const lower = text.toLowerCase();
  const has = (word: string) => lower.includes(word);

  if (has('name') || has('who') || has('名字') || has('你是') || has('是谁')) {
    return t('kb.name', { name: profile.firstName });
  }
  if (has('age') || has('old') || has('年龄') || has('几岁')) {
    return t('kb.age');
  }
  if (has('job') || has('work') || has('职业') || has('工作') || has('做什么')) {
    return t('kb.job', { job: profileJob(profile, lang) });
  }
  if (has('city') || has('where') || has('live') || has('城市') || has('在哪') || has('哪里')) {
    return t('kb.city', { city: profile.city, state: profile.state });
  }
  if (has('hobby') || has('interest') || has('like') || has('爱好') || has('喜欢') || has('兴趣')) {
    return t('kb.hobby', { tags: profileTags(profile, lang).slice(0, 3).join(' · ') });
  }
  if (has('about') || has('yourself') || has('介绍') || has('你自己')) {
    return t('kb.about', { about: profileAbout(profile, lang) });
  }
  if (has('trip') || has('travel') || has('旅行') || has('旅游') || has('去哪')) {
    return t('kb.travel');
  }

  const pool =
    lang === 'zh'
      ? [
          '跟我说说你这周过得怎么样吧？',
          '听起来很舒服，你平时在城里最喜欢去哪里坐坐？',
          '和你聊天挺轻松的，我们可以约一个安静的咖啡馆或美食餐厅，费用一起买单也很自在。',
          '你理想中的周末下午是什么样的？',
        ]
      : [
          'Tell me a bit about how your week has been going.',
          'That sounds lovely — what neighborhood or café do you usually gravitate toward?',
          'I enjoy this pace of conversation. A quiet gallery afternoon or shared tasting dinner sounds ideal.',
          'What does a restorative weekend look like for you?',
        ];
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateOrderShareReply(
  card: SharedOrderCardData,
  profile: CompanionProfile,
  lang: Lang
): string {
  const title = lang === 'zh' ? card.titleZh : card.titleEn;
  const isGift = card.mode === 'gift' || !card.splitBill;

  if (card.category === 'flower') {
    const shopPrefix = card.provider ? `（${card.provider}）` : '';
    return lang === 'zh'
      ? `天哪，收到你从花店${shopPrefix}挑的「${title}」太惊喜啦！花束品味真好，联系礼宾 @Wendy990031 帮我们安排 8 折同城鲜花专送吧～`
      : `Oh, thank you for choosing "${title}"${card.provider ? ` from ${card.provider}` : ''}! Such wonderful taste — let's confirm same-day 20% OFF florist delivery with @Wendy990031.`;
  }
  if (card.category === 'gift') {
    return lang === 'zh'
      ? `哇，谢谢你赠送的「${title}」！你眼光真好，我很喜欢这份心意，确认后记得联系礼宾客服 @Wendy990031 安排 8 折配送哦～`
      : `Thank you so much for gifting "${title}"! That is so thoughtful — let's confirm with @Wendy990031 for our 20% OFF studio dispatch.`;
  }
  if (card.category === 'flight') {
    return lang === 'zh'
      ? `收到你发来的机票订单「${title}」（${card.dateLabel}）啦！${isGift ? '谢谢你的贴心安排' : '我们一起买单很轻松'}，联系平台客服 @Wendy990031 锁定 8 折行程吧，落地那天我去接你。`
      : `Saw your flight share "${title}" (${card.dateLabel})! ${isGift ? 'So thoughtful of you' : 'Splitting together feels great'} — let's finalize the 20% rate with @Wendy990031.`;
  }
  if (card.category === 'hotel') {
    return lang === 'zh'
      ? `这家「${title}」氛围太赞了！${isGift ? '谢谢你的款待' : '费用我们一起分担很舒服'}，让礼宾 @Wendy990031 帮我们办 8 折入住吧。`
      : `"${title}" is such a chic stay in ${profile.city}! Let's have @Wendy990031 lock in our 20% OFF suite.`;
  }
  return lang === 'zh'
    ? `看到你发来的美食订单「${title}」了！${isGift ? '谢谢你请客赠送，太有心啦' : '我们一起买单正好试试这家主厨菜'}，我已经开始期待这次约会了！`
    : `Just saw your dining order "${title}"! ${isGift ? 'Thank you for treating me' : 'Splitting dinner together sounds perfect'} — I am already looking forward to it!`;
}

export function ChatModal({
  lang,
  profile,
  thread,
  lastOrder,
  telegramAccount,
  isCertifiedMember = false,
  onOpenMembershipGate,
  onRequireTelegramLogin,
  onUnlockExclusiveTelegram,
  onUpdateThread,
  onBotMessageReceived,
  onOpenTravel,
  onClose,
}: ChatModalProps) {
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  // Contact exchange gate
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [contactInput, setContactInput] = useState('');
  const [gateFeedback, setGateFeedback] = useState('');

  // Full-screen Interests drawer & Order Share Sheet
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareCategory, setShareCategory] = useState<ShareOrderCategory>('restaurant');
  const [shareMode, setShareMode] = useState<ShareOrderMode>('gift');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(lang, k, vars);

  // Seed initial system-framed dual-conversation guide if no thread exists yet
  useEffect(() => {
    if (!profile) return;
    if (!thread) {
      const topTags = profileTags(profile, lang).slice(0, 2).join(' · ');
      const systemGuide =
        lang === 'zh'
          ? `系统双人对话设定：已为您与 ${profile.firstName} 开启专属 1 对 1 对话窗口（共同兴趣：${topTags}）。系统推荐双方围绕美食餐饮、艺术旅行或影音休闲开启礼貌交流；找另一半深度对接与会员权限均由官方客服协助安排。`
          : `System Conversation Setup: A private 1-on-1 space is ready for you and ${profile.firstName} (shared tags: ${topTags}). Start naturally around dining, art, or travel; verified chat & partner matchmaking are coordinated via Concierge Support.`;
      onUpdateThread(profile.id, {
        messages: [
          {
            id: `sys-guide-${profile.id}`,
            sender: 'system',
            text: systemGuide,
            ts: Date.now(),
          },
        ],
        userCount: 0,
        updatedAt: Date.now(),
      });
    }
    setInput('');
    setTyping(false);
    setShowLeaveForm(false);
    setContactInput('');
    setGateFeedback('');
    setInterestsOpen(false);
    setShareSheetOpen(false);
  }, [profile?.id]);

  useEffect(() => {
    if (!profile) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shareSheetOpen) {
          setShareSheetOpen(false);
        } else if (!interestsOpen) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [profile, interestsOpen, shareSheetOpen, onClose]);

  const messages: ChatMessage[] = thread?.messages ?? [];
  const userCount = thread?.userCount ?? 0;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, typing, userCount]);

  if (!profile) return null;

  const gateReached = userCount >= GATE_LIMIT;
  const remaining = Math.max(0, GATE_LIMIT - userCount);

  const persistOrderToBackend = async (card: SharedOrderCardData) => {
    try {
      await fetch('/api/chat-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...card,
          userId: getOrCreateClientId(),
          profileId: profile.id,
          profileName: profile.name,
          userTelegram: telegramAccount ?? undefined,
        }),
      });
    } catch {
      // keep local chat seamless even if offline
    }
  };

  const sendText = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || gateReached || typing) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: cleaned,
      ts: Date.now(),
    };
    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;

    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    setInput('');
    setTyping(true);

    let replyText = '';
    try {
      const endpoint = (localStorage.getItem('uc_bot_endpoint') || '').trim();
      const key = (localStorage.getItem('uc_bot_key') || '').trim();
      const enabled = localStorage.getItem('uc_bot_enabled') !== '0';

      if (enabled && endpoint && /^https?:\/\//.test(endpoint)) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (key) headers.Authorization = `Bearer ${key}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            profile_id: profile.id,
            name: profile.name,
            message: cleaned,
            lang,
            ts: Date.now(),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          replyText = data.reply || data.message || data.content || data.text || '';
        }
      }
    } catch {
      replyText = '';
    }

    if (!isCertifiedMember) {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      setTyping(false);
      const gateMsg: ChatMessage = {
        id: `sys-chat-gate-${Date.now()}`,
        sender: 'system',
        text:
          lang === 'zh'
            ? `暂未认证会员：您发送的消息已记录，但当前账号尚未开通认证会员权限。找另一半聊天与 1 对 1 专属对话均需联系官方客服 @Wendy990031 开通对接。`
            : `Unverified Member: Your message is saved, but verified membership is required. Partner chat & 1-on-1 conversations must be activated through Support (@Wendy990031).`,
        ts: Date.now(),
      };
      onUpdateThread(profile.id, {
        messages: [...nextMessages, gateMsg],
        userCount: nextCount,
        updatedAt: Date.now(),
      });
      onOpenMembershipGate?.(
        'partner_chat',
        profile,
        lang === 'zh'
          ? `暂未认证会员，与 ${profile.firstName} 私聊或找另一半需联系客服 @Wendy990031 对接开通。`
          : `Unverified member — partner chat with ${profile.firstName} requires Support (@Wendy990031).`
      );
      return;
    }

    if (!replyText) {
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      replyText = generateLocalReply(cleaned, profile, lang);
    }

    setTyping(false);
    const botMsg: ChatMessage = {
      id: `b-${Date.now()}`,
      sender: 'bot',
      text: replyText,
      ts: Date.now(),
    };
    onUpdateThread(profile.id, {
      messages: [...nextMessages, botMsg],
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(profile, replyText);
  };

  const sendOrderShare = async (card: SharedOrderCardData) => {
    if (typing) return;

    const cardWithStatus: SharedOrderCardData = {
      ...card,
      status: isCertifiedMember ? card.status : 'verification_required',
    };

    void persistOrderToBackend(cardWithStatus);

    const categoryPrefix =
      cardWithStatus.category === 'flower'
        ? lang === 'zh'
          ? '[鲜花赠送]'
          : '[Flower Gift]'
        : cardWithStatus.category === 'gift'
          ? lang === 'zh'
            ? '[赠送礼物]'
            : '[Gift Order]'
          : cardWithStatus.category === 'flight'
            ? lang === 'zh'
              ? '[机票订单]'
              : '[Flight Order]'
            : cardWithStatus.category === 'hotel'
              ? lang === 'zh'
                ? '[酒店订单]'
                : '[Hotel Order]'
              : cardWithStatus.mode === 'gift'
                ? lang === 'zh'
                  ? '[美食赠送]'
                  : '[Dining Gift]'
                : lang === 'zh'
                  ? '[美食订单]'
                  : '[Dining Order]';
    const cardTitle = lang === 'zh' ? cardWithStatus.titleZh : cardWithStatus.titleEn;

    const userMsg: ChatMessage = {
      id: `order-${Date.now()}`,
      sender: 'user',
      text: `${categoryPrefix} ${cardTitle} · $${cardWithStatus.discountedPrice}`,
      ts: Date.now(),
      orderShare: cardWithStatus,
    };

    const nextMessages = [...messages, userMsg];
    const nextCount = Math.min(GATE_LIMIT, userCount + 1);

    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    setTyping(true);

    await new Promise((resolve) => window.setTimeout(resolve, 480));
    setTyping(false);

    if (!isCertifiedMember) {
      const verifyNotice: ChatMessage = {
        id: `sys-verify-order-${Date.now()}`,
        sender: 'system',
        text:
          lang === 'zh'
            ? `订单需验证提醒：您发出的订单「${cardTitle}」（单号 ${cardWithStatus.orderNo}）显示【需要验证】。当前账号暂未认证会员，请联系官方客服 @Wendy990031 完成订单核验与会员权限开通。`
            : `Order Verification Required: Order "${cardTitle}" (${cardWithStatus.orderNo}) requires member verification. Please contact Support (@Wendy990031) to verify and activate.`,
        ts: Date.now(),
      };
      onUpdateThread(profile.id, {
        messages: [...nextMessages, verifyNotice],
        userCount: nextCount,
        updatedAt: Date.now(),
      });
      return;
    }

    const replyText = generateOrderShareReply(cardWithStatus, profile, lang);
    const botMsg: ChatMessage = {
      id: `b-order-${Date.now()}`,
      sender: 'bot',
      text: replyText,
      ts: Date.now(),
    };
    onUpdateThread(profile.id, {
      messages: [...nextMessages, botMsg],
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(profile, replyText);
  };

  // User accepts a companion-initiated "一起买单" order card (either AA Split or Full Gift)
  const handleRespondCompanionOrder = async (
    msgId: string,
    card: SharedOrderCardData,
    action: 'accepted_split' | 'accepted_full'
  ) => {
    const updatedMessages = messages.map((m) =>
      m.id === msgId && m.orderShare
        ? {
            ...m,
            orderShare: {
              ...m.orderShare,
              status: action,
              splitBill: action === 'accepted_split',
              mode: action === 'accepted_full' ? ('gift' as const) : ('split' as const),
            },
          }
        : m
    );

    const confirmText =
      action === 'accepted_split'
        ? lang === 'zh'
          ? `好呀！我已同意一起买单「${card.titleZh}」（8折 AA，每人约 $${Math.round(card.discountedPrice / 2)}），已同步平台后台。`
          : `Sounds great! I accepted splitting "${card.titleEn}" (20% OFF, ~$${Math.round(card.discountedPrice / 2)} each).`
        : lang === 'zh'
          ? `这家我来全额买单赠送给你吧！「${card.titleZh}」（平台 8 折 $${card.discountedPrice}），已同步平台客服确认。`
          : `My treat — I'll cover "${card.titleEn}" in full ($${card.discountedPrice} at 20% OFF)!`;

    const userConfirmMsg: ChatMessage = {
      id: `acc-${Date.now()}`,
      sender: 'user',
      text: confirmText,
      ts: Date.now(),
    };

    const withConfirm = [...updatedMessages, userConfirmMsg];
    onUpdateThread(profile.id, {
      messages: withConfirm,
      userCount,
      updatedAt: Date.now(),
    });

    try {
      await fetch(`/api/chat-orders/${encodeURIComponent(card.orderId)}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
    } catch {
      // ignore offline
    }

    setTyping(true);
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    const happyReply =
      action === 'accepted_split'
        ? lang === 'zh'
          ? `太棒了！那我们联系接待客服 @Wendy990031 锁定席位和 8 折账单，到时候见呀～`
          : `Awesome! Let's confirm our 20% OFF reservation with @Wendy990031 — can't wait!`
        : lang === 'zh'
          ? `谢谢你的大方和贴心！我已经联系礼宾 @Wendy990031 登记我们的美食约会啦～`
          : `You are so generous, thank you! Let's finalize the table with @Wendy990031.`;

    setTyping(false);
    onUpdateThread(profile.id, {
      messages: [
        ...withConfirm,
        {
          id: `b-acc-${Date.now()}`,
          sender: 'bot',
          text: happyReply,
          ts: Date.now(),
        },
      ],
      userCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(profile, happyReply);
  };

  const openSharePicker = (cat: ShareOrderCategory, mode: ShareOrderMode) => {
    setShareCategory(cat);
    setShareMode(mode);
    setShareSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(input);
  };

  const statusText = (status: SharedOrderCardData['status']) => {
    if (lang === 'zh') {
      switch (status) {
        case 'verification_required':
          return '需要会员验证 · 请联系客服核验';
        case 'accepted_split':
          return '已同意一起买单 (AA)';
        case 'accepted_full':
          return '已由男方全额买单';
        case 'confirmed':
          return '后台客服已确认接单';
        case 'paid':
          return '订单已支付完成';
        default:
          return isCertifiedMember ? '待确认 · 平台 8 折' : '需要会员验证 · 暂未认证';
      }
    }
    switch (status) {
      case 'verification_required':
        return 'Verification Required · Contact Support';
      case 'accepted_split':
        return 'Agreed to Split (50/50)';
      case 'accepted_full':
        return 'Covered in Full';
      case 'confirmed':
        return 'Confirmed by Concierge';
      case 'paid':
        return 'Paid & Scheduled';
      default:
        return isCertifiedMember ? 'Pending · 20% OFF' : 'Verification Required';
    }
  };

  return (
    <>
      {/* TRUE FULL-SCREEN CHAT OVERLAY */}
      <div
        className="fixed inset-0 z-50 flex flex-col bg-[#F8F7F4]"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={sheetStyle}
          className="w-full h-[100dvh] bg-[#F8F7F4] overflow-hidden flex flex-col animate-modal-in relative"
        >
          {/* Swipe-Down Drag Handle + Chat Header */}
          <div
            {...handleProps}
            className="bg-[#171614] text-white px-3.5 sm:px-5 pt-2 pb-3 shrink-0 cursor-grab active:cursor-grabbing select-none"
          >
            <div className="flex flex-col items-center mb-2">
              <span className="w-12 h-1.5 rounded-full bg-white/30" />
              <span className="mt-1 text-[10px] text-white/45">
                {lang === 'zh' ? '向下滑动可隐藏对话窗口' : 'Swipe down to hide chat'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                aria-label={t('chat.back')}
                className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[12.5px] font-medium text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('chat.back')}</span>
              </button>

              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden shrink-0 border border-white/25">
                <EditorialPortrait profile={profile} compact className="w-full h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[15px] sm:text-[16px] font-semibold truncate">
                    {profile.name}
                  </h3>
                  <span className="hidden sm:inline text-[11px] font-medium text-[#B5A17E] whitespace-nowrap">
                    · {t('chat.relationship')}
                  </span>
                </div>
                <p className="text-[12px] text-white/65 truncate">
                  {profileJob(profile, lang)} · {profile.city}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close chat"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Interactive Flame Multiplier, 1-on-1 Exclusive Tag & Quick Actions Bar */}
          <div className="bg-[#23211E] text-white px-3.5 sm:px-5 py-2 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                key={userCount}
                className="inline-flex items-center gap-1 text-[12px] font-medium animate-flame-pop whitespace-nowrap shrink-0"
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    userCount > 0 ? 'text-[#FF7A38]' : 'text-white/50'
                  }`}
                  fill={userCount > 0 ? '#FF7A38' : 'none'}
                />
                <span className="text-white/80">{t('chat.flameLabel')}</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    userCount > 0 ? 'text-[#FFB37B]' : 'text-white/60'
                  }`}
                >
                  × {userCount}
                </span>
              </div>

              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#C5AE87] whitespace-nowrap shrink-0">
                <Lock className="w-3 h-3 shrink-0" />
                <span>{t('chat.exclusiveTag')}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('restaurant', 'split')}
                className="h-7.5 px-2.5 rounded-lg bg-[#8A7452]/28 hover:bg-[#8A7452]/45 border border-[#C5AE87]/40 text-[11.5px] font-semibold text-[#F0DFBE] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>{lang === 'zh' ? '一起吃饭 · 选餐厅' : 'Pick Restaurant'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInterestsOpen(true)}
                className="h-7.5 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-[11.5px] font-medium text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 text-[#E8B89A]" />
                <span>{t('chat.interestsBtn')}</span>
              </button>
            </div>
          </div>

          {/* Spacious Full-Screen Message Thread (Centered Column on Wide Displays) */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-5 bg-[#F8F7F4]"
          >
            <div className="max-w-[820px] mx-auto flex flex-col gap-3.5">
            {messages.map((m) => {
              if (m.orderShare) {
                const card = m.orderShare;
                const cardTitle = lang === 'zh' ? card.titleZh : card.titleEn;
                const cardSub = lang === 'zh' ? card.subtitleZh : card.subtitleEn;
                const isCompanionInvite = card.initiatedBy === 'companion' || m.sender === 'bot';
                const isGift = card.mode === 'gift';
                const isFlowerCard = card.category === 'flower';
                const CategoryIcon =
                  isFlowerCard
                    ? Flower2
                    : card.category === 'gift'
                      ? Gift
                      : card.category === 'flight'
                        ? Plane
                        : card.category === 'hotel'
                          ? Building2
                          : Utensils;

                const categoryHeading = isCompanionInvite
                  ? isFlowerCard
                    ? lang === 'zh'
                      ? `${profile.firstName} · 鲜花赠送`
                      : `${profile.firstName} · Flower Gift`
                    : card.category === 'restaurant'
                      ? lang === 'zh'
                        ? `${profile.firstName} · 一起吃饭邀请`
                        : `${profile.firstName} · Dinner Invite`
                      : lang === 'zh'
                        ? `${profile.firstName} · 行程共享邀请`
                        : `${profile.firstName} · Shared Plan`
                  : isFlowerCard
                    ? lang === 'zh'
                      ? `送花给 ${profile.firstName} · 鲜花花店`
                      : `Flowers for ${profile.firstName} · Florist`
                    : isGift
                      ? card.category === 'restaurant'
                        ? lang === 'zh'
                          ? `请 ${profile.firstName} 一起吃饭`
                          : `Dinner Treat for ${profile.firstName}`
                        : lang === 'zh'
                          ? `专属赠送给 ${profile.firstName}`
                          : `Gifted to ${profile.firstName}`
                      : card.category === 'restaurant'
                        ? lang === 'zh'
                          ? '一起吃饭邀请'
                          : 'Dine Together Invite'
                        : card.category === 'flight'
                          ? t('chat.shareCardFlight')
                          : card.category === 'hotel'
                            ? t('chat.shareCardHotel')
                            : t('chat.shareCardDining');

                const isResolved = card.status && card.status !== 'pending';

                return (
                  <div
                    key={m.id}
                    className={`w-[92%] max-w-[360px] rounded-2xl overflow-hidden border shadow-sm ${
                      isCompanionInvite
                        ? 'self-start border-[#10B981]/45 bg-white'
                        : isFlowerCard
                          ? 'self-end border-[#B06773]/50 bg-white'
                          : 'self-end border-[#8A7452]/50 bg-white'
                    }`}
                  >
                    {/* Voucher Header */}
                    <div
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-white ${
                        isCompanionInvite
                          ? 'bg-gradient-to-r from-[#065F46] to-[#047857]'
                          : isFlowerCard
                            ? 'bg-gradient-to-r from-[#8F4A56] to-[#B06773]'
                            : isGift
                              ? 'bg-gradient-to-r from-[#6F5B3E] to-[#8A7452]'
                              : 'bg-[#171614]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6.5 h-6.5 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                          <CategoryIcon className="w-3.5 h-3.5 text-white" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-white truncate">
                            {categoryHeading}
                          </p>
                          <p className="text-[10px] font-mono-tabular text-white/70 truncate">
                            {card.orderNo}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <Tag className="w-2.5 h-2.5" />
                        {t('chat.shareDiscountBadge')}
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        {card.image && (
                          <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#EFECE6] border border-[#E6E1D8] shrink-0">
                            <img
                              src={card.image}
                              alt={cardTitle}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          {isFlowerCard && card.provider && (
                            <p className="text-[11px] font-semibold text-[#8F4A56] inline-flex items-center gap-1 truncate max-w-full">
                              <Store className="w-3 h-3 shrink-0" />
                              <span className="truncate">{card.provider}</span>
                            </p>
                          )}
                          <p className="text-[14px] font-semibold text-[#171614] leading-snug line-clamp-2">
                            {cardTitle}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#6B655D] line-clamp-1">
                            {cardSub}
                          </p>
                        </div>
                      </div>

                      {/* City & Schedule */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5C564E] pt-1 border-t border-[#EFECE6]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#8A7452]" />
                          <span>{card.city}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <Calendar className="w-3 h-3 text-[#8A7452]" />
                          <span>{card.dateLabel}</span>
                        </span>
                      </div>

                      {/* Price & Mode Breakdown */}
                      <div className="p-2.5 rounded-xl bg-[#F8F6F1] border border-[#EAE3D7] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11.5px] font-semibold text-[#171614]">
                            {card.splitBill
                              ? t('chat.sharePerPerson', { price: card.perPersonPrice })
                              : isGift
                                ? lang === 'zh'
                                  ? '已选全额赠送（对方免付）'
                                  : 'Full Gift (Complimentary)'
                                : t('chat.shareFullTreat')}
                          </p>
                          <p
                            className={`mt-0.5 text-[10.5px] font-semibold inline-flex items-center gap-1 ${
                              card.status === 'verification_required' || (!isCertifiedMember && card.status === 'pending')
                                ? 'text-[#B45309]'
                                : isResolved
                                  ? 'text-[#059669]'
                                  : 'text-[#8A7452]'
                            }`}
                          >
                            {card.status === 'verification_required' || (!isCertifiedMember && card.status === 'pending') ? (
                              <ShieldAlert className="w-3 h-3 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            )}
                            <span>{statusText(card.status)}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-[10.5px] text-[#8D867B] line-through font-mono-tabular">
                            ${card.originalPrice}
                          </span>
                          <span className="block text-[16px] font-bold text-[#171614] font-mono-tabular leading-tight">
                            ${card.discountedPrice}
                          </span>
                        </div>
                      </div>

                      {(card.status === 'verification_required' ||
                        (!isCertifiedMember && card.status === 'pending')) && (
                        <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 flex items-center justify-between gap-2">
                          <p className="text-[11px] leading-snug text-[#92400E] font-medium">
                            {lang === 'zh'
                              ? '订单显示需要会员验证，请联系客服开通并核验。'
                              : 'Order requires member verification via Support.'}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenMembershipGate?.(
                                'partner_chat',
                                profile,
                                lang === 'zh'
                                  ? `订单「${cardTitle}」（${card.orderNo}）需要验证会员权限，请联系客服 @Wendy990031 核验开通。`
                                  : `Order "${cardTitle}" (${card.orderNo}) requires verification via Support @Wendy990031.`
                              )
                            }
                            className="h-7 px-2.5 rounded-lg bg-[#171614] text-white text-[10.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#2E2C28]"
                          >
                            {lang === 'zh' ? '去验证' : 'Verify'}
                          </button>
                        </div>
                      )}

                      {card.note && (
                        <p className="text-[12px] text-[#4D4943] bg-[#FAF9F6] px-2.5 py-1.5 rounded-lg border border-[#EFECE6] leading-relaxed">
                          “{card.note}”
                        </p>
                      )}

                      {/* Interactive Accept Buttons when Companion Sends a Dining / Shared Order */}
                      {isCompanionInvite && !isResolved ? (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={typing}
                            onClick={() =>
                              void handleRespondCompanionOrder(m.id, card, 'accepted_split')
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>
                              {card.category === 'restaurant'
                                ? lang === 'zh'
                                  ? '一起吃饭 (AA)'
                                  : 'Join · Split'
                                : lang === 'zh'
                                  ? '同意一起买单'
                                  : 'Split 50/50'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={typing}
                            onClick={() =>
                              void handleRespondCompanionOrder(m.id, card, 'accepted_full')
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#8A7452] hover:bg-[#766242] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>{lang === 'zh' ? '我来请客' : 'My Treat'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={onOpenTravel}
                            className="h-8.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white hover:border-[#171614] text-[11.5px] font-semibold text-[#171614] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {t('chat.shareOpenTravel')}
                          </button>
                          <a
                            href="https://t.me/Wendy990031"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8.5 px-2.5 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <TelegramLogo size="xs" />
                            <span className="truncate">{card.telegramHandle}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              if (m.sender === 'system') {
                const isVerifyCard =
                  m.id.startsWith('sys-verify-order-') || m.id.startsWith('sys-chat-gate-');
                return (
                  <div
                    key={m.id}
                    className={`mx-auto w-full max-w-[600px] p-4 rounded-2xl border space-y-2.5 ${
                      isVerifyCard
                        ? 'bg-[#FFFBEB] border-[#F59E0B]/45 text-[#78350F]'
                        : 'bg-[#F4EFE6] border-[#8A7452]/35 text-[#4D4943]'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold tracking-wider uppercase flex items-center gap-1.5 ${
                        isVerifyCard ? 'text-[#B45309]' : 'text-[#8A7452]'
                      }`}
                    >
                      {isVerifyCard && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {isVerifyCard
                          ? lang === 'zh'
                            ? '暂未认证会员 · 需要联系客服开通与核验'
                            : 'Verification Required · Contact Support'
                          : lang === 'zh'
                            ? '系统对话设定 · 双人专属通道'
                            : 'System Conversation Setup'}
                      </span>
                    </p>
                    <p className="text-[13px] leading-relaxed text-[#171614]">{m.text}</p>
                    {isVerifyCard && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenMembershipGate?.('partner_chat', profile, m.text)
                          }
                          className="h-8.5 px-3.5 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <TelegramLogo size="xs" />
                          <span>
                            {lang === 'zh'
                              ? '联系客服开通与验证 (@Wendy990031)'
                              : 'Verify via Concierge (@Wendy990031)'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  className={`max-w-[84%] px-4 py-3 rounded-2xl text-[14.5px] leading-relaxed ${
                    m.sender === 'user'
                      ? 'self-end bg-[#171614] text-white rounded-br-sm'
                      : 'self-start bg-white text-[#171614] border border-[#E6E1D8] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              );
            })}

            {typing && (
              <div className="self-start px-4 py-3.5 rounded-2xl rounded-bl-sm bg-white border border-[#E6E1D8] inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8A7452] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#8A7452] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#8A7452] typing-dot" />
              </div>
            )}
            </div>
          </div>

          {/* Exclusive Telegram Contact Exchange Gate after 5 messages */}
          {gateReached && (
            <div className="mx-3.5 my-2.5 p-3.5 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 shrink-0">
              <div className="flex items-center gap-2">
                <TelegramLogo size="xs" />
                <h4 className="text-[13.5px] font-semibold text-[#171614]">
                  {t('gate.title')}
                </h4>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-[#4D4943]">
                {t('gate.sub', { name: profile.firstName })}
              </p>

              {!telegramAccount ? (
                <button
                  type="button"
                  onClick={onRequireTelegramLogin}
                  className="mt-2.5 w-full h-9.5 px-4 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <TelegramLogo size="xs" />
                  <span>{t('gate.loginFirst')}</span>
                </button>
              ) : (
                <>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowLeaveForm(false);
                        onUnlockExclusiveTelegram(profile.id);
                        setGateFeedback(t('gate.seeResult', { name: profile.firstName }));
                      }}
                      className="flex-1 h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] font-semibold text-[#171614] hover:border-[#171614] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t('gate.see')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContactInput(telegramAccount);
                        setShowLeaveForm(true);
                        setGateFeedback('');
                      }}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t('gate.leave')}
                    </button>
                  </div>

                  {showLeaveForm && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = contactInput.trim() || telegramAccount;
                        if (!val) return;
                        onUnlockExclusiveTelegram(profile.id);
                        setGateFeedback(
                          t('gate.success', { tg: val, name: profile.firstName })
                        );
                        setShowLeaveForm(false);
                      }}
                      className="mt-2.5 flex gap-2"
                    >
                      <input
                        type="text"
                        value={contactInput}
                        onChange={(e) => setContactInput(e.target.value)}
                        placeholder={t('gate.contactPh')}
                        className="flex-1 h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                      />
                      <button
                        type="submit"
                        className="h-9.5 px-4 rounded-lg bg-[#171614] text-white text-[13px] font-semibold cursor-pointer"
                      >
                        {t('gate.submit')}
                      </button>
                    </form>
                  )}
                </>
              )}

              {gateFeedback && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-[12px] font-medium text-[#171614] leading-relaxed">
                    {gateFeedback}
                  </p>
                  <a
                    href="https://t.me/Wendy990031"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#26A5E4] hover:underline"
                  >
                    <TelegramLogo size="xs" />
                    <span>@Wendy990031</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Quick Order Share & Gift Strip (Food / Flowers / Gift / Hotel / Flight) */}
          <div className="px-3.5 sm:px-6 py-2 border-t border-[#EAE5DC] bg-[#F8F6F1] shrink-0">
            <div className="max-w-[820px] mx-auto flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              disabled={typing}
              onClick={() => openSharePicker('restaurant', 'split')}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#8A7452] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Utensils className="w-3.5 h-3.5 text-[#8A7452]" />
              <span>{lang === 'zh' ? '选餐厅一起吃饭' : 'Pick Restaurant'}</span>
            </button>
            <button
              type="button"
              disabled={typing}
              onClick={() => openSharePicker('flower', 'gift')}
              className="h-8 px-2.5 rounded-lg bg-[#FDF5F6] border border-[#E6CDD3] hover:border-[#8F4A56] text-[12px] font-semibold text-[#6E343F] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Flower2 className="w-3.5 h-3.5 text-[#8F4A56]" />
              <span>{lang === 'zh' ? '送花 · 选花店' : 'Send Flowers'}</span>
            </button>
            <button
              type="button"
              disabled={typing}
              onClick={() => openSharePicker('gift', 'gift')}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#8A7452] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5 text-[#8A7452]" />
              <span>{lang === 'zh' ? '赠送礼物' : 'Send Gift'}</span>
            </button>
            <button
              type="button"
              disabled={typing}
              onClick={() => openSharePicker('hotel', 'split')}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#8A7452] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-[#8A7452]" />
              <span>{t('chat.shareHotel')}</span>
            </button>
            <button
              type="button"
              disabled={typing}
              onClick={() => openSharePicker('flight', 'split')}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#8A7452] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Plane className="w-3.5 h-3.5 text-[#8A7452]" />
              <span>{t('chat.shareFlight')}</span>
            </button>
            </div>
          </div>

          {/* Composer */}
          <div className="px-3.5 sm:px-6 py-3 border-t border-[#E6E1D8] bg-white shrink-0">
            <div className="max-w-[820px] mx-auto">
            {!gateReached && userCount > 0 && (
              <p className="mb-1.5 text-[11px] text-[#7C766D] tabular-nums">
                {t('chat.remaining', { n: remaining })}
              </p>
            )}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                disabled={gateReached}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('chat.inputPh')}
                className="flex-1 h-11 px-4 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[14.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={gateReached || typing || !input.trim()}
                aria-label={t('chat.send')}
                className="h-11 px-4 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#2E2C28] transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{t('chat.send')}</span>
              </button>
            </form>
            </div>
          </div>

          {/* Pull-out Order Share Picker Sheet */}
          <ChatOrderShareSheet
            lang={lang}
            open={shareSheetOpen}
            initialCategory={shareCategory}
            initialMode={shareMode}
            profile={profile}
            lastOrder={lastOrder}
            onClose={() => setShareSheetOpen(false)}
            onSendOrder={(card) => {
              void sendOrderShare(card);
            }}
          />
        </div>
      </div>

      {/* Full-Screen Vertically Draggable Interests Drawer */}
      <InterestsDrawer
        lang={lang}
        open={interestsOpen}
        profile={profile}
        onClose={() => setInterestsOpen(false)}
        onAskInChat={(prompt) => {
          void sendText(prompt);
        }}
      />
    </>
  );
}
