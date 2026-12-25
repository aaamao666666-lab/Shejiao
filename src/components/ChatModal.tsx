import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  Copy,
  ExternalLink,
  Film,
  Flame,
  Flower2,
  Gift,
  Heart,
  ImagePlus,
  Keyboard,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Mic,
  Music,
  Pause,
  Plane,
  Play,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Tag,
  UserCheck,
  Users,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import {
  profileAbout,
  profileJob,
  profileTags,
  type CompanionProfile,
} from '../catalog/profiles';
import type {
  ActivityInviteData,
  ChatMessage,
  ChatThread,
  SavedOrder,
  ShareOrderCategory,
  ShareOrderMode,
  SharedOrderCardData,
  VerificationStatus,
  VoiceMessageData,
} from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { InterestsDrawer } from './InterestsDrawer';
import { TelegramLogo } from './BrandLogos';
import { ChatOrderShareSheet } from './ChatOrderShareSheet';
import { SantaClausEmblemSvg } from './ChristmasOrnaments';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import { getOrCreateClientId } from '../lib/clientTelemetry';
import {
  isValidLoggableTelegramHandle,
  normalizeTelegramHandle,
  normalizeWhatsappContact,
} from '../lib/telegramAuth';
import {
  getCompanionOverridesSnapshot,
  refreshCompanionOverrides,
  useCompanionOverrides,
} from '../lib/companionOverrides';
import {
  applyDynamicSupportHandle,
  buildTelegramUrl,
  buildWhatsappUrl,
  getActiveTelegramSupportLinks,
  getSiteSupportConfigSnapshot,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';

interface ChatModalProps {
  lang: Lang;
  profile: CompanionProfile | null;
  thread: ChatThread | undefined;
  lastOrder: SavedOrder | null;
  telegramAccount: string | null;
  whatsappAccount?: string;
  isCertifiedMember?: boolean;
  christmasMode?: boolean;
  verifiedRealName?: string;
  verifiedCity?: string;
  verificationStatus?: VerificationStatus;
  verificationPhotoUrl?: string;
  isIdentityVerified?: boolean;
  onCompleteChatIdentity?: (payload: {
    realName: string;
    city?: string;
    whatsapp?: string;
    photoDataUrl: string;
    method: 'camera' | 'upload';
  }) => Promise<{ ok: boolean; error?: string }>;
  onOpenMembershipGate?: (
    kind: 'partner_chat' | 'message',
    profile: CompanionProfile,
    previewText: string
  ) => void;
  onRequireTelegramLogin: () => void;
  onUnlockExclusiveTelegram: (profileId: string) => void;
  onSubmitTelegramApplication?: (
    userTelegram: string,
    profile: CompanionProfile,
    meta?: {
      supportMessage?: string;
      hasMessagedSupport?: boolean;
      whatsapp?: string;
      source?: 'application' | 'chat';
    }
  ) => Promise<{
    ok: boolean;
    error?: string;
    normalizedHandle?: string;
    replyText?: string;
    companionName?: string;
  }>;
  onUnlockChatContact?: (payload: {
    profile: CompanionProfile;
    telegramHandle?: string;
    whatsapp?: string;
    realName?: string;
    city?: string;
    photoDataUrl?: string;
    supportMessage?: string;
    hasMessagedSupport?: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    telegramHandle?: string;
    whatsapp?: string;
  }>;
  onUpdateThread: (profileId: string, nextThread: ChatThread) => void;
  onBotMessageReceived?: (profile: CompanionProfile, text: string) => void;
  onOpenTravel: () => void;
  onOpenKtv?: () => void;
  onOpenCinema?: () => void;
  onClose: () => void;
}

const GATE_LIMIT = 4;
const MAX_COMPANION_VOICE_REPLIES = 3;

const RHYTHM_PATTERNS: Array<Array<'voice' | 'text'>> = [
  ['voice', 'text', 'text', 'voice', 'text', 'voice'],
  ['text', 'voice', 'text', 'text', 'voice', 'text', 'voice'],
  ['voice', 'text', 'voice', 'text', 'text', 'voice'],
  ['text', 'text', 'voice', 'text', 'voice', 'text', 'voice'],
];

function getThreadRhythmPattern(profileId: string): Array<'voice' | 'text'> {
  const storageKey = `uc_rhythm_v1_${profileId}`;
  try {
    const saved = localStorage.getItem(storageKey);
    const parsedIdx = saved !== null ? Number(saved) : NaN;
    if (Number.isInteger(parsedIdx) && parsedIdx >= 0 && parsedIdx < RHYTHM_PATTERNS.length) {
      return RHYTHM_PATTERNS[parsedIdx];
    }
    const randomIdx = Math.floor(Math.random() * RHYTHM_PATTERNS.length);
    localStorage.setItem(storageKey, String(randomIdx));
    return RHYTHM_PATTERNS[randomIdx];
  } catch {
    const hash = profileId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return RHYTHM_PATTERNS[hash % RHYTHM_PATTERNS.length];
  }
}

function countBotVoiceMessages(msgs: ChatMessage[]): number {
  return msgs.filter((m) => m.sender === 'bot' && Boolean(m.voice)).length;
}

function countBotMessages(msgs: ChatMessage[]): number {
  return msgs.filter((m) => m.sender === 'bot').length;
}

function pickReplyIsVoice(
  profileId: string,
  botReplyIndex: number,
  currentBotVoices: number,
  voiceReplyEnabled: boolean
): boolean {
  if (!voiceReplyEnabled || currentBotVoices >= MAX_COMPANION_VOICE_REPLIES) {
    return false;
  }
  const pattern = getThreadRhythmPattern(profileId);
  if (botReplyIndex < pattern.length) {
    return pattern[botReplyIndex] === 'voice';
  }
  return false;
}

function getUsCityLocalHour(cityOrState: string): number {
  const s = (cityOrState || '').toLowerCase();
  let timeZone = 'America/New_York';
  if (/(santa monica|los angeles|san francisco|san diego|seattle|portland|california|oregon|washington)/.test(s)) {
    timeZone = 'America/Los_Angeles';
  } else if (/(aspen|denver|boulder|colorado)/.test(s)) {
    timeZone = 'America/Denver';
  } else if (/(chicago|austin|nashville|dallas|houston|illinois|texas|tennessee)/.test(s)) {
    timeZone = 'America/Chicago';
  }
  try {
    const h = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour12: false,
        hour: '2-digit',
      }).format(new Date())
    );
    return Number.isFinite(h) ? (h === 24 ? 0 : h) : 14;
  } catch {
    return 14;
  }
}

function detectReplyLang(text: string, fallbackLang: Lang): Lang {
  if (/[\u4e00-\u9fa5]/.test(text)) return 'zh';
  if (!/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/.test(text) && /[A-Za-z]{2,}/.test(text)) {
    return 'en';
  }
  return fallbackLang;
}

interface QuickReplySuggestion {
  id: string;
  category: 'greeting' | 'booking';
  label: string;
  text: string;
}

function getQuickReplySuggestions(
  profile: CompanionProfile,
  lang: Lang
): QuickReplySuggestion[] {
  return [
    {
      id: 'greet-hello',
      category: 'greeting',
      label: pickLang(lang, {
        en: 'Nice to meet you',
        zh: '礼貌问好 · 很高兴认识你',
        ko: '반갑습니다 · 인사',
        ja: 'はじめまして',
        fr: 'Ravi de vous rencontrer',
      }),
      text: pickLang(lang, {
        en: `Hello ${profile.firstName}, it is a pleasure to meet you. I hope your day is going well.`,
        zh: `你好 ${profile.firstName}，很高兴认识你，希望你今天心情愉快。`,
        ko: `안녕하세요 ${profile.firstName}님, 만나서 반갑습니다. 오늘 하루도 평안하시길 바랍니다.`,
        ja: `はじめまして、${profile.firstName}さん。お会いできて嬉しいです。素敵な一日をお過ごしですか？`,
        fr: `Bonjour ${profile.firstName}, ravi de faire votre connaissance. J'espère que vous passez une belle journée.`,
      }),
    },
    {
      id: 'greet-week',
      category: 'greeting',
      label: pickLang(lang, {
        en: 'How is your week?',
        zh: '关心近况 · 最近忙吗',
        ko: '이번 주 안부',
        ja: '今週のご様子',
        fr: 'Votre semaine',
      }),
      text: pickLang(lang, {
        en: `How has your week been in ${profile.city}? Have you been keeping busy lately?`,
        zh: `这周在 ${profile.city} 过得怎么样？平时工作忙不忙？`,
        ko: `요즘 ${profile.city}에서 어떻게 지내시나요? 많이 바쁘신가요?`,
        ja: `最近${profile.city}ではいかがお過ごしですか？お仕事はお忙しいですか？`,
        fr: `Comment se passe votre semaine à ${profile.city} ? Êtes-vous très occupée ces jours-ci ?`,
      }),
    },
    {
      id: 'greet-tea',
      category: 'greeting',
      label: pickLang(lang, {
        en: 'Coffee or afternoon tea?',
        zh: '邀请喝咖啡 / 下午茶',
        ko: '커피 한잔 여쭙기',
        ja: 'お茶のお誘い',
        fr: 'Café ou thé ?',
      }),
      text: pickLang(lang, {
        en: `Whenever you have a quiet moment, would you enjoy meeting for a coffee or afternoon tea?`,
        zh: `如果方便的话，改天想请你一起喝杯咖啡或下午茶，慢慢聊聊天，你觉得可以吗？`,
        ko: `시간 되실 때 편안하게 커피나 차 한잔 함께하실 수 있을까요?`,
        ja: `もしご都合がよろしければ、今度ゆっくりコーヒーかお茶をご一緒しませんか？`,
        fr: `Si vous avez un moment calme, aimeriez-vous prendre un café ou un thé ensemble ?`,
      }),
    },
    {
      id: 'book-availability',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Check availability',
        zh: '询问这周档期',
        ko: '이번 주 일정 문의',
        ja: '今週のご都合',
        fr: 'Vos disponibilités',
      }),
      text: pickLang(lang, {
        en: `May I politely ask when you might be available to meet this week, ${profile.firstName}? I can adjust to your schedule.`,
        zh: `请问 ${profile.firstName}，你这周哪天比较方便安排见面呢？我可以配合你的时间。`,
        ko: `${profile.firstName}님, 이번 주 중 언제쯤 편하실지 여쭤봐도 될까요? 일정에 맞춰보겠습니다.`,
        ja: `${profile.firstName}さん、今週ご都合の良い日はございますか？お時間に合わせられます。`,
        fr: `Puis-je vous demander quand vous seriez disponible cette semaine, ${profile.firstName} ? Je m'adapterai à vos horaires.`,
      }),
    },
    {
      id: 'book-dinner',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Dinner reservation',
        zh: '预约共进晚餐',
        ko: '저녁 식사 예약',
        ja: 'ディナーのご予約',
        fr: 'Dîner ensemble',
      }),
      text: pickLang(lang, {
        en: `I would love to reserve a quiet restaurant for dinner together — do you have a favorite cuisine or spot?`,
        zh: `我想预订一家安静舒适的餐厅请你共进晚餐，你平时偏爱什么菜系或餐厅呢？`,
        ko: `조용하고 분위기 좋은 곳에서 저녁 식사를 대접하고 싶은데, 선호하시는 음식이나 장소가 있으신가요?`,
        ja: `落ち着いたレストランでディナーをご一緒したいのですが、お好きな料理やお店はありますか？`,
        fr: `J'aimerais réserver un restaurant calme pour dîner ensemble — avez-vous une cuisine ou une adresse préférée ?`,
      }),
    },
    {
      id: 'book-confirm',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Confirm meetup plan',
        zh: '确认预约时间与流程',
        ko: '예약 절차 확인',
        ja: '予約方法の確認',
        fr: 'Confirmer le rendez-vous',
      }),
      text: pickLang(lang, {
        en: `If we plan a meetup for this weekend, how would you prefer to confirm the time and venue?`,
        zh: `请问如果想预约周末见面，我们怎么确认具体时间和地点会比较妥当呢？`,
        ko: `주말 만남을 예약하려면 시간과 장소를 어떤 방식으로 확정하면 좋을까요?`,
        ja: `週末にお会いする予約をする場合、日時と場所はどのように確定するのがよろしいでしょうか？`,
        fr: `Si nous prévoyons de nous voir ce week-end, comment préférez-vous confirmer l'heure et le lieu ?`,
      }),
    },
  ];
}

function generateLocalReply(
  text: string,
  profile: CompanionProfile,
  lang: Lang
): string {
  const replyLang = detectReplyLang(text, lang);
  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(replyLang, k, vars);
  const lower = text.toLowerCase();
  const has = (word: string) => lower.includes(word);
  const localHour = getUsCityLocalHour(`${profile.city} ${profile.state}`);
  const isLateNight = localHour >= 22 || localHour < 6;
  const isMorning = localHour >= 6 && localHour < 12;

  if (
    has('她是谁') ||
    has('怎么说她') ||
    has('说她') ||
    has('who is she') ||
    has('third person')
  ) {
    return replyLang === 'zh'
      ? `哎呀不好意思，刚才系统卡了一下发错了，我就是 ${profile.firstName} 本人呀，现在在认真陪你聊呢。`
      : `Haha oops, sorry about that weird glitch earlier — it's really just me, ${profile.firstName}, chatting with you right here!`;
  }

  if (
    (has('声音') && (has('小') || has('年轻') || has('嫩') || has('像') || has('年龄'))) ||
    has('sound young') ||
    has('voice sounds')
  ) {
    return replyLang === 'zh'
      ? `哈哈好多人第一次听我语音都这么说，其实我已经 ${profile.age} 岁啦，可能说话口吻偏轻一点才显小。`
      : `Haha people tell me that a lot — my voice just sounds a bit softer on mic, I'm actually ${profile.age} now.`;
  }

  if (
    has('晚上好') ||
    has('哈喽') ||
    has('你好') ||
    has('嗨') ||
    has('朋友') ||
    has('hello') ||
    has('hi') ||
    has('hey') ||
    has('evening')
  ) {
    if (isLateNight) {
      return replyLang === 'zh'
        ? `你好，还没睡呀，很高兴认识你。`
        : `Hi there, nice to meet you.`;
    }
    if (isMorning) {
      return replyLang === 'zh'
        ? `早上好，很高兴认识你，今天安排还算轻松吗？`
        : `Good morning, nice to meet you. How is your day starting off?`;
    }
    const zhOpts = [
      `你好，很高兴认识你，请问怎么称呼？`,
      `你好呀，刚看到你的消息，今天过得怎么样？`,
    ];
    const pick = zhOpts[(profile.id.charCodeAt(1) || 0) % zhOpts.length];
    return replyLang === 'zh'
      ? pick
      : `Hi there, nice to meet you. How is your day going?`;
  }
  if (has('name') || has('who') || has('名字') || has('你是') || has('是谁')) {
    return t('kb.name', { name: profile.firstName });
  }
  if (has('age') || has('old') || has('年龄') || has('几岁') || has('多大')) {
    return t('kb.age', { age: profile.age });
  }
  if (has('job') || has('work') || has('职业') || has('工作') || has('做什么')) {
    return t('kb.job', { job: profileJob(profile, replyLang) });
  }
  if (has('city') || has('where') || has('live') || has('城市') || has('在哪') || has('哪里')) {
    return t('kb.city', { city: profile.city, state: profile.state });
  }
  if (has('hobby') || has('interest') || has('like') || has('爱好') || has('喜欢') || has('兴趣')) {
    return t('kb.hobby', { tags: profileTags(profile, replyLang).slice(0, 3).join(' · ') });
  }
  if (has('about') || has('yourself') || has('介绍') || has('你自己')) {
    return replyLang === 'zh'
      ? `我叫 ${profile.firstName}，平时在 ${profile.city} 做${profileJob(profile, 'zh')}，闲下来喜欢${profileTags(profile, 'zh').slice(0, 2).join('和')}，属于慢热一点的性格。`
      : `I'm ${profile.firstName}, working as a ${profileJob(profile, 'en')} in ${profile.city}. Outside of work I'm into ${profileTags(profile, 'en').slice(0, 2).join(' and ')} — usually a bit reserved at first.`;
  }
  if (has('trip') || has('travel') || has('旅行') || has('旅游') || has('去哪')) {
    return t('kb.travel');
  }
  if (has('吃') || has('饭') || has('饿') || has('餐') || has('咖啡') || has('茶') || has('food') || has('eat') || has('dinner') || has('coffee')) {
    return replyLang === 'zh'
      ? `我平时口味比较清淡，你一般偏爱哪类菜系？`
      : `I usually prefer lighter food — what kind of cuisine do you like?`;
  }
  if (has('天气') || has('冷') || has('热') || has('雨') || has('雪') || has('圣诞') || has('weather') || has('snow') || has('rain') || has('christmas')) {
    return replyLang === 'zh'
      ? `最近气温是有点微凉，你那边天气怎么样？`
      : `It's been a bit cool lately — how's the weather on your side?`;
  }
  if (has('在干嘛') || has('在做什么') || has('忙吗') || has('干嘛呢') || has('doing') || has('busy')) {
    return replyLang === 'zh'
      ? `刚忙完手头的事，现在比较空闲。你呢？`
      : `Just finished up my tasks and taking a quiet break. How about you?`;
  }
  if (has('累') || has('烦') || has('难过') || has('开心') || has('睡') || has('困') || has('tired') || has('sleep') || has('happy')) {
    return replyLang === 'zh'
      ? `忙了一天确实容易累，早点放松休息一下也好。`
      : `Long days can definitely wear you out — hope you get some quiet rest soon.`;
  }

  return replyLang === 'zh'
    ? `嗯，看到了。你说的「${text.slice(0, 12)}${text.length > 12 ? '…' : ''}」挺有意思，可以再多说说看。`
    : `Got it — what you mentioned about "${text.slice(0, 18)}${text.length > 18 ? '...' : ''}" sounds interesting, feel free to share more.`;
}

