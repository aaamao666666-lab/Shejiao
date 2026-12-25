import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  Compass,
  Copy,
  ExternalLink,
  Film,
  Flame,
  Flower2,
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
  Play,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Unlock,
  UserCheck,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import {
  profileAbout,
  profileJob,
  profileTags,
  type CompanionProfile,
} from '../catalog/profiles';
import type { ZodiacPersonalityPreset } from '../catalog/zodiacPersonas';
import type {
  ActivityInviteData,
  ChatMessage,
  ChatThread,
  CompanionPhotoOverride,
  SavedOrder,
  ShareOrderCategory,
  SharedOrderCardData,
  VerificationStatus,
  VisitorGeoSnapshot,
  VoiceMessageData,
} from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { InterestsDrawer } from './InterestsDrawer';
import { TelegramLogo } from './BrandLogos';
import { ChatOrderShareSheet } from './ChatOrderShareSheet';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import {
  fetchVisitorGeo,
  getCachedVisitorGeo,
  getOrCreateClientId,
  sanitizePublicVisitorGeo,
} from '../lib/clientTelemetry';
import {
  isValidLoggableTelegramHandle,
  normalizeTelegramHandle,
  normalizeWhatsappContact,
} from '../lib/telegramAuth';
import {
  getCompanionOverridesSnapshot,
  refreshCompanionOverrides,
  resolveCompanionVoicePlan,
  resolveCompanionZodiac,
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
  onOpenTravel?: () => void;
  onOpenKtv?: () => void;
  onOpenCinema?: () => void;
  onClose: () => void;
}

const CONTACT_UNLOCK_TURNS = 4;
const CHAT_LOCK_TURNS = 10;
const VOICE_WINDOW_SIZE = 5;
const DEFAULT_VOICE_FIRST_TURN = 2;
const DEFAULT_VOICE_MIN_PER_FIVE = 2;
const DEFAULT_VOICE_MAX_PER_FIVE = 3;

interface LiveVoiceChatConfig {
  voiceChatEnabled: boolean;
  voiceFirstTurn: number;
  voiceMinPerFive: number;
  voiceMaxPerFive: number;
  replyVoiceOnUserVoice: boolean;
}

const DEFAULT_LIVE_VOICE_CONFIG: LiveVoiceChatConfig = {
  voiceChatEnabled: true,
  voiceFirstTurn: DEFAULT_VOICE_FIRST_TURN,
  voiceMinPerFive: DEFAULT_VOICE_MIN_PER_FIVE,
  voiceMaxPerFive: DEFAULT_VOICE_MAX_PER_FIVE,
  replyVoiceOnUserVoice: true,
};

function getConversationalBotMessages(msgs: ChatMessage[]): ChatMessage[] {
  return msgs.filter((m) => m.sender === 'bot' && !m.contactCard);
}

function countBotVoiceMessages(msgs: ChatMessage[]): number {
  return getConversationalBotMessages(msgs).filter((m) => Boolean(m.voice)).length;
}

function countBotMessages(msgs: ChatMessage[]): number {
  return getConversationalBotMessages(msgs).length;
}

function countBotVoicesInCurrentWindow(msgs: ChatMessage[]): number {
  const conv = getConversationalBotMessages(msgs);
  const blockStart = Math.floor(conv.length / VOICE_WINDOW_SIZE) * VOICE_WINDOW_SIZE;
  return conv.slice(blockStart).filter((m) => Boolean(m.voice)).length;
}

function pickReplyIsVoiceForProfile(
  profile: CompanionProfile,
  overrides: Record<string, CompanionPhotoOverride>,
  msgs: ChatMessage[],
  voiceReplyEnabled: boolean,
  preferVoice = false,
  voiceCfg: LiveVoiceChatConfig = DEFAULT_LIVE_VOICE_CONFIG
): boolean {
  const plan = resolveCompanionVoicePlan(profile.id, overrides);
  if (
    !voiceReplyEnabled ||
    !voiceCfg.voiceChatEnabled ||
    !plan.voiceEnabled ||
    voiceCfg.voiceMaxPerFive <= 0
  ) {
    return false;
  }
  // When user sends a voice message, companion replies with voice directly if enabled
  if (preferVoice && voiceCfg.replyVoiceOnUserVoice) {
    return true;
  }
  const conv = getConversationalBotMessages(msgs);
  const totalVoicesSoFar = conv.filter((m) => Boolean(m.voice)).length;
  const effectiveFirstTurn = Math.max(
    1,
    Math.min(5, Math.min(plan.voiceTriggerTurn || DEFAULT_VOICE_FIRST_TURN, voiceCfg.voiceFirstTurn))
  );
  // Guarantee voice appears by the configured first voice turn (default: 2nd reply)
  if (totalVoicesSoFar === 0 && conv.length >= effectiveFirstTurn - 1) {
    return true;
  }

  const posInBlock = conv.length % VOICE_WINDOW_SIZE;
  const voicesInBlock = countBotVoicesInCurrentWindow(msgs);
  const minTarget = Math.max(0, Math.min(VOICE_WINDOW_SIZE, voiceCfg.voiceMinPerFive));
  const maxTarget = Math.max(minTarget, Math.min(VOICE_WINDOW_SIZE, voiceCfg.voiceMaxPerFive));

  // Hard cap for this 5-message block
  if (voicesInBlock >= maxTarget) {
    return false;
  }
  // Guarantee at least minTarget voices within each 5-message block
  const remainingSlotsIncludingNow = VOICE_WINDOW_SIZE - posInBlock;
  if (remainingSlotsIncludingNow <= minTarget - voicesInBlock) {
    return true;
  }
  if (voicesInBlock < minTarget) {
    return Math.random() < (preferVoice ? 0.78 : 0.62);
  }
  // Already reached minTarget; naturally sprinkle up to maxTarget (e.g. 2–3 out of 5)
  return Math.random() < (preferVoice ? 0.55 : 0.36);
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
  lang: Lang,
  zodiac: ZodiacPersonalityPreset,
  visitorGeo: VisitorGeoSnapshot | null
): QuickReplySuggestion[] {
  const safeGeo = sanitizePublicVisitorGeo(visitorGeo, profile.city);
  const localPlace =
    safeGeo?.geoCity || safeGeo?.geoCountry || profile.city || 'nearby';
  const localCountry = safeGeo?.geoCountry || '';

  return [
    {
      id: 'greet-hello',
      category: 'greeting',
      label: pickLang(lang, {
        en: 'Say Hi',
        zh: '打个招呼',
        ko: '인사하기',
        ja: 'あいさつ',
        fr: 'Dire bonjour',
      }),
      text: pickLang(lang, {
        en: `Hey ${profile.firstName}, how's your day going?`,
        zh: `你好呀，最近忙不忙？`,
        ko: `안녕하세요 ${profile.firstName}님, 오늘 하루 어떠세요?`,
        ja: `${profile.firstName}さん、こんにちは！最近どうですか？`,
        fr: `Salut ${profile.firstName}, comment se passe ta journée ?`,
      }),
    },
    {
      id: 'local-food',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Nearby Food',
        zh: `${localPlace} 附近美食`,
        ko: '근처 맛집',
        ja: '近くのグルメ',
        fr: 'Bonnes tables',
      }),
      text: pickLang(lang, {
        en: `I'm around ${localPlace} right now — any good restaurants, noodles, or late-night bites you'd recommend?`,
        zh: `我现在在${localCountry ? localCountry + ' ' : ''}${localPlace}这边，你平常喜欢吃哪一类附近美食呀？`,
        ko: `지금 ${localPlace} 근처인데 맛있는 식당이나 야식 추천해 주실 곳 있나요?`,
        ja: `今${localPlace}あたりにいるのですが、おすすめの美味しいお店はありますか？`,
        fr: `Je suis vers ${localPlace} en ce moment — des restaurants à recommander ?`,
      }),
    },
    {
      id: 'local-beauty',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Nearby Beauty & Spa',
        zh: `${localCountry || localPlace} 附近美容护理`,
        ko: '근처 뷰티·스파',
        ja: '近くの美容・スパ',
        fr: 'Beauté & Spa',
      }),
      text: pickLang(lang, {
        en: `Are there any relaxing facial spas, head spas, or beauty salons worth visiting around ${localPlace}?`,
        zh: `在这边${localCountry || localPlace}附近，你平常做皮肤管理、精油头疗或美甲会选什么风格的店？`,
        ko: `${localPlace} 근처에 피부 관리나 헤드 스파 잘하는 곳 아시나요?`,
        ja: `${localPlace}周辺でリラックスできるエステやヘッドスパのおすすめはありますか？`,
        fr: `Connaissez-vous de bons instituts de beauté ou spas vers ${localPlace} ?`,
      }),
    },
    {
      id: 'local-fun',
      category: 'booking',
      label: pickLang(lang, {
        en: 'Fun Hangouts',
        zh: '哪里好玩 · 散步打卡',
        ko: '놀거리 추천',
        ja: '楽しいスポット',
        fr: 'Sorties sympas',
      }),
      text: pickLang(lang, {
        en: `Where is fun to stroll or grab coffee at night around ${localPlace}?`,
        zh: `平时傍晚或者周末，你觉得附近哪里比较逛起来舒服好玩呀？`,
        ko: `주말 저녁에 가볍게 산책하거나 커피 마시기 좋은 곳 어디가 좋을까요?`,
        ja: `週末の夕方にお散歩やコーヒーを楽しむなら、どのあたりがおすすめですか？`,
        fr: `Où aimez-vous vous promener ou prendre un café le week-end ?`,
      }),
    },
    {
      id: 'greet-tea',
      category: 'greeting',
      label: pickLang(lang, {
        en: 'Coffee / Dessert talk',
        zh: '聊聊甜品咖啡店',
        ko: '카페 이야기',
        ja: 'カフェの話',
        fr: 'Café & dessert',
      }),
      text: pickLang(lang, {
        en: `What's your favorite dessert or iced coffee spot when you want to relax?`,
        zh: `你平时想放松一下的时候，最爱喝哪家咖啡或者吃什么甜品？`,
        ko: `쉴 때 자주 가는 디저트나 커피 맛집이 있나요?`,
        ja: `ほっと一息つきたい時は、どんなカフェやスイーツが好きですか？`,
        fr: `Quel est votre dessert ou café préféré pour vous détendre ?`,
      }),
    },
  ];
}

