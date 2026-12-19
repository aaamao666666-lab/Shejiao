import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Flame,
  Flower2,
  Gift,
  Heart,
  Keyboard,
  Lock,
  MapPin,
  Mic,
  Pause,
  Plane,
  Play,
  Send,
  ShieldAlert,
  Square,
  Store,
  Tag,
  Users,
  Utensils,
  Volume2,
  X,
} from 'lucide-react';
import { pickLang, translate, type Lang } from '../data/i18n';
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
  VoiceMessageData,
} from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { InterestsDrawer } from './InterestsDrawer';
import { TelegramLogo } from './BrandLogos';
import { ChatOrderShareSheet } from './ChatOrderShareSheet';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { getOrCreateClientId } from '../lib/clientTelemetry';
import {
  isValidLoggableTelegramHandle,
  normalizeTelegramHandle,
} from '../lib/telegramAuth';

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
  onSubmitTelegramApplication?: (
    userTelegram: string,
    profile: CompanionProfile,
    meta?: {
      supportMessage?: string;
      hasMessagedSupport?: boolean;
      source?: 'application' | 'chat';
    }
  ) => Promise<{
    ok: boolean;
    error?: string;
    normalizedHandle?: string;
    replyText?: string;
    companionName?: string;
  }>;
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

function createVoiceWaveform(seed: number, bars = 16): number[] {
  return Array.from({ length: bars }, (_, idx) => {
    const wave =
      Math.sin((idx + 1) * 0.72 + seed * 0.13) * 0.45 +
      Math.cos((idx + 2) * 1.35 + seed * 0.07) * 0.35 +
      0.55;
    return Math.max(22, Math.min(96, Math.round(wave * 76)));
  });
}