function generateOrderShareReply(
  card: SharedOrderCardData,
  profile: CompanionProfile,
  lang: Lang
): string {
  const title = lang === 'zh' ? card.titleZh : card.titleEn;
  const isGift = card.mode === 'gift' || !card.splitBill;
  const supportHandle = getSiteSupportConfigSnapshot().telegramHandle;

  if (card.category === 'flower') {
    const shopPrefix = card.provider ? `（${card.provider}）` : '';
    return lang === 'zh'
      ? `天哪，收到你从花店${shopPrefix}挑的「${title}」太惊喜啦！花束品味真好，联系礼宾 ${supportHandle} 帮我们安排 8 折同城鲜花专送吧～`
      : `Oh, thank you for choosing "${title}"${card.provider ? ` from ${card.provider}` : ''}! Such wonderful taste — let's confirm same-day 20% OFF florist delivery with ${supportHandle}.`;
  }
  if (card.category === 'gift') {
    return lang === 'zh'
      ? `哇，谢谢你赠送的「${title}」！你眼光真好，我很喜欢这份心意，确认后记得联系礼宾客服 ${supportHandle} 安排 8 折配送哦～`
      : `Thank you so much for gifting "${title}"! That is so thoughtful — let's confirm with ${supportHandle} for our 20% OFF studio dispatch.`;
  }
  if (card.category === 'flight') {
    return lang === 'zh'
      ? `收到你发来的机票订单「${title}」（${card.dateLabel}）啦！${isGift ? '谢谢你的贴心安排' : '我们一起买单很轻松'}，联系平台客服 ${supportHandle} 锁定 8 折行程吧，落地那天我去接你。`
      : `Saw your flight share "${title}" (${card.dateLabel})! ${isGift ? 'So thoughtful of you' : 'Splitting together feels great'} — let's finalize the 20% rate with ${supportHandle}.`;
  }
  if (card.category === 'hotel') {
    return lang === 'zh'
      ? `这家「${title}」氛围太赞了！${isGift ? '谢谢你的款待' : '费用我们一起分担很舒服'}，让礼宾 ${supportHandle} 帮我们办 8 折入住吧。`
      : `"${title}" is such a chic stay in ${profile.city}! Let's have ${supportHandle} lock in our 20% OFF suite.`;
  }
  return lang === 'zh'
    ? `看到你发来的美食订单「${title}」了！${isGift ? '谢谢你请客赠送，太有心啦' : '我们一起买单正好试试这家主厨菜'}，我已经开始期待这次约会了！`
    : `Just saw your dining order "${title}"! ${isGift ? 'Thank you for treating me' : 'Splitting dinner together sounds perfect'} — I am already looking forward to it!`;
}

function createVoiceWaveform(seed: number, bars = 16): number[] {
  return Array.from({ length: bars }, (_, idx) => {
    const wave =
      Math.sin((idx + 1) * 0.72 + seed * 0.13) * 0.45 +
      Math.cos((idx + 2) * 1.35 + seed * 0.07) * 0.35 +
      0.55;
    return Math.max(22, Math.min(96, Math.round(wave * 76)));
  });
}

function cleanChatDotsAndLength(raw: string, lang: Lang): string {
  return (raw || '')
    .trim()
    .replace(/[…]+/g, '，')
    .replace(/\.{2,}/g, lang === 'zh' || lang === 'ja' || lang === 'ko' ? '，' : ', ')
    .replace(/([，,。.!?！？])\s*[，,]+/g, '$1')
    .replace(/^[，,\s]+|[，,\s]+$/g, '')
    .trim();
}

function splitIntoSequentialTextBubbles(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const sentences = cleaned
    .split(/(?<=[。！？!?])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return [cleaned];
  if (sentences.length === 2 && sentences[0].length + sentences[1].length <= 18) {
    return [cleaned];
  }
  const first = sentences[0];
  const rest = sentences.slice(1).join(' ');
  return rest ? [first, rest] : [first];
}

function generateCompanionVoiceReply(
  profile: CompanionProfile,
  lang: Lang,
  turnIndex: number,
  hasUserAudio = false
): string {
  const localHour = getUsCityLocalHour(`${profile.city} ${profile.state}`);
  const isLateNight = localHour >= 22 || localHour < 6;

  const zhPool = hasUserAudio
    ? [
        `语音我听到了，平时这里声音听着挺清楚的，你现在方便打字还是发语音？`,
        `收到你的语音了，这边通知偶尔慢一点，慢慢聊就好。`,
        `要是聊得合拍，认证完也可以再加个联系方式。`,
      ]
    : isLateNight
      ? [
          `你好，还没休息呀，很高兴认识你。`,
          `我平时晚上也不太刷消息，刚好看见你在。`,
          `要是聊得合拍，认证完也可以再加个联系方式。`,
        ]
      : [
          `你好呀，很高兴认识你，今天过得怎么样？`,
          `我平时不怎么常看这里，刚好上线看见你的消息。`,
          `要是聊得合拍，认证完也可以再加个联系方式。`,
        ];
  const enPool = hasUserAudio
    ? [
        `Got your voice message — feel free to text or send voice whenever works for you.`,
        `Heard your message; notifications here lag a bit sometimes, no rush at all.`,
        `If we click, we can also swap contact info once verified.`,
      ]
    : isLateNight
      ? [
          `Hi there, nice to meet you — hope your evening is going calmly.`,
          `I don't check messages here too often, just happened to see yours.`,
          `If we click, feel free to exchange contact info later on.`,
        ]
      : [
          `Hi there, nice to meet you. How is your day going?`,
          `I don't check this page very often, just happened to be online now.`,
          `If we click, we can also swap contact info once verified.`,
        ];
  const koPool = hasUserAudio
    ? [
        `음성 메시지 잘 들었어요. 편한 방식으로 이야기 나눠요.`,
        `여기는 알림이 가끔 늦게 와서 천천히 답장하셔도 괜찮아요.`,
        `이야기가 잘 통하면 인증 후 연락처도 나눌 수 있어요.`,
      ]
    : [
        `안녕하세요, 반가워요. 오늘 하루 어떠셨나요?`,
        `평소에는 이 화면을 자주 보지 않는데 마침 들어와 있었어요.`,
        `이야기가 잘 통하면 인증 후 연락처도 나눌 수 있어요.`,
      ];
  const jaPool = hasUserAudio
    ? [
        `ボイスメッセージ聞きましたよ。テキストでも音声でも大丈夫です。`,
        `ここは通知が少し遅れやすいので、ゆっくり話しましょう。`,
        `気が合えば、認証後に連絡先も交換できますよ。`,
      ]
    : [
        `こんにちは、はじめまして。今日はいかがですか？`,
        `普段ここはあまり開かないのですが、ちょうど見かけたところです。`,
        `気が合えば、認証後に連絡先も交換できますよ。`,
      ];
  const frPool = hasUserAudio
    ? [
        `J'ai bien écouté votre message vocal, n'hésitez pas à continuer comme vous préférez.`,
        `Les notifications ici ont parfois du retard, prenez votre temps.`,
        `Si le courant passe, nous pourrons aussi échanger nos coordonnées après vérification.`,
      ]
    : [
        `Bonjour, ravie de faire votre connaissance. Comment se passe votre journée ?`,
        `Je ne passe pas souvent ici, je viens juste de voir votre message.`,
        `Si le courant passe, nous pourrons aussi échanger nos coordonnées après vérification.`,
      ];

  const pool =
    lang === 'zh'
      ? zhPool
      : lang === 'ko'
        ? koPool
        : lang === 'ja'
          ? jaPool
          : lang === 'fr'
            ? frPool
            : enPool;
  return pool[Math.min(turnIndex, pool.length - 1)];
}

function base64ToAudioBlobUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.readAsDataURL(blob);
  });
}