function generateLocalReply(
  text: string,
  profile: CompanionProfile,
  lang: Lang,
  zodiac: ZodiacPersonalityPreset,
  visitorGeo: VisitorGeoSnapshot | null
): string {
  const replyLang = detectReplyLang(text, lang);
  const lower = text.toLowerCase();
  const has = (word: string) => lower.includes(word);
  const safeGeo = sanitizePublicVisitorGeo(visitorGeo, profile.city);
  const rawGeoCountry = safeGeo?.geoCountry || '';
  const safeGeoCountry =
    replyLang === 'zh' || !/[\u4e00-\u9fa5]/.test(rawGeoCountry) ? rawGeoCountry : '';
  const visitorArea =
    safeGeo?.geoCity || safeGeoCountry || profile.city || (replyLang === 'zh' ? '这边' : 'around here');
  const shortZodiacZh = zodiac.nameZh.split('·')[0].trim();

  // If user asks how the companion knows their city/area — NEVER say "系统后台" or "IP"!
  if (
    has('从哪里看到') ||
    has('怎么知道我') ||
    has('哪里看到我') ||
    has('怎么看到我') ||
    has('怎么查到') ||
    has('how do you know') ||
    has('where did you see')
  ) {
    return replyLang === 'zh'
      ? `上面看你资料显示离得挺近的呀，你也在${visitorArea}这边吗？`
      : `I saw on your profile that you're nearby — are you in ${visitorArea} too?`;
  }

  if (
    has('美食') ||
    has('好吃') ||
    has('吃') ||
    has('饭') ||
    has('餐厅') ||
    has('夜宵') ||
    has('咖啡') ||
    has('甜品') ||
    has('food') ||
    has('restaurant') ||
    has('eat') ||
    has('dinner') ||
    has('coffee')
  ) {
    return replyLang === 'zh'
      ? `我平时也挺爱找好吃的小店，你比较喜欢吃中餐还是日料、甜品这类呀？`
      : `I'm always hunting for good food too — are you more into Asian food, cozy cafés, or dessert spots?`;
  }

  if (
    has('美容') ||
    has('护肤') ||
    has('皮肤') ||
    has('头疗') ||
    has('美甲') ||
    has('spa') ||
    has('facial') ||
    has('beauty') ||
    has('salon') ||
    has('nail') ||
    has('hair')
  ) {
    return replyLang === 'zh'
      ? `我周末偶尔也会去做个头疗或者护理放松一下，你平时工作累了都怎么放松呀？`
      : `I love unwinding with a good head spa or facial on weekends too — how do you usually relax after work?`;
  }

  if (
    has('好玩') ||
    has('玩') ||
    has('逛') ||
    has('市集') ||
    has('夜景') ||
    has('散步') ||
    has('去哪') ||
    has('周末') ||
    has('fun') ||
    has('hangout') ||
    has('walk') ||
    has('weekend') ||
    has('visit')
  ) {
    return replyLang === 'zh'
      ? `我平时不太喜欢人挤人的地方，更喜欢傍晚随便走走或者找家安静的店坐坐，你呢？`
      : `I'm not big on crowded tourist spots either, usually just an evening walk or a chill café — what about you?`;
  }

  if (
    has('星座') ||
    has('性格') ||
    has('zodiac') ||
    has('personality')
  ) {
    return replyLang === 'zh'
      ? `哈哈我是${shortZodiacZh}，平时聊得来话就挺多的，你是什么星座呀？`
      : `Haha I'm a ${zodiac.nameEn}, pretty easygoing once we click. What's your sign?`;
  }

  if (
    has('你好') ||
    has('哈喽') ||
    has('嗨') ||
    has('晚上好') ||
    has('早上好') ||
    has('在吗') ||
    has('hello') ||
    has('hi') ||
    has('hey')
  ) {
    return replyLang === 'zh'
      ? `嗨，刚看到你消息，你也在${visitorArea}这边吗？`
      : `Hey! Just saw your message — are you around ${visitorArea} too?`;
  }

  if (has('name') || has('who') || has('名字') || has('你是')) {
    return replyLang === 'zh'
      ? `叫我 ${profile.firstName} 就好啦，你平时怎么称呼呀？`
      : `You can just call me ${profile.firstName} — what should I call you?`;
  }

  if (has('job') || has('work') || has('工作') || has('职业') || has('忙')) {
    return replyLang === 'zh'
      ? `今天还好，不算太忙，刚好有空刷一下消息，你最近工作忙吗？`
      : `Not too busy today, just taking a quick break — how has work been for you lately?`;
  }

  const naturalFallbacksZh = [
    `哈哈是呀，你现在在忙还是刚闲下来？`,
    `刚看到你发的消息，你今天过得怎么样？`,
    `听起来不错呀，你平时在${visitorArea}这边住得习惯吗？`,
    `哈哈我也这么觉得，你晚点有什么安排吗？`,
  ];
  const naturalFallbacksEn = [
    `Haha totally, are you busy right now or just taking a breather?`,
    `Just saw your message — how has your day been going?`,
    `Sounds nice! Do you spend a lot of time around ${visitorArea}?`,
    `I feel the same way, any plans for later today?`,
  ];
  const idx = Math.abs(text.length + profile.firstName.length) % naturalFallbacksZh.length;
  return replyLang === 'zh' ? naturalFallbacksZh[idx] : naturalFallbacksEn[idx];
}