function generateCompanionVoiceReply(
  profile: CompanionProfile,
  lang: Lang,
  turnIndex: number
): string {
  const zhPool = [
    `嗨，听到你的语音啦，声音听起来很温和呢。我今天刚忙完${profileJob(profile, 'zh')}的工作，晚上正好有空聊聊天。`,
    `嗯嗯，这样直接发语音对话比打字亲切多了。你在${profile.city}这边平时喜欢去哪种氛围的餐厅呀？`,
    `哈哈，听你说话感觉挺放松的。如果这周天气好，我们可以约一家安静的咖啡馆或者傍晚一起散步。`,
    `收到你的语音条啦！我刚才还在挑周末要听的歌单，要不要也给我推荐一首你最近常听的歌？`,
  ];
  const enPool = [
    `Hi there, I just listened to your voice note — your voice sounds really warm. I just wrapped up my ${profileJob(profile, 'en')} work and have a quiet evening.`,
    `Voice messages feel so much more personal than typing. What kind of cafés or lounges do you usually enjoy around ${profile.city}?`,
    `I really like how relaxed this conversation feels. If the weather stays nice, a sunset walk or cozy dinner sounds lovely.`,
    `Got your voice bar! I was just putting together a weekend playlist — send me another voice note with your favorite track.`,
  ];
  const koPool = [
    `안녕하세요, 보내주신 음성 메시지 잘 들었어요! 목소리가 정말 편안하네요. 오늘 저녁에 천천히 이야기 나눠요.`,
    `이렇게 음성으로 대화하니까 훨씬 가까워진 느낌이에요. ${profile.city} 근처에서 좋아하는 카페가 있으신가요?`,
  ];
  const jaPool = [
    `こんにちは、ボイスメッセージ聞きましたよ。とても落ち着いた素敵な声ですね。今夜ゆっくりお話ししましょう。`,
    `やっぱり声でやり取りできると親近感がありますね。週末は静かなカフェやディナーでもご一緒できたら嬉しいです。`,
  ];
  const frPool = [
    `Coucou, j'ai bien écouté ton message vocal, ta voix est très agréable. On pourrait se retrouver dans un café calme ce week-end.`,
    `C'est tellement plus chaleureux de discuter par messages vocaux ! Qu'est-ce qui te ferait plaisir cette semaine ?`,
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
  return pool[turnIndex % pool.length];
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
  onSubmitTelegramApplication,
  onUpdateThread,
  onBotMessageReceived,
  onOpenTravel,
  onClose,
}: ChatModalProps) {
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  // Contact exchange gate & direct concierge Telegram application panel
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [applyBarOpen, setApplyBarOpen] = useState(false);
  const [applyingTg, setApplyingTg] = useState(false);
  const [contactInput, setContactInput] = useState(telegramAccount ?? '');
  const [supportMessage, setSupportMessage] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(Boolean(telegramAccount));
  const [tgErr, setTgErr] = useState('');
  const [gateFeedback, setGateFeedback] = useState('');

  // Full-screen Interests drawer & Order Share Sheet
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareCategory, setShareCategory] = useState<ShareOrderCategory>('restaurant');
  const [shareMode, setShareMode] = useState<ShareOrderMode>('gift');

  // Voice Messaging & Companion Voice Dialogue State
  const [composerMode, setComposerMode] = useState<'text' | 'voice'>('text');
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const playTimerRef = useRef<number | null>(null);
  const chimeStopRef = useRef<(() => void) | null>(null);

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
    setApplyBarOpen(false);
    setContactInput(telegramAccount ?? '');
    setSupportMessage(
      lang === 'zh'
        ? `你好客服 @Wendy990031，我已登录飞机号申请添加 ${profile.firstName}`
        : `Hi @Wendy990031, I logged in on Telegram and apply to add ${profile.firstName}`
    );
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
      stopVoicePlayback();
      cancelRecordingCleanup();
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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, typing, userCount]);

  function stopVoicePlayback() {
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

  const gateReached = userCount >= GATE_LIMIT;
  const remaining = Math.max(0, GATE_LIMIT - userCount);

  const playVoiceMessage = (msg: ChatMessage) => {
    if (!msg.voice) return;
    if (playingMsgId === msg.id) {
      stopVoicePlayback();
      return;
    }
    stopVoicePlayback();
    setPlayingMsgId(msg.id);

    const { audioUrl, durationSec, transcript } = msg.voice;

    // 1. Real recorded Blob audio playback for user voice recordings
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      activeAudioRef.current = audio;
      audio.onended = () => {
        activeAudioRef.current = null;
        setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
      };
      audio.onerror = () => {
        activeAudioRef.current = null;
        setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
      };
      audio.play().catch(() => {
        // Fallback timer if autoplay prevented
        chimeStopRef.current = playGentleAudioChime(durationSec);
        playTimerRef.current = window.setTimeout(() => {
          setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
        }, Math.max(1800, durationSec * 1000));
      });
      return;
    }

    // 2. Spoken synthesis for companion voice bars (or simulated user voice bar)
    const spokenText = (transcript || msg.text || '').replace(/^\[.*?\]\s*/, '').trim();
    const fallbackMs = Math.max(2200, Math.min(12000, durationSec * 1000));

    if (spokenText && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        const utterance = new SpeechSynthesisUtterance(spokenText);
        const locale = langToSpeechLocale(lang);
        utterance.lang = locale;
        utterance.rate = msg.sender === 'bot' ? 0.98 : 1.02;
        utterance.pitch = msg.sender === 'bot' ? 1.12 : 0.96;

        const voices = window.speechSynthesis.getVoices();
        const matchingVoice =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()) &&
              /female|ting|mei|xiaoxiao|yuna|kyoko|samantha|victoria|amelie|google/i.test(v.name)
          ) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()));
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }

        let finished = false;
        const complete = () => {
          if (finished) return;
          finished = true;
          if (playTimerRef.current) {
            window.clearTimeout(playTimerRef.current);
            playTimerRef.current = null;
          }
          setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
        };

        utterance.onend = complete;
        utterance.onerror = () => {
          chimeStopRef.current = playGentleAudioChime(durationSec);
          playTimerRef.current = window.setTimeout(complete, Math.min(3500, fallbackMs));
        };

        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);

        // Safety timer in case browser suppresses speechSynthesis end event
        playTimerRef.current = window.setTimeout(complete, fallbackMs + 2500);
        return;
      } catch {
        // fall through to Web Audio chime
      }
    }

    chimeStopRef.current = playGentleAudioChime(durationSec);
    playTimerRef.current = window.setTimeout(() => {
      setPlayingMsgId((curr) => (curr === msg.id ? null : curr));
    }, fallbackMs);
  };

  const deliverCompanionVoiceReply = async (
    baseMessages: ChatMessage[],
    nextCount: number,
    autoSpeak = true
  ) => {
    setTyping(true);
    await new Promise((resolve) => window.setTimeout(resolve, 680));
    setTyping(false);

    const botVoiceCount = baseMessages.filter((m) => m.sender === 'bot' && Boolean(m.voice)).length;
    const replyTranscript = generateCompanionVoiceReply(profile, lang, botVoiceCount);
    const estDuration = Math.max(
      3,
      Math.min(11, Math.round(replyTranscript.length / (lang === 'zh' || lang === 'ja' ? 5.2 : 13)))
    );
    const botVoice: VoiceMessageData = {
      durationSec: estDuration,
      waveform: createVoiceWaveform(Date.now() + botVoiceCount * 17),
      transcript: replyTranscript,
    };
    const botMsg: ChatMessage = {
      id: `b-voice-${Date.now()}`,
      sender: 'bot',
      text: lang === 'zh' ? `[语音消息 ${estDuration}"]` : `[Voice ${estDuration}"]`,
      ts: Date.now(),
      voice: botVoice,
    };

    onUpdateThread(profile.id, {
      messages: [...baseMessages, botMsg],
      userCount: nextCount,
      updatedAt: Date.now(),
    });
    onBotMessageReceived?.(
      profile,
      lang === 'zh' ? `🎙️ 发来一条 ${estDuration}" 语音消息` : `🎙️ Sent a ${estDuration}" voice message`
    );

    if (autoSpeak) {
      window.setTimeout(() => {
        playVoiceMessage(botMsg);
      }, 120);
    }
  };

  const sendVoiceBar = async (durationSec: number, audioUrl?: string) => {
    if (gateReached || typing) return;
    const clampedSec = Math.max(1, Math.min(60, Math.round(durationSec)));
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
      id: `u-voice-${Date.now()}`,
      sender: 'user',
      text: lang === 'zh' ? `[语音消息 ${clampedSec}"]` : `[Voice ${clampedSec}"]`,
      ts: Date.now(),
      voice: userVoice,
    };

    const nextMessages = [...messages, userMsg];
    const nextCount = userCount + 1;
    onUpdateThread(profile.id, {
      messages: nextMessages,
      userCount: nextCount,
      updatedAt: Date.now(),
    });

    await deliverCompanionVoiceReply(nextMessages, nextCount, true);
  };

  const handleTriggerCompanionVoice = () => {
    if (typing) return;
    void deliverCompanionVoiceReply(messages, userCount, true);
  };

  const startVoiceRecording = async () => {
    if (gateReached || typing || isRecording) return;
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
      recorder.onstop = () => {
        stream?.getTracks().forEach((tr) => tr.stop());
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        let blobUrl: string | undefined;
        if (chunks.length > 0) {
          try {
            const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            blobUrl = URL.createObjectURL(blob);
          } catch {
            blobUrl = undefined;
          }
        }
        void sendVoiceBar(elapsedSec, blobUrl);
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
    const botVoice: VoiceMessageData | undefined = voiceReplyEnabled
      ? {
          durationSec: Math.max(
            3,
            Math.min(10, Math.round(replyText.length / (lang === 'zh' || lang === 'ja' ? 5.2 : 13)))
          ),
          waveform: createVoiceWaveform(Date.now()),
          transcript: replyText,
        }
      : undefined;
    const botMsg: ChatMessage = {
      id: `b-${Date.now()}`,
      sender: 'bot',
      text: replyText,
      ts: Date.now(),
      ...(botVoice ? { voice: botVoice } : {}),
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
                onClick={() => setVoiceReplyEnabled((v) => !v)}
                title={
                  lang === 'zh'
                    ? '开启或关闭人物语音回复'
                    : 'Toggle companion voice replies'
                }
                className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  voiceReplyEnabled
                    ? 'bg-[#10B981]/25 border border-[#6EE7B7]/45 text-[#A7F3D0]'
                    : 'bg-white/10 border border-white/15 text-white/70 hover:text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {lang === 'zh'
                    ? voiceReplyEnabled
                      ? '语音对话开'
                      : '语音对话关'
                    : voiceReplyEnabled
                      ? 'Voice On'
                      : 'Voice Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactInput((prev) => prev || telegramAccount || '');
                  setApplyBarOpen((prev) => !prev);
                }}
                className="h-7.5 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <TelegramLogo size="xs" />
                <span>{lang === 'zh' ? '申请加飞机号' : 'Apply Telegram'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => openSharePicker('restaurant', 'split')}
                className="h-7.5 px-2.5 rounded-lg bg-[#8A7452]/28 hover:bg-[#8A7452]/45 border border-[#C5AE87]/40 text-[11.5px] font-semibold text-[#F0DFBE] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Utensils className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'zh' ? '一起吃饭 · 选餐厅' : 'Pick Restaurant'}</span>
                <span className="sm:hidden">{lang === 'zh' ? '选餐厅' : 'Dine'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInterestsOpen(true)}
                className="h-7.5 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 text-[11.5px] font-medium text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 text-[#E8B89A]" />
                <span className="hidden sm:inline">{t('chat.interestsBtn')}</span>
              </button>
            </div>
          </div>

          {/* Inline Concierge Telegram Application Strip (Requires Loggable Handle + Support Message Proof) */}
          {applyBarOpen && (
            <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-3.5 sm:px-5 py-3 shrink-0 animate-modal-in">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const normalized = normalizeTelegramHandle(contactInput || telegramAccount || '');
                  if (!isValidLoggableTelegramHandle(normalized)) {
                    setTgErr(
                      lang === 'zh'
                        ? '请输入可正常登录 Telegram 的有效飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）'
                        : 'Enter a valid loggable Telegram @username (5–32 chars) or +phone.'
                    );
                    return;
                  }
                  const cleanMsg = supportMessage.trim();
                  if (!messagedSupport || !cleanMsg) {
                    setTgErr(
                      lang === 'zh'
                        ? '飞机号必须已登录并给客服 @Wendy990031 发过消息，请填写消息内容并勾选确认。'
                        : 'Please message Support (@Wendy990031) first, enter the message and check confirmation.'
                    );
                    return;
                  }
                  if (applyingTg || !onSubmitTelegramApplication) return;
                  setTgErr('');
                  setApplyingTg(true);
                  try {
                    const res = await onSubmitTelegramApplication(normalized, profile, {
                      supportMessage: cleanMsg,
                      hasMessagedSupport: true,
                      source: 'chat',
                    });
                    if (res.ok) {
                      onUnlockExclusiveTelegram(profile.id);
                      setGateFeedback(
                        lang === 'zh'
                          ? `已向客服 @Wendy990031 提交申请，可登录飞机号 ${res.normalizedHandle || normalized} 已直接发送给 ${profile.firstName} 并同步后台！`
                          : `Application submitted to @Wendy990031 — ${res.normalizedHandle || normalized} sent to ${profile.firstName} & synced!`
                      );
                      setApplyBarOpen(false);
                    } else {
                      setTgErr(
                        res.error ||
                          (lang === 'zh'
                            ? '提交失败：请确认该飞机号可登录且已给客服 @Wendy990031 发过消息。'
                            : 'Failed: verify handle is loggable and messaged @Wendy990031.')
                      );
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
                        ? `申请添加 ${profile.firstName} 飞机号（须用可登录账号并已给客服 @Wendy990031 发过消息）：`
                        : `Send your loggable Telegram to ${profile.firstName} (must have messaged @Wendy990031):`}
                    </span>
                  </span>
                  <a
                    href="https://t.me/Wendy990031"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#047857] hover:underline"
                  >
                    <span>{lang === 'zh' ? '点此给客服发消息' : 'Message @Wendy990031'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={contactInput}
                    onChange={(e) => {
                      setContactInput(e.target.value);
                      if (tgErr) setTgErr('');
                    }}
                    placeholder={
                      lang === 'zh' ? '输入可登录飞机号，如 @username' : 'Loggable @username'
                    }
                    className="sm:col-span-4 h-8.5 px-3 rounded-lg border border-[#6EE7B7] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#059669]"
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
                        ? '填写你给客服 @Wendy990031 发送的消息内容'
                        : 'Message sent to @Wendy990031'
                    }
                    className="sm:col-span-5 h-8.5 px-3 rounded-lg border border-[#6EE7B7] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                  <button
                    type="submit"
                    disabled={applyingTg || !contactInput.trim()}
                    className="sm:col-span-3 h-8.5 px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    {lang === 'zh' ? '核验并发送给对方' : 'Verify & Send'}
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
                      ? '我确认该飞机号可正常登录，并已给官方客服 @Wendy990031 发过消息'
                      : 'I confirm this Telegram can log in and has messaged @Wendy990031'}
                  </span>
                </label>
                {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}
              </form>
            </div>
          )}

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

              if (m.voice) {
                const isUser = m.sender === 'user';
                const isPlaying = playingMsgId === m.id;
                const showTranscript = Boolean(expandedTranscripts[m.id]);
                const barWidthClass =
                  m.voice.durationSec >= 9
                    ? 'min-w-[230px] sm:min-w-[268px]'
                    : m.voice.durationSec >= 5
                      ? 'min-w-[198px] sm:min-w-[232px]'
                      : 'min-w-[168px] sm:min-w-[196px]';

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
                          ? 'bg-[#171614] text-white rounded-br-sm shadow-sm'
                          : 'bg-white text-[#171614] border border-[#E6E1D8] rounded-bl-sm shadow-xs'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => playVoiceMessage(m)}
                          aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
                          className={`w-8.5 h-8.5 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                            isUser
                              ? 'bg-[#8A7452] hover:bg-[#9E8660] text-white'
                              : 'bg-[#10B981] hover:bg-[#059669] text-white'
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
                          onClick={() => playVoiceMessage(m)}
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
                                      ? 'bg-[#E5D4B3]'
                                      : 'bg-white/45'
                                    : isPlaying
                                      ? 'bg-[#059669]'
                                      : 'bg-[#C8C1B4]'
                                }`}
                                style={{
                                  height: `${Math.max(24, Math.min(96, pct))}%`,
                                  animationDelay: `${(idx % 6) * 0.09}s`,
                                }}
                              />
                            )
                          )}
                        </div>

                        <span
                          className={`font-mono-tabular text-[12px] font-semibold shrink-0 ${
                            isUser ? 'text-[#E5D4B3]' : 'text-[#4D4943]'
                          }`}
                        >
                          {m.voice.durationSec}"
                        </span>
                      </div>

                      {showTranscript && m.voice.transcript && (
                        <p
                          className={`mt-2 pt-2 border-t text-[12.5px] leading-relaxed ${
                            isUser
                              ? 'border-white/15 text-white/85'
                              : 'border-[#EFECE6] text-[#4D4943]'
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
                        className="px-2 py-0.5 text-[11px] font-medium text-[#7C766D] hover:text-[#171614] transition-colors cursor-pointer"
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
                <div className="mt-2.5 space-y-2">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const normalized = normalizeTelegramHandle(contactInput);
                      if (!isValidLoggableTelegramHandle(normalized)) {
                        setTgErr(
                          lang === 'zh'
                            ? '请输入可正常登录 Telegram 的有效飞机号（5-32位字母开头的 @用户名 或 +手机号）'
                            : 'Enter a valid loggable Telegram @username or +phone.'
                        );
                        return;
                      }
                      const cleanMsg = supportMessage.trim();
                      if (!messagedSupport || !cleanMsg) {
                        setTgErr(
                          lang === 'zh'
                            ? '飞机号必须已登录并给客服 @Wendy990031 发过消息，请先填写消息并勾选确认。'
                            : 'Must have messaged @Wendy990031 first and checked confirmation.'
                        );
                        return;
                      }
                      if (applyingTg || !onSubmitTelegramApplication) return;
                      setTgErr('');
                      setApplyingTg(true);
                      try {
                        const res = await onSubmitTelegramApplication(normalized, profile, {
                          supportMessage: cleanMsg,
                          hasMessagedSupport: true,
                          source: 'chat',
                        });
                        if (res.ok) {
                          onUnlockExclusiveTelegram(profile.id);
                          setGateFeedback(
                            lang === 'zh'
                              ? `已向客服提交申请，可登录飞机号 ${res.normalizedHandle || normalized} 已发送给 ${profile.firstName}！`
                              : `Applied via Support — sent ${res.normalizedHandle || normalized} to ${profile.firstName}!`
                          );
                        } else {
                          setTgErr(
                            res.error ||
                              (lang === 'zh'
                                ? '提交失败：请确认该飞机号可登录且已给客服 @Wendy990031 发过消息。'
                                : 'Failed: confirm Telegram is loggable and messaged Support.')
                          );
                        }
                      } finally {
                        setApplyingTg(false);
                      }
                    }}
                    className="space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={contactInput}
                        onChange={(e) => {
                          setContactInput(e.target.value);
                          if (tgErr) setTgErr('');
                        }}
                        placeholder={t('gate.contactPh')}
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#059669]"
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
                            ? '给客服 @Wendy990031 发过的消息内容'
                            : 'Message sent to @Wendy990031'
                        }
                        className="flex-1 h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                      />
                      <button
                        type="submit"
                        disabled={applyingTg || !contactInput.trim()}
                        className="h-9 px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        {lang === 'zh' ? '申请客服并发送飞机号' : 'Apply & Send'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                      <label className="flex items-center gap-1.5 text-[#065F46] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={messagedSupport}
                          onChange={(e) => {
                            setMessagedSupport(e.target.checked);
                            if (tgErr) setTgErr('');
                          }}
                          className="rounded border-[#059669] text-[#059669]"
                        />
                        <span>
                          {lang === 'zh'
                            ? '确认此飞机号可登录且已给客服 @Wendy990031 发过消息'
                            : 'Confirmed loggable & messaged @Wendy990031'}
                        </span>
                      </label>
                      <a
                        href="https://t.me/Wendy990031"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#047857] hover:underline inline-flex items-center gap-1"
                      >
                        <span>{lang === 'zh' ? '去给客服发消息' : 'Message @Wendy990031'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}
                  </form>
                  <button
                    type="button"
                    onClick={onRequireTelegramLogin}
                    className="w-full h-8.5 px-4 rounded-lg bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <TelegramLogo size="xs" />
                    <span>{t('gate.loginFirst')}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={applyingTg}
                      onClick={async () => {
                        setShowLeaveForm(false);
                        setTgErr('');
                        onUnlockExclusiveTelegram(profile.id);
                        if (onSubmitTelegramApplication && telegramAccount) {
                          setApplyingTg(true);
                          try {
                            const cleanMsg =
                              supportMessage.trim() ||
                              (lang === 'zh'
                                ? `已用飞机号 ${telegramAccount} 登录并联系客服 @Wendy990031 申请添加 ${profile.firstName}`
                                : `Logged in as ${telegramAccount} & messaged @Wendy990031 to add ${profile.firstName}`);
                            const res = await onSubmitTelegramApplication(telegramAccount, profile, {
                              supportMessage: cleanMsg,
                              hasMessagedSupport: true,
                              source: 'chat',
                            });
                            if (res.ok) {
                              setGateFeedback(
                                lang === 'zh'
                                  ? `已向客服 @Wendy990031 提交联系申请，您的飞机号 ${res.normalizedHandle || telegramAccount} 已发送给 ${profile.firstName}！`
                                  : `Applied via @Wendy990031 — sent ${res.normalizedHandle || telegramAccount} to ${profile.firstName}!`
                              );
                            } else {
                              setTgErr(
                                res.error ||
                                  (lang === 'zh'
                                    ? '请确认该飞机号已给客服 @Wendy990031 发过消息'
                                    : 'Please message @Wendy990031 first')
                              );
                            }
                          } finally {
                            setApplyingTg(false);
                          }
                        } else {
                          setGateFeedback(t('gate.seeResult', { name: profile.firstName }));
                        }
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
                        setTgErr('');
                      }}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t('gate.leave')}
                    </button>
                  </div>

                  {showLeaveForm && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const normalized = normalizeTelegramHandle(contactInput || telegramAccount);
                        if (!isValidLoggableTelegramHandle(normalized)) {
                          setTgErr(
                            lang === 'zh'
                              ? '请输入可正常登录 Telegram 的有效飞机号'
                              : 'Enter a valid loggable Telegram handle'
                          );
                          return;
                        }
                        if (applyingTg) return;
                        onUnlockExclusiveTelegram(profile.id);
                        if (onSubmitTelegramApplication) {
                          setApplyingTg(true);
                          try {
                            const cleanMsg =
                              supportMessage.trim() ||
                              (lang === 'zh'
                                ? `已用飞机号 ${normalized} 登录并联系客服 @Wendy990031`
                                : `Logged in as ${normalized} & messaged @Wendy990031`);
                            const res = await onSubmitTelegramApplication(normalized, profile, {
                              supportMessage: cleanMsg,
                              hasMessagedSupport: true,
                              source: 'chat',
                            });
                            if (res.ok) {
                              setGateFeedback(
                                lang === 'zh'
                                  ? `已通过客服提交添加申请，您的飞机号 ${res.normalizedHandle || normalized} 已发送给 ${profile.firstName}！`
                                  : t('gate.success', { tg: res.normalizedHandle || normalized, name: profile.firstName })
                              );
                              setShowLeaveForm(false);
                            } else {
                              setTgErr(res.error || 'Verification required');
                            }
                          } finally {
                            setApplyingTg(false);
                          }
                        } else {
                          setGateFeedback(t('gate.success', { tg: normalized, name: profile.firstName }));
                          setShowLeaveForm(false);
                        }
                      }}
                      className="mt-2.5 space-y-2"
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={contactInput}
                          onChange={(e) => setContactInput(e.target.value)}
                          placeholder={t('gate.contactPh')}
                          className="flex-1 h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                        />
                        <button
                          type="submit"
                          disabled={applyingTg}
                          className="h-9.5 px-4 rounded-lg bg-[#171614] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {t('gate.submit')}
                        </button>
                      </div>
                      {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}
                    </form>
                  )}
                </>
              )}

              {gateFeedback && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-[12px] font-medium text-[#065F46] leading-relaxed">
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

          {/* Quick Order Share & Companion Voice Strip */}
          <div className="px-3.5 sm:px-6 py-2 border-t border-[#EAE5DC] bg-[#F8F6F1] shrink-0">
            <div className="max-w-[820px] mx-auto flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              disabled={typing}
              onClick={handleTriggerCompanionVoice}
              className="h-8 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] hover:border-[#059669] text-[12px] font-semibold text-[#065F46] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#059669]" />
              <span>
                {pickLang(lang, {
                  en: `Hear ${profile.firstName}'s Voice`,
                  zh: `听 ${profile.firstName} 发语音`,
                  ko: `${profile.firstName} 음성 듣기`,
                  ja: `${profile.firstName}のボイスを聴く`,
                  fr: `Voix de ${profile.firstName}`,
                })}
              </span>
            </button>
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

          {/* Composer (Text + Voice Bar Recorder) */}
          <div className="px-3.5 sm:px-6 py-3 border-t border-[#E6E1D8] bg-white shrink-0">
            <div className="max-w-[820px] mx-auto">
            {!gateReached && userCount > 0 && (
              <p className="mb-1.5 text-[11px] text-[#7C766D] tabular-nums">
                {t('chat.remaining', { n: remaining })}
              </p>
            )}
            <div className="flex items-center gap-2">
              {/* Toggle between Voice Bar Mode & Text Keyboard Mode */}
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
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-45 ${
                  composerMode === 'voice'
                    ? 'bg-[#171614] border-[#171614] text-white'
                    : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614] hover:text-[#171614]'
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
              ) : isRecording ? (
                <div className="flex-1 h-11 px-3 rounded-xl border border-[#EF4444]/45 bg-[#FEF2F2] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse shrink-0" />
                    <span className="font-mono-tabular text-[13px] font-bold text-[#B91C1C]">
                      00:{String(recordingSec).padStart(2, '0')}
                    </span>
                    <div className="hidden sm:flex items-center gap-1 h-5">
                      {[40, 82, 58, 92, 50, 76, 62].map((h, i) => (
                        <span
                          key={i}
                          className="w-[3px] rounded-full bg-[#EF4444]/80 voice-bar-playing"
                          style={{ height: `${h}%`, animationDelay: `${i * 0.11}s` }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(false)}
                      className="h-8 px-2.5 rounded-lg bg-white border border-[#E5E7EB] text-[12px] font-semibold text-[#4B5563] hover:text-[#111827] cursor-pointer"
                    >
                      {lang === 'zh' ? '取消' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording(true)}
                      className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>{lang === 'zh' ? '发送语音' : 'Send Voice'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={gateReached || typing}
                  onClick={() => void startVoiceRecording()}
                  className="flex-1 h-11 px-4 rounded-xl bg-[#F4EFE6] hover:bg-[#EAE1D2] border border-[#D7CBB8] text-[#171614] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Mic className="w-4 h-4 text-[#8A7452]" />
                  <span>
                    {pickLang(lang, {
                      en: 'Tap to Record Voice Message · Companion Replies in Voice',
                      zh: '点击录制语音条 · 对方将以语音回复',
                      ko: '눌러서 음성 메시지 녹음 · 음성 답장 받기',
                      ja: 'タップしてボイス録音・音声で返信',
                      fr: 'Appuyez pour enregistrer un message vocal',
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