function splitSpeechClauses(text: string): string[] {
  const raw = text
    .split(/(?<=[。！？!?～…；;，,])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length <= 1) return [text.trim()].filter(Boolean);
  const merged: string[] = [];
  for (const part of raw) {
    if (merged.length > 0 && part.length <= 3) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

function playGentleAudioChime(durationSec: number): () => void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return () => {};
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + Math.min(0.45, durationSec * 0.2));
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + Math.min(1.2, durationSec));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + Math.min(1.25, durationSec));
    return () => {
      try {
        osc.stop();
        void ctx.close();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

function langToSpeechLocale(lang: Lang): string {
  switch (lang) {
    case 'zh':
      return 'zh-CN';
    case 'ko':
      return 'ko-KR';
    case 'ja':
      return 'ja-JP';
    case 'fr':
      return 'fr-FR';
    default:
      return 'en-US';
  }
}

async function compressSelfieDataUrl(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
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
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ChatModal({
  lang,
  profile,
  thread,
  lastOrder,
  telegramAccount,
  whatsappAccount = '',
  isCertifiedMember = false,
  christmasMode = true,
  verifiedRealName = '',
  verificationStatus = 'unverified',
  verificationPhotoUrl,
  onOpenMembershipGate,
  onRequireTelegramLogin,
  onUnlockExclusiveTelegram,
  onSubmitTelegramApplication,
  onUnlockChatContact,
  onUpdateThread,
  onBotMessageReceived,
  onOpenTravel,
  onOpenKtv,
  onOpenCinema,
  onClose,
}: ChatModalProps) {
  const [input, setInput] = useState('');
  const [replyActivity, setReplyActivity] = useState<'idle' | 'reading' | 'typing' | 'recording'>('idle');
  const typing = replyActivity !== 'idle';
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [santaBanner, setSantaBanner] = useState<string | null>(null);

  // Contact unlock gate state (Telegram OR WhatsApp required after 4 messages; avatar & name optional)
  const [unlockTgInput, setUnlockTgInput] = useState(telegramAccount ?? '');
  const [unlockWaInput, setUnlockWaInput] = useState(whatsappAccount);
  const [unlockNameInput, setUnlockNameInput] = useState(verifiedRealName);
  const [unlockAvatarDataUrl, setUnlockAvatarDataUrl] = useState(verificationPhotoUrl || '');
  const [unlockError, setUnlockError] = useState('');
  const [unlockSubmitting, setUnlockSubmitting] = useState(false);

  // Top-bar quick contact form & status state
  const [applyBarOpen, setApplyBarOpen] = useState(false);
  const [applyingTg, setApplyingTg] = useState(false);
  const [contactInput, setContactInput] = useState(telegramAccount ?? '');
  const [whatsappInput, setWhatsappInput] = useState(whatsappAccount);
  const [supportMessage, setSupportMessage] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(Boolean(telegramAccount));
  const [tgErr, setTgErr] = useState('');
  const [gateFeedback, setGateFeedback] = useState('');
  const [copiedContactKey, setCopiedContactKey] = useState<string | null>(null);
  const supportConfig = useSiteSupportConfig();
  const chatSupportTg = getSupportHandleForEntry(supportConfig, 'chat');
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  useCompanionOverrides();

  // Full-screen Interests drawer & Order Share Sheet
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareCategory, setShareCategory] = useState<ShareOrderCategory>('restaurant');
  const [shareMode, setShareMode] = useState<ShareOrderMode>('gift');

  // Voice Messaging & Companion Voice Dialogue State
  const [composerMode, setComposerMode] = useState<'text' | 'voice'>('text');
  const [quickReplyCategory, setQuickReplyCategory] = useState<'all' | 'greeting' | 'booking'>('all');
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingVoiceMsgId, setLoadingVoiceMsgId] = useState<string | null>(null);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const playTimerRef = useRef<number | null>(null);
  const chimeStopRef = useRef<(() => void) | null>(null);
  const playbackSessionRef = useRef<number>(0);
  const replySessionRef = useRef<number>(0);
  const synthesizedVoiceUrlsRef = useRef<Map<string, string>>(new Map());
  const voiceQuotaPausedMapRef = useRef<Record<string, number>>({});
  const autoReplySettingsRef = useRef<{
    autoReplyEnabled: boolean;
    minDelaySec: number;
    maxDelaySec: number;
    maxRepliesPerMinute: number;
    maxRepliesPerSession: number;
  }>({
    autoReplyEnabled: true,
    minDelaySec: 8,
    maxDelaySec: 12,
    maxRepliesPerMinute: 6,
    maxRepliesPerSession: 24,
  });
  const recentAutoReplyTsRef = useRef<Record<string, number[]>>({});
  const pendingWaitOriginRef = useRef<Record<string, number>>({});
  const catchUpAttemptedRef = useRef<Record<string, string>>({});
  const latestThreadStateRef = useRef<{ messages: ChatMessage[]; userCount: number }>({
    messages: [],
    userCount: 0,
  });

  const fetchLiveChatSettings = async () => {
    try {
      const res = await fetch('/api/chat-settings');
      if (!res.ok) return autoReplySettingsRef.current;
      const d = (await res.json()) as {
        autoReplyEnabled?: boolean;
        minDelaySec?: number;
        maxDelaySec?: number;
        maxRepliesPerMinute?: number;
        maxRepliesPerSession?: number;
      };
      const minD = Math.max(5, Math.min(600, Math.round(Number(d.minDelaySec) || 8)));
      const maxD = Math.max(minD, Math.min(900, Math.round(Number(d.maxDelaySec) || 12)));
      const next = {
        autoReplyEnabled: typeof d.autoReplyEnabled === 'boolean' ? d.autoReplyEnabled : true,
        minDelaySec: minD,
        maxDelaySec: maxD,
        maxRepliesPerMinute: Math.max(1, Math.min(30, Math.round(Number(d.maxRepliesPerMinute) || 6))),
        maxRepliesPerSession: Math.max(0, Math.min(200, Math.round(Number(d.maxRepliesPerSession) || 0))),
      };
      autoReplySettingsRef.current = next;
      return next;
    } catch {
      return autoReplySettingsRef.current;
    }
  };

  useEffect(() => {
    if (!profile) return;
    void refreshCompanionOverrides();
    void fetchLiveChatSettings();
    const timer = window.setInterval(() => {
      void fetchLiveChatSettings();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [profile?.id]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const applyBarRef = useRef<HTMLDivElement | null>(null);
  const contactInputRef = useRef<HTMLInputElement | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const { viewportStyle } = useMobileViewportLock(Boolean(profile));
  const t = (k: string, vars?: Record<string, string | number>) =>
    applyDynamicSupportHandle(translate(lang, k, vars), supportConfig, 'chat');

  useEffect(() => {
    setUnlockNameInput((prev) => prev || verifiedRealName || '');
    setUnlockWaInput((prev) => prev || whatsappAccount || '');
    setUnlockTgInput((prev) => prev || telegramAccount || '');
    setWhatsappInput((prev) => prev || whatsappAccount || '');
    if (verificationPhotoUrl) {
      setUnlockAvatarDataUrl((prev) => prev || verificationPhotoUrl);
    }
  }, [verifiedRealName, whatsappAccount, telegramAccount, verificationPhotoUrl, profile?.id]);

  // Seed initial system-framed dual-conversation guide if no thread exists yet
  useEffect(() => {
    replySessionRef.current += 1;
    pendingWaitOriginRef.current = {};
    setUnlockError('');
    setUnlockSubmitting(false);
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
    setReplyActivity('idle');
    setApplyBarOpen(false);
    setContactInput(telegramAccount ?? '');
    setWhatsappInput(whatsappAccount || '');
    setUnlockTgInput(telegramAccount ?? '');
    setUnlockWaInput(whatsappAccount || '');
    setUnlockNameInput(verifiedRealName || '');
    setSupportMessage('');
    setMessagedSupport(Boolean(telegramAccount));
    setTgErr('');
    setGateFeedback('');
    setInterestsOpen(false);
    setShareSheetOpen(false);
    stopVoicePlayback();
    cancelRecordingCleanup();
  }, [profile?.id]);

  // Clean up audio, speechSynthesis, and MediaRecorder on unmount
  useEffect(() => {
    return () => {
      replySessionRef.current += 1;
      pendingWaitOriginRef.current = {};
      stopVoicePlayback();
      cancelRecordingCleanup();
      synthesizedVoiceUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      synthesizedVoiceUrlsRef.current.clear();
    };
  }, []);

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
  latestThreadStateRef.current = { messages, userCount };
  const botVoiceCount = countBotVoiceMessages(messages);
  const voiceQuotaRemaining = Math.max(0, MAX_COMPANION_VOICE_REPLIES - botVoiceCount);
  const canUseCompanionVoice = voiceReplyEnabled && voiceQuotaRemaining > 0;

  // Automatically catch up if a recent user message went unanswered (e.g. backgrounded iPhone Safari tab, modal close, or server restart)
  useEffect(() => {
    if (!profile) return;
    const msgs = thread?.messages ?? [];
    if (msgs.length === 0) return;
    const lastMsg = msgs[msgs.length - 1];
    if (lastMsg.sender !== 'user') return;
    if (Date.now() - lastMsg.ts > 2 * 60 * 60 * 1000) return;
    if (catchUpAttemptedRef.current[profile.id] === lastMsg.id) return;
    if (replyActivity !== 'idle') return;
    if (pendingWaitOriginRef.current[profile.id]) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      void (async () => {
        const liveCfg = await fetchLiveChatSettings();
        if (cancelled || !liveCfg.autoReplyEnabled) return;
        const latestMsgs = latestThreadStateRef.current.messages;
        const latestLast = latestMsgs[latestMsgs.length - 1];
        if (!latestLast || latestLast.sender !== 'user') return;
        if (liveCfg.maxRepliesPerSession > 0 && countBotMessages(latestMsgs) >= liveCfg.maxRepliesPerSession) {
          return;
        }
        catchUpAttemptedRef.current[profile.id] = latestLast.id;
        pendingWaitOriginRef.current[profile.id] = latestLast.ts;
        void deliverCompanionVoiceReply(latestMsgs, latestThreadStateRef.current.userCount, false, {
          userPrompt: latestLast.voice?.transcript || latestLast.text,
          waitStartedAt: latestLast.ts,
        });
      })();
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [profile?.id, messages.length]);

  const hasSubmittedContact = Boolean(
    (telegramAccount && telegramAccount.trim().length > 0) ||
      (whatsappAccount && whatsappAccount.trim().length > 0)
  );
  const hasCompletedIdentityCheck = Boolean(
    isCertifiedMember || verificationStatus === 'approved'
  );
  const canContinueChat = Boolean(hasSubmittedContact || hasCompletedIdentityCheck);
  const entryNeedsIdentity = false;
  const gateReached = !canContinueChat && userCount >= GATE_LIMIT;
  const remaining = Math.max(0, GATE_LIMIT - userCount);

  const prevCanContinueChatRef = useRef<boolean>(canContinueChat);
  useEffect(() => {
    const wasUnlocked = prevCanContinueChatRef.current;
    prevCanContinueChatRef.current = canContinueChat;
    if (canContinueChat) {
      setApplyBarOpen(false);
      setTgErr('');
      setUnlockError('');
      setGateFeedback('');
      if (!wasUnlocked && profile) {
        setShareToast(
          hasCompletedIdentityCheck
            ? lang === 'zh'
              ? `认证会员已激活 · 与 ${profile.firstName} 的 1 对 1 聊天已解锁`
              : `Certified Member active · 1-on-1 chat with ${profile.firstName} unlocked!`
            : lang === 'zh'
              ? `联系方式已保存 · 与 ${profile.firstName} 的 1 对 1 对话已解锁，可继续自由聊天`
              : `Contact saved · Your 1-on-1 chat with ${profile.firstName} is now unlocked!`
        );
        const timer = window.setTimeout(() => setShareToast(null), 5000);
        return () => window.clearTimeout(timer);
      }
    }
  }, [canContinueChat, hasCompletedIdentityCheck, profile?.id, lang]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, replyActivity, userCount, gateReached]);

  function stopVoicePlayback() {
    playbackSessionRef.current += 1;
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    if (playTimerRef.current) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (chimeStopRef.current) {
      chimeStopRef.current();
      chimeStopRef.current = null;
    }
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setPlayingMsgId(null);
    setLoadingVoiceMsgId(null);
  }

  function cancelRecordingCleanup() {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordingSec(0);
  }

  if (!profile) return null;

  const handleUnlockAvatarUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressSelfieDataUrl(file, 900);
      setUnlockAvatarDataUrl(dataUrl);
      setUnlockError('');
    } catch {
      setUnlockError(lang === 'zh' ? '读取头像照片失败，请重新选择' : 'Failed to read avatar photo');
    }
  };

  const handleSubmitUnlockContacts = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTg = unlockTgInput.trim();
    const rawWa = normalizeWhatsappContact(unlockWaInput);
    const normalizedTg = rawTg ? normalizeTelegramHandle(rawTg) : '';

    if (!rawTg && !rawWa) {
      setUnlockError(
        lang === 'zh'
          ? '请至少填写一个联系方式：Telegram 飞机号 或 WhatsApp 账号。'
          : 'Please enter at least one contact: Telegram handle or WhatsApp.'
      );
      return;
    }
    if (rawTg && !isValidLoggableTelegramHandle(normalizedTg)) {
      setUnlockError(
        lang === 'zh'
          ? 'Telegram 飞机号格式不正确（请输入 5-32 位字母开头的 @用户名 或带区号 +手机号，也可只填 WhatsApp）。'
          : 'Invalid Telegram handle (5-32 char @username or +phone), or leave Telegram blank and use WhatsApp.'
      );
      return;
    }
    if (!rawTg && rawWa.length < 5) {
      setUnlockError(
        lang === 'zh'
          ? '请输入有效的 WhatsApp 联系方式（至少 5 位数字或账号）。'
          : 'Please enter a valid WhatsApp contact (at least 5 characters).'
      );
      return;
    }
    if (unlockSubmitting) return;
    setUnlockError('');
    setUnlockSubmitting(true);
    try {
      if (onUnlockChatContact) {
        const res = await onUnlockChatContact({
          profile,
          telegramHandle: normalizedTg || undefined,
          whatsapp: rawWa || undefined,
          realName: unlockNameInput.trim() || undefined,
          photoDataUrl: unlockAvatarDataUrl || undefined,
        });
        if (res.ok) {
          onUnlockExclusiveTelegram(profile.id);
          setGateFeedback(
            lang === 'zh'
              ? `联系方式已保存至后台，对话已立即解锁！如需获取 ${profile.firstName} 的联系方式并升级认证会员，请联系客服 ${chatSupportTg}。`
              : `Contact saved & chat unlocked! Contact ${chatSupportTg} to request ${profile.firstName}'s details & become a Certified Member.`
          );
        } else {
          setUnlockError(
            res.error ||
              (lang === 'zh'
                ? '提交失败，请检查输入的飞机号或 WhatsApp 后重试。'
                : 'Failed to save contact. Please check and retry.')
          );
        }
      } else if (normalizedTg && onSubmitTelegramApplication) {
        const res = await onSubmitTelegramApplication(normalizedTg, profile, {
          whatsapp: rawWa || undefined,
          source: 'chat',
        });
        if (res.ok) {
          onUnlockExclusiveTelegram(profile.id);
        } else {
          setUnlockError(res.error || 'Failed');
        }
      }
    } finally {
      setUnlockSubmitting(false);
    }
  };

  const isVoicePausedForProfile = (pid: string): boolean => {
    const until = voiceQuotaPausedMapRef.current[pid] || 0;
    return until > Date.now();
  };

  const pauseVoiceForProfile = (pid: string) => {
    voiceQuotaPausedMapRef.current[pid] = Date.now() + 10 * 60 * 1000;
  };

  const synthesizeCompanionVoiceAudio = async (
    text: string,
    vocalMeta?: { mood?: string; mouthCue?: string }
  ): Promise<{ audioUrl?: string; durationSec?: number; voiceDisabled?: boolean }> => {
    if (isVoicePausedForProfile(profile.id)) {
      return { voiceDisabled: true };
    }
    const currentUserTurns = latestThreadStateRef.current.messages.filter(
      (m) => m.sender === 'user'
    ).length;
    const familiarity: 'new' | 'warm' = currentUserTurns >= 3 ? 'warm' : 'new';
    const ctrl = new AbortController();
    const abortTimer = window.setTimeout(() => ctrl.abort(), 16_000);
    try {
      const res = await fetch('/api/companion-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          userId: getOrCreateClientId(),
          text,
          lang,
          profileId: profile.id,
          profileName: profile.firstName,
          profileJob: profileJob(profile, lang),
          profileCity: profile.city,
          profileBio: profileAbout(profile, lang),
          mood: vocalMeta?.mood,
          mouthCue: vocalMeta?.mouthCue,
          familiarity,
        }),
      });
      if (!res.ok) {
        if (res.status === 402 || res.status === 403 || res.status === 429) {
          pauseVoiceForProfile(profile.id);
        }
        return { voiceDisabled: true };
      }
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        durationSec?: number;
        voiceDisabled?: boolean;
      };
      if (data.voiceDisabled || !data.audioBase64) {
        if (data.voiceDisabled) {
          pauseVoiceForProfile(profile.id);
        }
        return { voiceDisabled: true };
      }
      const audioUrl = base64ToAudioBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
      return {
        audioUrl,
        durationSec: data.durationSec,
      };
    } catch {
      return { voiceDisabled: true };
    } finally {
      window.clearTimeout(abortTimer);
    }
  };

  // Realistic human response pacing controlled by Admin settings (default 30s–55s, never instant).
  // Uses wall-clock target timestamps + visibility recovery so iPhone Safari tab switching never freezes replies.
  const waitHumanReplyPace = async (
    mode: 'typing' | 'recording',
    replyLength: number,
    sessionId: number,
    parallelTask?: Promise<unknown>,
    customDelayRangeSec?: { min: number; max: number },
    waitStartedAt?: number
  ): Promise<boolean> => {
    const cfg = autoReplySettingsRef.current;
    const minSec = Math.max(5, customDelayRangeSec?.min ?? cfg.minDelaySec ?? 8);
    const maxSec = Math.max(minSec, customDelayRangeSec?.max ?? cfg.maxDelaySec ?? 12);
    const totalTargetMs =
      minSec * 1000 + Math.floor(Math.random() * Math.max(1000, (maxSec - minSec) * 1000 + 1));

    const readPauseMs = 1300 + Math.floor(Math.random() * 800);
    const baseComposeMs = mode === 'recording' ? 2500 : 2800;
    const lengthBonusMs = Math.min(1800, Math.round(replyLength * (mode === 'recording' ? 30 : 35)));
    const composeMs = baseComposeMs + lengthBonusMs + Math.floor(Math.random() * 600);
    const unseenWaitMs = Math.max(0, totalTargetMs - readPauseMs - composeMs);

    const originTs = waitStartedAt ?? Date.now();
    const unseenTargetTs = originTs + unseenWaitMs;

    // Phase 0: Realistic unseen life delay tracked via real wall-clock time
    if (Date.now() < unseenTargetTs) {
      await new Promise<void>((resolve) => {
        const check = () => {
          if (replySessionRef.current !== sessionId || Date.now() >= unseenTargetTs) {
            cleanup();
            resolve();
          }
        };
        const interval = window.setInterval(check, 350);
        const onWake = () => check();
        const cleanup = () => {
          window.clearInterval(interval);
          window.removeEventListener('focus', onWake);
          document.removeEventListener('visibilitychange', onWake);
        };
        window.addEventListener('focus', onWake);
        document.addEventListener('visibilitychange', onWake);
      });
      if (replySessionRef.current !== sessionId) return false;
      // Re-check live rest-mode switch right before starting to type/record
      const fresh = await fetchLiveChatSettings();
      if (!fresh.autoReplyEnabled || replySessionRef.current !== sessionId) return false;
    }

    try {
      // Phase 1: Brief reading pause right as she opens the chat
      setReplyActivity('reading');
      await new Promise((resolve) => window.setTimeout(resolve, readPauseMs));
      if (replySessionRef.current !== sessionId) {
        return false;
      }

      // Phase 2: Natural typing or voice-recording indicator right before delivery
      setReplyActivity(mode);
      const composeWait = new Promise<void>((resolve) => window.setTimeout(resolve, composeMs));

      if (parallelTask) {
        const boundedParallel = Promise.race([
          parallelTask.catch(() => undefined),
          new Promise<void>((resolve) => window.setTimeout(resolve, 9_000)),
        ]);
        await Promise.all([composeWait, boundedParallel]);
      } else {
        await composeWait;
      }

      if (replySessionRef.current !== sessionId) {
        return false;
      }
      return true;
    } finally {
      if (replySessionRef.current === sessionId) {
        setReplyActivity('idle');
      }
    }
  };

  const playAudioUrlClip = (msgId: string, audioUrl: string, durationSec: number) => {
    const audio = new Audio(audioUrl);
    audio.volume = 0.65;
    activeAudioRef.current = audio;
    audio.onended = () => {
      activeAudioRef.current = null;
      setPlayingMsgId((curr) => (curr === msgId ? null : curr));
    };
    audio.onerror = () => {
      activeAudioRef.current = null;
      setPlayingMsgId((curr) => (curr === msgId ? null : curr));
    };
    audio.play().catch(() => {
      chimeStopRef.current = playGentleAudioChime(durationSec);
      playTimerRef.current = window.setTimeout(() => {
        setPlayingMsgId((curr) => (curr === msgId ? null : curr));
      }, Math.max(1800, durationSec * 1000));
    });
  };

  const playVoiceMessage = async (msg: ChatMessage) => {
    if (!msg.voice) return;
    if (playingMsgId === msg.id) {
      stopVoicePlayback();
      return;
    }
    stopVoicePlayback();
    const myPlaybackSession = playbackSessionRef.current;
    setPlayingMsgId(msg.id);

    const { audioUrl, durationSec, transcript } = msg.voice;
    const cachedUrl = audioUrl || synthesizedVoiceUrlsRef.current.get(msg.id);

    // 1. Play real recorded Blob audio or synthesized Gemini expressive WAV audio directly
    if (cachedUrl) {
      playAudioUrlClip(msg.id, cachedUrl, durationSec);
      return;
    }

    // 2. For companion voice bars loaded without cached audioUrl (e.g., after reload), fetch expressive TTS on demand
    const spokenText = (transcript || msg.text || '').replace(/^\[.*?\]\s*/, '').trim();
    if (msg.sender === 'bot' && spokenText) {
      setLoadingVoiceMsgId(msg.id);
      const synth = await synthesizeCompanionVoiceAudio(spokenText, {
        mood: msg.voice.mood,
        mouthCue: msg.voice.mouthCue,
      });
      if (playbackSessionRef.current !== myPlaybackSession) return;
      setLoadingVoiceMsgId(null);
      if (synth.audioUrl) {
        synthesizedVoiceUrlsRef.current.set(msg.id, synth.audioUrl);
        playAudioUrlClip(msg.id, synth.audioUrl, synth.durationSec || durationSec);
        return;
      }
    }

    // 3. NEVER fall back to robotic browser speechSynthesis AI voice — stop cleanly if real/cloned audio is unavailable
    setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
  };

  const requestSmartChatReply = async (opts: {
    userMessage: string;
    historySource: ChatMessage[];
    replyMode: 'voice' | 'text';
    isFinalVoice?: boolean;
    shouldInviteContact?: boolean;
    audioBase64?: string;
    audioMimeType?: string;
  }): Promise<{
    reply: string;
    userTranscript?: string;
    mood?: string;
    mouthCue?: string;
    autoReplyPaused?: boolean;
    pauseReason?: string;
  }> => {
    const ctrl = new AbortController();
    const abortTimer = window.setTimeout(() => ctrl.abort(), 18_000);
    try {
      const endpoint = (localStorage.getItem('uc_bot_endpoint') || '').trim();
      const key = (localStorage.getItem('uc_bot_key') || '').trim();
      const enabled = localStorage.getItem('uc_bot_enabled') !== '0';

      const history = opts.historySource
        .filter((m) => (m.sender === 'user' || m.sender === 'bot') && (m.voice?.transcript || m.text))
        .slice(-10)
        .map((m) => ({
          sender: m.sender as 'user' | 'bot',
          text: m.voice?.transcript || m.text,
        }));

      const res = await fetch('/api/chat-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          userId: getOrCreateClientId(),
          profileId: profile.id,
          profileName: profile.firstName,
          profileAge: profile.age,
          profileJob: profileJob(profile, lang),
          profileCity: profile.city,
          profileAbout: profileAbout(profile, lang),
          profileTags: profileTags(profile, lang),
          message: opts.userMessage,
          audioBase64: opts.audioBase64,
          audioMimeType: opts.audioMimeType,
          lang,
          replyMode: opts.replyMode,
          isFinalVoice: Boolean(opts.isFinalVoice),
          shouldInviteContact: Boolean(opts.shouldInviteContact),
          history,
          customEndpoint: enabled && /^https?:\/\//i.test(endpoint) ? endpoint : undefined,
          customKey: enabled && key ? key : undefined,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          reply?: string;
          userTranscript?: string;
          mood?: string;
          mouthCue?: string;
          autoReplyPaused?: boolean;
          pauseReason?: string;
        };
        return {
          reply: (data.reply || '').trim(),
          userTranscript: (data.userTranscript || '').trim() || undefined,
          mood: data.mood,
          mouthCue: data.mouthCue,
          autoReplyPaused: Boolean(data.autoReplyPaused),
          pauseReason: data.pauseReason,
        };
      }
    } catch {
      // fall through to local fallback
    } finally {
      window.clearTimeout(abortTimer);
    }
    return { reply: '' };
  };

  const handleCopyContactValue = async (key: string, value: string) => {
    const clean = (value || '').trim();
    if (!clean) return;
    try {
      await navigator.clipboard?.writeText(clean);
    } catch {
      // ignore clipboard error
    }
    setCopiedContactKey(key);
    window.setTimeout(() => {
      setCopiedContactKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const openInlineSupportSubmitBar = () => {
    setContactInput((prev) => prev || telegramAccount || '');
    setWhatsappInput((prev) => prev || whatsappAccount || '');
    setApplyBarOpen(true);
    window.setTimeout(() => {
      applyBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      contactInputRef.current?.focus();
    }, 90);
  };

  const buildSmartContactCardMessage = (
    baseMsgs: ChatMessage[],
    userPromptText: string
  ): ChatMessage | null => {
    const ov = getCompanionOverridesSnapshot()[profile.id];
    const compTg = (ov?.telegramHandle || '').trim();
    const compWa = (ov?.whatsapp || '').trim();
    const hasCompanionDirect = Boolean(compTg || compWa);
    const liveSupport = getSiteSupportConfigSnapshot();
    const askedContact =
      /(飞机|tg|telegram|whatsapp|\bws\b|联系方式|加好友|怎么联系|加你|contact|add you|私聊|微信|wechat)/i.test(
        userPromptText || ''
      );
    const lastTwo = baseMsgs.slice(-2);

    if (hasCompanionDirect) {
      const alreadyExact = baseMsgs.some(
        (m) =>
          m.contactCard?.kind === 'companion_direct' &&
          (m.contactCard.telegramHandle || '') === compTg &&
          (m.contactCard.whatsapp || '') === compWa
      );
      const recentlySent = lastTwo.some((m) => m.contactCard?.kind === 'companion_direct');
      if (alreadyExact && !(askedContact && !recentlySent)) return null;

      const summaryParts = [
        compTg ? `Telegram ${compTg}` : '',
        compWa ? `WhatsApp ${compWa}` : '',
      ].filter(Boolean);
      return {
        id: `b-card-dir-${profile.id}-${Date.now()}`,
        sender: 'bot',
        text:
          lang === 'zh'
            ? `这是我的私人联系名片，你可以直接加上我聊：${summaryParts.join(' · ')}`
            : `Here is my direct contact card so you can add me anytime: ${summaryParts.join(' · ')}`,
        ts: Date.now() + 3,
        contactCard: {
          kind: 'companion_direct',
          profileId: profile.id,
          profileName: profile.firstName,
          telegramHandle: compTg || undefined,
          whatsapp: compWa || undefined,
        },
      };
    }

    const alreadySupport = baseMsgs.some((m) => m.contactCard?.kind === 'support_apply');
    const recentlySentSupport = lastTwo.some((m) => m.contactCard?.kind === 'support_apply');
    if (alreadySupport && !(askedContact && !recentlySentSupport)) return null;

    return {
      id: `b-card-sup-${profile.id}-${Date.now()}`,
      sender: 'bot',
      text:
        lang === 'zh'
          ? `我目前还未公开个人飞机 / WhatsApp 账号，你可以点下方卡片找客服 ${liveSupport.telegramHandle}${liveSupport.whatsapp ? `（WhatsApp ${liveSupport.whatsapp}）` : ''} 申请获取，或直接把你的飞机号 / WhatsApp 提交给我转交客服登记。`
          : `I haven't published my personal Telegram/WhatsApp yet — apply via Concierge ${liveSupport.telegramHandle}${liveSupport.whatsapp ? ` (WA: ${liveSupport.whatsapp})` : ''}, or submit your own Telegram / WhatsApp right below to send to Support.`,
      ts: Date.now() + 3,
      contactCard: {
        kind: 'support_apply',
        profileId: profile.id,
        profileName: profile.firstName,
        supportTelegram: liveSupport.telegramHandle,
        supportWhatsapp: liveSupport.whatsapp || undefined,
      },
    };
  };

  const deliverCompanionVoiceReply = async (
    baseMessages: ChatMessage[],
    nextCount: number,
    autoSpeak = true,
    opts?: {
      userPrompt?: string;
      audioBase64?: string;
      audioMimeType?: string;
      userVoiceMsgId?: string;
      forceVoice?: boolean;
      waitStartedAt?: number;
    }
  ) => {
    const sessionId = ++replySessionRef.current;
    const currentBotVoices = countBotVoiceMessages(baseMessages);
    const currentBotCount = countBotMessages(baseMessages);

    // Check live admin rest-mode switch & per-minute / per-session caps before scheduling any auto-reply
    const liveCfg = await fetchLiveChatSettings();
    if (replySessionRef.current !== sessionId) return;
    if (!liveCfg.autoReplyEnabled) return;
    if (liveCfg.maxRepliesPerSession > 0 && currentBotCount >= liveCfg.maxRepliesPerSession) {
      return;
    }
    const nowTs = Date.now();
    const recentList = (recentAutoReplyTsRef.current[profile.id] ?? []).filter(
      (ts) => nowTs - ts < 60_000
    );
    let rateDelayStartAt = opts?.waitStartedAt;
    if (recentList.length >= liveCfg.maxRepliesPerMinute) {
      const sorted = [...recentList].sort((a, b) => a - b);
      const oldestBlocking = sorted[sorted.length - liveCfg.maxRepliesPerMinute];
      const nextWindowAt = oldestBlocking + 61_000 - Math.max(5, liveCfg.minDelaySec) * 1000;
      rateDelayStartAt = Math.max(rateDelayStartAt ?? nowTs, nextWindowAt);
    }

    const voiceAvailable = voiceReplyEnabled && !isVoicePausedForProfile(profile.id);
    const shouldSpeakVoice = opts?.forceVoice
      ? voiceAvailable && currentBotVoices < MAX_COMPANION_VOICE_REPLIES
      : pickReplyIsVoice(profile.id, currentBotCount, currentBotVoices, voiceAvailable);
    const isFinalVoice = shouldSpeakVoice && currentBotVoices === MAX_COMPANION_VOICE_REPLIES - 1;
    const shouldInviteContact = !telegramAccount && (currentBotCount === 3 || isFinalVoice);

    const latestUserPrompt =
      opts?.userPrompt ||
      [...baseMessages]
        .reverse()
        .find((m) => m.sender === 'user')
        ?.text ||
      (lang === 'zh' ? '嗨，聊聊你在忙什么呀？' : 'Hey, what are you up to right now?');

    let replyText = '';
    let userTranscript: string | undefined;
    let replyMood: string | undefined;
    let replyMouthCue: string | undefined;
    let autoReplyPaused = false;
    let synthResult: { audioUrl?: string; durationSec?: number; voiceDisabled?: boolean } = {};

    const prepareTask = (async () => {
      const smart = await requestSmartChatReply({
        userMessage: latestUserPrompt,
        historySource: baseMessages,
        replyMode: shouldSpeakVoice ? 'voice' : 'text',
        isFinalVoice,
        shouldInviteContact,
        audioBase64: opts?.audioBase64,
        audioMimeType: opts?.audioMimeType,
      });
      if (smart.autoReplyPaused && smart.pauseReason !== 'rate_limit') {
        autoReplyPaused = true;
        return;
      }
      userTranscript = smart.userTranscript;
      replyText = smart.reply;
      replyMood = smart.mood;
      replyMouthCue = smart.mouthCue;

      if (!replyText) {
        const detectedLang = detectReplyLang(userTranscript || latestUserPrompt, lang);
        const hasAudioFromUser = Boolean(opts?.audioBase64);
        const hasTextPrompt = Boolean((userTranscript || opts?.userPrompt || '').trim());
        replyText =
          !hasAudioFromUser && hasTextPrompt
            ? generateLocalReply(userTranscript || latestUserPrompt, profile, detectedLang)
            : shouldSpeakVoice
              ? generateCompanionVoiceReply(profile, detectedLang, currentBotVoices, hasAudioFromUser)
              : generateLocalReply(userTranscript || latestUserPrompt, profile, detectedLang);
      }

      if (shouldSpeakVoice && replyText) {
        synthResult = await synthesizeCompanionVoiceAudio(replyText, {
          mood: replyMood,
          mouthCue: replyMouthCue,
        });
      }
    })();

    const replyPaceOverride =
      currentBotCount === 0
        ? { min: 6, max: 8 }
        : currentBotCount === 1
          ? { min: 9, max: 11 }
          : undefined;

    const ok = await waitHumanReplyPace(
      shouldSpeakVoice ? 'recording' : 'typing',
      Math.max(20, latestUserPrompt.length + 14),
      sessionId,
      prepareTask,
      replyPaceOverride,
      rateDelayStartAt
    );
    delete pendingWaitOriginRef.current[profile.id];
    if (!ok || autoReplyPaused || !replyText) return;
    recentAutoReplyTsRef.current[profile.id] = [...recentList, Date.now()];

    const currentBase =
      latestThreadStateRef.current.messages.length >= baseMessages.length
        ? latestThreadStateRef.current.messages
        : baseMessages;
    const syncedCount = Math.max(nextCount, latestThreadStateRef.current.userCount);

    // Update user voice bubble with transcribed speech if we transcribed an audio recording
    const syncedBase =
      userTranscript && opts?.userVoiceMsgId
        ? currentBase.map((m) =>
            m.id === opts.userVoiceMsgId && m.voice
              ? {
                  ...m,
                  voice: {
                    ...m.voice,
                    transcript: userTranscript,
                  },
                }
              : m
          )
        : currentBase;

    const cleanTextReply = cleanChatDotsAndLength(replyText, lang);
    // Switch cleanly to text chat when rhythm calls for text, quota/billing paused, or real audio wasn't synthesized
    const canDeliverRealVoice = shouldSpeakVoice && Boolean(synthResult.audioUrl) && !synthResult.voiceDisabled;
    if (!canDeliverRealVoice) {
      const chunks = splitIntoSequentialTextBubbles(cleanTextReply);
      let runningMsgs = syncedBase;
      for (let idx = 0; idx < chunks.length; idx += 1) {
        const part = chunks[idx];
        if (idx > 0) {
          if (replySessionRef.current !== sessionId) return;
          setReplyActivity('typing');
          await new Promise((resolve) =>
            window.setTimeout(resolve, 2200 + Math.min(1800, part.length * 90))
          );
          if (replySessionRef.current === sessionId) {
            setReplyActivity('idle');
          } else {
            return;
          }
        }
        const botMsg: ChatMessage = {
          id: `b-txt-${Date.now()}-${idx}`,
          sender: 'bot',
          text: part,
          ts: Date.now(),
        };
        runningMsgs = [...runningMsgs, botMsg];
        const isLastChunk = idx === chunks.length - 1;
        const contactCardMsg = isLastChunk
          ? buildSmartContactCardMessage(runningMsgs, latestUserPrompt)
          : null;
        if (contactCardMsg) {
          runningMsgs = [...runningMsgs, contactCardMsg];
        }
        onUpdateThread(profile.id, {
          messages: runningMsgs,
          userCount: syncedCount,
          updatedAt: Date.now(),
        });
        onBotMessageReceived?.(profile, part);
      }
      return;
    }

    const estDuration =
      synthResult.durationSec ??
      Math.max(
        3,
        Math.min(12, Math.round(replyText.length / (lang === 'zh' || lang === 'ja' ? 4.4 : 11.5)))
      );
    const botMsgId = `b-voice-${Date.now()}`;
    if (synthResult.audioUrl) {
      synthesizedVoiceUrlsRef.current.set(botMsgId, synthResult.audioUrl);
    }
    const botVoice: VoiceMessageData = {
      durationSec: estDuration,
      audioUrl: synthResult.audioUrl,
      waveform: createVoiceWaveform(Date.now() + currentBotVoices * 17),
      transcript: replyText,
      mood: replyMood,
      mouthCue: replyMouthCue,
    };
    const botMsg: ChatMessage = {
      id: botMsgId,
      sender: 'bot',
      text: lang === 'zh' ? `[语音消息 ${estDuration}"]` : `[Voice ${estDuration}"]`,
      ts: Date.now(),
      voice: botVoice,
    };

    const nextMsgsAfterVoice = [...syncedBase, botMsg];
    const contactCardMsg = buildSmartContactCardMessage(nextMsgsAfterVoice, latestUserPrompt);
    const finalMsgs = contactCardMsg ? [...nextMsgsAfterVoice, contactCardMsg] : nextMsgsAfterVoice;

    onUpdateThread(profile.id, {
      messages: finalMsgs,
      userCount: syncedCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(
      profile,
      lang === 'zh' ? `🎙️ 发来一条 ${estDuration}" 语音消息` : `🎙️ Sent a ${estDuration}" voice message`
    );

    if (autoSpeak) {
      window.setTimeout(() => {
        void playVoiceMessage(botMsg);
      }, 180);
    }
  };

  const sendVoiceBar = async (
    durationSec: number,
    audioUrl?: string,
    audioBase64?: string,
    audioMimeType?: string
  ) => {
    if (entryNeedsIdentity || gateReached || typing) return;
    const clampedSec = Math.max(1, Math.min(60, Math.round(durationSec)));
    const userMsgId = `u-voice-${Date.now()}`;
    const userVoice: VoiceMessageData = {
      durationSec: clampedSec,
      audioUrl,
      waveform: createVoiceWaveform(Date.now()),
      transcript:
        lang === 'zh'
          ? `我的语音消息（${clampedSec} 秒）`
          : `My voice message (${clampedSec}s)`,
    };
    const userMsg: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: lang === 'zh' ? `[语音消息 ${clampedSec}"]` : `[Voice ${clampedSec}"]`,
      ts: Date.now(),
      voice: userVoice,
    };

    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;
    catchUpAttemptedRef.current[profile.id] = userMsgId;
    pendingWaitOriginRef.current[profile.id] = Date.now();
    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });

    await deliverCompanionVoiceReply(nextMessages, nextCount, true, {
      userPrompt:
        lang === 'zh'
          ? '嗨，刚才给你发了一段语音，听听我们聊聊近况吧。'
          : 'Hey, I just sent you a quick voice note!',
      audioBase64,
      audioMimeType,
      userVoiceMsgId: userMsgId,
    });
  };

  const handleTriggerCompanionVoice = () => {
    if (entryNeedsIdentity || typing || botVoiceCount >= MAX_COMPANION_VOICE_REPLIES) return;
    void deliverCompanionVoiceReply(messages, userCount, true, { forceVoice: true });
  };

  const startVoiceRecording = async () => {
    if (entryNeedsIdentity || gateReached || typing || isRecording) return;
    stopVoicePlayback();
    setIsRecording(true);
    setRecordingSec(1);
    recordStartRef.current = Date.now();
    audioChunksRef.current = [];

    recordTimerRef.current = window.setInterval(() => {
      const elapsed = Math.max(1, Math.floor((Date.now() - recordStartRef.current) / 1000) + 1);
      setRecordingSec(elapsed);
      if (elapsed >= 60) {
        stopVoiceRecording(true);
      }
    }, 400);

    try {
      if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        recorder.start();
      }
    } catch {
      // Gracefully keep simulated recording timer active when mic permission is unavailable
    }
  };

  const stopVoiceRecording = (shouldSend: boolean) => {
    if (!isRecording) return;
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - recordStartRef.current) / 1000) || recordingSec || 1
    );

    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    const stream = mediaStreamRef.current;
    mediaRecorderRef.current = null;
    mediaStreamRef.current = null;
    setIsRecording(false);
    setRecordingSec(0);

    if (!shouldSend) {
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.onstop = null;
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stream?.getTracks().forEach((tr) => tr.stop());
      audioChunksRef.current = [];
      return;
    }

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = async () => {
        stream?.getTracks().forEach((tr) => tr.stop());
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        let blobUrl: string | undefined;
        let audioBase64: string | undefined;
        const mimeType = recorder.mimeType || 'audio/webm';
        if (chunks.length > 0) {
          try {
            const blob = new Blob(chunks, { type: mimeType });
            blobUrl = URL.createObjectURL(blob);
            if (blob.size > 0 && blob.size <= 3_500_000) {
              audioBase64 = await blobToBase64(blob);
            }
          } catch {
            blobUrl = undefined;
          }
        }
        void sendVoiceBar(elapsedSec, blobUrl, audioBase64, mimeType);
      };
      try {
        recorder.stop();
        return;
      } catch {
        // fallback below
      }
    }

    stream?.getTracks().forEach((tr) => tr.stop());
    audioChunksRef.current = [];
    void sendVoiceBar(elapsedSec);
  };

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
    if (!cleaned || entryNeedsIdentity || gateReached || typing) return;

    const sessionId = ++replySessionRef.current;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: cleaned,
      ts: Date.now(),
    };
    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;
    const currentBotVoices = countBotVoiceMessages(nextMessages);
    const currentBotCount = countBotMessages(nextMessages);
    const shouldReplyWithVoice = pickReplyIsVoice(
      profile.id,
      currentBotCount,
      currentBotVoices,
      voiceReplyEnabled && !isVoicePausedForProfile(profile.id)
    );
    const isFinalVoice = shouldReplyWithVoice && currentBotVoices === MAX_COMPANION_VOICE_REPLIES - 1;
    const shouldInviteContact = !telegramAccount && (currentBotCount === 3 || isFinalVoice);

    catchUpAttemptedRef.current[profile.id] = userMsg.id;
    pendingWaitOriginRef.current[profile.id] = Date.now();
    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    setInput('');

    // Honor admin Rest-Mode switch & per-minute / per-session auto-reply limits
    const liveCfg = await fetchLiveChatSettings();
    if (replySessionRef.current !== sessionId) return;
    if (!liveCfg.autoReplyEnabled) return;
    if (liveCfg.maxRepliesPerSession > 0 && currentBotCount >= liveCfg.maxRepliesPerSession) {
      return;
    }
    const nowTs = Date.now();
    const recentList = (recentAutoReplyTsRef.current[profile.id] ?? []).filter(
      (ts) => nowTs - ts < 60_000
    );
    let rateAdjustedOrigin = pendingWaitOriginRef.current[profile.id] || nowTs;
    if (recentList.length >= liveCfg.maxRepliesPerMinute) {
      const sorted = [...recentList].sort((a, b) => a - b);
      const oldestBlocking = sorted[sorted.length - liveCfg.maxRepliesPerMinute];
      const nextWindowAt = oldestBlocking + 61_000 - Math.max(5, liveCfg.minDelaySec) * 1000;
      rateAdjustedOrigin = Math.max(rateAdjustedOrigin, nextWindowAt);
    }

    // Fetch external auto-chat site / persona-grounded AI reply via backend during human reply delay
    let replyText = '';
    let replyMood: string | undefined;
    let replyMouthCue: string | undefined;
    let autoReplyPaused = false;
    let synthResult: { audioUrl?: string; durationSec?: number; voiceDisabled?: boolean } = {};
    const prepareTask = (async () => {
      const smart = await requestSmartChatReply({
        userMessage: cleaned,
        historySource: nextMessages,
        replyMode: shouldReplyWithVoice ? 'voice' : 'text',
        isFinalVoice,
        shouldInviteContact,
      });
      if (smart.autoReplyPaused && smart.pauseReason !== 'rate_limit') {
        autoReplyPaused = true;
        return;
      }
      replyText = smart.reply;
      replyMood = smart.mood;
      replyMouthCue = smart.mouthCue;

      if (!replyText) {
        replyText = generateLocalReply(cleaned, profile, lang);
        if (shouldInviteContact) {
          const inviteLang = detectReplyLang(cleaned, lang);
          replyText =
            inviteLang === 'zh'
              ? `${replyText} 要是聊得来，认证完也可以申请加个联系方式。`
              : `${replyText} If we click, feel free to exchange contact info once verified.`;
        }
      }

      if (shouldReplyWithVoice && replyText) {
        synthResult = await synthesizeCompanionVoiceAudio(replyText, {
          mood: replyMood,
          mouthCue: replyMouthCue,
        });
      }
    })();

    if (!pendingWaitOriginRef.current[profile.id]) {
      pendingWaitOriginRef.current[profile.id] = rateAdjustedOrigin;
    }
    const waitStartedAt = Math.max(pendingWaitOriginRef.current[profile.id], rateAdjustedOrigin);
    const replyPaceOverride =
      currentBotCount === 0
        ? { min: 6, max: 8 }
        : currentBotCount === 1
          ? { min: 9, max: 11 }
          : undefined;

    const ok = await waitHumanReplyPace(
      shouldReplyWithVoice ? 'recording' : 'typing',
      Math.max(20, cleaned.length + 14),
      sessionId,
      prepareTask,
      replyPaceOverride,
      waitStartedAt
    );
    delete pendingWaitOriginRef.current[profile.id];
    if (!ok || autoReplyPaused || !replyText) return;
    recentAutoReplyTsRef.current[profile.id] = [...recentList, Date.now()];

    const latestBase =
      latestThreadStateRef.current.messages.length >= nextMessages.length
        ? latestThreadStateRef.current.messages
        : nextMessages;
    const syncedCount = Math.max(nextCount, latestThreadStateRef.current.userCount);

    const cleanTextReply = cleanChatDotsAndLength(replyText, lang);
    const botMsgId = `b-${Date.now()}`;
    const deliverRealVoice =
      shouldReplyWithVoice && Boolean(synthResult.audioUrl) && !synthResult.voiceDisabled;
    if (deliverRealVoice && synthResult.audioUrl) {
      synthesizedVoiceUrlsRef.current.set(botMsgId, synthResult.audioUrl);
    }

    if (deliverRealVoice) {
      const botVoice: VoiceMessageData = {
        durationSec:
          synthResult.durationSec ??
          Math.max(
            3,
            Math.min(12, Math.round(cleanTextReply.length / (lang === 'zh' || lang === 'ja' ? 4.4 : 11.5)))
          ),
        audioUrl: synthResult.audioUrl,
        waveform: createVoiceWaveform(Date.now()),
        transcript: cleanTextReply,
        mood: replyMood,
        mouthCue: replyMouthCue,
      };
      const botMsg: ChatMessage = {
        id: botMsgId,
        sender: 'bot',
        text: cleanTextReply,
        ts: Date.now(),
        voice: botVoice,
      };
      const msgsAfterVoice = [...latestBase, botMsg];
      const contactCardMsg = buildSmartContactCardMessage(msgsAfterVoice, cleaned);
      onUpdateThread(profile.id, {
        messages: contactCardMsg ? [...msgsAfterVoice, contactCardMsg] : msgsAfterVoice,
        userCount: syncedCount,
        updatedAt: Date.now(),
      });
      onBotMessageReceived?.(profile, cleanTextReply);
      return;
    }

    const chunks = splitIntoSequentialTextBubbles(cleanTextReply);
    let runningMsgs = latestBase;
    for (let idx = 0; idx < chunks.length; idx += 1) {
      const part = chunks[idx];
      if (idx > 0) {
        if (replySessionRef.current !== sessionId) return;
        setReplyActivity('typing');
        await new Promise((resolve) =>
          window.setTimeout(resolve, 2200 + Math.min(1800, part.length * 90))
        );
        if (replySessionRef.current === sessionId) {
          setReplyActivity('idle');
        } else {
          return;
        }
      }
      const botMsg: ChatMessage = {
        id: `${botMsgId}-${idx}`,
        sender: 'bot',
        text: part,
        ts: Date.now(),
      };
      runningMsgs = [...runningMsgs, botMsg];
      const isLastChunk = idx === chunks.length - 1;
      const contactCardMsg = isLastChunk ? buildSmartContactCardMessage(runningMsgs, cleaned) : null;
      if (contactCardMsg) {
        runningMsgs = [...runningMsgs, contactCardMsg];
      }
      onUpdateThread(profile.id, {
        messages: runningMsgs,
        userCount: syncedCount,
        updatedAt: Date.now(),
      });
      onBotMessageReceived?.(profile, part);
    }
  };

  // Send in-chat interactive invite card for KTV Singing, Cinema Movie, or Profile/Room Share
  const sendActivityInvite = async (kind: 'ktv' | 'cinema' | 'share') => {
    if (entryNeedsIdentity || typing) return;

    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/#discover`
        : 'https://citylife.app/#discover';

    if (kind === 'share') {
      try {
        await navigator.clipboard?.writeText(
          lang === 'zh'
            ? `我在同城生活与 ${profile.name}（${profile.city}）在线互动，一起来体验 KTV 唱歌、看电影与精致约会吧：${shareUrl}`
            : `Chatting with ${profile.name} (${profile.city}) on City Life — join us for KTV, Cinema & curated local dining: ${shareUrl}`
        );
      } catch {
        // ignore clipboard denial in sandboxed iframe
      }
      const notice =
        lang === 'zh'
          ? `已复制 ${profile.firstName} 的专属名片与邀请链接！`
          : `Copied ${profile.firstName}'s profile & room invite link!`;
      setShareToast(notice);
      window.setTimeout(() => {
        setShareToast((curr) => (curr === notice ? null : curr));
      }, 2800);
    }

    const inviteData: ActivityInviteData =
      kind === 'ktv'
        ? {
            kind: 'ktv',
            titleZh: `邀请 ${profile.firstName} 一起 KTV 唱歌`,
            titleEn: `KTV Singing Duet with ${profile.firstName}`,
            subtitleZh: 'VIP 线上包厢已就绪 · 实时点歌开麦合唱',
            subtitleEn: 'VIP Online KTV Room ready · Queue songs & sing live',
          }
        : kind === 'cinema'
          ? {
              kind: 'cinema',
              titleZh: `邀请 ${profile.firstName} 一起看电影 / 直播`,
              titleEn: `Watch Movie Together with ${profile.firstName}`,
              subtitleZh: '私人同步放映厅 · 边看电影边发语音聊天',
              subtitleEn: 'Private synced screening room · Chat while watching',
            }
          : {
              kind: 'share',
              titleZh: `已分享 ${profile.name} 的专属私密空间`,
              titleEn: `Shared ${profile.name}'s Private Lounge Card`,
              subtitleZh: `${profileJob(profile, 'zh')} · ${profile.city} · 当前在线`,
              subtitleEn: `${profileJob(profile, 'en')} · ${profile.city} · Online Now`,
              shareUrl,
            };

    const userMsg: ChatMessage = {
      id: `act-${kind}-${Date.now()}`,
      sender: 'user',
      text: lang === 'zh' ? `[${inviteData.titleZh}]` : `[${inviteData.titleEn}]`,
      ts: Date.now(),
      activityInvite: inviteData,
    };

    const nextMessages = [...messages, userMsg];
    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount,
      updatedAt: Date.now(),
    });

    const sessionId = ++replySessionRef.current;
    const currentBotVoices = countBotVoiceMessages(nextMessages);
    const shouldReplyWithVoice =
      voiceReplyEnabled &&
      !isVoicePausedForProfile(profile.id) &&
      currentBotVoices < MAX_COMPANION_VOICE_REPLIES;

    const replyText =
      kind === 'ktv'
        ? lang === 'zh'
          ? `好呀，我正好想听点轻松的歌，点开上面的 KTV 卡片就行。`
          : `Sure, I'd love to listen to some relaxing songs — tap the KTV card above.`
        : kind === 'cinema'
          ? lang === 'zh'
            ? `这个不错，刚好想看部老电影放松一下，点开观影卡片吧。`
            : `Sounds nice, I was just thinking about watching a movie — tap the card above.`
          : lang === 'zh'
            ? `谢谢你的分享，有空随时再来聊。`
            : `Thanks for sharing, feel free to chat anytime.`;

    let synthResult: { audioUrl?: string; durationSec?: number; voiceDisabled?: boolean } = {};
    const synthPromise = shouldReplyWithVoice
      ? synthesizeCompanionVoiceAudio(replyText).then((res) => {
          synthResult = res;
        })
      : undefined;

    const ok = await waitHumanReplyPace(
      shouldReplyWithVoice ? 'recording' : 'typing',
      replyText.length,
      sessionId,
      synthPromise
    );
    if (!ok) return;

    const botMsgId = `b-act-${Date.now()}`;
    const deliverActivityVoice =
      shouldReplyWithVoice && Boolean(synthResult.audioUrl) && !synthResult.voiceDisabled;
    if (deliverActivityVoice && synthResult.audioUrl) {
      synthesizedVoiceUrlsRef.current.set(botMsgId, synthResult.audioUrl);
    }

    const botMsg: ChatMessage = {
      id: botMsgId,
      sender: 'bot',
      text: replyText,
      ts: Date.now(),
      ...(deliverActivityVoice
        ? {
            voice: {
              durationSec:
                synthResult.durationSec ?? Math.max(4, Math.min(11, Math.round(replyText.length / 4.5))),
              audioUrl: synthResult.audioUrl,
              waveform: createVoiceWaveform(Date.now()),
              transcript: replyText,
            },
          }
        : {}),
    };

    onUpdateThread(profile.id, {
      messages: [...nextMessages, botMsg],
      userCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(profile, replyText);
  };

  const sendOrderShare = async (card: SharedOrderCardData) => {
    if (entryNeedsIdentity || typing) return;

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
    if (christmasMode && cardWithStatus.category === 'gift') {
      setSantaBanner(
        lang === 'zh'
          ? `圣诞老人已乘雪橇将「${cardTitle}」送达给 ${profile.firstName}！`
          : `Santa's sleigh just delivered "${cardTitle}" to ${profile.firstName}!`
      );
      window.setTimeout(() => setSantaBanner(null), 3600);
    }
    const sessionId = ++replySessionRef.current;

    if (!isCertifiedMember) {
      setReplyActivity('reading');
      await new Promise((resolve) => window.setTimeout(resolve, 1100));
      if (replySessionRef.current !== sessionId) return;
      setReplyActivity('idle');

      const verifyNotice: ChatMessage = {
        id: `sys-verify-order-${Date.now()}`,
        sender: 'system',
        text:
          lang === 'zh'
            ? `订单需验证提醒：您发出的订单「${cardTitle}」（单号 ${cardWithStatus.orderNo}）显示【需要验证】。当前账号暂未认证会员，请联系官方客服 ${chatSupportTg} 完成订单核验与会员权限开通。`
            : `Order Verification Required: Order "${cardTitle}" (${cardWithStatus.orderNo}) requires member verification. Please contact Support (${chatSupportTg}) to verify and activate.`,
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
    const ok = await waitHumanReplyPace('typing', replyText.length, sessionId);
    if (!ok) return;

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

    const sessionId = ++replySessionRef.current;
    const happyReply =
      action === 'accepted_split'
        ? lang === 'zh'
          ? `太棒了！那我们联系接待客服 ${chatSupportTg} 锁定席位和 8 折账单，到时候见呀～`
          : `Awesome! Let's confirm our 20% OFF reservation with ${chatSupportTg} — can't wait!`
        : lang === 'zh'
          ? `谢谢你的大方和贴心！我已经联系礼宾 ${chatSupportTg} 登记我们的美食约会啦～`
          : `You are so generous, thank you! Let's finalize the table with ${chatSupportTg}.`;

    const ok = await waitHumanReplyPace('typing', happyReply.length, sessionId);
    if (!ok) return;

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
          return '已确认 AA 预估花费';
        case 'accepted_full':
          return '已按全额预算估算';
        case 'confirmed':
          return '后台已记录预算参考';
        case 'paid':
          return '花费预算已核对（无线上交易）';
        default:
          return isCertifiedMember ? '花费计算参考 · 8折估算' : '需要会员验证 · 暂未认证';
      }
    }
    switch (status) {
      case 'verification_required':
        return 'Verification Required · Contact Support';
      case 'accepted_split':
        return 'AA Estimate Agreed (50/50)';
      case 'accepted_full':
        return 'Full Cost Estimate';
      case 'confirmed':
        return 'Logged by Concierge';
      case 'paid':
        return 'Estimate Verified (No Payment)';
      default:
        return isCertifiedMember ? 'Cost Estimate · 20% OFF' : 'Verification Required';
    }
  };

  const formatMsgTime = (ts?: number) => {
    const d = new Date(ts || Date.now());
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <>
      {/* FULL-SCREEN WHATSAPP-INSPIRED EMERALD CHAT VIEW */}
      <div
        style={viewportStyle}
        className="fixed inset-0 z-50 flex flex-col bg-[#EFEAE2]"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={sheetStyle}
          className="w-full max-w-full h-full bg-[#EFEAE2] overflow-hidden flex flex-col animate-modal-in relative"
        >
          {/* Compact WhatsApp-Inspired Deep Emerald Header */}
          <div
            {...handleProps}
            className="bg-[#075E54] text-white px-3 sm:px-5 py-2.5 border-b border-[#064E46] shrink-0 select-none shadow-[0_1px_6px_rgba(7,94,84,0.22)]"
          >
            <div className="max-w-[880px] mx-auto flex items-center gap-2 sm:gap-3">
              {/* Refined compact native-style back button */}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('chat.back')}
                title={t('chat.back')}
                className="w-8 h-8 rounded-full hover:bg-white/15 active:bg-white/22 text-white/95 hover:text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.2} />
              </button>

              <div className="relative w-9 h-9 sm:w-10 sm:h-10 shrink-0">
                <div className="w-full h-full rounded-full overflow-hidden ring-1 ring-white/25 shadow-2xs">
                  <EditorialPortrait profile={profile} compact className="w-full h-full" />
                </div>
                <span
                  title={lang === 'zh' ? '当前在线' : 'Online'}
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#25D366] ring-2 ring-[#075E54]"
                />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-[15.5px] font-semibold tracking-tight leading-tight truncate text-white">
                  {profile.name}
                </h3>
                <p className="text-[11.5px] text-[#CBEAE3] leading-tight truncate mt-0.5">
                  {replyActivity === 'recording' ? (
                    <span className="text-[#6EE7B7] font-medium inline-flex items-center gap-1">
                      <Mic className="w-3 h-3 animate-pulse" />
                      <span>
                        {lang === 'zh' ? '对方正在说话...' : 'recording audio...'}
                      </span>
                    </span>
                  ) : replyActivity === 'typing' ? (
                    <span className="text-[#6EE7B7] font-medium">
                      {lang === 'zh' ? '对方正在输入...' : 'typing...'}
                    </span>
                  ) : (
                    <>
                      <span className="text-[#6EE7B7] font-medium">
                        {pickLang(lang, {
                          en: 'Online',
                          zh: '当前在线',
                          ko: '현재 온라인',
                          ja: 'オンライン中',
                          fr: 'En ligne',
                        })}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-white/45">
                        ·
                      </span>
                      <span>
                        {profileJob(profile, lang)} · {profile.city}
                      </span>
                    </>
                  )}
                </p>
              </div>

              {/* Uniform circular header utility buttons */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoiceReplyEnabled((v) => !v)}
                  aria-label={
                    lang === 'zh'
                      ? voiceReplyEnabled
                        ? '关闭语音回复'
                        : '开启语音回复'
                      : voiceReplyEnabled
                        ? 'Mute companion voice'
                        : 'Enable companion voice'
                  }
                  title={
                    lang === 'zh'
                      ? voiceReplyEnabled
                        ? '人物语音回复：已开启'
                        : '人物语音回复：已关闭'
                      : voiceReplyEnabled
                        ? 'Voice replies: On'
                        : 'Voice replies: Off'
                  }
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                    voiceReplyEnabled
                      ? 'bg-white/16 text-white hover:bg-white/24'
                      : 'text-white/65 hover:text-white hover:bg-white/12'
                  }`}
                >
                  {voiceReplyEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setInterestsOpen(true)}
                  aria-label={t('chat.interestsBtn')}
                  title={t('chat.interestsBtn')}
                  className="w-8 h-8 rounded-full text-white/85 hover:text-white hover:bg-white/15 inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Heart className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Clean Disciplined Sub-bar */}
          <div className="bg-[#F7FAF8] text-[#3B4A54] px-3.5 sm:px-5 py-1.5 border-b border-[#E2EAE6] shrink-0">
            <div className="max-w-[880px] mx-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-[12px]">
                <div
                  key={userCount}
                  className="inline-flex items-center gap-1 font-medium animate-flame-pop whitespace-nowrap shrink-0"
                >
                  <Flame
                    className={`w-3.5 h-3.5 ${
                      userCount > 0 ? 'text-[#008069]' : 'text-[#8696A0]'
                    }`}
                    fill={userCount > 0 ? '#25D366' : 'none'}
                  />
                  <span className="text-[#54656F]">{t('chat.flameLabel')}</span>
                  <span className="font-mono-tabular font-semibold text-[#075E54]">
                    × {userCount}
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-[#C5D2CC]"
                >
                  ·
                </span>

                {hasCompletedIdentityCheck ? (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] font-medium text-[#059669] whitespace-nowrap shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'zh' ? '认证会员 · 1对1聊天已解锁' : 'Certified · Unlocked'}</span>
                  </span>
                ) : hasSubmittedContact ? (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] font-medium text-[#059669] whitespace-nowrap shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'zh' ? '已留联系方式 · 可继续聊天' : 'Contact Saved · Chat Unlocked'}</span>
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] text-[#667781] whitespace-nowrap shrink-0">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>{t('chat.exclusiveTag')}</span>
                  </span>
                )}

                {verifiedRealName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E7F8F0] border border-[#B7E6D0] text-[11px] font-semibold text-[#065F46] whitespace-nowrap max-w-[140px] truncate">
                    <UserCheck className="w-3 h-3 shrink-0 text-[#059669]" />
                    <span className="truncate">{verifiedRealName}</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setContactInput((prev) => prev || telegramAccount || '');
                  setWhatsappInput((prev) => prev || whatsappAccount || '');
                  setApplyBarOpen((prev) => !prev);
                }}
                className="h-7 px-2.5 rounded-md bg-[#E7F8F0] hover:bg-[#D5F3E5] border border-[#B7E6D0] text-[11.5px] font-semibold text-[#075E54] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <TelegramLogo size="xs" />
                <span>{lang === 'zh' ? '加飞机 / WhatsApp' : 'Add Contacts'}</span>
              </button>
            </div>
          </div>

          {shareToast && (
            <div className="bg-[#E7F8F0] border-b border-[#B7E6D0] px-4 py-1.5 text-center text-[12px] font-medium text-[#075E54] flex items-center justify-center gap-1.5 animate-modal-in shrink-0">
              <Check className="w-3.5 h-3.5 text-[#008069]" />
              <span>{shareToast}</span>
            </div>
          )}

          {santaBanner && (
            <div className="bg-gradient-to-r from-[#7F1D22] via-[#5E161C] to-[#0F3D2E] border-b border-[#D4B475]/50 px-4 py-2 text-white flex items-center justify-center gap-2.5 animate-modal-in shrink-0 shadow-sm">
              <SantaClausEmblemSvg className="w-7 h-7 shrink-0" />
              <span className="text-[12px] font-semibold text-[#FEF3C7]">{santaBanner}</span>
            </div>
          )}

          {/* Inline Contact Strip (Telegram OR WhatsApp, no mandatory camera check; saved directly to Admin) */}
          {applyBarOpen && (
            <div ref={applyBarRef} className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-3.5 sm:px-5 py-3 shrink-0 animate-modal-in">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const rawTg = (contactInput || telegramAccount || '').trim();
                  const normalized = rawTg ? normalizeTelegramHandle(rawTg) : '';
                  const cleanWhatsapp = normalizeWhatsappContact(whatsappInput);
                  if (!rawTg && !cleanWhatsapp) {
                    setTgErr(
                      lang === 'zh'
                        ? '请至少填写一个联系方式（Telegram 飞机号 或 WhatsApp 账号）。'
                        : 'Enter at least one contact (Telegram handle or WhatsApp).'
                    );
                    return;
                  }
                  if (rawTg && !isValidLoggableTelegramHandle(normalized)) {
                    setTgErr(
                      lang === 'zh'
                        ? 'Telegram 飞机号格式不正确（5-32位字母开头的 @用户名 或带区号 +手机号）'
                        : 'Enter a valid Telegram @username (5–32 chars) or +phone.'
                    );
                    return;
                  }
                  if (!rawTg && cleanWhatsapp.length < 5) {
                    setTgErr(
                      lang === 'zh'
                        ? '请输入有效的 WhatsApp 账号（至少 5 位）。'
                        : 'Enter a valid WhatsApp contact (at least 5 chars).'
                    );
                    return;
                  }
                  if (applyingTg) return;
                  const cleanMsg = supportMessage.trim();
                  setTgErr('');
                  setApplyingTg(true);
                  try {
                    if (onUnlockChatContact) {
                      const res = await onUnlockChatContact({
                        profile,
                        telegramHandle: normalized || undefined,
                        whatsapp: cleanWhatsapp || undefined,
                        supportMessage: cleanMsg || undefined,
                        hasMessagedSupport: messagedSupport,
                      });
                      if (res.ok) {
                        onUnlockExclusiveTelegram(profile.id);
                        setGateFeedback(
                          lang === 'zh'
                            ? `已提交并同步后台！${res.telegramHandle ? `飞机号 ${res.telegramHandle}` : ''}${res.telegramHandle && res.whatsapp ? ' · ' : ''}${res.whatsapp ? `WhatsApp ${res.whatsapp}` : ''} · 找客服 ${chatSupportTg} 要联系方式即可升级认证会员。`
                            : `Saved & synced! Message ${chatSupportTg} to request contact details & become a Certified Member.`
                        );
                        setApplyBarOpen(false);
                      } else {
                        setTgErr(res.error || (lang === 'zh' ? '提交失败，请重试。' : 'Submission failed.'));
                      }
                    } else if (normalized && onSubmitTelegramApplication) {
                      const res = await onSubmitTelegramApplication(normalized, profile, {
                        supportMessage: cleanMsg || undefined,
                        hasMessagedSupport: messagedSupport,
                        whatsapp: cleanWhatsapp || undefined,
                        source: 'chat',
                      });
                      if (res.ok) {
                        onUnlockExclusiveTelegram(profile.id);
                        setApplyBarOpen(false);
                      } else {
                        setTgErr(res.error || 'Failed');
                      }
                    }
                  } finally {
                    setApplyingTg(false);
                  }
                }}
                className="max-w-[820px] mx-auto space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-[#065F46]">
                  <span className="inline-flex items-center gap-1.5">
                    <TelegramLogo size="xs" />
                    <span>
                      {lang === 'zh'
                        ? `提交联系方式解锁 ${profile.firstName} 聊天（Telegram 飞机 / WhatsApp 至少填一个）：`
                        : `Submit contact to unlock chat with ${profile.firstName} (Telegram or WhatsApp):`}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={buildTelegramUrl(chatSupportTg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#047857] hover:underline"
                    >
                      <span>
                        {lang === 'zh'
                          ? `找客服 ${chatSupportTg} 认证`
                          : `Support ${chatSupportTg}`}
                      </span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {supportConfig.whatsapp && (
                      <a
                        href={buildWhatsappUrl(supportConfig.whatsapp) || undefined}
                        target={buildWhatsappUrl(supportConfig.whatsapp) ? '_blank' : undefined}
                        rel={buildWhatsappUrl(supportConfig.whatsapp) ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#047857] hover:underline"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WS: {supportConfig.whatsapp}</span>
                      </a>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    ref={contactInputRef}
                    type="text"
                    value={contactInput}
                    onChange={(e) => {
                      setContactInput(e.target.value);
                      if (tgErr) setTgErr('');
                    }}
                    placeholder={
                      lang === 'zh' ? 'Telegram 飞机号，如 @username' : 'Telegram @username'
                    }
                    className="sm:col-span-3 h-8.5 px-3 rounded-lg border border-[#6EE7B7] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                  <input
                    type="text"
                    value={whatsappInput}
                    onChange={(e) => {
                      setWhatsappInput(e.target.value);
                      if (tgErr) setTgErr('');
                    }}
                    placeholder={
                      lang === 'zh'
                        ? 'WhatsApp（飞机/WS 至少填一个）'
                        : 'WhatsApp (at least one contact)'
                    }
                    className="sm:col-span-3 h-8.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                  <input
                    type="text"
                    value={supportMessage}
                    onChange={(e) => {
                      setSupportMessage(e.target.value);
                      if (tgErr) setTgErr('');
                    }}
                    placeholder={
                      lang === 'zh'
                        ? '给客服的备注消息（选填，不填也能提交）'
                        : 'Optional note for Support'
                    }
                    className="sm:col-span-4 h-8.5 px-3 rounded-lg border border-[#6EE7B7] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                  <button
                    type="submit"
                    disabled={applyingTg || (!contactInput.trim() && !whatsappInput.trim())}
                    className="sm:col-span-2 h-8.5 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    {lang === 'zh' ? '提交并解锁' : 'Save & Unlock'}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11.5px] text-[#065F46] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={messagedSupport}
                    onChange={(e) => {
                      setMessagedSupport(e.target.checked);
                      if (tgErr) setTgErr('');
                    }}
                    className="rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
                  />
                  <span>
                    {lang === 'zh'
                      ? `我已联系客服 ${chatSupportTg} 获取联系方式（选填；提交飞机/WS 即可立即继续聊天）`
                      : `I have contacted ${chatSupportTg} for details (optional to unlock chat)`}
                  </span>
                </label>
                {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}
              </form>
            </div>
          )}

          {/* WhatsApp-Style Warm Neutral Message Canvas */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3.5 sm:px-6 py-4 bg-[radial-gradient(circle_at_top,#F4EFE6_0%,#EAE4D9_100%)]"
          >
            <div className="max-w-[840px] mx-auto flex flex-col gap-3">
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

                const isSantaGiftCard =
                  christmasMode && card.category === 'gift' && !isCompanionInvite;
                const isResolved = card.status && card.status !== 'pending';

                return (
                  <div
                    key={m.id}
                    className={`w-[92%] max-w-[356px] rounded-2xl overflow-hidden border shadow-[0_1px_4px_rgba(11,20,26,0.08)] ${
                      isCompanionInvite
                        ? 'self-start border-[#B7E6D0] bg-white'
                        : isSantaGiftCard
                          ? 'self-end border-[#D4B475]/70 bg-white'
                          : isFlowerCard
                            ? 'self-end border-[#E2C2C8] bg-white'
                            : 'self-end border-[#C2E5D3] bg-white'
                    }`}
                  >
                    {/* Voucher Header */}
                    <div
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-white ${
                        isCompanionInvite
                          ? 'bg-gradient-to-r from-[#075E54] to-[#008069]'
                          : isSantaGiftCard
                            ? 'bg-gradient-to-r from-[#7F1D22] via-[#66191E] to-[#0F3D2E]'
                            : isFlowerCard
                              ? 'bg-gradient-to-r from-[#9B5160] to-[#B56977]'
                              : isGift
                                ? 'bg-gradient-to-r from-[#075E54] to-[#0E7C6B]'
                                : 'bg-[#111B21]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isSantaGiftCard ? (
                          <SantaClausEmblemSvg className="w-7.5 h-7.5 shrink-0" />
                        ) : (
                          <span className="w-6.5 h-6.5 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                            <CategoryIcon className="w-3.5 h-3.5 text-white" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-white truncate">
                            {isSantaGiftCard
                              ? lang === 'zh'
                                ? `圣诞老人代送 · 给 ${profile.firstName}`
                                : `Santa's Gift · For ${profile.firstName}`
                              : categoryHeading}
                          </p>
                          <p className="text-[10px] font-mono-tabular text-white/75 truncate">
                            {card.orderNo}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <Tag className="w-2.5 h-2.5" />
                        {isSantaGiftCard
                          ? lang === 'zh'
                            ? '圣诞限定 8折'
                            : 'Holiday 20% OFF'
                          : t('chat.shareDiscountBadge')}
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
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#54656F] pt-1 border-t border-[#EDF2EF]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#008069]" />
                          <span>{card.city}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <Calendar className="w-3 h-3 text-[#008069]" />
                          <span>{card.dateLabel}</span>
                        </span>
                      </div>

                      {/* Price & Mode Breakdown */}
                      <div className="p-2.5 rounded-xl bg-[#F7FAF8] border border-[#E2EAE6] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11.5px] font-semibold text-[#111B21]">
                            {card.splitBill
                              ? t('chat.sharePerPerson', { price: card.perPersonPrice })
                              : isGift
                                ? lang === 'zh'
                                  ? '礼物/全额花费估算'
                                  : 'Full Gift Cost Estimate'
                                : t('chat.shareFullTreat')}
                          </p>
                          <p
                            className={`mt-0.5 text-[10.5px] font-semibold inline-flex items-center gap-1 ${
                              card.status === 'verification_required' || (!isCertifiedMember && card.status === 'pending')
                                ? 'text-[#B45309]'
                                : isResolved
                                  ? 'text-[#008069]'
                                  : 'text-[#075E54]'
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

                      <div className="px-2.5 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#F59E0B]/35 text-[10.5px] font-medium text-[#92400E]">
                        {lang === 'zh'
                          ? '禁止资金交易 · 以上金额仅用于计算参考花费，无线上付款或转账'
                          : 'No financial transactions · Reference cost calculation only'}
                      </div>

                      {(card.status === 'verification_required' ||
                        (!isCertifiedMember && card.status === 'pending')) && (
                        <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 flex items-center justify-between gap-2">
                          <p className="text-[11px] leading-snug text-[#92400E] font-medium">
                            {lang === 'zh'
                              ? '记录显示需要会员验证，请联系客服开通并核验。'
                              : 'Requires member verification via Support.'}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenMembershipGate?.(
                                'partner_chat',
                                profile,
                                lang === 'zh'
                                  ? `预算单「${cardTitle}」（${card.orderNo}）需要验证会员权限，请联系客服 ${chatSupportTg} 核验开通。`
                                  : `Estimate "${cardTitle}" (${card.orderNo}) requires verification via Support ${chatSupportTg}.`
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

                      {/* Interactive Accept Buttons when Companion Sends a Dining / Shared Cost Estimate */}
                      {isCompanionInvite && !isResolved ? (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={typing}
                            onClick={() =>
                              void handleRespondCompanionOrder(m.id, card, 'accepted_split')
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#00A884] hover:bg-[#008F72] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>
                              {card.category === 'restaurant'
                                ? lang === 'zh'
                                  ? '一起吃饭 (AA算花费)'
                                  : 'Join · Split Est.'
                                : lang === 'zh'
                                  ? '按 AA 计算花费'
                                  : 'Split 50/50 Est.'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={typing}
                            onClick={() =>
                              void handleRespondCompanionOrder(m.id, card, 'accepted_full')
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#075E54] hover:bg-[#064E46] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>{lang === 'zh' ? '按全额预算计算' : 'Full Cost Est.'}</span>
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
                            href={buildTelegramUrl(card.telegramHandle || chatSupportTg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8.5 px-2.5 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <TelegramLogo size="xs" />
                            <span className="truncate">{card.telegramHandle || chatSupportTg}</span>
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
                    className={`mx-auto w-full max-w-[580px] px-4 py-3 rounded-xl border space-y-1.5 shadow-[0_1px_2px_rgba(11,20,26,0.05)] ${
                      isVerifyCard
                        ? 'bg-[#FFFBEB] border-[#F59E0B]/40 text-[#78350F]'
                        : 'bg-white/88 backdrop-blur-xs border-[#DCE5DF] text-[#3B4A54]'
                    }`}
                  >
                    <p
                      className={`text-[11.5px] font-semibold flex items-center gap-1.5 ${
                        isVerifyCard ? 'text-[#B45309]' : 'text-[#075E54]'
                      }`}
                    >
                      {isVerifyCard && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {isVerifyCard
                          ? lang === 'zh'
                            ? '暂未认证会员 · 需要联系客服开通与核验'
                            : 'Verification Required · Contact Support'
                          : lang === 'zh'
                            ? '系统对话设定 · 双人专属加密通道'
                            : 'Private 1-on-1 Conversation'}
                      </span>
                    </p>
                    <p className="text-[12.5px] leading-relaxed text-[#3B4A54]">{m.text}</p>
                    {isVerifyCard && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenMembershipGate?.('partner_chat', profile, m.text)
                          }
                          className="h-8 px-3 rounded-lg bg-[#075E54] hover:bg-[#064E46] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <TelegramLogo size="xs" />
                          <span>
                            {lang === 'zh'
                              ? `联系客服开通与验证 (${chatSupportTg})`
                              : `Verify via Concierge (${chatSupportTg})`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              if (m.activityInvite) {
                const inv = m.activityInvite;
                const InvIcon =
                  inv.kind === 'ktv' ? Music : inv.kind === 'cinema' ? Film : Share2;
                return (
                  <div
                    key={m.id}
                    className="self-end w-[90%] max-w-[336px] rounded-2xl overflow-hidden border border-[#C2E5D3] bg-white shadow-[0_1px_4px_rgba(11,20,26,0.08)]"
                  >
                    <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#075E54] to-[#0E7C6B] text-white flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                        <InvIcon className="w-4 h-4 text-white" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold truncate">
                          {lang === 'zh' ? inv.titleZh : inv.titleEn}
                        </p>
                        <p className="text-[10.5px] text-white/80 truncate">
                          {lang === 'zh' ? inv.subtitleZh : inv.subtitleEn}
                        </p>
                      </div>
                    </div>
                    <div className="p-3 bg-[#F7FAF8] flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[#3B4A54]">
                        {inv.kind === 'ktv'
                          ? lang === 'zh'
                            ? 'VIP 私人欢唱包间邀请'
                            : 'VIP KTV Invitation'
                          : inv.kind === 'cinema'
                            ? lang === 'zh'
                              ? '私人影院同步观影'
                              : 'Private Movie Screening'
                            : lang === 'zh'
                              ? '名片与房间链接已分享'
                              : 'Invite Link Shared'}
                      </span>
                      {inv.kind === 'ktv' && onOpenKtv ? (
                        <button
                          type="button"
                          onClick={onOpenKtv}
                          className="h-8 px-3 rounded-lg bg-[#008069] hover:bg-[#075E54] text-white text-[11.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {lang === 'zh' ? '进入 KTV 唱歌' : 'Enter KTV'}
                        </button>
                      ) : inv.kind === 'cinema' && onOpenCinema ? (
                        <button
                          type="button"
                          onClick={onOpenCinema}
                          className="h-8 px-3 rounded-lg bg-[#008069] hover:bg-[#075E54] text-white text-[11.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {lang === 'zh' ? '进入影院观影' : 'Watch Now'}
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#008069] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{lang === 'zh' ? '已复制' : 'Copied'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              if (m.contactCard) {
                const cc = m.contactCard;
                if (cc.kind === 'companion_direct') {
                  const tgHandle = (cc.telegramHandle || '').trim();
                  const waHandle = (cc.whatsapp || '').trim();
                  const waUrl = buildWhatsappUrl(waHandle);
                  const tgCopyKey = `${m.id}-tg`;
                  const waCopyKey = `${m.id}-wa`;
                  return (
                    <div
                      key={m.id}
                      className="self-start w-[92%] max-w-[356px] rounded-2xl overflow-hidden border border-[#B7E6D0] bg-white shadow-[0_1px_4px_rgba(11,20,26,0.08)]"
                    >
                      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#065F46] to-[#059669] text-white flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TelegramLogo size="xs" />
                          <span className="text-[12.5px] font-semibold truncate">
                            {lang === 'zh'
                              ? `${cc.profileName} · 私人联系方式`
                              : `${cc.profileName} · Direct Contact`}
                          </span>
                        </div>
                        <span className="text-[10.5px] font-medium text-[#D1FAE5] shrink-0">
                          {formatMsgTime(m.ts)}
                        </span>
                      </div>
                      <div className="p-3.5 space-y-2.5 bg-[#F8FCF9]">
                        <p className="text-[12px] text-[#3B4A54] leading-relaxed">{m.text}</p>
                        {tgHandle && (
                          <div className="p-2.5 rounded-xl bg-white border border-[#D1FAE5] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                Telegram
                              </p>
                              <p className="font-mono-tabular text-[13px] font-semibold text-[#111B21] truncate">
                                {tgHandle}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleCopyContactValue(tgCopyKey, tgHandle)}
                                className="h-7.5 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === tgCopyKey ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>
                                  {copiedContactKey === tgCopyKey
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              <a
                                href={buildTelegramUrl(tgHandle)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-7.5 px-2.5 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <span>{lang === 'zh' ? '添加' : 'Open'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        )}
                        {waHandle && (
                          <div className="p-2.5 rounded-xl bg-white border border-[#D1FAE5] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                WhatsApp
                              </p>
                              <p className="font-mono-tabular text-[13px] font-semibold text-[#111B21] truncate">
                                {waHandle}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleCopyContactValue(waCopyKey, waHandle)}
                                className="h-7.5 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === waCopyKey ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>
                                  {copiedContactKey === waCopyKey
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-7.5 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <span>{lang === 'zh' ? '添加' : 'Open'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                const liveSupportTg = cc.supportTelegram || chatSupportTg;
                const liveSupportWa = (cc.supportWhatsapp ?? supportConfig.whatsapp ?? '').trim();
                const liveSupportWaUrl = buildWhatsappUrl(liveSupportWa);
                return (
                  <div
                    key={m.id}
                    className="self-start w-[92%] max-w-[368px] rounded-2xl overflow-hidden border border-[#E5D3B3] bg-white shadow-[0_1px_4px_rgba(11,20,26,0.08)]"
                  >
                    <div className="px-3.5 py-2.5 bg-[#171614] text-white flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ShieldCheck className="w-4 h-4 text-[#C5AE87] shrink-0" />
                        <span className="text-[12.5px] font-semibold truncate">
                          {lang === 'zh'
                            ? `${cc.profileName} · 申请或留号对接客服`
                            : `${cc.profileName} · Apply via Concierge`}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono-tabular text-white/65 shrink-0">
                        {formatMsgTime(m.ts)}
                      </span>
                    </div>
                    <div className="p-3.5 space-y-2.5 bg-[#FAF8F4]">
                      <p className="text-[12px] text-[#3B4A54] leading-relaxed">{m.text}</p>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={buildTelegramUrl(liveSupportTg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-w-[140px] h-8.5 px-3 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <TelegramLogo size="xs" />
                          <span>
                            {lang === 'zh'
                              ? `找客服申请 (${liveSupportTg})`
                              : `Ask ${liveSupportTg}`}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        {liveSupportWa && (
                          <a
                            href={liveSupportWaUrl || undefined}
                            target={liveSupportWaUrl ? '_blank' : undefined}
                            rel={liveSupportWaUrl ? 'noopener noreferrer' : undefined}
                            className="h-8.5 px-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WS {liveSupportWa}</span>
                          </a>
                        )}
                      </div>
                      {activeTgLinks.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activeTgLinks.map((lnk) => (
                            <a
                              key={lnk.id}
                              href={buildTelegramUrl(lnk.telegramHandle)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-7 px-2 rounded-md border border-[#D7D1C6] bg-white hover:border-[#171614] text-[10.5px] font-medium text-[#171614] inline-flex items-center gap-1"
                            >
                              <span>{lnk.label}</span>
                              <span className="font-mono-tabular text-[#0284C7]">
                                {lnk.telegramHandle}
                              </span>
                            </a>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={openInlineSupportSubmitBar}
                        className="w-full h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'zh'
                            ? '提交我的飞机号 / WhatsApp 给客服'
                            : 'Submit My Telegram / WhatsApp to Support'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              }

              if (m.voice) {
                const isUser = m.sender === 'user';
                const isPlaying = playingMsgId === m.id;
                const isLoadingVoice = loadingVoiceMsgId === m.id;
                const showTranscript = Boolean(expandedTranscripts[m.id]);
                const barWidthClass =
                  m.voice.durationSec >= 9
                    ? 'min-w-[232px] sm:min-w-[268px]'
                    : m.voice.durationSec >= 5
                      ? 'min-w-[200px] sm:min-w-[232px]'
                      : 'min-w-[172px] sm:min-w-[198px]';

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1 max-w-[85%] ${
                      isUser ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <div
                      className={`${barWidthClass} px-3 py-2.5 rounded-2xl transition-all ${
                        isUser
                          ? 'bg-[#D9FDD3] text-[#111B21] border border-[#C3ECC0] rounded-tr-xs shadow-[0_1px_1.5px_rgba(11,20,26,0.08)]'
                          : 'bg-white text-[#111B21] border border-[#E5E9E7] rounded-tl-xs shadow-[0_1px_1.5px_rgba(11,20,26,0.07)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => void playVoiceMessage(m)}
                          aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
                          className={`w-8.5 h-8.5 rounded-full bg-[#00A884] hover:bg-[#008F72] text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                            isLoadingVoice ? 'animate-pulse opacity-80' : ''
                          }`}
                        >
                          {isPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          )}
                        </button>

                        {/* Animated Voice Waveform Bars */}
                        <div
                          onClick={() => void playVoiceMessage(m)}
                          className="flex-1 flex items-center gap-[3px] h-7 cursor-pointer"
                        >
                          {(m.voice.waveform?.length ? m.voice.waveform : createVoiceWaveform(12)).map(
                            (pct, idx) => (
                              <span
                                key={idx}
                                className={`flex-1 min-w-[2.5px] rounded-full transition-colors ${
                                  isPlaying ? 'voice-bar-playing' : ''
                                } ${
                                  isUser
                                    ? isPlaying
                                      ? 'bg-[#008069]'
                                      : 'bg-[#8EC59B]'
                                    : isPlaying
                                      ? 'bg-[#00A884]'
                                      : 'bg-[#C4D0CA]'
                                }`}
                                style={{
                                  height: `${Math.max(24, Math.min(96, pct))}%`,
                                  animationDelay: `${(idx % 6) * 0.09}s`,
                                }}
                              />
                            )
                          )}
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <span className="font-mono-tabular text-[11.5px] font-semibold text-[#3B4A54]">
                            {m.voice.durationSec}"
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[#667781] font-mono-tabular leading-none mt-0.5">
                            <span>{formatMsgTime(m.ts)}</span>
                            {isUser && <CheckCheck className="w-3 h-3 text-[#53BDEB]" />}
                          </span>
                        </div>
                      </div>

                      {showTranscript && m.voice.transcript && (
                        <p
                          className={`mt-2 pt-2 border-t text-[12.5px] leading-relaxed ${
                            isUser
                              ? 'border-[#B6E2B3] text-[#1F2C33]'
                              : 'border-[#EDF1EF] text-[#3B4A54]'
                          }`}
                        >
                          {m.voice.transcript}
                        </p>
                      )}
                    </div>

                    {m.voice.transcript && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTranscripts((prev) => ({
                            ...prev,
                            [m.id]: !prev[m.id],
                          }))
                        }
                        className="px-1.5 py-0.5 text-[11px] font-medium text-[#008069] hover:text-[#075E54] transition-colors cursor-pointer"
                      >
                        {showTranscript
                          ? lang === 'zh'
                            ? '收起文字'
                            : 'Hide text'
                          : lang === 'zh'
                            ? '转文字查看'
                            : 'Show transcript'}
                      </button>
                    )}
                  </div>
                );
              }

              const isUserText = m.sender === 'user';
              return (
                <div
                  key={m.id}
                  className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-[14.5px] leading-relaxed ${
                    isUserText
                      ? 'self-end bg-[#D9FDD3] text-[#111B21] border border-[#C3ECC0] rounded-tr-xs shadow-[0_1px_1.5px_rgba(11,20,26,0.08)]'
                      : 'self-start bg-white text-[#111B21] border border-[#E5E9E7] rounded-tl-xs shadow-[0_1px_1.5px_rgba(11,20,26,0.07)]'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781] font-mono-tabular leading-none">
                    <span>{formatMsgTime(m.ts)}</span>
                    {isUserText && <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />}
                  </div>
                </div>
              );
            })}

            {/* No mandatory camera/face verification gate inside message stream */}

            {replyActivity === 'recording' && (
              <div className="self-start px-3.5 py-2.5 rounded-2xl rounded-tl-xs bg-white border border-[#E5E9E7] shadow-[0_1px_1.5px_rgba(11,20,26,0.07)] inline-flex items-center gap-2 text-[12px] text-[#075E54] font-medium">
                <Mic className="w-3.5 h-3.5 text-[#00A884] animate-pulse shrink-0" />
                <span>{lang === 'zh' ? '正在录制语音...' : 'Recording voice...'}</span>
                <div className="flex items-center gap-[2.5px] h-3.5">
                  {[42, 85, 58, 92, 50].map((h, i) => (
                    <span
                      key={i}
                      className="w-[2.5px] rounded-full bg-[#00A884] voice-bar-playing"
                      style={{ height: `${h}%`, animationDelay: `${i * 0.11}s` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {replyActivity === 'typing' && (
              <div className="self-start px-4 py-3 rounded-2xl rounded-tl-xs bg-white border border-[#E5E9E7] shadow-[0_1px_1.5px_rgba(11,20,26,0.07)] inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] typing-dot" />
              </div>
            )}
            </div>
          </div>

          {/* Contact Submission Gate after 4 messages -> At least 1 contact (Telegram OR WhatsApp) unlocks chat immediately; no face check required */}
          {gateReached && (
            <div className="mx-3.5 my-2.5 p-3.5 sm:p-4 rounded-2xl bg-[#F4FAF7] border border-[#BFE6D3] shadow-sm shrink-0 animate-modal-in">
              <div className="max-w-[820px] mx-auto space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TelegramLogo size="xs" />
                    <h4 className="text-[13.5px] font-semibold text-[#111B21] truncate">
                      {lang === 'zh'
                        ? `已试聊 ${GATE_LIMIT} 句 · 提交飞机号或 WhatsApp 立即解锁`
                        : `${GATE_LIMIT} Free Messages Used · Submit Telegram or WhatsApp to Unlock`}
                    </h4>
                  </div>
                  <a
                    href={buildTelegramUrl(chatSupportTg)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11.5px] font-semibold text-[#047857] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <span>
                      {lang === 'zh'
                        ? `找客服 ${chatSupportTg} 要联系方式 · 认证会员`
                        : `Contact ${chatSupportTg} · Certify`}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                {activeTgLinks.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTgLinks.map((lnk) => (
                      <a
                        key={lnk.id}
                        href={buildTelegramUrl(lnk.telegramHandle)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2 rounded-md border border-[#A7F3D0] bg-white hover:border-[#047857] text-[10.5px] font-medium text-[#065F46] inline-flex items-center gap-1"
                      >
                        <span>{lnk.label}</span>
                        <span className="font-mono-tabular font-semibold">{lnk.telegramHandle}</span>
                      </a>
                    ))}
                  </div>
                )}

                <p className="text-[12px] leading-relaxed text-[#4D4943]">
                  {lang === 'zh'
                    ? `无需注册、无需人脸验证！只需提交至少 1 个联系账号（Telegram 飞机号 或 WhatsApp 二选一或都填）即可立即解锁继续与 ${profile.firstName} 聊天；个人头像、摄像头认证与资料可后面再填。`
                    : `No sign-up or face check required — submit Telegram or WhatsApp to unlock continuing your 1-on-1 chat with ${profile.firstName}. Avatar & profile editing can be filled in later.`}
                </p>

                <form onSubmit={(e) => void handleSubmitUnlockContacts(e)} className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={unlockTgInput}
                      onChange={(e) => {
                        setUnlockTgInput(e.target.value);
                        if (unlockError) setUnlockError('');
                      }}
                      placeholder={
                        lang === 'zh'
                          ? 'Telegram 飞机号（飞机/WS 至少填一个）'
                          : 'Telegram @username (or WhatsApp)'
                      }
                      className="h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[12.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#059669]"
                    />
                    <input
                      type="text"
                      value={unlockWaInput}
                      onChange={(e) => {
                        setUnlockWaInput(e.target.value);
                        if (unlockError) setUnlockError('');
                      }}
                      placeholder={
                        lang === 'zh'
                          ? 'WhatsApp 账号（飞机/WS 至少填一个）'
                          : 'WhatsApp number / handle'
                      }
                      className="h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[12.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#059669]"
                    />
                    <input
                      type="text"
                      value={unlockNameInput}
                      onChange={(e) => setUnlockNameInput(e.target.value)}
                      placeholder={
                        lang === 'zh'
                          ? '我的称呼备注（选填，可后面再填）'
                          : 'Your name (Optional · can fill later)'
                      }
                      className="h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#059669]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white hover:border-[#059669] text-[12px] font-medium text-[#3B4A54] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                      {unlockAvatarDataUrl ? (
                        <img
                          src={unlockAvatarDataUrl}
                          alt="Avatar preview"
                          className="w-5 h-5 rounded-full object-cover border border-[#A7F3D0]"
                        />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-[#059669]" />
                      )}
                      <span>
                        {unlockAvatarDataUrl
                          ? lang === 'zh'
                            ? '已选头像（点击更换）'
                            : 'Avatar Selected'
                          : lang === 'zh'
                            ? '上传个人头像（选填，可后面再填）'
                            : 'Upload Avatar (Optional · Later)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          void handleUnlockAvatarUpload(f);
                        }}
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={unlockSubmitting || (!unlockTgInput.trim() && !unlockWaInput.trim())}
                      className="flex-1 min-w-[200px] h-9.5 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {unlockSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {lang === 'zh'
                          ? '提交联系方式 · 立即解锁继续聊天'
                          : 'Submit Contact & Unlock Chat'}
                      </span>
                    </button>
                  </div>

                  {unlockError && (
                    <p className="text-[11.5px] font-medium text-[#B3402F] leading-snug">{unlockError}</p>
                  )}
                </form>

                {gateFeedback && (
                  <div className="pt-1 space-y-1">
                    <p className="text-[12px] font-medium text-[#065F46] leading-relaxed">{gateFeedback}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Uniform Web-Standard Feature Toolbar: Gift · Flowers · Singing · Movie · Share · Voice · Dining/Hotel/Flight */}
          <div className="px-3 sm:px-5 py-2 border-t border-[#E2EAE6] bg-[#F7FAF8] shrink-0">
            <div className="max-w-[840px] mx-auto flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('gift', 'gift')}
                className={`h-8 px-2.5 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer ${
                  christmasMode
                    ? 'bg-[#FDF4F4] border-[#E8C5C7] hover:border-[#9E2A2B] text-[#7F1D22]'
                    : 'bg-white border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[#1F2C33]'
                }`}
              >
                <Gift className={`w-3.5 h-3.5 ${christmasMode ? 'text-[#9E2A2B]' : 'text-[#008069]'}`} />
                <span>
                  {christmasMode
                    ? lang === 'zh'
                      ? '圣诞送礼'
                      : 'Santa Gift'
                    : lang === 'zh'
                      ? '赠送礼物'
                      : 'Send Gift'}
                </span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('flower', 'gift')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Flower2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '送鲜花' : 'Flowers'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => void sendActivityInvite('ktv')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Music className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '一起唱歌' : 'Sing KTV'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => void sendActivityInvite('cinema')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Film className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '一起看电影' : 'Watch Movie'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => void sendActivityInvite('share')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '分享' : 'Share'}</span>
              </button>
              <button
                type="button"
                disabled={typing || botVoiceCount >= MAX_COMPANION_VOICE_REPLIES}
                onClick={handleTriggerCompanionVoice}
                className="h-8 px-2.5 rounded-lg bg-[#EDF9F3] border border-[#BDE5D2] hover:border-[#00A884] hover:bg-[#E1F6EC] text-[12px] font-medium text-[#075E54] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>
                  {botVoiceCount >= MAX_COMPANION_VOICE_REPLIES
                    ? lang === 'zh'
                      ? '已切文字聊天'
                      : 'Text Chat Mode'
                    : pickLang(lang, {
                        en: `Hear ${profile.firstName} (${voiceQuotaRemaining}/3)`,
                        zh: `听 ${profile.firstName} 语音 (${voiceQuotaRemaining}/3)`,
                        ko: `${profile.firstName} 음성 (${voiceQuotaRemaining}/3)`,
                        ja: `${profile.firstName}ボイス (${voiceQuotaRemaining}/3)`,
                        fr: `Voix (${voiceQuotaRemaining}/3)`,
                      })}
                </span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('restaurant', 'split')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Utensils className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '选餐厅' : 'Dining'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('hotel', 'split')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>{t('chat.shareHotel')}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('flight', 'split')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Plane className="w-3.5 h-3.5 text-[#008069]" />
                <span>{t('chat.shareFlight')}</span>
              </button>
            </div>
          </div>

          {/* Quick-Reply Suggestion Pill Bar for Polite Greetings & Booking Inquiries */}
          {!entryNeedsIdentity && !gateReached && !isRecording && (
            <div className="px-3 sm:px-5 py-2 border-t border-[#E6ECE8] bg-[#F4F8F6] shrink-0">
              <div className="max-w-[840px] mx-auto flex items-center gap-2">
                <div className="flex items-center rounded-full bg-white border border-[#DCE5E0] p-0.5 shrink-0">
                  {(
                    [
                      {
                        id: 'all',
                        label: pickLang(lang, {
                          en: 'All',
                          zh: '全部',
                          ko: '전체',
                          ja: 'すべて',
                          fr: 'Tout',
                        }),
                      },
                      {
                        id: 'greeting',
                        label: pickLang(lang, {
                          en: 'Greet',
                          zh: '问候',
                          ko: '인사',
                          ja: '挨拶',
                          fr: 'Saluer',
                        }),
                      },
                      {
                        id: 'booking',
                        label: pickLang(lang, {
                          en: 'Book',
                          zh: '预约',
                          ko: '예약',
                          ja: '予約',
                          fr: 'Réserver',
                        }),
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setQuickReplyCategory(tab.id)}
                      className={`h-6.5 px-2.5 rounded-full text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        quickReplyCategory === tab.id
                          ? christmasMode
                            ? 'bg-[#8C1D24] text-white'
                            : 'bg-[#008069] text-white'
                          : 'text-[#54656F] hover:text-[#1F2C33]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  aria-label={pickLang(lang, {
                    en: 'Quick polite reply suggestions',
                    zh: '礼貌快捷回复短语',
                    ko: '빠른 정중한 답장 추천',
                    ja: '定型挨拶・予約メッセージ',
                    fr: 'Suggestions de réponses polies',
                  })}
                  className="flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {getQuickReplySuggestions(profile, lang)
                    .filter(
                      (item) =>
                        quickReplyCategory === 'all' || item.category === quickReplyCategory
                    )
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={typing}
                        title={item.text}
                        onClick={() => {
                          if (composerMode !== 'text') setComposerMode('text');
                          void sendText(item.text);
                        }}
                        className={`h-8 px-3.5 rounded-full border text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer ${
                          item.category === 'booking'
                            ? christmasMode
                              ? 'bg-[#FDF4F4] border-[#E8C5C7] hover:border-[#9E2A2B] text-[#7F1D22]'
                              : 'bg-[#EDF9F3] border-[#BDE5D2] hover:border-[#00A884] hover:bg-[#E1F6EC] text-[#075E54]'
                            : 'bg-white border-[#D6E0DB] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[#1F2C33]'
                        }`}
                      >
                        {item.category === 'booking' ? (
                          <Calendar
                            className={`w-3.5 h-3.5 shrink-0 ${
                              christmasMode ? 'text-[#9E2A2B]' : 'text-[#008069]'
                            }`}
                          />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#8A7452]" />
                        )}
                        <span>{item.label}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* WhatsApp-Inspired Clean Composer Bar (Text + Voice Bar Recorder) */}
          <div className="px-3 sm:px-5 py-2.5 border-t border-[#DDE3E7] bg-[#F0F2F5] shrink-0">
            <div className="max-w-[840px] mx-auto">
              {!gateReached && !canContinueChat && userCount > 0 && remaining > 0 && (
                <p className="mb-1.5 px-1 text-[11px] text-[#667781] tabular-nums">
                  {t('chat.remaining', { n: remaining })}
                </p>
              )}
              <div className="flex items-center gap-2">
                {/* Circular Voice / Keyboard Mode Toggle */}
                <button
                  type="button"
                  disabled={gateReached || typing}
                  onClick={() => {
                    if (isRecording) stopVoiceRecording(false);
                    setComposerMode((m) => (m === 'text' ? 'voice' : 'text'));
                  }}
                  aria-label={
                    composerMode === 'text'
                      ? lang === 'zh'
                        ? '切换到语音条发送'
                        : 'Switch to voice bar'
                      : lang === 'zh'
                        ? '切换到文字输入'
                        : 'Switch to keyboard'
                  }
                  title={
                    composerMode === 'text'
                      ? lang === 'zh'
                        ? '发语音条聊天'
                        : 'Send voice bar'
                      : lang === 'zh'
                        ? '打字聊天'
                        : 'Type message'
                  }
                  className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-45 ${
                    composerMode === 'voice'
                      ? 'bg-[#00A884] border-[#00A884] text-white'
                      : 'bg-white border-[#D6DDE1] text-[#54656F] hover:border-[#00A884] hover:text-[#008069]'
                  }`}
                >
                  {composerMode === 'text' ? (
                    <Mic className="w-4.5 h-4.5" />
                  ) : (
                    <Keyboard className="w-4.5 h-4.5" />
                  )}
                </button>

                {composerMode === 'text' ? (
                  <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      disabled={gateReached}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        gateReached
                          ? lang === 'zh'
                            ? '请先在上方提交至少 1 个联系方式（Telegram 飞机或 WhatsApp）即可继续聊天…'
                            : 'Submit Telegram or WhatsApp above to continue chatting…'
                          : t('chat.inputPh')
                      }
                      className="flex-1 h-10 px-4 rounded-full border border-[#D6DDE1] bg-white text-[14px] text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[#00A884] disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={entryNeedsIdentity || gateReached || typing || !input.trim()}
                      aria-label={t('chat.send')}
                      className="w-10 h-10 sm:w-auto sm:px-4 rounded-full bg-[#00A884] hover:bg-[#008F72] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">{t('chat.send')}</span>
                    </button>
                  </form>
                ) : isRecording ? (
                  <div className="flex-1 h-10 px-3 rounded-full border border-[#8ADDB8] bg-[#E7F8F0] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#00A884] animate-pulse shrink-0" />
                      <span className="font-mono-tabular text-[12.5px] font-semibold text-[#075E54]">
                        00:{String(recordingSec).padStart(2, '0')}
                      </span>
                      <div className="hidden sm:flex items-center gap-1 h-4.5">
                        {[40, 82, 58, 92, 50, 76, 62].map((h, i) => (
                          <span
                            key={i}
                            className="w-[3px] rounded-full bg-[#00A884] voice-bar-playing"
                            style={{ height: `${h}%`, animationDelay: `${i * 0.11}s` }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => stopVoiceRecording(false)}
                        className="h-7 px-2.5 rounded-full bg-white border border-[#C6E6D6] text-[11.5px] font-medium text-[#3B4A54] hover:text-[#111B21] cursor-pointer"
                      >
                        {lang === 'zh' ? '取消' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => stopVoiceRecording(true)}
                        className="h-7 px-3 rounded-full bg-[#00A884] hover:bg-[#008F72] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>{lang === 'zh' ? '发送语音' : 'Send'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={entryNeedsIdentity || gateReached || typing}
                    onClick={() => void startVoiceRecording()}
                    className="flex-1 h-10 px-4 rounded-full bg-white hover:bg-[#E7F8F0] border border-[#CFE4D9] text-[#075E54] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    <Mic className="w-4 h-4 text-[#00A884]" />
                    <span className="truncate">
                      {canUseCompanionVoice
                        ? pickLang(lang, {
                            en: 'Tap to Record Voice · Replies in Voice',
                            zh: '点击录制语音条 · 对方将以语音回复',
                            ko: '눌러서 음성 녹음 · 음성 답장 받기',
                            ja: 'タップしてボイス録音・音声で返信',
                            fr: 'Appuyez pour enregistrer un vocal',
                          })
                        : pickLang(lang, {
                            en: 'Tap to Record Voice · Text Chat Mode',
                            zh: '点击录制语音条 · 后面对方以文字聊天',
                            ko: '눌러서 음성 녹음 · 텍스트로 답장',
                            ja: 'タップしてボイス録音・テキストで返信',
                            fr: 'Enregistrer un vocal · Réponse par écrit',
                          })}
                    </span>
                  </button>
                )}
              </div>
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
            christmasMode={christmasMode}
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