function generateOrderShareReply(
  card: SharedOrderCardData,
  profile: CompanionProfile,
  lang: Lang
): string {
  const title = lang === 'zh' ? card.titleZh : card.titleEn;

  if (card.category === 'beauty') {
    return lang === 'zh'
      ? `「${title}」看起来超舒服！我周末也最喜欢做个温和护肤和精油头疗放松一下，环境干净真的很加分。`
      : `"${title}" looks so relaxing! Nothing beats a quiet facial or head spa on the weekend.`;
  }
  if (card.category === 'sight') {
    return lang === 'zh'
      ? `「${title}」这片地方氛围太好了！傍晚吹着风边散步边逛小店最有感觉，你去过几次了呀？`
      : `"${title}" sounds like such a fun hangout! Evening walks and local corners like that are my favorite.`;
  }
  if (card.category === 'flower') {
    return lang === 'zh'
      ? `这家「${title}」看着就很有生活质感！有空点杯抹茶或咖啡慢慢坐着聊天一定很惬意。`
      : `"${title}" looks so charming! Would be lovely for coffee and pastries.`;
  }
  return lang === 'zh'
    ? `哇，你分享的这家「${title}」光看介绍就很有食欲！哪道招牌菜最值得先点呀？`
    : `Ooh "${title}" looks delicious! Which signature dish there is your favorite?`;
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
  onUnlockExclusiveTelegram,
  onSubmitTelegramApplication,
  onUnlockChatContact,
  onUpdateThread,
  onBotMessageReceived,
  onOpenKtv,
  onOpenCinema,
  onClose,
}: ChatModalProps) {
  const [input, setInput] = useState('');
  const [replyActivity, setReplyActivity] = useState<'idle' | 'reading' | 'typing' | 'recording'>('idle');
  const typing = replyActivity !== 'idle';
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Top-bar quick contact form & 4-turn unlock / 10-turn lock modal state
  const [applyBarOpen, setApplyBarOpen] = useState(false);
  const [showOptionalSelfSubmit, setShowOptionalSelfSubmit] = useState(false);
  const [contactPromptModal, setContactPromptModal] = useState<'unlocked_direct' | 'support_apply' | null>(null);
  const [addedDirectIds, setAddedDirectIds] = useState<Record<string, boolean>>(() => {
    try {
      const uid = getOrCreateClientId();
      const raw = localStorage.getItem(`uc_added_direct_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [contactedConciergeIds, setContactedConciergeIds] = useState<Record<string, boolean>>(() => {
    try {
      const uid = getOrCreateClientId();
      const raw = localStorage.getItem(`uc_contacted_cs_${uid}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [applyingTg, setApplyingTg] = useState(false);
  const [contactInput, setContactInput] = useState('');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(false);
  const [tgErr, setTgErr] = useState('');
  const [copiedContactKey, setCopiedContactKey] = useState<string | null>(null);
  const supportConfig = useSiteSupportConfig();
  const chatSupportTg = getSupportHandleForEntry(supportConfig, 'chat');
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  const companionOverrides = useCompanionOverrides();
  const [visitorGeo, setVisitorGeo] = useState<VisitorGeoSnapshot | null>(() =>
    sanitizePublicVisitorGeo(getCachedVisitorGeo(), profile?.city)
  );

  // Full-screen Interests drawer & Spot Share Sheet
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareCategory, setShareCategory] = useState<ShareOrderCategory>('restaurant');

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
  const [liveVoiceSettings, setLiveVoiceSettings] = useState<LiveVoiceChatConfig>(
    DEFAULT_LIVE_VOICE_CONFIG
  );
  const autoReplySettingsRef = useRef<{
    autoReplyEnabled: boolean;
    minDelaySec: number;
    maxDelaySec: number;
    maxRepliesPerMinute: number;
    maxRepliesPerSession: number;
    voiceChatEnabled: boolean;
    voiceFirstTurn: number;
    voiceMinPerFive: number;
    voiceMaxPerFive: number;
    replyVoiceOnUserVoice: boolean;
  }>({
    autoReplyEnabled: true,
    minDelaySec: 8,
    maxDelaySec: 12,
    maxRepliesPerMinute: 6,
    maxRepliesPerSession: 24,
    ...DEFAULT_LIVE_VOICE_CONFIG,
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
        voiceChatEnabled?: boolean;
        voiceFirstTurn?: number;
        voiceMinPerFive?: number;
        voiceMaxPerFive?: number;
        replyVoiceOnUserVoice?: boolean;
      };
      const minD = Math.max(5, Math.min(600, Math.round(Number(d.minDelaySec) || 8)));
      const maxD = Math.max(minD, Math.min(900, Math.round(Number(d.maxDelaySec) || 12)));
      const voiceFirstTurn = Number.isFinite(Number(d.voiceFirstTurn))
        ? Math.max(1, Math.min(5, Math.round(Number(d.voiceFirstTurn))))
        : DEFAULT_VOICE_FIRST_TURN;
      const voiceMinPerFive = Number.isFinite(Number(d.voiceMinPerFive))
        ? Math.max(0, Math.min(5, Math.round(Number(d.voiceMinPerFive))))
        : DEFAULT_VOICE_MIN_PER_FIVE;
      const voiceMaxPerFive = Number.isFinite(Number(d.voiceMaxPerFive))
        ? Math.max(voiceMinPerFive, Math.min(5, Math.round(Number(d.voiceMaxPerFive))))
        : Math.max(voiceMinPerFive, DEFAULT_VOICE_MAX_PER_FIVE);
      const next = {
        autoReplyEnabled: typeof d.autoReplyEnabled === 'boolean' ? d.autoReplyEnabled : true,
        minDelaySec: minD,
        maxDelaySec: maxD,
        maxRepliesPerMinute: Math.max(1, Math.min(30, Math.round(Number(d.maxRepliesPerMinute) || 6))),
        maxRepliesPerSession: Math.max(0, Math.min(200, Math.round(Number(d.maxRepliesPerSession) || 0))),
        voiceChatEnabled: typeof d.voiceChatEnabled === 'boolean' ? d.voiceChatEnabled : true,
        voiceFirstTurn,
        voiceMinPerFive,
        voiceMaxPerFive,
        replyVoiceOnUserVoice:
          typeof d.replyVoiceOnUserVoice === 'boolean' ? d.replyVoiceOnUserVoice : true,
      };
      autoReplySettingsRef.current = next;
      setLiveVoiceSettings({
        voiceChatEnabled: next.voiceChatEnabled,
        voiceFirstTurn: next.voiceFirstTurn,
        voiceMinPerFive: next.voiceMinPerFive,
        voiceMaxPerFive: next.voiceMaxPerFive,
        replyVoiceOnUserVoice: next.replyVoiceOnUserVoice,
      });
      return next;
    } catch {
      return autoReplySettingsRef.current;
    }
  };

  useEffect(() => {
    void fetchVisitorGeo().then((geo) =>
      setVisitorGeo(sanitizePublicVisitorGeo(geo, profile?.city))
    );
    if (!profile) return;
    void refreshCompanionOverrides();
    void fetchLiveChatSettings();
    const timer = window.setInterval(() => {
      void fetchLiveChatSettings();
      void refreshCompanionOverrides();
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

  // Seed initial system-framed dual-conversation guide if no thread exists yet
  useEffect(() => {
    replySessionRef.current += 1;
    pendingWaitOriginRef.current = {};
    if (!profile) return;
    if (!thread) {
      const systemGuide =
        lang === 'zh'
          ? `已接通 ${profile.firstName}，可以直接打字或发语音聊天。`
          : `Connected with ${profile.firstName}. Feel free to send a text or voice message.`;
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
    setShowOptionalSelfSubmit(false);
    setContactPromptModal(null);
    setContactInput('');
    setWhatsappInput('');
    setSupportMessage('');
    setMessagedSupport(false);
    setTgErr('');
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
  const companionZodiac: ZodiacPersonalityPreset = resolveCompanionZodiac(
    profile?.id || 'p1',
    companionOverrides
  );
  const companionVoicePlan = resolveCompanionVoicePlan(profile?.id || 'p1', companionOverrides);
  const voicesInCurrentWindow = countBotVoicesInCurrentWindow(messages);
  const effectiveVoiceMaxPerFive = Math.max(0, liveVoiceSettings.voiceMaxPerFive);
  const canUseCompanionVoice =
    voiceReplyEnabled &&
    liveVoiceSettings.voiceChatEnabled &&
    companionVoicePlan.voiceEnabled &&
    effectiveVoiceMaxPerFive > 0 &&
    voicesInCurrentWindow < effectiveVoiceMaxPerFive;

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
  const activeCompanionOv = profile ? companionOverrides[profile.id] : undefined;
  const activeCompanionHasDirect = Boolean(
    (activeCompanionOv?.telegramHandle || '').trim() || (activeCompanionOv?.whatsapp || '').trim()
  );
  const liveUserTurns = Math.max(
    userCount,
    messages.filter((m) => m.sender === 'user').length
  );
  const hasAddedCompanionDirect = Boolean(
    profile && activeCompanionHasDirect && addedDirectIds[profile.id]
  );
  const hasContactedConcierge = Boolean(profile && contactedConciergeIds[profile.id]);
  const hasSatisfiedTenTurnGate = Boolean(
    hasSubmittedContact ||
      hasCompletedIdentityCheck ||
      hasAddedCompanionDirect ||
      hasContactedConcierge
  );
  const isTenTurnLocked = Boolean(
    profile && liveUserTurns >= CHAT_LOCK_TURNS && !hasSatisfiedTenTurnGate
  );

  const markCompanionContactAdded = (pid: string) => {
    setAddedDirectIds((prev) => {
      if (prev[pid]) return prev;
      const next = { ...prev, [pid]: true };
      try {
        localStorage.setItem(`uc_added_direct_${getOrCreateClientId()}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    onUnlockExclusiveTelegram(pid);
  };

  const markConciergeContacted = (pid: string) => {
    setContactedConciergeIds((prev) => {
      if (prev[pid]) return prev;
      const next = { ...prev, [pid]: true };
      try {
        localStorage.setItem(`uc_contacted_cs_${getOrCreateClientId()}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    onUnlockExclusiveTelegram(pid);
  };

  const openTenTurnLockModal = () => {
    setContactPromptModal(activeCompanionHasDirect ? 'unlocked_direct' : 'support_apply');
    setApplyBarOpen(false);
    setTgErr('');
  };

  useEffect(() => {
    if (isTenTurnLocked && !typing) {
      setContactPromptModal((prev) =>
        prev ?? (activeCompanionHasDirect ? 'unlocked_direct' : 'support_apply')
      );
    }
  }, [isTenTurnLocked, typing, activeCompanionHasDirect]);

  useEffect(() => {
    setApplyBarOpen(false);
    setShowOptionalSelfSubmit(false);
    setContactPromptModal(null);
    setTgErr('');
  }, [profile?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, replyActivity, userCount]);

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

  const isVoicePausedForProfile = (pid: string): boolean => {
    const until = voiceQuotaPausedMapRef.current[pid] || 0;
    return until > Date.now();
  };

  const pauseVoiceForProfile = (pid: string) => {
    // Brief cooldown on real quota/billing errors (45s) so voice auto-recovers quickly
    voiceQuotaPausedMapRef.current[pid] = Date.now() + 45_000;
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

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const ctrl = new AbortController();
      const abortTimer = window.setTimeout(() => ctrl.abort(), 22_000);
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
          if (res.status === 402 || res.status === 429) {
            pauseVoiceForProfile(profile.id);
            return { voiceDisabled: true };
          }
          if (attempt === 0) continue;
          return { voiceDisabled: true };
        }
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          durationSec?: number;
          voiceDisabled?: boolean;
        };
        if (data.voiceDisabled || !data.audioBase64) {
          if (attempt === 0 && !data.voiceDisabled) continue;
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
        if (attempt === 0) continue;
        return { voiceDisabled: true };
      } finally {
        window.clearTimeout(abortTimer);
      }
    }
    return { voiceDisabled: true };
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
          zodiacKey: companionZodiac.key,
          ...(() => {
            const safeGeo = sanitizePublicVisitorGeo(visitorGeo, profile.city);
            return {
              visitorCountry: safeGeo.geoCountry,
              visitorCity: safeGeo.geoCity,
              visitorLocation: safeGeo.geoLocation,
            };
          })(),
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
    setContactPromptModal('support_apply');
    setApplyBarOpen(false);
    setShowOptionalSelfSubmit(true);
    setTgErr('');
  };

  const handleSubmitOwnContactForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTg = contactInput.trim();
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
          setShareToast(
            lang === 'zh'
              ? `已提交并同步后台！${res.telegramHandle ? `飞机号 ${res.telegramHandle}` : ''}${res.telegramHandle && res.whatsapp ? ' · ' : ''}${res.whatsapp ? `WhatsApp ${res.whatsapp}` : ''}`
              : `Contact saved & synced! Reach concierge ${chatSupportTg} anytime.`
          );
          window.setTimeout(() => setShareToast(null), 5000);
          setApplyBarOpen(false);
          setContactPromptModal(null);
          setShowOptionalSelfSubmit(false);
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
          setContactPromptModal(null);
          setShowOptionalSelfSubmit(false);
        } else {
          setTgErr(res.error || 'Failed');
        }
      }
    } finally {
      setApplyingTg(false);
    }
  };

  const buildSmartContactCardMessages = (
    baseMsgs: ChatMessage[],
    userPromptText: string
  ): ChatMessage[] => {
    const ov = getCompanionOverridesSnapshot()[profile.id];
    const compTg = (ov?.telegramHandle || '').trim();
    const compWa = (ov?.whatsapp || '').trim();
    const hasCompanionDirect = Boolean(compTg || compWa);
    const liveSupport = getSiteSupportConfigSnapshot();
    const askedContact =
      /(飞机|tg|telegram|whatsapp|\bws\b|联系方式|加好友|怎么联系|加你|contact|add you|私聊|微信|wechat)/i.test(
        userPromptText || ''
      );
    const userTurns = baseMsgs.filter((m) => m.sender === 'user').length;
    const lastThree = baseMsgs.slice(-3);

    // Require 4 user messages before auto-unlocking companion contact or opening concierge/self-submit popup
    if (userTurns < CONTACT_UNLOCK_TURNS) {
      const remaining = CONTACT_UNLOCK_TURNS - userTurns;
      const recentlyHinted = lastThree.some((m) => m.id.startsWith('sys-unlock-progress-'));
      if (askedContact && !recentlyHinted) {
        return [
          {
            id: `sys-unlock-progress-${profile.id}-${Date.now()}`,
            sender: 'system',
            text:
              lang === 'zh'
                ? `本平台为了保障真人认证社交，与 ${profile.firstName} 聊满 4 句将自动解锁联系方式（当前 ${userTurns}/4 句，再聊 ${remaining} 句即可解锁）。`
                : `To protect verified real-person social interaction, contact access unlocks automatically after 4 messages (${userTurns}/4 sent, ${remaining} more to unlock).`,
            ts: Date.now() + 2,
          },
        ];
      }
      return [];
    }

    if (hasCompanionDirect) {
      const alreadyExact = baseMsgs.some(
        (m) =>
          m.contactCard?.kind === 'companion_direct' &&
          (m.contactCard.telegramHandle || '') === compTg &&
          (m.contactCard.whatsapp || '') === compWa
      );
      const recentlySent = lastThree.some((m) => m.contactCard?.kind === 'companion_direct');
      if (alreadyExact && !(askedContact && !recentlySent)) return [];

      const summaryParts = [
        compTg ? `Telegram ${compTg}` : '',
        compWa ? `WhatsApp ${compWa}` : '',
      ].filter(Boolean);
      const now = Date.now();
      onUnlockExclusiveTelegram(profile.id);
      setShareToast(
        lang === 'zh'
          ? `已聊满 4 句！系统自动解锁并分享 ${profile.firstName} 的联系方式`
          : `4 messages reached! ${profile.firstName}'s direct contact is now unlocked.`
      );
      window.setTimeout(() => setShareToast(null), 5500);
      setContactPromptModal('unlocked_direct');

      const unlockSysMsg: ChatMessage = {
        id: `sys-unlock-contact-${profile.id}-${now}`,
        sender: 'system',
        text:
          lang === 'zh'
            ? `系统提示：您已与 ${profile.firstName} 畅聊满 4 句，已自动解锁并为您分享她的专属联系方式（${summaryParts.join(' · ')}）。本平台为了保障真人认证社交，点击下方名片即可复制或直接添加。`
            : `System Notice: 4 messages reached with ${profile.firstName} — her verified direct contact (${summaryParts.join(' · ')}) is now unlocked and shared below.`,
        ts: now + 2,
      };
      const directCardMsg: ChatMessage = {
        id: `b-card-dir-${profile.id}-${now}`,
        sender: 'bot',
        text:
          lang === 'zh'
            ? `已聊满 4 句，系统已为你自动解锁我的专属联系方式，可以直接加我聊：${summaryParts.join(' · ')}`
            : `We've chatted 4 turns and my direct contact is now unlocked for you: ${summaryParts.join(' · ')}`,
        ts: now + 4,
        contactCard: {
          kind: 'companion_direct',
          profileId: profile.id,
          profileName: profile.firstName,
          telegramHandle: compTg || undefined,
          whatsapp: compWa || undefined,
        },
      };
      return [unlockSysMsg, directCardMsg];
    }

    const alreadySupport = baseMsgs.some((m) => m.contactCard?.kind === 'support_apply');
    const recentlySentSupport = lastThree.some((m) => m.contactCard?.kind === 'support_apply');
    if (alreadySupport && !(askedContact && !recentlySentSupport)) return [];

    // Pop up the verified-social concierge & self-contact submission window automatically at turn 4
    if (!hasSubmittedContact || askedContact) {
      setContactPromptModal('support_apply');
    }

    return [
      {
        id: `b-card-sup-${profile.id}-${Date.now()}`,
        sender: 'bot',
        text:
          lang === 'zh'
            ? `本平台为了保障真人认证社交，${profile.firstName} 暂未公开直连飞机 / WhatsApp。请联系交友客服 ${liveSupport.telegramHandle}${liveSupport.whatsapp ? `（WhatsApp ${liveSupport.whatsapp}）` : ''} 获取联系方式，或在下方填写提交您自己的联系方式。`
            : `To protect verified real-person social interaction, ${profile.firstName} has not published a direct handle yet. Contact our Matchmaking Concierge ${liveSupport.telegramHandle}${liveSupport.whatsapp ? ` (WA: ${liveSupport.whatsapp})` : ''} to get her contact info, or submit your own Telegram/WhatsApp below.`,
        ts: Date.now() + 3,
        contactCard: {
          kind: 'support_apply',
          profileId: profile.id,
          profileName: profile.firstName,
          supportTelegram: liveSupport.telegramHandle,
          supportWhatsapp: liveSupport.whatsapp || undefined,
        },
      },
    ];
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

    const liveVoiceCfg: LiveVoiceChatConfig = {
      voiceChatEnabled: liveCfg.voiceChatEnabled,
      voiceFirstTurn: liveCfg.voiceFirstTurn,
      voiceMinPerFive: liveCfg.voiceMinPerFive,
      voiceMaxPerFive: liveCfg.voiceMaxPerFive,
      replyVoiceOnUserVoice: liveCfg.replyVoiceOnUserVoice,
    };
    const voiceAvailable =
      voiceReplyEnabled &&
      liveVoiceCfg.voiceChatEnabled &&
      companionVoicePlan.voiceEnabled &&
      !isVoicePausedForProfile(profile.id);
    const voicesInWindow = countBotVoicesInCurrentWindow(baseMessages);
    const isFromUserVoice = Boolean(opts?.audioBase64 || opts?.userVoiceMsgId);
    const shouldSpeakVoice = opts?.forceVoice
      ? voiceAvailable && voicesInWindow < Math.max(1, liveVoiceCfg.voiceMaxPerFive)
      : pickReplyIsVoiceForProfile(
          profile,
          companionOverrides,
          baseMessages,
          voiceAvailable,
          isFromUserVoice,
          liveVoiceCfg
        );
    const isFinalVoice = false;
    const shouldInviteContact = !telegramAccount && currentBotCount === 5;

    const latestUserPrompt =
      opts?.userPrompt ||
      [...baseMessages]
        .reverse()
        .find((m) => m.sender === 'user')
        ?.text ||
      (lang === 'zh' ? '嗨，聊聊附近有什么好吃好玩吧！' : 'Hey, any great local food or spots nearby?');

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
            ? generateLocalReply(
                userTranscript || latestUserPrompt,
                profile,
                detectedLang,
                companionZodiac,
                visitorGeo
              )
            : shouldSpeakVoice
              ? generateCompanionVoiceReply(profile, detectedLang, currentBotVoices, hasAudioFromUser)
              : generateLocalReply(
                  userTranscript || latestUserPrompt,
                  profile,
                  detectedLang,
                  companionZodiac,
                  visitorGeo
                );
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
        const contactCardMsgs = isLastChunk
          ? buildSmartContactCardMessages(runningMsgs, latestUserPrompt)
          : [];
        if (contactCardMsgs.length > 0) {
          runningMsgs = [...runningMsgs, ...contactCardMsgs];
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
    const contactCardMsgs = buildSmartContactCardMessages(nextMsgsAfterVoice, latestUserPrompt);
    const finalMsgs =
      contactCardMsgs.length > 0 ? [...nextMsgsAfterVoice, ...contactCardMsgs] : nextMsgsAfterVoice;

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
    if (typing) return;
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }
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
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }
    if (
      typing ||
      !liveVoiceSettings.voiceChatEnabled ||
      !companionVoicePlan.voiceEnabled ||
      voicesInCurrentWindow >= Math.max(1, liveVoiceSettings.voiceMaxPerFive)
    ) {
      return;
    }
    void deliverCompanionVoiceReply(messages, userCount, true, { forceVoice: true });
  };

  const startVoiceRecording = async () => {
    if (typing || isRecording) return;
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }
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

  const sendText = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || typing) return;
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }

    const sessionId = ++replySessionRef.current;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: cleaned,
      ts: Date.now(),
    };
    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;
    const currentBotCount = countBotMessages(nextMessages);
    const isFinalVoice = false;
    const shouldInviteContact = !telegramAccount && currentBotCount === 5;

    catchUpAttemptedRef.current[profile.id] = userMsg.id;
    pendingWaitOriginRef.current[profile.id] = Date.now();
    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    setInput('');

    // Honor admin Rest-Mode switch, live voice chat ratio & per-minute / per-session auto-reply limits
    const liveCfg = await fetchLiveChatSettings();
    if (replySessionRef.current !== sessionId) return;
    if (!liveCfg.autoReplyEnabled) return;
    if (liveCfg.maxRepliesPerSession > 0 && currentBotCount >= liveCfg.maxRepliesPerSession) {
      return;
    }
    const shouldReplyWithVoice = pickReplyIsVoiceForProfile(
      profile,
      companionOverrides,
      nextMessages,
      voiceReplyEnabled && !isVoicePausedForProfile(profile.id),
      false,
      {
        voiceChatEnabled: liveCfg.voiceChatEnabled,
        voiceFirstTurn: liveCfg.voiceFirstTurn,
        voiceMinPerFive: liveCfg.voiceMinPerFive,
        voiceMaxPerFive: liveCfg.voiceMaxPerFive,
        replyVoiceOnUserVoice: liveCfg.replyVoiceOnUserVoice,
      }
    );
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
        replyText = generateLocalReply(
          cleaned,
          profile,
          lang,
          companionZodiac,
          visitorGeo
        );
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
      const contactCardMsgs = buildSmartContactCardMessages(msgsAfterVoice, cleaned);
      onUpdateThread(profile.id, {
        messages:
          contactCardMsgs.length > 0 ? [...msgsAfterVoice, ...contactCardMsgs] : msgsAfterVoice,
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
      const contactCardMsgs = isLastChunk ? buildSmartContactCardMessages(runningMsgs, cleaned) : [];
      if (contactCardMsgs.length > 0) {
        runningMsgs = [...runningMsgs, ...contactCardMsgs];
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
    if (typing) return;
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }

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
    const liveCfg = await fetchLiveChatSettings();
    if (replySessionRef.current !== sessionId) return;
    const shouldReplyWithVoice = pickReplyIsVoiceForProfile(
      profile,
      companionOverrides,
      nextMessages,
      voiceReplyEnabled && !isVoicePausedForProfile(profile.id),
      false,
      {
        voiceChatEnabled: liveCfg.voiceChatEnabled,
        voiceFirstTurn: liveCfg.voiceFirstTurn,
        voiceMinPerFive: liveCfg.voiceMinPerFive,
        voiceMaxPerFive: liveCfg.voiceMaxPerFive,
        replyVoiceOnUserVoice: liveCfg.replyVoiceOnUserVoice,
      }
    );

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
    if (typing) return;
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }

    const cardWithStatus: SharedOrderCardData = {
      ...card,
      mode: 'share',
      status: 'pending',
      originalPrice: 0,
      discountedPrice: 0,
      perPersonPrice: 0,
      splitBill: false,
    };

    const categoryPrefix =
      cardWithStatus.category === 'beauty'
        ? lang === 'zh'
          ? '[附近美容分享]'
          : '[Beauty Spot]'
        : cardWithStatus.category === 'sight'
          ? lang === 'zh'
            ? '[好玩打卡分享]'
            : '[Fun Spot]'
          : cardWithStatus.category === 'flower'
            ? lang === 'zh'
              ? '[甜品花坊分享]'
              : '[Tea & Florist]'
            : lang === 'zh'
              ? '[附近美食分享]'
              : '[Food Spot]';
    const cardTitle = lang === 'zh' ? cardWithStatus.titleZh : cardWithStatus.titleEn;

    const userMsg: ChatMessage = {
      id: `spot-${Date.now()}`,
      sender: 'user',
      text: `${categoryPrefix} ${cardTitle}`,
      ts: Date.now(),
      orderShare: cardWithStatus,
    };

    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;

    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    const sessionId = ++replySessionRef.current;

    const replyText = generateOrderShareReply(cardWithStatus, profile, lang);
    const ok = await waitHumanReplyPace('typing', replyText.length, sessionId);
    if (!ok) return;

    const botMsg: ChatMessage = {
      id: `b-spot-${Date.now()}`,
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

  const openSharePicker = (cat: ShareOrderCategory) => {
    if (isTenTurnLocked) {
      openTenTurnLockModal();
      return;
    }
    setShareCategory(cat);
    setShareSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(input);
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
                        {companionZodiac.symbol}{' '}
                        {lang === 'zh' ? companionZodiac.nameZh.split('·')[0].trim() : companionZodiac.nameEn} · {profileJob(profile, lang)} · {profile.city}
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

                <span className="hidden sm:inline text-[11.5px] font-medium text-[#3B4A54] truncate">
                  {companionZodiac.symbol}{' '}
                  {(() => {
                    const safeLoc = sanitizePublicVisitorGeo(visitorGeo, profile.city).geoLocation;
                    return lang === 'zh'
                      ? `${companionZodiac.shortTagZh}${safeLoc ? ` · ${safeLoc}` : ''}`
                      : `${companionZodiac.shortTagEn}${safeLoc ? ` · ${safeLoc}` : ''}`;
                  })()}
                </span>

                {verifiedRealName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E7F8F0] border border-[#B7E6D0] text-[11px] font-semibold text-[#065F46] whitespace-nowrap max-w-[140px] truncate">
                    <UserCheck className="w-3 h-3 shrink-0 text-[#059669]" />
                    <span className="truncate">{verifiedRealName}</span>
                  </span>
                )}
              </div>

              {(() => {
                const liveOv = companionOverrides[profile.id];
                const hasDirect = Boolean(
                  (liveOv?.telegramHandle || '').trim() || (liveOv?.whatsapp || '').trim()
                );
                const liveTurns = Math.max(
                  userCount,
                  messages.filter((m) => m.sender === 'user').length
                );
                const reachedUnlockTurns = liveTurns >= CONTACT_UNLOCK_TURNS;
                const remainingTurns = Math.max(0, CONTACT_UNLOCK_TURNS - liveTurns);

                return (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isTenTurnLocked || (!hasDirect && reachedUnlockTurns) ? (
                      <>
                        <a
                          href={buildTelegramUrl(chatSupportTg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            markConciergeContacted(profile.id);
                            setShareToast(
                              lang === 'zh'
                                ? `已跳转飞机联系交友客服 ${chatSupportTg}，聊天权限已解锁！`
                                : `Opening Telegram concierge ${chatSupportTg} — chat unlocked!`
                            );
                            window.setTimeout(() => setShareToast(null), 4000);
                          }}
                          className={`h-7 px-2.5 rounded-md border text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                            isTenTurnLocked
                              ? 'bg-[#26A5E4] hover:bg-[#1E92CC] border-[#26A5E4] text-white'
                              : 'bg-[#171614] hover:bg-[#2B2925] border-[#171614] text-white'
                          }`}
                        >
                          <TelegramLogo size="xs" />
                          <span>
                            {lang === 'zh' ? '联系客服' : 'Telegram Support'}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            isTenTurnLocked
                              ? openTenTurnLockModal()
                              : setContactPromptModal('support_apply')
                          }
                          className={`h-7 px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isTenTurnLocked
                              ? 'bg-[#FFFBEB] hover:bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                              : 'bg-[#E7F8F0] hover:bg-[#D5F3E5] border-[#B7E6D0] text-[#075E54]'
                          }`}
                        >
                          <span>
                            {hasDirect && isTenTurnLocked
                              ? lang === 'zh'
                                ? '看联系方式'
                                : 'View Contact'
                              : lang === 'zh'
                                ? '填我的号'
                                : 'My Contact'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (hasDirect) {
                            if (reachedUnlockTurns) {
                              setContactPromptModal('unlocked_direct');
                            } else {
                              setShareToast(
                                lang === 'zh'
                                  ? `再聊 ${remainingTurns} 句将自动解锁 ${profile.firstName} 的联系方式（本平台为了保障真人认证社交）`
                                  : `Chat ${remainingTurns} more message${remainingTurns > 1 ? 's' : ''} to automatically unlock ${profile.firstName}'s contact.`
                              );
                              window.setTimeout(() => setShareToast(null), 4000);
                            }
                          } else {
                            setContactPromptModal('support_apply');
                          }
                        }}
                        className={`h-7 px-2.5 rounded-md border text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          hasDirect && reachedUnlockTurns
                            ? 'bg-[#059669] hover:bg-[#047857] border-[#059669] text-white'
                            : 'bg-[#E7F8F0] hover:bg-[#D5F3E5] border-[#B7E6D0] text-[#075E54]'
                        }`}
                      >
                        {hasDirect && reachedUnlockTurns ? (
                          <Unlock className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        <span>
                          {hasDirect && reachedUnlockTurns
                            ? lang === 'zh'
                              ? '已解锁 · 加飞机 / WS'
                              : 'Unlocked · Add TG/WS'
                            : lang === 'zh'
                              ? `聊满4句解锁 (${liveTurns}/4)`
                              : `Unlock (${liveTurns}/4)`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {shareToast && (
            <div className="bg-[#E7F8F0] border-b border-[#B7E6D0] px-4 py-1.5 text-center text-[12px] font-medium text-[#075E54] flex items-center justify-center gap-1.5 animate-modal-in shrink-0">
              <Check className="w-3.5 h-3.5 text-[#008069]" />
              <span>{shareToast}</span>
            </div>
          )}

          {/* Inline Contact Strip: Unlocked Direct Contact (if configured in Admin) OR User Contact Submit Form */}
          {applyBarOpen && (() => {
            const liveOv = companionOverrides[profile.id];
            const directTg = (liveOv?.telegramHandle || '').trim();
            const directWa = (liveOv?.whatsapp || '').trim();
            const directWaUrl = buildWhatsappUrl(directWa);
            const hasDirect = Boolean(directTg || directWa);

            return (
              <div ref={applyBarRef} className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-3.5 sm:px-5 py-3 shrink-0 animate-modal-in">
                <div className="max-w-[820px] mx-auto space-y-2.5">
                  {hasDirect && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-[#065F46]">
                        <span className="inline-flex items-center gap-1.5">
                          <Unlock className="w-3.5 h-3.5 text-[#059669]" />
                          <span>
                            {lang === 'zh'
                              ? `系统提示：已解锁并为您分享 ${profile.firstName} 的专属联系方式，可直接添加：`
                              : `System Unlocked: ${profile.firstName}'s direct contact is shared for you to add:`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowOptionalSelfSubmit((prev) => !prev)}
                          className="text-[11px] font-medium text-[#047857] hover:underline cursor-pointer"
                        >
                          {showOptionalSelfSubmit
                            ? lang === 'zh'
                              ? '收起留号表单'
                              : 'Hide my contact form'
                            : lang === 'zh'
                              ? '也留下我的飞机 / WS'
                              : 'Also leave my TG / WS'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {directTg && (
                          <div className="p-2.5 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                Telegram · {profile.firstName}
                              </p>
                              <p className="font-mono-tabular text-[13px] font-semibold text-[#111B21] truncate">
                                {directTg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(`bar-tg-${profile.id}`, directTg);
                                }}
                                className="h-7.5 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === `bar-tg-${profile.id}` ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>
                                  {copiedContactKey === `bar-tg-${profile.id}`
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              <a
                                href={buildTelegramUrl(directTg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markCompanionContactAdded(profile.id)}
                                className="h-7.5 px-2.5 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <span>{lang === 'zh' ? '添加飞机' : 'Add TG'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        )}
                        {directWa && (
                          <div className="p-2.5 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                WhatsApp · {profile.firstName}
                              </p>
                              <p className="font-mono-tabular text-[13px] font-semibold text-[#111B21] truncate">
                                {directWa}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(`bar-wa-${profile.id}`, directWa);
                                }}
                                className="h-7.5 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === `bar-wa-${profile.id}` ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>
                                  {copiedContactKey === `bar-wa-${profile.id}`
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              {directWaUrl && (
                                <a
                                  href={directWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => markCompanionContactAdded(profile.id)}
                                  className="h-7.5 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <span>{lang === 'zh' ? '添加 WS' : 'Add WS'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {(!hasDirect || showOptionalSelfSubmit) && (
                    <form
                      onSubmit={handleSubmitOwnContactForm}
                      className={`space-y-2 ${hasDirect ? 'pt-2 border-t border-[#A7F3D0]/80' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-[#065F46]">
                        <span className="inline-flex items-center gap-1.5">
                          <TelegramLogo size="xs" />
                          <span>
                            {hasDirect
                              ? lang === 'zh'
                                ? `留下您自己的飞机 / WhatsApp（选填，同步给后台）：`
                                : `Leave your own Telegram / WhatsApp (optional):`
                              : lang === 'zh'
                                ? `${profile.firstName} 暂未公开直连号，请提交您自己的飞机 / WhatsApp：`
                                : `${profile.firstName} has no direct handle set — submit your own Telegram or WhatsApp:`}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <a
                            href={buildTelegramUrl(chatSupportTg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markConciergeContacted(profile.id)}
                            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#0284C7] hover:underline"
                          >
                            <span>
                              {lang === 'zh'
                                ? `联系客服 ${chatSupportTg}`
                                : `Support ${chatSupportTg}`}
                            </span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          {supportConfig.whatsapp && (
                            <a
                              href={buildWhatsappUrl(supportConfig.whatsapp) || undefined}
                              target={buildWhatsappUrl(supportConfig.whatsapp) ? '_blank' : undefined}
                              rel={buildWhatsappUrl(supportConfig.whatsapp) ? 'noopener noreferrer' : undefined}
                              onClick={() => markConciergeContacted(profile.id)}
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
                            lang === 'zh'
                              ? '请填写您的 Telegram（如 @yourname）'
                              : 'Your own Telegram @username'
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
                              ? '给客服的备注消息（选填）'
                              : 'Optional note for Support'
                          }
                          className="sm:col-span-4 h-8.5 px-3 rounded-lg border border-[#6EE7B7] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                        />
                        <button
                          type="submit"
                          disabled={applyingTg || (!contactInput.trim() && !whatsappInput.trim())}
                          className="sm:col-span-2 h-8.5 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          {lang === 'zh' ? '提交联系方式' : 'Submit Contact'}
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
                            ? `我已联系交友客服 ${chatSupportTg} 获取联系方式（选填）`
                            : `I have contacted concierge ${chatSupportTg} for contact info (optional)`}
                        </span>
                      </label>
                      {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}
                    </form>
                  )}
                </div>
              </div>
            );
          })()}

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
                const CategoryIcon =
                  card.category === 'beauty'
                    ? Sparkles
                    : card.category === 'sight'
                      ? Compass
                      : card.category === 'flower'
                        ? Flower2
                        : Utensils;

                const categoryHeading =
                  card.category === 'beauty'
                    ? lang === 'zh'
                      ? '附近美容护肤 · 好去处分享'
                      : 'Nearby Beauty & Spa Spot'
                    : card.category === 'sight'
                      ? lang === 'zh'
                        ? '哪里好玩 · 本地打卡分享'
                        : 'Local Fun Hangout Share'
                      : card.category === 'flower'
                        ? lang === 'zh'
                          ? '甜品花坊 · 同城氛围店'
                          : 'Tea & Floral Spot Share'
                        : lang === 'zh'
                          ? '附近美食 · 餐厅推荐分享'
                          : 'Nearby Food Spot Share';

                return (
                  <div
                    key={m.id}
                    className={`w-[92%] max-w-[356px] rounded-2xl overflow-hidden border shadow-[0_1px_4px_rgba(11,20,26,0.08)] ${
                      isCompanionInvite
                        ? 'self-start border-[#B7E6D0] bg-white'
                        : 'self-end border-[#C2E5D3] bg-white'
                    }`}
                  >
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-white bg-gradient-to-r from-[#075E54] to-[#008069]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6.5 h-6.5 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                          <CategoryIcon className="w-3.5 h-3.5 text-white" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-white truncate">
                            {categoryHeading}
                          </p>
                          <p className="text-[10.5px] text-white/80 truncate">
                            {card.city}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10.5px] font-medium text-[#D9FDD3] whitespace-nowrap shrink-0">
                        {lang === 'zh' ? '纯推荐 · 无需买单' : 'No Payment'}
                      </span>
                    </div>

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
                          {card.provider && (
                            <p className="text-[11px] font-semibold text-[#008069] inline-flex items-center gap-1 truncate max-w-full">
                              <Store className="w-3 h-3 shrink-0" />
                              <span className="truncate">{card.provider}</span>
                            </p>
                          )}
                          <p className="text-[14px] font-semibold text-[#171614] leading-snug line-clamp-2">
                            {cardTitle}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#6B655D] line-clamp-2">
                            {cardSub}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#54656F] pt-1 border-t border-[#EDF2EF]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#008069]" />
                          <span>{card.city}</span>
                        </span>
                        <span className="text-[#075E54] font-medium">{card.dateLabel}</span>
                      </div>

                      {card.note && (
                        <p className="text-[12px] text-[#4D4943] bg-[#FAF9F6] px-2.5 py-1.5 rounded-lg border border-[#EFECE6] leading-relaxed">
                          “{card.note}”
                        </p>
                      )}

                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => openSharePicker(card.category)}
                          className="w-full h-8.5 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF9F6] hover:border-[#008069] text-[11.5px] font-semibold text-[#171614] transition-colors cursor-pointer"
                        >
                          {lang === 'zh' ? '继续找附近更多美食 / 美容 / 好去处' : 'Browse More Nearby Spots'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              if (m.sender === 'system') {
                const isUnlockNotice = m.id.startsWith('sys-unlock-contact-');
                return (
                  <div
                    key={m.id}
                    className={`mx-auto w-full max-w-[580px] px-4 py-3 rounded-xl border space-y-1.5 shadow-[0_1px_2px_rgba(11,20,26,0.05)] ${
                      isUnlockNotice
                        ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                        : 'bg-white/88 backdrop-blur-xs border-[#DCE5DF] text-[#3B4A54]'
                    }`}
                  >
                    <p
                      className={`text-[11.5px] font-semibold flex items-center gap-1.5 ${
                        isUnlockNotice ? 'text-[#059669]' : 'text-[#075E54]'
                      }`}
                    >
                      {isUnlockNotice && <Unlock className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {isUnlockNotice
                          ? lang === 'zh'
                            ? '系统解锁提示 · 已为您分享联系方式'
                            : 'System Unlock Notice · Direct Contact Shared'
                          : lang === 'zh'
                            ? '同城生活对话 · 附近美食美容与好去处推荐'
                            : 'Private 1-on-1 Conversation'}
                      </span>
                    </p>
                    <p
                      className={`text-[12.5px] leading-relaxed ${
                        isUnlockNotice ? 'text-[#065F46] font-medium' : 'text-[#3B4A54]'
                      }`}
                    >
                      {m.text}
                    </p>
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
                          <Unlock className="w-3.5 h-3.5 text-[#A7F3D0] shrink-0" />
                          <span className="text-[12.5px] font-semibold truncate">
                            {lang === 'zh'
                              ? `已解锁 · ${cc.profileName} 专属联系方式`
                              : `Unlocked · ${cc.profileName}'s Direct Contact`}
                          </span>
                        </div>
                        <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-white/15 text-[#ECFDF5] shrink-0">
                          {lang === 'zh' ? '可直接添加' : 'Direct Add'}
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
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(tgCopyKey, tgHandle);
                                }}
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
                                onClick={() => markCompanionContactAdded(profile.id)}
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
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(waCopyKey, waHandle);
                                }}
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
                                  onClick={() => markCompanionContactAdded(profile.id)}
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
                            ? `${cc.profileName} · 联系交友客服获取联系方式`
                            : `${cc.profileName} · Get Contact via Concierge`}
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
                          onClick={() => markConciergeContacted(profile.id)}
                          className="flex-1 min-w-[160px] h-9.5 px-3 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs"
                        >
                          <TelegramLogo size="xs" />
                          <span>
                            {lang === 'zh'
                              ? `联系交友客服获取联系方式 (${liveSupportTg})`
                              : `Get Contact via ${liveSupportTg}`}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        {liveSupportWa && (
                          <a
                            href={liveSupportWaUrl || undefined}
                            target={liveSupportWaUrl ? '_blank' : undefined}
                            rel={liveSupportWaUrl ? 'noopener noreferrer' : undefined}
                            onClick={() => markConciergeContacted(profile.id)}
                            className="h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WS {liveSupportWa}</span>
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={openInlineSupportSubmitBar}
                        className="w-full h-8.5 px-3 rounded-lg border border-[#059669]/35 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'zh'
                            ? '或填写提交我的飞机号 / WhatsApp'
                            : 'Or Submit My Telegram / WhatsApp'}
                        </span>
                      </button>
                      {activeTgLinks.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activeTgLinks.map((lnk) => (
                            <a
                              key={lnk.id}
                              href={buildTelegramUrl(lnk.telegramHandle)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => markConciergeContacted(profile.id)}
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

          {/* Local Spot Discovery & Activity Toolbar (Zero Payment Sharing) */}
          <div className="px-3 sm:px-5 py-2 border-t border-[#E2EAE6] bg-[#F7FAF8] shrink-0">
            <div className="max-w-[840px] mx-auto flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('restaurant')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Utensils className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '附近美食' : 'Nearby Food'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('beauty')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '附近美容' : 'Nearby Beauty'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('sight')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '哪里好玩' : 'Fun Spots'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('flower')}
                className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE5E0] hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
              >
                <Flower2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>{lang === 'zh' ? '甜品花坊' : 'Tea & Florals'}</span>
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
                disabled={
                  typing ||
                  isTenTurnLocked ||
                  !liveVoiceSettings.voiceChatEnabled ||
                  !companionVoicePlan.voiceEnabled ||
                  voicesInCurrentWindow >= Math.max(1, liveVoiceSettings.voiceMaxPerFive)
                }
                onClick={handleTriggerCompanionVoice}
                className="h-8 px-2.5 rounded-lg bg-[#EDF9F3] border border-[#BDE5D2] hover:border-[#00A884] hover:bg-[#E1F6EC] text-[12px] font-medium text-[#075E54] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-55 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#008069]" />
                <span>
                  {!liveVoiceSettings.voiceChatEnabled || !companionVoicePlan.voiceEnabled
                    ? lang === 'zh'
                      ? '语音已关闭'
                      : 'Voice Off'
                    : lang === 'zh'
                      ? `语音聊天 (${voicesInCurrentWindow}/${liveVoiceSettings.voiceMaxPerFive})`
                      : `Voice Chat (${voicesInCurrentWindow}/${liveVoiceSettings.voiceMaxPerFive})`}
                </span>
              </button>
            </div>
          </div>

          {/* Quick-Reply Suggestion Pill Bar */}
          {!isRecording && (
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
                          en: 'Local',
                          zh: '吃喝玩乐',
                          ko: '맛집·뷰티',
                          ja: '周辺情報',
                          fr: 'Local',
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
                          ? 'bg-[#008069] text-white'
                          : 'text-[#54656F] hover:text-[#1F2C33]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  aria-label="Quick local & zodiac suggestions"
                  className="flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {getQuickReplySuggestions(profile, lang, companionZodiac, visitorGeo)
                    .filter(
                      (item) =>
                        quickReplyCategory === 'all' || item.category === quickReplyCategory
                    )
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={typing || isTenTurnLocked}
                        title={item.text}
                        onClick={() => {
                          if (isTenTurnLocked) {
                            openTenTurnLockModal();
                            return;
                          }
                          if (composerMode !== 'text') setComposerMode('text');
                          void sendText(item.text);
                        }}
                        className="h-8 px-3.5 rounded-full border border-[#D6E0DB] bg-white hover:border-[#00A884] hover:bg-[#EFFBF5] text-[12.5px] font-medium text-[#1F2C33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#8A7452]" />
                        <span>{item.label}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* Clean Composer Bar (Locked after 10 messages until user adds contact / companion / concierge) */}
          <div className="px-3 sm:px-5 py-2.5 border-t border-[#DDE3E7] bg-[#F0F2F5] shrink-0">
            <div className="max-w-[840px] mx-auto">
              {isTenTurnLocked ? (
                <div className="p-2.5 rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-2xs">
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4 text-[#B45309]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#78350F] leading-snug">
                        {lang === 'zh'
                          ? '已聊满 10 句，对话已锁定 · 请添加联系方式或联系交友客服获取联系方式解锁'
                          : '10 Messages Reached · Chat Locked Until Contact Added'}
                      </p>
                      <p className="text-[11px] text-[#92400E] leading-snug">
                        {lang === 'zh'
                          ? '本平台为了保障真人认证社交，完成添加对方、填写自己联系方式或联系交友客服获取联系方式即可继续聊天。'
                          : 'Add her contact, submit your Telegram/WhatsApp, or contact Matchmaking Concierge for contact info to continue.'}
                      </p>
                    </div>
                  </div>
                  <div className="w-full sm:w-auto flex items-center gap-2 shrink-0">
                    <a
                      href={buildTelegramUrl(chatSupportTg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        markConciergeContacted(profile.id);
                        setShareToast(
                          lang === 'zh'
                            ? `已跳转飞机联系交友客服 ${chatSupportTg}，聊天权限已解锁！`
                            : `Opening Telegram concierge ${chatSupportTg} — chat unlocked!`
                        );
                        window.setTimeout(() => setShareToast(null), 4000);
                      }}
                      className="flex-1 sm:flex-none h-9 px-3.5 rounded-xl bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <TelegramLogo size="xs" />
                      <span>{lang === 'zh' ? '联系客服' : 'Contact Support'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={openTenTurnLockModal}
                      className="flex-1 sm:flex-none h-9 px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{lang === 'zh' ? '填写我的联系方式' : 'Add Contact'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {/* Circular Voice / Keyboard Mode Toggle */}
                  <button
                    type="button"
                    disabled={typing}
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
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={t('chat.inputPh')}
                        className="flex-1 h-10 px-4 rounded-full border border-[#D6DDE1] bg-white text-[14px] text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[#00A884]"
                      />
                      <button
                        type="submit"
                        disabled={typing || !input.trim()}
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
                    disabled={typing}
                    onClick={() => void startVoiceRecording()}
                    className="flex-1 h-10 px-4 rounded-full bg-white hover:bg-[#E7F8F0] border border-[#CFE4D9] text-[#075E54] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    <Mic className="w-4 h-4 text-[#00A884]" />
                    <span className="truncate">
                      {pickLang(lang, {
                        en: 'Send Voice',
                        zh: '发语音',
                        ko: '음성 보내기',
                        ja: '音声を送る',
                        fr: 'Envoyer un vocal',
                      })}
                    </span>
                  </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Local Food, Beauty & Fun Spot Share Sheet */}
          <ChatOrderShareSheet
            lang={lang}
            open={shareSheetOpen}
            initialCategory={shareCategory}
            profile={profile}
            lastOrder={lastOrder}
            christmasMode={christmasMode}
            onClose={() => setShareSheetOpen(false)}
            onSendOrder={(card) => {
              void sendOrderShare(card);
            }}
          />

          {/* 4-Turn Automatic Contact Unlock / Verified-Social Concierge & Contact Prompt Window */}
          {contactPromptModal && (() => {
            const liveOv = companionOverrides[profile.id];
            const directTg = (liveOv?.telegramHandle || '').trim();
            const directWa = (liveOv?.whatsapp || '').trim();
            const directWaUrl = buildWhatsappUrl(directWa);
            const hasDirect = Boolean(directTg || directWa);
            const isDirectView = contactPromptModal === 'unlocked_direct' && hasDirect;
            const liveSupportWa = (supportConfig.whatsapp || '').trim();
            const liveSupportWaUrl = buildWhatsappUrl(liveSupportWa);

            return (
              <div
                className="absolute inset-0 z-40 bg-[#111B21]/60 backdrop-blur-[3px] flex items-center justify-center p-3.5 sm:p-5 animate-modal-in"
                onClick={() => setContactPromptModal(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-[440px] max-h-[88%] rounded-2xl bg-white border border-[#E2DED5] shadow-[0_24px_60px_rgba(11,20,26,0.34)] flex flex-col overflow-hidden"
                >
                  {/* Modal Header */}
                  <div
                    className={`px-4 py-3.5 text-white shrink-0 ${
                      isTenTurnLocked
                        ? 'bg-gradient-to-r from-[#78350F] via-[#92400E] to-[#B45309]'
                        : isDirectView
                          ? 'bg-gradient-to-r from-[#065F46] via-[#047857] to-[#059669]'
                          : 'bg-gradient-to-r from-[#171614] via-[#22201C] to-[#171614]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden ring-2 ring-white/25 bg-[#2A2824] shrink-0">
                          <EditorialPortrait profile={profile} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-[10.5px] font-semibold uppercase tracking-[0.12em] flex items-center gap-1 ${
                              isTenTurnLocked
                                ? 'text-[#FDE68A]'
                                : isDirectView
                                  ? 'text-[#A7F3D0]'
                                  : 'text-[#E5D4B3]'
                            }`}
                          >
                            {isTenTurnLocked ? (
                              <Lock className="w-3 h-3 shrink-0" />
                            ) : isDirectView ? (
                              <Unlock className="w-3 h-3 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {isTenTurnLocked
                                ? lang === 'zh'
                                  ? '已聊满 10 句 · 对话已锁定，需添加解锁'
                                  : '10 Messages Reached · Locked'
                                : isDirectView
                                  ? lang === 'zh'
                                    ? '已聊满 4 句 · 系统自动解锁'
                                    : '4 Messages Reached · Unlocked'
                                  : lang === 'zh'
                                    ? '真人认证社交 · 交友客服获取联系方式'
                                    : 'Verified Social · Matchmaking Concierge'}
                            </span>
                          </p>
                          <h4 className="mt-0.5 text-[15.5px] font-semibold tracking-tight truncate">
                            {isTenTurnLocked
                              ? lang === 'zh'
                                ? `添加联系方式或联系交友客服解锁`
                                : `Get Contact or Submit Yours to Unlock`
                              : isDirectView
                                ? lang === 'zh'
                                  ? `${profile.firstName} 的专属联系方式已解锁`
                                  : `${profile.firstName}'s Contact Unlocked`
                                : lang === 'zh'
                                  ? `联系交友客服获取联系方式`
                                  : `Contact Concierge for Contact Info`}
                          </h4>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContactPromptModal(null)}
                        aria-label="Close contact window"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Modal Body */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 bg-[#FAF8F4]">
                    {/* Platform Trust Banner */}
                    <div
                      className={`px-3.5 py-2.5 rounded-xl border flex items-start gap-2.5 ${
                        isTenTurnLocked
                          ? 'bg-[#FFFBEB] border-[#FCD34D]'
                          : 'bg-[#ECFDF5] border-[#A7F3D0]'
                      }`}
                    >
                      {isTenTurnLocked ? (
                        <Lock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                      )}
                      <p
                        className={`text-[12px] leading-relaxed font-medium ${
                          isTenTurnLocked ? 'text-[#78350F]' : 'text-[#065F46]'
                        }`}
                      >
                        {isTenTurnLocked
                          ? lang === 'zh'
                            ? `您已与 ${profile.firstName} 聊满 10 句，本平台为了保障真人认证社交，当前聊天窗口已暂时锁定。请完成${hasDirect ? '添加对方联系方式、' : ''}联系交友客服获取联系方式，或填写自己的飞机/WS后即可立即继续聊天。`
                            : `You have reached 10 messages with ${profile.firstName}. To protect verified real-person social safety, chat is locked until you ${hasDirect ? 'add her contact, ' : ''}contact Matchmaking Concierge for contact info, or submit your own Telegram/WhatsApp.`
                          : isDirectView
                            ? lang === 'zh'
                              ? `本平台为了保障真人认证社交，您已与 ${profile.firstName} 互动满 4 句，系统已为您解锁并分享她的专属联系方式，可直接添加好友。`
                              : `To ensure verified real-person interaction, ${profile.firstName}'s direct contact is automatically unlocked after 4 messages. Add her directly below.`
                            : lang === 'zh'
                              ? `本平台为了保障真人认证社交，${profile.firstName} 暂未公开个人飞机 / WhatsApp。请联系交友客服获取联系方式，或在下方填写提交您自己的联系方式。`
                              : `To protect verified real-person social interaction, ${profile.firstName} has not published a direct handle yet. Contact our Matchmaking Concierge to get her contact info, or submit your own Telegram / WhatsApp below.`}
                      </p>
                    </div>

                    {isDirectView && (
                      <div className="space-y-2.5">
                        {directTg && (
                          <div className="p-3 rounded-xl bg-white border border-[#D1FAE5] shadow-2xs flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                Telegram · {profile.firstName}
                              </p>
                              <p className="font-mono-tabular text-[14px] font-semibold text-[#111B21] truncate">
                                {directTg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(`modal-tg-${profile.id}`, directTg);
                                  setShareToast(
                                    lang === 'zh'
                                      ? `已复制 ${profile.firstName} 的 Telegram 并解锁继续聊天！`
                                      : `Copied ${profile.firstName}'s Telegram — chat unlocked!`
                                  );
                                  window.setTimeout(() => setShareToast(null), 4000);
                                }}
                                className="h-8 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11.5px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === `modal-tg-${profile.id}` ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {copiedContactKey === `modal-tg-${profile.id}`
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              <a
                                href={buildTelegramUrl(directTg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  setContactPromptModal(null);
                                  setShareToast(
                                    lang === 'zh'
                                      ? `已添加 ${profile.firstName} 的飞机号，继续聊天已解锁！`
                                      : `Added ${profile.firstName}'s Telegram — chat unlocked!`
                                  );
                                  window.setTimeout(() => setShareToast(null), 4000);
                                }}
                                className="h-8 px-3 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[11.5px] font-semibold inline-flex items-center gap-1"
                              >
                                <span>{lang === 'zh' ? '添加飞机' : 'Add TG'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        )}

                        {directWa && (
                          <div className="p-3 rounded-xl bg-white border border-[#D1FAE5] shadow-2xs flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#047857]">
                                WhatsApp · {profile.firstName}
                              </p>
                              <p className="font-mono-tabular text-[14px] font-semibold text-[#111B21] truncate">
                                {directWa}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  markCompanionContactAdded(profile.id);
                                  void handleCopyContactValue(`modal-wa-${profile.id}`, directWa);
                                  setShareToast(
                                    lang === 'zh'
                                      ? `已复制 ${profile.firstName} 的 WhatsApp 并解锁继续聊天！`
                                      : `Copied ${profile.firstName}'s WhatsApp — chat unlocked!`
                                  );
                                  window.setTimeout(() => setShareToast(null), 4000);
                                }}
                                className="h-8 px-2.5 rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[11.5px] font-semibold text-[#065F46] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedContactKey === `modal-wa-${profile.id}` ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {copiedContactKey === `modal-wa-${profile.id}`
                                    ? lang === 'zh'
                                      ? '已复制'
                                      : 'Copied'
                                    : lang === 'zh'
                                      ? '复制'
                                      : 'Copy'}
                                </span>
                              </button>
                              {directWaUrl && (
                                <a
                                  href={directWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markCompanionContactAdded(profile.id);
                                    setContactPromptModal(null);
                                    setShareToast(
                                      lang === 'zh'
                                        ? `已添加 ${profile.firstName} 的 WhatsApp，继续聊天已解锁！`
                                        : `Added ${profile.firstName}'s WhatsApp — chat unlocked!`
                                    );
                                    window.setTimeout(() => setShareToast(null), 4000);
                                  }}
                                  className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11.5px] font-semibold inline-flex items-center gap-1"
                                >
                                  <span>{lang === 'zh' ? '添加 WS' : 'Add WS'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {(!isDirectView || isTenTurnLocked) && (
                      <>
                        {/* Section 1: Matchmaking Concierge for Getting Contact Info */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] space-y-2.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12.5px] font-semibold text-[#171614]">
                              {lang === 'zh'
                                ? `${isDirectView ? '或联系交友客服获取联系方式' : '方式一：联系交友客服获取联系方式'}`
                                : `${isDirectView ? 'Or Contact Matchmaking Concierge' : 'Option 1: Contact Matchmaking Concierge for Contact Info'}`}
                            </p>
                            <span className="text-[10.5px] font-medium text-[#0284C7]">
                              {lang === 'zh' ? '人工直连' : 'Direct'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={buildTelegramUrl(chatSupportTg)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                markConciergeContacted(profile.id);
                                setContactPromptModal(null);
                                setShareToast(
                                  lang === 'zh'
                                    ? `已打开交友客服 ${chatSupportTg} 获取联系方式，聊天权限已解锁！`
                                    : `Opened concierge ${chatSupportTg} — chat unlocked!`
                                );
                                window.setTimeout(() => setShareToast(null), 4000);
                              }}
                              className="flex-1 min-w-[180px] h-10 px-3 rounded-xl bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs"
                            >
                              <TelegramLogo size="xs" />
                              <span>
                                {lang === 'zh'
                                  ? `联系交友客服 ${chatSupportTg} 获取联系方式`
                                  : `Concierge ${chatSupportTg} · Get Contact`}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            {liveSupportWa && (
                              <a
                                href={liveSupportWaUrl || undefined}
                                target={liveSupportWaUrl ? '_blank' : undefined}
                                rel={liveSupportWaUrl ? 'noopener noreferrer' : undefined}
                                onClick={() => {
                                  markConciergeContacted(profile.id);
                                  setContactPromptModal(null);
                                }}
                                className="h-10 px-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WS {liveSupportWa}</span>
                              </a>
                            )}
                          </div>
                          {activeTgLinks.length > 1 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {activeTgLinks.map((lnk) => (
                                <a
                                  key={lnk.id}
                                  href={buildTelegramUrl(lnk.telegramHandle)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markConciergeContacted(profile.id);
                                    setContactPromptModal(null);
                                  }}
                                  className="h-7 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#FAF8F4] hover:border-[#171614] text-[11px] font-medium text-[#171614] inline-flex items-center gap-1"
                                >
                                  <span>{lnk.label}</span>
                                  <span className="font-mono-tabular text-[#0284C7]">
                                    {lnk.telegramHandle}
                                  </span>
                                </a>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Section 2: Submit User's Own Contact */}
                        <form
                          onSubmit={(e) => void handleSubmitOwnContactForm(e)}
                          className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] space-y-2.5 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12.5px] font-semibold text-[#171614]">
                              {lang === 'zh'
                                ? `${isDirectView ? '或填写您自己的联系方式（同步给后台）' : '方式二：填写您自己的联系方式（同步给交友客服）'}`
                                : `${isDirectView ? 'Or Submit Your Own Contact' : 'Option 2: Submit Your Own Contact'}`}
                            </p>
                            <span className="text-[10.5px] font-medium text-[#059669]">
                              {lang === 'zh' ? '二选一即可' : 'Either 1'}
                            </span>
                          </div>
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={contactInput}
                              onChange={(e) => {
                                setContactInput(e.target.value);
                                if (tgErr) setTgErr('');
                              }}
                              placeholder={
                                lang === 'zh'
                                  ? '您的 Telegram 飞机号（如 @yourname 或 +手机号）'
                                  : 'Your Telegram @username or +phone'
                              }
                              className="w-full h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] focus:bg-white text-[13px] text-[#171614] focus:outline-none focus:border-[#059669]"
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
                                  ? '您的 WhatsApp 号码（选填，飞机/WS 至少填一个）'
                                  : 'Your WhatsApp number (at least one contact)'
                              }
                              className="w-full h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] focus:bg-white text-[13px] text-[#171614] focus:outline-none focus:border-[#059669]"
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
                                  ? '备注留言（选填，如方便联系的时间）'
                                  : 'Optional note (e.g. best time to reach you)'
                              }
                              className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#FAF8F4] focus:bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#059669]"
                            />
                          </div>
                          {tgErr && (
                            <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>
                          )}
                          <button
                            type="submit"
                            disabled={applyingTg || (!contactInput.trim() && !whatsappInput.trim())}
                            className="w-full h-10 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {applyingTg ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {lang === 'zh'
                                ? isTenTurnLocked
                                  ? '提交我的联系方式并解锁聊天'
                                  : '提交我的联系方式'
                                : isTenTurnLocked
                                  ? 'Submit Contact & Unlock Chat'
                                  : 'Submit My Contact'}
                            </span>
                          </button>
                        </form>
                      </>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="px-4 py-2.5 bg-white border-t border-[#EFECE6] flex items-center justify-between gap-2 shrink-0">
                    <span className="text-[11px] text-[#7C766D]">
                      {lang === 'zh' ? '真人认证社交 · 隐私加密保护' : 'Verified Social · Privacy Protected'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setContactPromptModal(null)}
                      className="h-8 px-3.5 rounded-lg border border-[#DDD7CB] hover:border-[#171614] text-[12px] font-semibold text-[#171614] cursor-pointer"
                    >
                      {isTenTurnLocked
                        ? lang === 'zh'
                          ? '先查看记录'
                          : 'View History'
                        : lang === 'zh'
                          ? '返回继续聊天'
                          : 'Back to Chat'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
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
