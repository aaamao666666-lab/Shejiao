import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  getDefaultVoicePlanForProfile,
  getDefaultZodiacForProfile,
  getZodiacPreset,
  isValidZodiacKey,
} from './src/catalog/zodiacPersonas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type TravelCategory = 'flight' | 'hotel' | 'restaurant' | 'beauty' | 'sight' | 'gift' | 'outfit';

interface SearchRequestBody {
  category?: TravelCategory;
  originCity?: string;
  destCity?: string;
  departDate?: string;
  returnDate?: string;
  query?: string;
  latitude?: number;
  longitude?: number;
  lang?: 'en' | 'zh';
}

interface GroundedTravelItem {
  id: string;
  titleEn: string;
  titleZh: string;
  provider: string;
  officialUrlHint: string;
  descEn: string;
  descZh: string;
  officialPrice: number;
  priceNoteEn: string;
  priceNoteZh: string;
  locationDetail: string;
  imageUrl?: string;
}

const WIKI_HEADERS = {
  'User-Agent': 'UrbanCompanion/1.0 (https://urbancompanion.app; concierge@urbancompanion.app)',
  Accept: 'application/json',
};

const PHOTO_BAD_PATTERN =
  /(logo|icon|map|flag|svg|plan|chart|diagram|seal|emblem|coat_of_arms|signature|locator|blank|wordmark|symbol|banner_text|floorplan|portrait_of|headshot)/i;

const venuePhotoCache = new Map<string, string | null>();

function isUsableVenuePhotoUrl(url: string, title = ''): boolean {
  if (!url.startsWith('https://')) return false;
  const combined = `${url} ${title}`;
  if (PHOTO_BAD_PATTERN.test(combined)) return false;
  if (!/\.(jpe?g|png|webp)(\?|$)/i.test(url)) return false;
  return true;
}

async function resolveOfficialVenuePhoto(query: string): Promise<string | undefined> {
  const key = query.trim().toLowerCase();
  if (!key) return undefined;
  if (venuePhotoCache.has(key)) {
    return venuePhotoCache.get(key) ?? undefined;
  }

  // 1) Try Wikipedia pageimages for real landmark/hotel/restaurant/airline photography
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=4&prop=pageimages&pithumbsize=900&format=json`;
    const res = await fetch(wikiUrl, {
      headers: WIKI_HEADERS,
      signal: AbortSignal.timeout(2600),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              index?: number;
              title?: string;
              thumbnail?: { source?: string; width?: number; height?: number };
            }
          >;
        };
      };
      const pages = Object.values(data.query?.pages ?? {}).sort(
        (a, b) => (a.index ?? 99) - (b.index ?? 99)
      );
      const stopWords = new Set(['the', 'hotel', 'resort', 'restaurant', 'new', 'york', 'city', 'street', 'beach', 'and', 'at', 'of', 'in', 'by']);
      const queryTokens = key
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !stopWords.has(w));

      for (const page of pages) {
        const src = page.thumbnail?.source;
        const w = page.thumbnail?.width ?? 0;
        const h = page.thumbnail?.height ?? 0;
        const titleLower = (page.title ?? '').toLowerCase();
        const matchesQuery =
          queryTokens.length === 0 || queryTokens.some((tok) => titleLower.includes(tok));
        if (src && matchesQuery && w >= 280 && h >= 180 && isUsableVenuePhotoUrl(src, page.title ?? '')) {
          venuePhotoCache.set(key, src);
          return src;
        }
      }
    }
  } catch {
    // Fall through to Wikimedia Commons
  }

  // 2) Fallback: Wikimedia Commons file search for verified real photographs
  try {
    const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json`;
    const res = await fetch(commonsUrl, {
      headers: WIKI_HEADERS,
      signal: AbortSignal.timeout(2600),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              index?: number;
              title?: string;
              imageinfo?: Array<{
                thumburl?: string;
                url?: string;
                mime?: string;
                width?: number;
                height?: number;
              }>;
            }
          >;
        };
      };
      const pages = Object.values(data.query?.pages ?? {}).sort(
        (a, b) => (a.index ?? 99) - (b.index ?? 99)
      );
      for (const page of pages) {
        const info = page.imageinfo?.[0];
        const candidateUrl = info?.thumburl || info?.url;
        const mime = info?.mime ?? '';
        const w = info?.width ?? 0;
        const h = info?.height ?? 0;
        if (
          candidateUrl &&
          /^image\/(jpeg|png|webp)$/i.test(mime) &&
          w >= 360 &&
          h >= 220 &&
          isUsableVenuePhotoUrl(candidateUrl, page.title ?? '')
        ) {
          venuePhotoCache.set(key, candidateUrl);
          return candidateUrl;
        }
      }
    }
  } catch {
    // ignore timeout
  }

  venuePhotoCache.set(key, null);
  return undefined;
}

async function enrichItemsWithPhotos(
  items: GroundedTravelItem[],
  category: TravelCategory,
  location: string
): Promise<GroundedTravelItem[]> {
  const shortCity = location.split(',')[0]?.trim() || '';

  const resolvedPhotos = await Promise.all(
    items.map(async (item) => {
      if (item.imageUrl) return item.imageUrl;
      const baseTitle = item.titleEn.split('·')[0]?.trim() || item.titleEn;
      let query = '';
      if (category === 'hotel' || category === 'restaurant' || category === 'beauty' || category === 'sight') {
        query = `${baseTitle} ${shortCity}`.trim();
      } else if (category === 'flight') {
        query = `${baseTitle} aircraft cabin`.trim();
      } else {
        query = `${baseTitle}`.trim();
      }
      return resolveOfficialVenuePhoto(query);
    })
  );

  const usedUrls = new Set<string>();
  return items.map((item, idx) => {
    const photo = resolvedPhotos[idx];
    if (photo && !usedUrls.has(photo)) {
      usedUrls.add(photo);
      return { ...item, imageUrl: photo };
    }
    return item;
  });
}


const VALID_CATEGORIES: TravelCategory[] = [
  'flight',
  'hotel',
  'restaurant',
  'beauty',
  'sight',
  'gift',
  'outfit',
];

const OSM_HEADERS = {
  'User-Agent': 'UrbanCompanionConcierge/1.0',
  Accept: 'application/json',
};

function isRealEnvValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    lower !== 'none' &&
    lower !== 'null' &&
    lower !== 'empty' &&
    lower !== 'skip' &&
    lower !== 'na' &&
    lower !== 'n/a' &&
    trimmed !== 'MY_GEMINI_API_KEY'
  );
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isRealEnvValue(apiKey)) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Dedicated module-scope audioAi client on v1beta for Gemini 3.8 TTS models
const audioAi = isRealEnvValue(process.env.GEMINI_API_KEY)
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string; durationSec: number }>();
let voiceBillingPausedUntil = 0;

function isQuotaOrBillingError(err: unknown, statusCode?: number): boolean {
  if (statusCode === 402 || statusCode === 403 || statusCode === 429) return true;
  const msg = String(err instanceof Error ? err.message : err ?? '').toLowerCase();
  return /429|402|resource_exhausted|quota|billing|payment|insufficient|credit|balance|exceeded|limit|unpaid/.test(
    msg
  );
}

function resolveUsTimezone(cityOrState: string): { timeZone: string; zoneLabelZh: string; zoneLabelEn: string } {
  const s = (cityOrState || '').toLowerCase();
  if (/(santa monica|los angeles|san francisco|san diego|seattle|portland|california|oregon|washington|la\b|sf\b|ca\b|wa\b|or\b)/.test(s)) {
    return { timeZone: 'America/Los_Angeles', zoneLabelZh: '美西太平洋时间', zoneLabelEn: 'Pacific Time (PT)' };
  }
  if (/(aspen|denver|boulder|colorado|phoenix|utah|co\b)/.test(s)) {
    return { timeZone: 'America/Denver', zoneLabelZh: '美山山地时间', zoneLabelEn: 'Mountain Time (MT)' };
  }
  if (/(chicago|austin|nashville|dallas|houston|illinois|texas|tennessee|il\b|tx\b|tn\b)/.test(s)) {
    return { timeZone: 'America/Chicago', zoneLabelZh: '美中中部时间', zoneLabelEn: 'Central Time (CT)' };
  }
  return { timeZone: 'America/New_York', zoneLabelZh: '美东东部时间', zoneLabelEn: 'Eastern Time (ET)' };
}

function getUsCityTimeContext(cityOrState: string) {
  const { timeZone, zoneLabelZh, zoneLabelEn } = resolveUsTimezone(cityOrState);
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'today';
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const mins = hour * 60 + minute;

  let slotZh = '';
  let slotEn = '';
  let ruleZh = '';
  let ruleEn = '';

  if (mins < 360) {
    slotZh = '凌晨深夜';
    slotEn = 'late night / past midnight';
    ruleZh =
      '当前是当地深夜时段，注意不要说出“刚下班”“去喝下午茶”“吃午饭”等白天场景，保持时间常识一致即可；对方没问你在干嘛时，不要主动报备自己睡没睡或正在做什么。';
    ruleEn =
      'It is late night locally. Avoid daytime contradictions like "just got off work" or "afternoon tea", and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 570) {
    slotZh = '清晨';
    slotEn = 'early morning';
    ruleZh =
      '当前是当地清晨时段，注意不要说出“晚上好”“刚下班”“晚安”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is early morning locally. Avoid evening/bedtime contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 690) {
    slotZh = '上午';
    slotEn = 'mid-morning';
    ruleZh =
      '当前是当地上午时段，注意不要说出“刚下班”“吃晚饭”“晚安”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is mid-morning locally. Avoid evening/dinner contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 840) {
    slotZh = '中午';
    slotEn = 'midday';
    ruleZh =
      '当前是当地中午时段，注意不要说出“早安”“深夜”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is midday locally. Avoid morning/midnight contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 1050) {
    slotZh = '下午';
    slotEn = 'afternoon';
    ruleZh =
      '当前是当地午后时段，注意不要说出“刚起床”“深夜”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is afternoon locally. Avoid waking-up/midnight contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 1230) {
    slotZh = '傍晚';
    slotEn = 'early evening';
    ruleZh =
      '当前是当地傍晚时段，注意不要说出“早上好”“吃午饭”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is early evening locally. Avoid morning/lunch contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else if (mins < 1350) {
    slotZh = '晚上';
    slotEn = 'evening';
    ruleZh =
      '当前是当地晚上时段，注意不要说出“早安”“吃午饭”；对方没问你在干嘛时，不要主动报备自己在做什么。';
    ruleEn =
      'It is evening locally. Avoid morning/lunch contradictions, and do NOT volunteer what you are doing right now unless asked.';
  } else {
    slotZh = '深夜';
    slotEn = 'late night';
    ruleZh =
      '当前是当地深夜时段，注意不要说出“早安”“下午茶”“吃午饭”；对方没问你在干嘛时，不要主动报备自己刚洗澡、躺床上或正在干嘛。';
    ruleEn =
      'It is late night locally. Avoid morning/afternoon contradictions, and do NOT volunteer what you are doing right now unless asked.';
  }

  return {
    timeZone,
    zoneLabelZh,
    zoneLabelEn,
    weekday,
    hour,
    hhmm,
    slotZh,
    slotEn,
    promptRuleZh: `【美国当地时间常识校验】你所在城市(${cityOrState})当前${zoneLabelZh}是 ${hhmm}（${weekday}，${slotZh}）。${ruleZh}`,
    promptRuleEn: `[LOCAL CLOCK CONSISTENCY] Your current local time in ${cityOrState} (${zoneLabelEn}) is ${hhmm} (${weekday}, ${slotEn}). ${ruleEn}`,
  };
}

type CompanionVoiceName =
  | 'Sulafat'
  | 'Vindemiatrix'
  | 'Despina'
  | 'Aoede'
  | 'Leda'
  | 'Kore'
  | 'Zephyr'
  | 'Autonoe'
  | 'Callirrhoe'
  | 'Erinome'
  | 'Gacrux'
  | 'Laomedeia'
  | 'Achernar';

type DynamicVoiceCue =
  | 'exhale'
  | 'smiling'
  | 'happy'
  | 'speechless_laugh'
  | 'enthusiastic'
  | 'bored'
  | 'sleepy'
  | 'lip_smack'
  | 'sip_water'
  | 'eating'
  | 'cough'
  | 'yawn'
  | 'surprised'
  | 'annoyed'
  | 'casual';

const VALID_VOICE_CUES = new Set<DynamicVoiceCue>([
  'exhale',
  'smiling',
  'happy',
  'speechless_laugh',
  'enthusiastic',
  'bored',
  'sleepy',
  'lip_smack',
  'sip_water',
  'eating',
  'cough',
  'yawn',
  'surprised',
  'annoyed',
  'casual',
]);

const VOICE_CUE_DIRECTIONS_ZH: Record<DynamicVoiceCue, string> = {
  exhale: '开口前先轻轻呼出一口气、音量放轻放低，带着贴近话筒的柔和轻声与自然停顿再慢半拍开口',
  smiling: '嘴角带着很克制的浅笑说话，声线柔缓平实、音量偏轻，绝不刻意甜腻或高亢大声',
  happy: '语气略微轻松愉悦，带一点含蓄的浅笑，但依然保持轻声克制、不高声欢呼',
  speechless_laugh: '有点好笑又无奈，轻轻从鼻腔吐出一声低笑再开口，音量轻柔随性',
  enthusiastic: '态度礼貌大方但不夸张，语速平稳温和，保持成熟分寸感与轻柔音量，绝不高声推销或过度热情',
  bored: '明显有点懒散清淡，语调平缓、语速偏慢、音量轻低，句尾微微拖长',
  sleepy: '略带倦意，嗓音压低放轻、带柔和气声，说话缓慢平淡、像安静夜里轻声回消息',
  lip_smack: '开口前或停顿处带一点轻微自然的抿嘴声，轻声随口按住说话，松弛克制',
  sip_water: '像刚喝完一小口水、轻咽半拍后低声随口回一句，喉咙放松、音量轻缓',
  eating: '像手边刚放下小点心随口低声回一句，咬字放松自然、不急不躁',
  cough: '开口或停顿处极轻地清一下嗓子再低声接着说，声音平实微哑',
  yawn: '略带困意地轻声慢说，带一点松软气声与自然停顿，音量压低',
  surprised: '带一点点轻声意外感，微微停顿半拍后平淡问一句，不大惊小怪',
  annoyed: '带点轻淡的小吐槽或无奈，语气平实克制、不大声嚷嚷',
  casual: '完全平淡随和的私聊轻声口吻，有真实思考停顿与自然吞音，音量偏低温和、绝不字正腔圆或大声',
};

const VOICE_CUE_DIRECTIONS_EN: Record<DynamicVoiceCue, string> = {
  exhale: 'starts with a quiet soft exhale close to the phone mic, then speaks softly and calmly at low volume with unhurried pauses',
  smiling: 'subtle understated smile in her voice, speaking softly at a gentle low volume — never loud, bubbly, or overly sweet',
  happy: 'lightly amused with a quiet soft chuckle, keeping her volume low, poised, and understated',
  speechless_laugh: 'mildly amused with a quiet dry half-sigh before speaking softly and casually',
  enthusiastic: 'polite, attentive, and natural with composed poise — never loud, hyper-eager, or overly warm',
  bored: 'mildly listless and understated, quiet flat drawl with trailing endings and unhurried pauses',
  sleepy: 'clearly tired and low-key, soft quiet breathy voice with slower hesitant pauses at low volume',
  lip_smack: 'subtle quiet lip-parting sound right before speaking softly at low close-mic volume',
  sip_water: 'sounds like she just took a quiet sip of water, paused a beat, then speaks softly with a relaxed throat',
  eating: 'quiet, casual, unhurried phrasing as if finishing a small snack at home while keeping her voice low',
  cough: 'brief quiet throat-clear before continuing softly in a low, slightly husky voice',
  yawn: 'soft quiet drowsy tone with gentle low-volume pauses',
  surprised: 'mildly surprised in an understated quiet tone — never loud or dramatic',
  annoyed: 'mildly dry or playfully exasperated in a calm, quiet, low-key voice',
  casual: 'quiet, relaxed, everyday low-volume voice note with natural thinking pauses — soft-spoken and restrained',
};

interface CompanionVoicePersona {
  voice: CompanionVoiceName;
  ageLabel: string;
  personalityZh: string;
  personalityEn: string;
  voiceStyleZh: string;
  voiceStyleEn: string;
}

const COMPANION_VOICE_PERSONAS: Record<string, CompanionVoicePersona> = {
  p1: {
    voice: 'Vindemiatrix',
    ageLabel: '38岁',
    personalityZh: '38岁在美华人熟女，性格独立慢热、淡定随和，刚认识时礼貌有分寸，不装熟不刻意热情，聊熟了才慢慢自然放松。',
    personalityEn: '38-year-old overseas Chinese woman — poised, calm, reserved with new acquaintances, warms up gradually only after rapport builds, speaks English with a Mandarin accent.',
    voiceStyleZh: '38岁成熟华人女性用手机轻声发微信语音，温柔气声偏轻柔和、音量小而稳重，像在安静房间里低声开口，说话有自然停顿，绝不大声或播音腔',
    voiceStyleEn: '38-year-old Mandarin-native Chinese woman speaking softly in English — delicate airy low-volume mature voice, calm poised tone, noticeable authentic Chinese English accent, slightly slower thoughtful rhythm, never loud',
  },
  p2: {
    voice: 'Aoede',
    ageLabel: '36岁',
    personalityZh: '36岁从容淡雅的华人女性，有自己主见与生活节奏，初识客气微淡、言简意赅，不会一上来就热情寒暄或过度关心。',
    personalityEn: '36-year-old poised, independent Chinese woman — polite yet measured at first, concise, speaks calm Chinese-accented English without forced cheeriness.',
    voiceStyleZh: '36岁南方沿海华人轻熟女低声发私聊语音，声线清润柔和、音量偏低松弛，带一点海边慢语感与温和笑意，绝不亢奋大声',
    voiceStyleEn: '36-year-old Chinese woman speaking quietly in casual English on her phone — soft coastal mature voice, calm low volume, clear authentic Chinese English accent, unhurried natural pauses',
  },
  p3: {
    voice: 'Gacrux',
    ageLabel: '40岁',
    personalityZh: '40岁沉稳真实的华人熟女，话不多但有分寸，刚认识时客气寡淡、不爱说客套废话，语气平实轻缓。',
    personalityEn: '40-year-old grounded, understated Chinese woman — concise, reserved early on, speaks unhurried soft Chinese-accented English with calm pauses.',
    voiceStyleZh: '40岁知性端庄的华人熟女低声发私人语音，声音醇厚舒缓带书卷气，音量克制偏小、语速从容不迫，咬字温雅自然不播音',
    voiceStyleEn: '40-year-old scholarly Mandarin-speaking woman talking quietly in English — rich warm poised low timbre, distinct authentic Chinese accent, unhurried calm cadence at low volume',
  },
  p4: {
    voice: 'Despina',
    ageLabel: '35岁',
    personalityZh: '35岁知性独立的都会华人女性，干练从容、边界感清晰，刚认识时礼貌微冷，熟了才会偶尔开句小玩笑。',
    personalityEn: '35-year-old poised urban Chinese woman — composed, selective, polite distance at first, speaks quiet everyday Chinese-accented English.',
    voiceStyleZh: '35岁都会华人轻熟女轻声录微信语音，声线清亮干练但音量柔和克制，语速利落有都市节奏、停顿自然，绝不大声喧哗',
    voiceStyleEn: '35-year-old urban Chinese woman sending a quiet English voice note — crisp yet soft mature feminine tone at gentle low volume, authentic noticeable Chinese accent, calm mid-phrase pauses',
  },
  p5: {
    voice: 'Leda',
    ageLabel: '37岁',
    personalityZh: '37岁爱安静生活的华人女性，口吻平实接地气，刚认识时像平常点头之交般客气随和，不主动套近乎。',
    personalityEn: '37-year-old down-to-earth Chinese woman — quiet, unhurried, casually polite with strangers rather than overly warm, speaks soft Chinese-accented English.',
    voiceStyleZh: '37岁华人熟女在画室窗边轻声录的手机语音，嗓音细腻柔和音量低缓、带轻微松弛呼吸感与恬静气质，不刻意高声热情',
    voiceStyleEn: '37-year-old Chinese woman chatting quietly from her studio in English — gentle airy low-volume everyday voice, distinct gentle Mandarin accent, natural unhurried pauses',
  },
  p6: {
    voice: 'Kore',
    ageLabel: '39岁',
    personalityZh: '39岁大方沉静的华人熟女，说话实在不矫情，初聊保持礼貌克制的分寸感，不刻意迎合或假装很熟。',
    personalityEn: '39-year-old candid, composed Chinese woman — direct yet restrained with new contacts, speaks calm everyday Chinese-accented English.',
    voiceStyleZh: '39岁成熟华人女性日常低声语音，声线温厚饱满且略带从容大方质感，音量轻缓适中不刺耳，真实自然停顿，绝无客服高亢腔',
    voiceStyleEn: '39-year-old Chinese woman sending a calm English voice message — steady warm-low resonant tone at soft volume, noticeable Mandarin-native English accent, unhurried pauses',
  },
  p7: {
    voice: 'Autonoe',
    ageLabel: '40岁',
    personalityZh: '40岁细腻慢热的华人熟女，语调轻柔偏低，喜欢用简短平淡的句子礼貌回应，保持舒适的私人距离。',
    personalityEn: '40-year-old gentle, slow-to-warm Chinese woman — soft short understated replies, keeps comfortable distance early on, speaks quiet Chinese-accented English.',
    voiceStyleZh: '40岁成熟华人女性在山间工作室贴近手机轻声录语音，嗓音沉静温润微哑、音量轻低柔和，语速偏慢有留白，不刻意工整',
    voiceStyleEn: '40-year-old Chinese woman speaking quietly in English — soft slightly husky intimate low-volume timbre, gentle authentic Chinese English accent, slow unhurried phrasing',
  },
  p8: {
    voice: 'Zephyr',
    ageLabel: '35岁',
    personalityZh: '35岁随性慢热的华人轻熟女，平时宅家安静刷手机，初识回话简短淡定，不爱一上来就过度寒暄关心。',
    personalityEn: '35-year-old relaxed, slow-to-warm Chinese woman — short understated replies at first, speaks soft slightly hesitant Chinese-accented English.',
    voiceStyleZh: '35岁华人轻熟女窝在沙发里轻声发语音，声音轻软微带慵懒女人味、音量偏小带轻微尾音，松弛自然绝不大声或播音腔',
    voiceStyleEn: '35-year-old Chinese woman lounging quietly on her couch recording a soft English voice note — gentle velvety low-volume tone, authentic Chinese accent with relaxed pauses',
  },
  p9: {
    voice: 'Callirrhoe',
    ageLabel: '38岁',
    personalityZh: '38岁佛系淡定的华人女性，随和但不殷勤，刚认识时礼貌平淡聊两句，熟悉了才会话多些。',
    personalityEn: '38-year-old chill, unhurried Chinese woman — casually polite yet understated with someone new, speaks soft Chinese-accented English.',
    voiceStyleZh: '38岁爱植物散步的华人熟女随口轻声录语音，声音清浅温柔自然、音量柔和偏小、像老朋友在公园树荫下平实聊天',
    voiceStyleEn: '38-year-old chill Chinese woman speaking softly in English — clear soft lower casual register at gentle low volume, authentic Mandarin-accented English, effortless pauses',
  },
  p10: {
    voice: 'Erinome',
    ageLabel: '39岁',
    personalityZh: '39岁实在干练的华人熟女，说话精炼有礼、分寸清楚，初聊不啰嗦不套近乎，语气淡定从容。',
    personalityEn: '39-year-old pragmatic, composed Chinese woman — concise, polite, measured distance early on, speaks calm Mandarin-accented English.',
    voiceStyleZh: '39岁温柔稳重的华人女性自然轻声语音，声音温雅柔平、音量克制不响亮，语速从容带轻微呼吸停顿感',
    voiceStyleEn: '39-year-old grounded Chinese woman speaking softly in English — gentle steady mature low-volume tone, authentic Chinese English accent, calm thoughtful pauses',
  },
  p11: {
    voice: 'Sulafat',
    ageLabel: '40岁',
    personalityZh: '40岁有气场且沉稳的成熟华人女性，说话精炼克制，初识礼貌从容不热情过头，自带过来人的分寸感。',
    personalityEn: '40-year-old poised, understated Chinese woman — concise, calm, restrained warmth on first meeting, speaks soft low Chinese-accented English.',
    voiceStyleZh: '40岁成熟华人女性低缓轻声的私人语音，声音低暖磁性微低语感、音量偏轻，说话有留白和轻微气声，沉稳内敛不喧哗',
    voiceStyleEn: '40-year-old poised Chinese woman speaking quietly in English — low velvety hushed mature tone at low volume, authentic noticeable Chinese accent, unhurried close-mic realism',
  },
};

function getCompanionVoicePersona(profileId: string): CompanionVoicePersona {
  if (COMPANION_VOICE_PERSONAS[profileId]) {
    return COMPANION_VOICE_PERSONAS[profileId];
  }
  const keys = Object.keys(COMPANION_VOICE_PERSONAS);
  let hash = 0;
  for (let i = 0; i < profileId.length; i += 1) {
    hash = (hash * 31 + profileId.charCodeAt(i)) >>> 0;
  }
  return COMPANION_VOICE_PERSONAS[keys[hash % keys.length]];
}

function normalizeVoiceCue(raw: unknown): DynamicVoiceCue {
  if (typeof raw === 'string' && VALID_VOICE_CUES.has(raw as DynamicVoiceCue)) {
    return raw as DynamicVoiceCue;
  }
  return 'casual';
}

function buildExpressiveVoiceScript(
  rawText: string,
  lang: string,
  mouthCue: DynamicVoiceCue = 'casual'
): string {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Insert realistic human thinking pauses & sparse authentic vocal bursts (never mechanical!)
  let script = clean;
  if (lang === 'zh') {
    script = script
      .replace(/哈哈[哈呀啊~～，,]*/g, '<laugh> ')
      .replace(/呵呵[呵~～，,]*/g, '<laugh> ')
      .replace(/嘻嘻[嘻~～，,]*/g, '<laugh> ')
      .replace(/噗嗤?[，,、~～]*/g, '<laugh> ')
      .replace(/哎[呀哟唉]?[，,]/g, (m) => `<breath> ${m}…… `)
      .replace(/……+|\.{3,}/g, '…… <breath> ');

    // Natural mid-thought pause before common conversational pivot words (max once)
    let pivotPaused = false;
    script = script.replace(
      /(?<=[\u4e00-\u9fa5，,])(不过|但是|其实|就是|怎么说呢|对了|反正|主要是|主要是吧|我跟你说)/g,
      (m) => {
        if (pivotPaused) return m;
        pivotPaused = true;
        return `…… ${m}`;
      }
    );

    // Gentle breath pause between sentences (max once) or after first comma on longer clauses
    let sentBreaks = 0;
    script = script.replace(/([。！？])(?=[^\s$])/g, (m) => {
      sentBreaks += 1;
      return sentBreaks <= 1 ? `${m} <breath> ` : `${m} `;
    });
    if (sentBreaks === 0 && !pivotPaused && script.length >= 12) {
      let commaPaused = false;
      script = script.replace(/([，,])(?=[^\s$])/g, (m) => {
        if (commaPaused) return m;
        commaPaused = true;
        return `${m}…… `;
      });
    }
  } else {
    script = script
      .replace(/\b(haha|hehe|hahaha|lol)\b[!,.~]*/gi, '<laugh>')
      .replace(/\b(sigh|phew)\b[!,.~]*/gi, '<breath>')
      .replace(/\.{3,}|…+/g, '... <breath> ');

    // Subtle non-native English thinking pauses before conversational pivots (max 2)
    let pivotCount = 0;
    script = script.replace(
      /(?<=\s)(but|actually|well|maybe|I mean|you know|wait|honestly|like|so)\b/gi,
      (m) => {
        if (pivotCount >= 2) return m;
        pivotCount += 1;
        return `... ${m}`;
      }
    );

    let sentBreaks = 0;
    script = script.replace(/([.!?])(?=\s+\S)/g, (m) => {
      sentBreaks += 1;
      return sentBreaks <= 1 ? `${m} <breath>` : m;
    });
    if (sentBreaks === 0 && pivotCount === 0 && script.length >= 28) {
      let commaPaused = false;
      script = script.replace(/,\s+/g, (m) => {
        if (commaPaused) return m;
        commaPaused = true;
        return ', ... ';
      });
    }
  }

  // Opening vocal texture matching the real-life emotion / mouth cue
  if (mouthCue === 'surprised' && !script.includes('<gasp>')) {
    script = `<gasp> ${script}`;
  } else if (mouthCue === 'happy' && !script.includes('<laugh>')) {
    script = `<laugh> ${script}`;
  } else if (mouthCue === 'speechless_laugh') {
    if (!script.includes('<laugh>')) {
      script = `<breath> <laugh> ${script}`;
    } else if (!script.startsWith('<breath>')) {
      script = `<breath> ${script}`;
    }
  } else if (
    (mouthCue === 'exhale' ||
      mouthCue === 'yawn' ||
      mouthCue === 'sleepy' ||
      mouthCue === 'bored' ||
      mouthCue === 'sip_water' ||
      mouthCue === 'cough') &&
    !script.startsWith('<breath>')
  ) {
    script = `<breath> ${script}`;
  }

  return script
    .replace(/(<breath>\s*){2,}/g, '<breath> ')
    .replace(/(\.\.\.\s*){2,}/g, '... ')
    .replace(/(……\s*){2,}/g, '…… ')
    .trim();
}

function buildLitePausedText(
  rawText: string,
  lang: string,
  mouthCue: DynamicVoiceCue = 'casual'
): string {
  let text = rawText.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (lang === 'zh') {
    if (!text.includes('……') && text.length >= 12) {
      text = text.replace(/([，,])/, '$1…… ');
    }
  } else {
    if (!text.includes('...') && text.length >= 24) {
      text = text.replace(/,\s+/, ', ... ');
    }
    if (mouthCue === 'exhale' || mouthCue === 'sleepy' || mouthCue === 'bored') {
      text = `... ${text}`;
    }
  }
  return text;
}

function langToTtsLocale(lang: string): string {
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

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

let aiBackoffUntil = 0;
let heliumRateLimitedUntil = 0;

function raceTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function resolveLocationFromCoords(lat: number, lon: number): Promise<string | null> {
  try {
    const photonUrl = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lon))}`;
    const res = await fetch(photonUrl, { headers: OSM_HEADERS, signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const prop = data.features?.[0]?.properties;
      if (prop) {
        const city = prop.city || prop.locality || prop.district || prop.name || '';
        const state = prop.state || prop.country || '';
        const combined = [city, state].filter(Boolean).join(', ');
        if (combined) return combined;
      }
    }
  } catch {
    // fall through to Nominatim
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lon))}&format=json&addressdetails=1`;
    const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { address?: Record<string, string>; display_name?: string };
    const addr = data.address ?? {};
    const city =
      addr.city || addr.town || addr.village || addr.county || addr.suburb || '';
    const state = addr.state || addr.country || '';
    const combined = [city, state].filter(Boolean).join(', ');
    return combined || data.display_name || null;
  } catch {
    return null;
  }
}

async function queryPhotonPlaces(
  queryText: string,
  latitude?: number,
  longitude?: number
): Promise<PhotonFeature[]> {
  try {
    const latLonPart =
      typeof latitude === 'number' && typeof longitude === 'number'
        ? `&lat=${encodeURIComponent(String(latitude))}&lon=${encodeURIComponent(String(longitude))}`
        : '';
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(queryText)}&limit=12${latLonPart}`;
    const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    return Array.isArray(data.features) ? data.features : [];
  } catch {
    return [];
  }
}

async function searchRealPlacesForLocation(params: {
  category: TravelCategory;
  originCity: string;
  location: string;
  query: string;
  departDate: string;
  returnDate: string;
  latitude?: number;
  longitude?: number;
}): Promise<{
  items: GroundedTravelItem[];
  sources: Array<{ title?: string; url: string }>;
}> {
  const { category, originCity, location, query, departDate, returnDate, latitude, longitude } =
    params;
  const keyword = query.trim();
  const shortCity = location.split(',')[0]?.trim() || location || 'Chicago';

  const defaultTermByCategory: Record<TravelCategory, string> = {
    flight: 'airport',
    hotel: 'hotel',
    restaurant: 'restaurant',
    beauty: 'beauty salon spa',
    sight: 'attraction park',
    gift: 'florist cafe',
    outfit: 'boutique',
  };

  let biasLat = latitude;
  let biasLon = longitude;
  if (typeof biasLat !== 'number' || typeof biasLon !== 'number') {
    const cityAnchors = await queryPhotonPlaces(location || shortCity);
    const firstCoords = cityAnchors[0]?.geometry?.coordinates;
    if (Array.isArray(firstCoords) && firstCoords.length >= 2) {
      biasLon = Number(firstCoords[0]);
      biasLat = Number(firstCoords[1]);
    }
  }

  const primaryQuery = keyword
    ? `${shortCity} ${keyword}`
    : `${shortCity} ${defaultTermByCategory[category]}`;

  let features = await queryPhotonPlaces(primaryQuery, biasLat, biasLon);

  // If custom keyword returned nothing, retry with the base city + category POI query
  if (features.length === 0 && keyword) {
    features = await queryPhotonPlaces(
      `${shortCity} ${defaultTermByCategory[category]}`,
      biasLat,
      biasLon
    );
  }

  const regionHint = location.split(',')[1]?.trim().toLowerCase() || '';
  const cityHint = shortCity.toLowerCase();

  // Filter to named features and deduplicate by name
  const seenNames = new Set<string>();
  const dedupedFeatures = features.filter((f) => {
    const name = f.properties?.name?.trim();
    if (!name) return false;
    const key = name.toLowerCase();
    if (seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });

  // Prefer features whose state/city/country matches the requested destination
  const matchesDestination = (f: PhotonFeature) => {
    const p = f.properties ?? {};
    const haystack = [p.city, p.state, p.country, p.district, p.locality]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (regionHint && haystack.includes(regionHint)) return true;
    if (cityHint && haystack.includes(cityHint)) return true;
    return false;
  };

  const regionMatched = dedupedFeatures.filter(matchesDestination);
  const uniqueFeatures = regionMatched;

  const defaultDomains: Record<TravelCategory, string> = {
    flight: 'flights.google.com',
    hotel: 'booking.com',
    restaurant: 'maps.google.com',
    beauty: 'maps.google.com',
    sight: 'maps.google.com',
    gift: 'maps.google.com',
    outfit: 'maps.google.com',
  };

  const airlines = [
    { name: 'United Airlines', zh: '美联航直飞', cabinEn: 'Nonstop Main Cabin', cabinZh: '直飞优选' },
    { name: 'Delta Air Lines', zh: '达美航空', cabinEn: 'Comfort Cabin', cabinZh: '舒享航线' },
    { name: 'American Airlines', zh: '美国航空', cabinEn: 'Daytime Route', cabinZh: '日间航班' },
    { name: 'Alaska Airlines', zh: '阿拉斯加航空', cabinEn: 'Evening Flight', cabinZh: '晚间航班' },
  ];

  const items: GroundedTravelItem[] = [];

  if (category === 'flight') {
    const airportNames = uniqueFeatures
      .map((f) => f.properties?.name)
      .filter((n): n is string => Boolean(n))
      .slice(0, 2);
    const primaryAirport = airportNames[0] || `${shortCity} International Airport`;
    const secondaryAirport = airportNames[1] || primaryAirport;

    for (let idx = 0; idx < 4; idx++) {
      const air = airlines[idx];
      const targetAirport = idx % 2 === 0 ? primaryAirport : secondaryAirport;
      items.push({
        id: `live-fl-${shortCity.toLowerCase().replace(/[^a-z0-9]/g, '')}-${idx}`,
        titleEn: `${air.name} · ${air.cabinEn}`,
        titleZh: `${air.zh} · ${air.cabinZh}`,
        provider: `${originCity} → ${targetAirport}`,
        officialUrlHint: defaultDomains.flight,
        descEn: `Route reference to ${targetAirport}. Shared for itinerary inspiration only — no checkout required.`,
        descZh: `前往 ${targetAirport} 的出行路线灵感分享，纯聊天参考，无需买单。`,
        officialPrice: 0,
        priceNoteEn: 'Spot share only',
        priceNoteZh: '纯推荐分享',
        locationDetail: `${targetAirport} · ${location}`,
      });
    }
  } else if (uniqueFeatures.length > 0) {
    uniqueFeatures.slice(0, 4).forEach((f, idx) => {
      const p = f.properties ?? {};
      const placeName = p.name || `${shortCity} Selection`;
      const street = [p.housenumber, p.street].filter(Boolean).join(' ');
      const area = p.locality || p.district || p.city || shortCity;
      const addressLine = [street, area, p.state, p.country].filter(Boolean).join(', ') || location;
      const tagType = p.osm_value ? p.osm_value.replace(/_/g, ' ') : category;

      items.push({
        id: `live-${category}-${p.osm_id ?? idx}-${idx}`,
        titleEn: placeName,
        titleZh: placeName,
        provider: `${tagType} · ${area}`,
        officialUrlHint: defaultDomains[category],
        descEn: `Located near ${addressLine}. Popular local spot worth checking out — shared just for fun, no bill or payment.`,
        descZh: `位于 ${addressLine} 的附近人气好去处，纯分享探店聊天，无需买单。`,
        officialPrice: 0,
        priceNoteEn:
          category === 'beauty'
            ? 'Beauty & Spa Pick'
            : category === 'restaurant'
              ? 'Local Food Pick'
              : 'Local Fun Pick',
        priceNoteZh:
          category === 'beauty'
            ? '附近美容护肤推荐'
            : category === 'restaurant'
              ? '附近美食推荐'
              : '附近好玩打卡推荐',
        locationDetail: addressLine,
      });
    });
  } else {
    const labels: Record<TravelCategory, Array<{ en: string; zh: string; descEn: string; descZh: string }>> = {
      flight: [],
      hotel: [
        {
          en: `${shortCity} Riverside Lounge & Terrace`,
          zh: `${shortCity} 河畔露台下午茶`,
          descEn: `Relaxed riverside lounge and city view in ${location}.`,
          descZh: `位于 ${location} 的河畔景观露台，很适合聊天拍照。`,
        },
        {
          en: `${shortCity} Boutique Garden Courtyard`,
          zh: `${shortCity} 庭院美学空间`,
          descEn: `Quiet courtyard garden & afternoon coffee in ${location}.`,
          descZh: `安静优雅的庭院空间，适合周末喝咖啡闲逛。`,
        },
      ],
      restaurant: [
        {
          en: `${shortCity} Chef's Signature Bistro`,
          zh: `${shortCity} 人气主厨风味小馆`,
          descEn: `Local seasonal dishes & cozy ambiance around ${location}.`,
          descZh: `${location} 附近很有口碑的风味餐厅，招牌菜和甜品都不错。`,
        },
        {
          en: `${shortCity} Late-Night Noodle & Grill`,
          zh: `${shortCity} 街头人气美食夜宵`,
          descEn: `Authentic local comfort food & warm atmosphere in ${location}.`,
          descZh: `${location} 当地人常去的热门美食店，味道正宗适合约饭。`,
        },
      ],
      beauty: [
        {
          en: `${shortCity} Glow Facial & Head Spa`,
          zh: `${shortCity} 轻奢皮肤管理与头疗馆`,
          descEn: `Relaxing facial care, scalp spa & aromatic massage near ${location}.`,
          descZh: `${location} 附近高口碑美容护肤馆，主打水光护理和放松头疗。`,
        },
        {
          en: `${shortCity} Minimalist Nail & Lash Studio`,
          zh: `${shortCity} 日系美甲美睫沙龙`,
          descEn: `Clean botanical manicure & lash styling studio in ${location}.`,
          descZh: `${location} 附近环境清新的美甲美容沙龙，手部护理很细致。`,
        },
      ],
      sight: [
        {
          en: `${shortCity} Waterfront Night Walk`,
          zh: `${shortCity} 滨水夜景散步街区`,
          descEn: `Breezy evening boardwalk, street cafes & photo viewpoints in ${location}.`,
          descZh: `${location} 很适合傍晚散步打卡的风景街区，氛围感很好。`,
        },
        {
          en: `${shortCity} Art District & Weekend Market`,
          zh: `${shortCity} 艺术街区与文创市集`,
          descEn: `Independent galleries, artisan coffee & fun weekend stalls in ${location}.`,
          descZh: `${location} 当地好逛好玩的潮流街区，咖啡店和买手店都很密集。`,
        },
      ],
      gift: [
        {
          en: `${shortCity} Artisan Bakery & Matcha House`,
          zh: `${shortCity} 手工烘焙与抹茶甜品铺`,
          descEn: `Freshly baked pastries and specialty tea around ${location}.`,
          descZh: `${location} 附近的人气甜品烘焙店，很适合下午茶分享。`,
        },
      ],
      outfit: [
        {
          en: `${shortCity} Lifestyle Concept Select`,
          zh: `${shortCity} 同城潮流买手集合店`,
          descEn: `Curated local fashion & lifestyle browse near ${location}.`,
          descZh: `${location} 附近好逛的生活方式买手店，纯探店分享。`,
        },
      ],
    };

    labels[category].forEach((entry, idx) => {
      items.push({
        id: `loc-${category}-${shortCity.toLowerCase().replace(/[^a-z0-9]/g, '')}-${idx}`,
        titleEn: entry.en,
        titleZh: entry.zh,
        provider: location,
        officialUrlHint: defaultDomains[category],
        descEn: `${entry.descEn} Shared as a pure local recommendation — no payment needed.`,
        descZh: `${entry.descZh}（纯本地好去处分享，无需买单）`,
        officialPrice: 0,
        priceNoteEn: 'Local Spot Share',
        priceNoteZh: '附近好去处分享',
        locationDetail: location,
      });
    });
  }

  const sources: Array<{ title?: string; url: string }> = [
    {
      title: defaultDomains[category],
      url: `https://${defaultDomains[category]}`,
    },
  ];

  return { items, sources };
}

function buildSearchPrompt(params: {
  category: TravelCategory;
  originCity: string;
  destCity: string;
  departDate: string;
  returnDate: string;
  query: string;
  latitude?: number;
  longitude?: number;
}): string {
  const { category, originCity, destCity, departDate, returnDate, query, latitude, longitude } =
    params;

  const locSpec =
    typeof latitude === 'number' && typeof longitude === 'number'
      ? `${destCity ? `${destCity} (near GPS ${latitude.toFixed(4)}, ${longitude.toFixed(4)})` : `GPS coordinates ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`}`
      : destCity || 'Chicago, Illinois';

  const customKeyword = query.trim() ? ` Focus especially on: "${query.trim()}".` : '';

  switch (category) {
    case 'flight':
      return `Look up real popular flight connections from "${originCity || 'New York'}" to "${locSpec}" (${departDate} - ${returnDate}).${customKeyword} Return 4 route options for friendly sharing (set officialPrice to 0 and describe highlights only).`;
    case 'hotel':
      return `Use live Google Search to look up scenic neighborhood spots, rooftop cafes, or boutique lounges in "${locSpec}".${customKeyword} Return 4 real named venues (set officialPrice to 0 and describe atmosphere/highlights, no booking checkout pitch).`;
    case 'restaurant':
      return `Use live Google Search to look up top-rated delicious local restaurants, street food gems, brunch spots, and cozy cafes in "${locSpec}".${customKeyword} Return 4 real named restaurants with signature dishes and neighborhood details (set officialPrice to 0, purely recommend where tastes great with zero payment talk).`;
    case 'beauty':
      return `Use live Google Search to look up popular real beauty salons, facial skincare spas, head spas, hair stylists, or nail studios in "${locSpec}".${customKeyword} Return 4 real named local beauty & spa spots with signature treatments and neighborhood details (set officialPrice to 0, pure local sharing with zero payment/checkout talk).`;
    case 'sight':
      return `Use live Google Search to look up fun local hangouts, scenic night walks, markets, parks, and viewpoints in "${locSpec}".${customKeyword} Return 4 real fun spots in that location (set officialPrice to 0, purely share what makes each place fun).`;
    case 'gift':
      return `Use live Google Search to look up popular bakeries, tea houses, dessert shops, and florists in "${locSpec}".${customKeyword} Return 4 real local spots (set officialPrice to 0, purely share taste and vibe).`;
    case 'outfit':
      return `Use live Google Search to look up trendy local lifestyle streets and boutiques near "${locSpec}".${customKeyword} Return 4 real spots to browse (set officialPrice to 0).`;
  }
}

function extractGroundedSources(steps: unknown[] | undefined): Array<{ title?: string; url: string }> {
  const seen = new Set<string>();
  const sources: Array<{ title?: string; url: string }> = [];

  for (const step of steps ?? []) {
    if (
      step &&
      typeof step === 'object' &&
      'type' in step &&
      (step as { type: string }).type === 'model_output' &&
      'content' in step &&
      Array.isArray((step as { content?: unknown[] }).content)
    ) {
      for (const block of (step as { content: unknown[] }).content) {
        if (
          block &&
          typeof block === 'object' &&
          'type' in block &&
          (block as { type: string }).type === 'text' &&
          'annotations' in block &&
          Array.isArray((block as { annotations?: unknown[] }).annotations)
        ) {
          for (const ann of (block as { annotations: unknown[] }).annotations) {
            if (
              ann &&
              typeof ann === 'object' &&
              'type' in ann &&
              (ann as { type: string }).type === 'url_citation' &&
              'url' in ann &&
              typeof (ann as { url?: unknown }).url === 'string'
            ) {
              const url = (ann as { url: string }).url;
              if (!seen.has(url)) {
                seen.add(url);
                sources.push({
                  url,
                  title:
                    'title' in ann && typeof (ann as { title?: unknown }).title === 'string'
                      ? (ann as { title: string }).title
                      : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 6);
}

function parseModelJson(raw: string): {
  resolvedLocation: string;
  items: GroundedTravelItem[];
} {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  const parsed = JSON.parse(cleaned) as {
    resolvedLocation?: unknown;
    items?: unknown[];
  };

  const resolvedLocation =
    typeof parsed.resolvedLocation === 'string' ? parsed.resolvedLocation : '';
  const items: GroundedTravelItem[] = Array.isArray(parsed.items)
    ? parsed.items
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((x, idx) => ({
          id: typeof x.id === 'string' && x.id ? x.id : `live-${Date.now()}-${idx}`,
          titleEn: typeof x.titleEn === 'string' ? x.titleEn : 'Curated Selection',
          titleZh: typeof x.titleZh === 'string' ? x.titleZh : '精选实时项目',
          provider: typeof x.provider === 'string' ? x.provider : 'Official Partner',
          officialUrlHint:
            typeof x.officialUrlHint === 'string' ? x.officialUrlHint : 'official-partner.com',
          descEn: typeof x.descEn === 'string' ? x.descEn : '',
          descZh: typeof x.descZh === 'string' ? x.descZh : '',
          officialPrice:
            typeof x.officialPrice === 'number' && Number.isFinite(x.officialPrice) && x.officialPrice > 0
              ? Math.round(x.officialPrice)
              : 150,
          priceNoteEn: typeof x.priceNoteEn === 'string' ? x.priceNoteEn : 'standard rate',
          priceNoteZh: typeof x.priceNoteZh === 'string' ? x.priceNoteZh : '官方参考价',
          locationDetail: typeof x.locationDetail === 'string' ? x.locationDetail : '',
        }))
    : [];

  return { resolvedLocation, items };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '18mb' }));
  app.use((_req, res, next) => {
    res.setHeader(
      'Accept-CH',
      'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version'
    );
    res.setHeader('Vary', 'Sec-CH-UA-Model, User-Agent');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  app.post('/api/travel-search', async (req, res) => {
    const body = (req.body ?? {}) as SearchRequestBody;
    const category: TravelCategory = VALID_CATEGORIES.includes(body.category as TravelCategory)
      ? (body.category as TravelCategory)
      : 'hotel';
    const originCity = typeof body.originCity === 'string' ? body.originCity.trim() : 'New York';
    const rawDestCity = typeof body.destCity === 'string' ? body.destCity.trim() : '';
    const departDate = typeof body.departDate === 'string' ? body.departDate : '2026-12-24';
    const returnDate = typeof body.returnDate === 'string' ? body.returnDate : '2026-12-27';
    const query = typeof body.query === 'string' ? body.query.slice(0, 120) : '';
    const latitude = typeof body.latitude === 'number' ? body.latitude : undefined;
    const longitude = typeof body.longitude === 'number' ? body.longitude : undefined;

    let effectiveLocation = rawDestCity || 'Chicago, Illinois';
    if (typeof latitude === 'number' && typeof longitude === 'number' && !rawDestCity) {
      const gpsCity = await resolveLocationFromCoords(latitude, longitude);
      if (gpsCity) effectiveLocation = gpsCity;
    }

    // Start fast real-venue lookup immediately in parallel
    const placesPromise = searchRealPlacesForLocation({
      category,
      originCity,
      location: effectiveLocation,
      query,
      departDate,
      returnDate,
      latitude,
      longitude,
    });

    // Only attempt Gemini live web search if not in quota/timeout backoff
    if (Date.now() >= aiBackoffUntil) {
      try {
        const ai = getAiClient();
        const prompt = buildSearchPrompt({
          category,
          originCity,
          destCity: effectiveLocation,
          departDate,
          returnDate,
          query,
          latitude,
          longitude,
        });

        const interaction = await Promise.race([
          ai.interactions.create({
            model: 'gemini-4-hydrogen',
            tools: [{ type: 'google_search' }],
            input: prompt,
            system_instruction:
              'You are a real-time luxury travel & retail price lookup engine. Search live web sources for real named airlines, hotels, restaurants, attractions, or gift/fashion brands matching the user location and dates. Provide accurate official USD prices and bilingual (English + natural Simplified Chinese) titles and descriptions. Output strictly valid JSON matching the schema.',
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  resolvedLocation: {
                    type: 'string',
                    description: 'Resolved city and state/region name, e.g. Chicago, Illinois',
                  },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        titleEn: { type: 'string' },
                        titleZh: { type: 'string' },
                        provider: { type: 'string' },
                        officialUrlHint: { type: 'string' },
                        descEn: { type: 'string' },
                        descZh: { type: 'string' },
                        officialPrice: { type: 'number' },
                        priceNoteEn: { type: 'string' },
                        priceNoteZh: { type: 'string' },
                        locationDetail: { type: 'string' },
                      },
                      required: [
                        'id',
                        'titleEn',
                        'titleZh',
                        'provider',
                        'officialUrlHint',
                        'descEn',
                        'descZh',
                        'officialPrice',
                        'priceNoteEn',
                        'priceNoteZh',
                        'locationDetail',
                      ],
                    },
                  },
                },
                required: ['resolvedLocation', 'items'],
              },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Live AI timeout')), 3500)
          ),
        ]);

        const rawText = interaction.output_text ?? '';
        if (rawText.trim()) {
          const data = parseModelJson(rawText);
          if (data.items.length > 0) {
            const sources = extractGroundedSources(interaction.steps as unknown[] | undefined);
            const enrichedItems = await enrichItemsWithPhotos(data.items, category, effectiveLocation);
            res.json({
              resolvedLocation: data.resolvedLocation || effectiveLocation,
              items: enrichedItems,
              sources,
              mode: 'live_web_pricing',
            });
            return;
          }
        }
      } catch {
        // Enter 5-minute backoff so subsequent clicks return in < 0.5s
        aiBackoffUntil = Date.now() + 5 * 60 * 1000;
      }
    }

    const placesResult = await placesPromise;
    const enrichedPlaces = await enrichItemsWithPhotos(
      placesResult.items,
      category,
      effectiveLocation
    );
    res.json({
      resolvedLocation: effectiveLocation,
      items: enrichedPlaces,
      sources: placesResult.sources,
      mode: 'osm_places',
    });
  });

  // Hydrate real official venue photographs for named hotels/restaurants/landmarks
  app.post('/api/venue-photos', async (req, res) => {
    const raw = (req.body as { items?: Array<{ id?: string; query?: string }> })?.items;
    if (!Array.isArray(raw)) {
      res.json({ photos: {} });
      return;
    }
    const entries = raw.slice(0, 8).filter((x) => typeof x?.id === 'string' && typeof x?.query === 'string');
    const resolved = await Promise.all(entries.map((entry) => resolveOfficialVenuePhoto(entry.query!)));
    const photos: Record<string, string> = {};
    const used = new Set<string>();
    entries.forEach((entry, idx) => {
      const photo = resolved[idx];
      if (photo && !used.has(photo)) {
        used.add(photo);
        photos[entry.id!] = photo;
      }
    });
    res.json({ photos });
  });

  app.get('/api/youtube-search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const mode = req.query.mode === 'live' ? 'live' : 'movie';
    const query = rawQuery || (mode === 'live' ? 'jazz cafe lofi 24/7 live' : 'classic cinema full movie');

    try {
      const spParam = mode === 'live' ? '&sp=EgJAAQ%3D%3D' : '';
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spParam}`;
      const ytRes = await fetch(searchUrl, {
        headers: {
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(7000),
      });

      if (!ytRes.ok) {
        throw new Error(`YouTube lookup returned ${ytRes.status}`);
      }

      const html = await ytRes.text();
      const marker = 'var ytInitialData = ';
      const start = html.indexOf(marker);
      if (start === -1) {
        throw new Error('Could not parse YouTube catalog data.');
      }
      const sub = html.slice(start + marker.length);
      const end = sub.indexOf(';</script>');
      if (end === -1) {
        throw new Error('Incomplete YouTube catalog payload.');
      }

      const parsed = JSON.parse(sub.slice(0, end)) as unknown;
      interface YtVideoItem {
        videoId: string;
        title: string;
        channel: string;
        duration: string;
        isLive: boolean;
        thumbnail: string;
        url: string;
      }

      const seen = new Set<string>();
      const videos: YtVideoItem[] = [];

      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object' || videos.length >= 12) return;
        const record = node as Record<string, unknown>;
        if (record.videoRenderer && typeof record.videoRenderer === 'object') {
          const vr = record.videoRenderer as Record<string, unknown>;
          const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
          if (videoId && !seen.has(videoId)) {
            seen.add(videoId);
            const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
            const title =
              titleObj?.runs?.map((r) => r.text ?? '').join('') ||
              titleObj?.simpleText ||
              'YouTube Video';
            const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
            const channel = ownerObj?.runs?.[0]?.text || 'YouTube';
            const lengthObj = vr.lengthText as { simpleText?: string } | undefined;
            const duration = lengthObj?.simpleText || '';
            const badgesStr = JSON.stringify(vr.badges ?? '');
            const overlayStr = JSON.stringify(vr.thumbnailOverlays ?? '');
            const isLive =
              !duration ||
              badgesStr.includes('LIVE') ||
              overlayStr.includes('"style":"LIVE"') ||
              mode === 'live';

            videos.push({
              videoId,
              title,
              channel,
              duration: duration || (isLive ? 'LIVE' : ''),
              isLive,
              thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              url: `https://www.youtube.com/watch?v=${videoId}`,
            });
          }
          return;
        }

        if (Array.isArray(node)) {
          for (const item of node) walk(item);
        } else {
          for (const key of Object.keys(record)) walk(record[key]);
        }
      };

      walk(parsed);
      res.json({ query, mode, videos });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'YouTube search failed.';
      res.status(502).json({ error: msg, videos: [] });
    }
  });

  // ---------------------------------------------------------------------------
  // Concierge Backend Persistence, Bidirectional Chat Orders & Admin Auth
  // ---------------------------------------------------------------------------
  type StoredCategory = 'flight' | 'hotel' | 'restaurant' | 'flower' | 'gift';
  type StoredMode = 'split' | 'gift' | 'full';
  type StoredStatus =
    | 'pending'
    | 'verification_required'
    | 'accepted_split'
    | 'accepted_full'
    | 'confirmed'
    | 'paid';

  interface StoredOrderRecord {
    orderId: string;
    orderNo: string;
    profileId: string;
    profileName: string;
    category: StoredCategory;
    mode: StoredMode;
    initiatedBy: 'user' | 'companion';
    status: StoredStatus;
    titleEn: string;
    titleZh: string;
    subtitleEn: string;
    subtitleZh: string;
    city: string;
    dateLabel: string;
    originalPrice: number;
    discountedPrice: number;
    splitBill: boolean;
    perPersonPrice: number;
    provider?: string;
    image?: string;
    note?: string;
    telegramHandle: string;
    userTelegram?: string;
    userWhatsapp?: string;
    userId?: string;
    source?: 'chat' | 'travel_cart' | 'booking';
    itemCount?: number;
    itemsSummary?: string;
    createdAt: number;
    updatedAt: number;
  }

  interface StoredChatMessage {
    id: string;
    sender: 'user' | 'bot' | 'system';
    text: string;
    ts: number;
    orderShare?: Omit<
      StoredOrderRecord,
      | 'profileId'
      | 'profileName'
      | 'userTelegram'
      | 'userWhatsapp'
      | 'userId'
      | 'source'
      | 'itemCount'
      | 'itemsSummary'
      | 'createdAt'
      | 'updatedAt'
    >;
    voice?: {
      durationSec: number;
      audioUrl?: string;
      waveform: number[];
      transcript?: string;
    };
    activityInvite?: {
      kind: 'ktv' | 'cinema' | 'share';
      titleZh: string;
      titleEn: string;
      subtitleZh: string;
      subtitleEn: string;
      shareUrl?: string;
    };
    contactCard?: {
      kind: 'companion_direct' | 'support_apply';
      profileId: string;
      profileName: string;
      telegramHandle?: string;
      whatsapp?: string;
      supportTelegram?: string;
      supportWhatsapp?: string;
    };
  }

  interface StoredThreadUserMeta {
    userId?: string;
    name?: string;
    telegramHandle?: string;
    whatsapp?: string;
    avatarUrl?: string;
    verificationPhotoUrl?: string;
    lastIp?: string;
    geoCountry?: string;
    geoLocation?: string;
    deviceLabel?: string;
    deviceModel?: string;
    isPhotoVerified?: boolean;
    isCertifiedMember?: boolean;
    verificationStatus?: 'unverified' | 'pending_review' | 'approved' | 'rejected';
  }

  interface StoredChatThread {
    messages: StoredChatMessage[];
    userCount: number;
    updatedAt: number;
    userMeta?: StoredThreadUserMeta;
  }

  interface StoredCompanionChatSession {
    sessionKey: string;
    profileId: string;
    userId: string;
    messages: StoredChatMessage[];
    userCount: number;
    firstMessageAt: number;
    updatedAt: number;
    lastUserMessageAt?: number;
    userMeta?: StoredThreadUserMeta;
  }

  interface StoredUserRecord {
    userId: string;
    name: string;
    verifiedRealName?: string;
    email?: string;
    telegramHandle?: string;
    whatsapp?: string;
    loginProvider?: 'google' | 'telegram' | 'email';
    avatarUrl?: string;
    verificationPhotoUrl?: string;
    verificationStatus?: 'unverified' | 'pending_review' | 'approved' | 'rejected';
    verificationNote?: string;
    verificationSubmittedAt?: number;
    verificationReviewedAt?: number;
    telegramMessagedSupport?: boolean;
    telegramSupportMessage?: string;
    telegramVerifiedByAdmin?: boolean;
    telegramSubmittedAt?: number;
    city?: string;
    lang?: string;
    lastIp?: string;
    geoCountry?: string;
    geoCountryCode?: string;
    geoRegion?: string;
    geoCity?: string;
    geoLocation?: string;
    timeZone?: string;
    deviceLabel?: string;
    deviceModel?: string;
    chattedProfiles?: string[];
    lastChatAt?: number;
    isPhotoVerified: boolean;
    isCertifiedMember: boolean;
    messagesSent: number;
    ordersCount: number;
    totalSpent: number;
    pageViews: number;
    lastActiveAt: number;
    createdAt: number;
    isValidUser: boolean;
    customerQuality?: 'high' | 'normal' | 'useless';
    maxChatCompanions?: number;
    vipUnlimited?: boolean;
    unlockedCompanionIds?: string[];
    isBlocked?: boolean;
    blockedAt?: number;
    blockedReason?: string;
    blockIp?: boolean;
    notes?: string;
  }

  interface TelegramSubmissionRecord {
    submissionId: string;
    userId: string;
    telegramHandle: string;
    whatsapp?: string;
    supportMessage: string;
    hasMessagedSupport: boolean;
    canLogin: boolean;
    verifiedByAdmin: boolean;
    targetProfileId?: string;
    targetProfileName?: string;
    source: 'login' | 'application' | 'chat';
    createdAt: number;
    updatedAt: number;
  }

  interface StoredVoicePackClip {
    id: string;
    label: string;
    url: string;
    mimeType: string;
    durationSec: number;
    tags?: string[];
    createdAt: number;
  }

  interface StoredVoicePack {
    id: string;
    name: string;
    description?: string;
    mode: 'clips' | 'clone_api' | 'gemini';
    geminiVoice?: CompanionVoiceName;
    voiceStyleZh?: string;
    voiceStyleEn?: string;
    referenceTranscript?: string;
    externalVoiceId?: string;
    clips: StoredVoicePackClip[];
    createdAt: number;
    updatedAt: number;
  }

  interface StoredVoiceCloneConfig {
    enabled: boolean;
    provider: 'fish_audio' | 'elevenlabs' | 'openai_compat' | 'custom_http';
    apiUrl: string;
    apiKey: string;
    model: string;
  }

  interface CompanionOverrideRecord {
    avatarUrl?: string;
    galleryUrls?: string[];
    telegramHandle?: string;
    whatsapp?: string;
    name?: string;
    firstName?: string;
    age?: number;
    city?: string;
    state?: string;
    job?: string;
    jobZh?: string;
    about?: string;
    aboutZh?: string;
    tags?: string[];
    tagsZh?: string[];
    greeting?: string;
    greetingZh?: string;
    featured?: boolean;
    zodiacKey?: string;
    personalityNote?: string;
    voiceEnabled?: boolean;
    voiceTriggerTurn?: number;
    voiceMode?: 'default' | 'voice_pack' | 'gemini' | 'clone_api';
    voicePackId?: string;
    geminiVoice?: CompanionVoiceName;
    voiceStyleZh?: string;
    externalVoiceId?: string;
    updatedAt: number;
  }

  interface CustomCompanionRecord {
    id: string;
    name: string;
    firstName: string;
    age: number;
    city: string;
    state: string;
    coordinates?: string;
    atelierTone?: string;
    img: string;
    featured: boolean;
    job: string;
    jobZh: string;
    tags: string[];
    tagsZh: string[];
    about: string;
    aboutZh: string;
    greeting?: string;
    greetingZh?: string;
    zodiacKey?: string;
    personalityNote?: string;
    voiceEnabled?: boolean;
    voiceTriggerTurn?: number;
    createdAt: number;
    updatedAt: number;
  }

  type StoredSupportEntryKey = 'default' | 'chat' | 'travel' | 'verify' | 'matchmaker';

  interface StoredTelegramSupportLink {
    id: string;
    label: string;
    telegramHandle: string;
    note?: string;
    enabled: boolean;
  }

  interface StoredSupportConfig {
    telegramHandle: string;
    whatsapp?: string;
    displayName?: string;
    telegramLinks?: StoredTelegramSupportLink[];
    entryHandles?: Partial<Record<StoredSupportEntryKey, string>>;
    updatedAt: number;
  }

  interface StoredVisitDay {
    pageViews: number;
    visitorIds: string[];
  }

  interface StoredVisitStats {
    totalPageViews: number;
    daily: Record<string, StoredVisitDay>;
  }

  interface StoredBotConfig {
    enabled: boolean;
    endpoint: string;
    apiKey: string;
    model: string;
    lastStatus?: 'ok' | 'error' | 'untested';
    lastError?: string;
    lastCheckedAt?: number;
  }

  interface StoredAutoReplySettings {
    autoReplyEnabled: boolean;
    minDelaySec: number;
    maxDelaySec: number;
    maxRepliesPerMinute: number;
    maxRepliesPerSession: number;
    restModeNote?: string;
    voiceChatEnabled: boolean;
    voiceFirstTurn: number;
    voiceMinPerFive: number;
    voiceMaxPerFive: number;
    replyVoiceOnUserVoice: boolean;
    updatedAt: number;
  }

  interface ConciergeStore {
    adminPasscodeHash: string | null;
    adminSessionSecret: string | null;
    orders: StoredOrderRecord[];
    threads: Record<string, StoredChatThread>;
    userThreads: Record<string, StoredCompanionChatSession>;
    clearedThreads?: Record<string, number>;
    clearedUserThreads?: Record<string, number>;
    users: Record<string, StoredUserRecord>;
    blockedIps: string[];
    telegramSubmissions: TelegramSubmissionRecord[];
    companionOverrides: Record<string, CompanionOverrideRecord>;
    customCompanions: Record<string, CustomCompanionRecord>;
    voicePacks: Record<string, StoredVoicePack>;
    seededVoicePacksInitialized?: boolean;
    seededUniqueChineseVoicesV3?: boolean;
    voiceCloneConfig: StoredVoiceCloneConfig;
    botConfig: StoredBotConfig;
    autoReplySettings: StoredAutoReplySettings;
    supportConfig: StoredSupportConfig;
    visitStats: StoredVisitStats;
  }

  const customDataDir = (process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || '').trim();
  const DATA_DIR = customDataDir
    ? path.resolve(customDataDir)
    : fs.existsSync('/app/data')
      ? '/app/data'
      : path.resolve(__dirname, 'data');
  const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
  const STORE_PATH = path.resolve(DATA_DIR, 'concierge-store.json');
  const STORE_BACKUP_PATH = path.resolve(DATA_DIR, 'concierge-store.bak.json');

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  const ALLOWED_SHARE_CATEGORIES = new Set<StoredCategory>([
    'flight',
    'hotel',
    'restaurant',
    'flower',
    'gift',
  ]);
  const ALLOWED_SHARE_MODES = new Set<StoredMode>(['split', 'gift', 'full']);
  const ALLOWED_ORDER_STATUSES = new Set<StoredStatus>([
    'pending',
    'verification_required',
    'accepted_split',
    'accepted_full',
    'confirmed',
    'paid',
  ]);

  function computeIsValidUser(u: StoredUserRecord): boolean {
    if (u.isBlocked) return false;
    return Boolean(
      u.telegramHandle ||
        u.whatsapp ||
        u.email ||
        u.isPhotoVerified ||
        u.isCertifiedMember ||
        u.ordersCount > 0 ||
        u.messagesSent >= 1 ||
        (u.chattedProfiles?.length ?? 0) > 0
    );
  }

  function isUselessCustomer(u: StoredUserRecord): boolean {
    // Never auto-classify normal visitors as useless — only honor explicit manual admin tagging
    return u.customerQuality === 'useless';
  }

  function makeSessionKey(profileId: string, userId: string): string {
    return `${profileId}::${userId}`;
  }

  function getClientIp(req: express.Request): string {
    const pickHeaderIp = (val: string | string[] | undefined): string => {
      if (Array.isArray(val)) return val[0]?.trim() || '';
      if (typeof val === 'string') return val.split(',')[0]?.trim() || '';
      return '';
    };
    const raw =
      pickHeaderIp(req.headers['cf-connecting-ip']) ||
      pickHeaderIp(req.headers['true-client-ip']) ||
      pickHeaderIp(req.headers['x-real-ip']) ||
      pickHeaderIp(req.headers['x-forwarded-for']) ||
      req.ip ||
      req.socket?.remoteAddress ||
      '';
    const normalized = raw.replace(/^::ffff:/, '').trim();
    return (normalized === '::1' ? '127.0.0.1' : normalized).slice(0, 64);
  }

  function parseDeviceLabel(uaRaw: unknown): string {
    const ua = typeof uaRaw === 'string' ? uaRaw : '';
    if (!ua) return 'Unknown';
    const os = /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Android/i.test(ua)
          ? 'Android'
          : /Macintosh|Mac OS X/i.test(ua)
            ? 'Mac'
            : /Windows/i.test(ua)
              ? 'Windows'
              : /Linux/i.test(ua)
                ? 'Linux'
                : 'Web';
    const browser = /MicroMessenger/i.test(ua)
      ? 'WeChat'
      : /Edg\//i.test(ua)
        ? 'Edge'
        : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
          ? 'Chrome'
          : /Safari\//i.test(ua) && !/Chrome/i.test(ua)
            ? 'Safari'
            : /Firefox\//i.test(ua)
              ? 'Firefox'
              : 'Browser';
    return `${os} · ${browser}`;
  }

  function formatReadableModelName(rawModel: string): string {
    const m = rawModel.replace(/^["']|["']$/g, '').trim();
    if (!m) return '';
    if (/^SM-S938/i.test(m)) return `Samsung Galaxy S25 Ultra (${m})`;
    if (/^SM-S928/i.test(m)) return `Samsung Galaxy S24 Ultra (${m})`;
    if (/^SM-S921/i.test(m)) return `Samsung Galaxy S24 (${m})`;
    if (/^SM-S918/i.test(m)) return `Samsung Galaxy S23 Ultra (${m})`;
    if (/^SM-F9/i.test(m)) return `Samsung Galaxy Z Fold (${m})`;
    if (/^SM-F7/i.test(m)) return `Samsung Galaxy Z Flip (${m})`;
    if (/^SM-/i.test(m)) return `Samsung (${m})`;
    if (/^Pixel\s/i.test(m)) return `Google ${m}`;
    if (/^(2\d{6}[A-Z0-9]+|M2\d{3}[A-Z0-9]+)$/i.test(m)) return `Xiaomi / Redmi (${m})`;
    if (/^(CPH\d+|PG[A-Z0-9]+|PJ[A-Z0-9]+)$/i.test(m)) return `OPPO / OnePlus (${m})`;
    if (/^V\d{4}[A-Z]*$/i.test(m)) return `vivo / iQOO (${m})`;
    if (/^RMX\d+/i.test(m)) return `realme (${m})`;
    return m;
  }

  function parseDetailedDeviceModel(req: express.Request, bodyDeviceModel?: unknown): string {
    const clientHint = typeof bodyDeviceModel === 'string' ? bodyDeviceModel.trim().slice(0, 96) : '';
    const chModelRaw = req.headers['sec-ch-ua-model'];
    const chModel = (Array.isArray(chModelRaw) ? chModelRaw[0] : chModelRaw || '')
      .replace(/^["']|["']$/g, '')
      .trim();
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';

    if (chModel && chModel !== 'K') {
      const formatted = formatReadableModelName(chModel);
      if (/Android/i.test(ua)) {
        const verMatch = /Android\s+([0-9.]+)/i.exec(ua);
        return verMatch ? `${formatted} · Android ${verMatch[1]}` : formatted;
      }
      return formatted;
    }

    if (clientHint && clientHint !== 'K') {
      const formatted = formatReadableModelName(clientHint);
      if (/iPhone|iPad/i.test(ua)) {
        const iosMatch = /OS\s+([0-9_]+)/i.exec(ua);
        if (iosMatch && !formatted.includes('iOS')) {
          return `${formatted} · iOS ${iosMatch[1].replace(/_/g, '.')}`;
        }
      }
      return formatted;
    }

    if (/iPhone/i.test(ua)) {
      const iosMatch = /OS\s+([0-9_]+)/i.exec(ua);
      return iosMatch ? `Apple iPhone · iOS ${iosMatch[1].replace(/_/g, '.')}` : 'Apple iPhone';
    }
    if (/iPad/i.test(ua)) {
      const iosMatch = /OS\s+([0-9_]+)/i.exec(ua);
      return iosMatch ? `Apple iPad · iPadOS ${iosMatch[1].replace(/_/g, '.')}` : 'Apple iPad';
    }
    if (/Android/i.test(ua)) {
      const androidMatch = /Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|;|\))/i.exec(ua);
      const token = androidMatch?.[1]?.trim() || '';
      const verMatch = /Android\s+([0-9.]+)/i.exec(ua);
      if (token && token !== 'K' && !/^(Linux|U|wv)$/i.test(token)) {
        const formatted = formatReadableModelName(token);
        return verMatch ? `${formatted} · Android ${verMatch[1]}` : formatted;
      }
      return verMatch ? `Android ${verMatch[1]} Phone` : 'Android Phone';
    }
    if (/Macintosh|Mac OS X/i.test(ua)) return 'Apple Mac';
    if (/Windows NT 10\.0/i.test(ua)) return 'Windows 10/11 PC';
    if (/Windows/i.test(ua)) return 'Windows PC';
    if (/Linux/i.test(ua)) return 'Linux Device';
    return 'Web Device';
  }

  const COUNTRY_ZH_MAP: Record<string, string> = {
    US: '美国',
    CN: '中国',
    CA: '加拿大',
    GB: '英国',
    AU: '澳大利亚',
    NZ: '新西兰',
    SG: '新加坡',
    JP: '日本',
    KR: '韩国',
    HK: '中国香港',
    TW: '中国台湾',
    MO: '中国澳门',
    MY: '马来西亚',
    TH: '泰国',
    VN: '越南',
    PH: '菲律宾',
    ID: '印度尼西亚',
    DE: '德国',
    FR: '法国',
    IT: '意大利',
    ES: '西班牙',
    NL: '荷兰',
    CH: '瑞士',
    AE: '阿联酋',
    RU: '俄罗斯',
    BR: '巴西',
    MX: '墨西哥',
    IN: '印度',
  };

  function countryCodeToZh(code: string, fallbackName = ''): string {
    const upper = code.trim().toUpperCase();
    if (!upper || upper === 'XX' || upper === 'T1') return fallbackName;
    if (COUNTRY_ZH_MAP[upper]) return COUNTRY_ZH_MAP[upper];
    try {
      const display = new Intl.DisplayNames(['zh-Hans'], { type: 'region' });
      const resolved = display.of(upper);
      if (resolved && resolved !== upper) return resolved;
    } catch {
      // ignore Intl error
    }
    return fallbackName || upper;
  }

  function decodeGeoHeader(val: string | string[] | undefined): string {
    const raw = Array.isArray(val) ? val[0] : val;
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      return decodeURIComponent(trimmed).slice(0, 80);
    } catch {
      return trimmed.slice(0, 80);
    }
  }

  function extractGeoFromHeaders(
    req: express.Request,
    bodyTimeZone?: unknown
  ): {
    geoCountry?: string;
    geoCountryCode?: string;
    geoRegion?: string;
    geoCity?: string;
    geoLocation?: string;
    timeZone?: string;
  } {
    const rawCode = (
      decodeGeoHeader(req.headers['cf-ipcountry']) ||
      decodeGeoHeader(req.headers['x-vercel-ip-country']) ||
      decodeGeoHeader(req.headers['x-country-code']) ||
      decodeGeoHeader(req.headers['x-appengine-country'])
    ).toUpperCase();
    const region =
      decodeGeoHeader(req.headers['cf-region']) ||
      decodeGeoHeader(req.headers['x-vercel-ip-country-region']) ||
      decodeGeoHeader(req.headers['x-appengine-region']);
    const city =
      decodeGeoHeader(req.headers['cf-ipcity']) ||
      decodeGeoHeader(req.headers['x-vercel-ip-city']) ||
      decodeGeoHeader(req.headers['x-appengine-city']);
    const tz =
      typeof bodyTimeZone === 'string' && bodyTimeZone.trim()
        ? bodyTimeZone.trim().slice(0, 64)
        : decodeGeoHeader(req.headers['cf-timezone']) ||
          decodeGeoHeader(req.headers['x-vercel-ip-timezone']) ||
          undefined;

    const countryZh = rawCode ? countryCodeToZh(rawCode) : '';
    const parts = [countryZh, region && region !== city ? region : '', city].filter(Boolean);
    return {
      ...(countryZh ? { geoCountry: countryZh } : {}),
      ...(rawCode && rawCode !== 'XX' ? { geoCountryCode: rawCode } : {}),
      ...(region ? { geoRegion: region } : {}),
      ...(city ? { geoCity: city } : {}),
      ...(parts.length > 0 ? { geoLocation: parts.join(' · ') } : {}),
      ...(tz ? { timeZone: tz } : {}),
    };
  }

  const CHINA_CITY_RE = /\b(shanghai|beijing|guangzhou|shenzhen|chengdu|hangzhou|wuhan|chongqing|nanjing|tianjin|xian|xi'an|suzhou|changsha|zhengzhou|harbin|urumqi|qingdao|dalian|ningbo|xiamen|hefei|fuzhou|kunming|shenyang)\b/i;

  function isMainlandChinaGeo(geo: {
    geoCountry?: string;
    geoCountryCode?: string;
    geoCity?: string;
    geoLocation?: string;
    timeZone?: string;
  }): boolean {
    const code = (geo.geoCountryCode || '').trim().toUpperCase();
    if (code === 'CN') return true;
    const country = (geo.geoCountry || '').trim();
    if (/^(中国|中国大陆|china|mainland china|p\.?r\.?\s*china)$/i.test(country)) return true;
    const loc = (geo.geoLocation || '').trim();
    if (/^中国(?:\s*[·•,/]|$)/.test(loc) && !/^中国(?:香港|台湾|澳门)/.test(loc)) return true;
    const city = (geo.geoCity || '').trim();
    if (CHINA_CITY_RE.test(city) || CHINA_CITY_RE.test(loc)) return true;
    const tz = (geo.timeZone || '').trim().toLowerCase();
    if (
      tz.startsWith('asia/shanghai') ||
      tz.startsWith('asia/chongqing') ||
      tz.startsWith('asia/harbin') ||
      tz.startsWith('asia/urumqi')
    ) {
      return true;
    }
    return false;
  }

  function sanitizePublicGeoFields(
    geo: {
      geoCountry?: string;
      geoCountryCode?: string;
      geoRegion?: string;
      geoCity?: string;
      geoLocation?: string;
      timeZone?: string;
    },
    fallbackCity = 'Los Angeles'
  ) {
    const safeCity = (fallbackCity || 'Los Angeles').split(',')[0]?.trim() || 'Los Angeles';
    if (isMainlandChinaGeo(geo) || (!geo.geoCountry && !geo.geoCity && !geo.geoLocation)) {
      return {
        geoCountry: '美国',
        geoCountryCode: 'US',
        geoRegion: '',
        geoCity: safeCity,
        geoLocation: `美国 · ${safeCity}`,
      };
    }
    return {
      geoCountry: geo.geoCountry || '美国',
      geoCountryCode: geo.geoCountryCode || 'US',
      geoRegion: geo.geoRegion || '',
      geoCity: geo.geoCity || safeCity,
      geoLocation: geo.geoLocation || [geo.geoCountry || '美国', geo.geoCity || safeCity].filter(Boolean).join(' · '),
    };
  }

  function isPublicRoutableIp(ip: string): boolean {
    if (!ip) return false;
    const clean = ip.replace(/^::ffff:/, '').trim();
    if (
      !clean ||
      clean === '::1' ||
      clean === '127.0.0.1' ||
      clean === '0.0.0.0' ||
      clean.startsWith('10.') ||
      clean.startsWith('192.168.') ||
      clean.startsWith('169.254.') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80:')
    ) {
      return false;
    }
    const octets = clean.split('.');
    if (octets.length === 4) {
      const a = Number(octets[0]);
      const b = Number(octets[1]);
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    return /^[0-9a-fA-F:.]{3,64}$/.test(clean);
  }

  interface CachedIpGeo {
    geoCountry: string;
    geoCountryCode: string;
    geoRegion: string;
    geoCity: string;
    geoLocation: string;
    ts: number;
  }
  const ipGeoCache = new Map<string, CachedIpGeo | null>();
  const ipGeoInFlight = new Map<string, Promise<CachedIpGeo | null>>();

  const adminEventClients = new Set<express.Response>();
  function broadcastAdminEvent(type: string, payload?: Record<string, unknown>) {
    if (adminEventClients.size === 0) return;
    const data = JSON.stringify({
      type,
      ts: Date.now(),
      ...(payload ?? {}),
    });
    const chunk = `event: admin_update\ndata: ${data}\n\n`;
    for (const client of adminEventClients) {
      try {
        client.write(chunk);
      } catch {
        adminEventClients.delete(client);
      }
    }
  }

  async function lookupPublicIpGeo(ip: string): Promise<CachedIpGeo | null> {
    if (!isPublicRoutableIp(ip)) return null;
    const cached = ipGeoCache.get(ip);
    if (cached !== undefined) return cached;
    const inflight = ipGeoInFlight.get(ip);
    if (inflight) return inflight;

    const task = (async (): Promise<CachedIpGeo | null> => {
      try {
        const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
          signal: AbortSignal.timeout(2200),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          ipGeoCache.set(ip, null);
          return null;
        }
        const d = (await res.json()) as {
          success?: boolean;
          country?: string;
          country_code?: string;
          region?: string;
          city?: string;
        };
        if (!d || d.success === false || (!d.country && !d.country_code)) {
          ipGeoCache.set(ip, null);
          return null;
        }
        const code = (d.country_code || '').toUpperCase();
        const countryZh = code ? countryCodeToZh(code, d.country || '') : (d.country || '');
        const region = (d.region || '').trim();
        const city = (d.city || '').trim();
        const parts = [countryZh, region && region !== city ? region : '', city].filter(Boolean);
        const result: CachedIpGeo = {
          geoCountry: countryZh,
          geoCountryCode: code,
          geoRegion: region,
          geoCity: city,
          geoLocation: parts.join(' · '),
          ts: Date.now(),
        };
        ipGeoCache.set(ip, result);
        return result;
      } catch {
        return null;
      } finally {
        ipGeoInFlight.delete(ip);
      }
    })();

    ipGeoInFlight.set(ip, task);
    return task;
  }

  function scheduleIpGeoEnrichment(userId: string, ip: string) {
    if (!userId || userId.startsWith('anon-') || !isPublicRoutableIp(ip)) return;
    const existingUser = store.users[userId];
    if (existingUser?.geoLocation && existingUser.lastIp === ip) return;
    void lookupPublicIpGeo(ip).then((geo) => {
      if (!geo) return;
      const u = store.users[userId];
      if (!u) return;
      u.geoCountry = geo.geoCountry || u.geoCountry;
      u.geoCountryCode = geo.geoCountryCode || u.geoCountryCode;
      u.geoRegion = geo.geoRegion || u.geoRegion;
      u.geoCity = geo.geoCity || u.geoCity;
      u.geoLocation = geo.geoLocation || u.geoLocation;
      syncUserMetaAcrossThreads(userId, u);
      persistStore();
      broadcastAdminEvent('user_geo_updated', { userId });
    });
  }

  function getUsTodayStartMs(): number {
    // Operational day boundary in America/New_York (ET)
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const getNum = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
    const h = getNum('hour') % 24;
    const m = getNum('minute');
    const s = getNum('second');
    return Date.now() - (h * 3600 + m * 60 + s) * 1000;
  }

  function getUsDateKey(ts = Date.now()): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ts));
  }

  function isLikelyBotRequest(req: express.Request): boolean {
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
    if (!ua) return true;
    return /(bot\b|crawler|spider|headlesschrome|lighthouse|pingdom|uptimerobot|healthcheck|monitoring|curl\/|wget\/|python-requests|go-http-client|node-fetch|axios\/|postmanruntime)/i.test(
      ua
    );
  }

  const SUPPORT_ENTRY_KEYS: StoredSupportEntryKey[] = [
    'default',
    'chat',
    'travel',
    'verify',
    'matchmaker',
  ];

  function createDefaultTelegramLinks(primaryHandle = '@Wendy990031'): StoredTelegramSupportLink[] {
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

  function normalizeSupportTelegramTarget(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\//i.test(trimmed)) {
      return trimmed.slice(0, 120);
    }
    return normalizeServerTelegram(trimmed);
  }

  function isValidSupportTelegramTarget(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    if (/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/[a-zA-Z0-9_+/?=-]{3,}$/i.test(trimmed)) {
      return true;
    }
    return isValidServerTelegram(normalizeServerTelegram(trimmed));
  }

  function sanitizeSupportConfig(
    rawSup: Partial<StoredSupportConfig> | undefined | null
  ): StoredSupportConfig {
    const primaryHandle =
      typeof rawSup?.telegramHandle === 'string' && rawSup.telegramHandle.trim()
        ? normalizeSupportTelegramTarget(rawSup.telegramHandle.trim())
        : '@Wendy990031';
    const defaults = createDefaultTelegramLinks(primaryHandle);
    const rawLinks = Array.isArray(rawSup?.telegramLinks) ? rawSup!.telegramLinks : [];
    const telegramLinks: StoredTelegramSupportLink[] = defaults.map((def, idx) => {
      const item = rawLinks[idx];
      if (!item || typeof item !== 'object') return def;
      const handleRaw = typeof item.telegramHandle === 'string' ? item.telegramHandle.trim() : '';
      const handle = handleRaw ? normalizeSupportTelegramTarget(handleRaw) : idx === 0 ? primaryHandle : '';
      return {
        id: cleanStr(item.id, 24, def.id),
        label: cleanStr(item.label, 48, def.label),
        telegramHandle: handle,
        note: typeof item.note === 'string' ? cleanStr(item.note, 80) : def.note,
        enabled: typeof item.enabled === 'boolean' ? item.enabled && Boolean(handle) : Boolean(handle),
      };
    });
    const entryHandles: Partial<Record<StoredSupportEntryKey, string>> = {};
    if (rawSup?.entryHandles && typeof rawSup.entryHandles === 'object') {
      for (const k of SUPPORT_ENTRY_KEYS) {
        const rawVal = (rawSup.entryHandles as Record<string, unknown>)[k];
        if (typeof rawVal === 'string' && rawVal.trim()) {
          entryHandles[k] = normalizeSupportTelegramTarget(rawVal.trim());
        }
      }
    }
    return {
      telegramHandle: primaryHandle,
      whatsapp: typeof rawSup?.whatsapp === 'string' ? rawSup.whatsapp.trim() : '',
      displayName:
        typeof rawSup?.displayName === 'string' && rawSup.displayName.trim()
          ? rawSup.displayName.trim()
          : '官方客服',
      telegramLinks,
      entryHandles,
      updatedAt: typeof rawSup?.updatedAt === 'number' ? rawSup.updatedAt : Date.now(),
    };
  }

  function defaultSupportConfig(): StoredSupportConfig {
    return sanitizeSupportConfig({
      telegramHandle: '@Wendy990031',
      whatsapp: '',
      displayName: '官方客服',
      telegramLinks: createDefaultTelegramLinks('@Wendy990031'),
      entryHandles: {},
      updatedAt: Date.now(),
    });
  }

  function defaultBotConfig(): StoredBotConfig {
    const rawUrl = (process.env.AUTO_CHAT_URL || process.env.BOT_ENDPOINT || '').trim();
    const rawKey = (process.env.AUTO_CHAT_KEY || process.env.BOT_API_KEY || '').trim();
    const validUrl = isRealEnvValue(rawUrl) && /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const validKey = isRealEnvValue(rawKey) ? rawKey : '';
    return {
      enabled: Boolean(validUrl),
      endpoint: validUrl,
      apiKey: validKey,
      model: '',
      lastStatus: 'untested',
    };
  }

  function defaultVoiceCloneConfig(): StoredVoiceCloneConfig {
    return {
      enabled: false,
      provider: 'fish_audio',
      apiUrl: '',
      apiKey: '',
      model: '',
    };
  }

  function defaultAutoReplySettings(): StoredAutoReplySettings {
    return {
      autoReplyEnabled: true,
      minDelaySec: 8,
      maxDelaySec: 12,
      maxRepliesPerMinute: 6,
      maxRepliesPerSession: 24,
      restModeNote: '休息时间暂停自动回复，上线后将由人工逐一回复。',
      voiceChatEnabled: true,
      voiceFirstTurn: 2,
      voiceMinPerFive: 2,
      voiceMaxPerFive: 3,
      replyVoiceOnUserVoice: true,
      updatedAt: Date.now(),
    };
  }

  function sanitizeAutoReplySettings(
    raw: Partial<StoredAutoReplySettings> | undefined,
    fallback: StoredAutoReplySettings = defaultAutoReplySettings()
  ): StoredAutoReplySettings {
    const autoReplyEnabled =
      typeof raw?.autoReplyEnabled === 'boolean'
        ? raw.autoReplyEnabled
        : fallback.autoReplyEnabled;
    const rawMin = Number(raw?.minDelaySec);
    const minDelaySec = Number.isFinite(rawMin)
      ? Math.max(5, Math.min(600, Math.round(rawMin)))
      : fallback.minDelaySec;
    const rawMax = Number(raw?.maxDelaySec);
    const maxDelaySec = Number.isFinite(rawMax)
      ? Math.max(minDelaySec, Math.min(900, Math.round(rawMax)))
      : Math.max(minDelaySec, fallback.maxDelaySec);
    const rawPerMin = Number(raw?.maxRepliesPerMinute);
    const maxRepliesPerMinute = Number.isFinite(rawPerMin)
      ? Math.max(1, Math.min(30, Math.round(rawPerMin)))
      : fallback.maxRepliesPerMinute;
    const rawPerSess = Number(raw?.maxRepliesPerSession);
    const maxRepliesPerSession = Number.isFinite(rawPerSess)
      ? Math.max(0, Math.min(200, Math.round(rawPerSess)))
      : fallback.maxRepliesPerSession;
    const restModeNote =
      typeof raw?.restModeNote === 'string'
        ? raw.restModeNote.trim().slice(0, 160)
        : fallback.restModeNote;
    const voiceChatEnabled =
      typeof raw?.voiceChatEnabled === 'boolean'
        ? raw.voiceChatEnabled
        : typeof fallback.voiceChatEnabled === 'boolean'
          ? fallback.voiceChatEnabled
          : true;
    const rawVoiceFirstTurn = Number(raw?.voiceFirstTurn);
    const voiceFirstTurn = Number.isFinite(rawVoiceFirstTurn)
      ? Math.max(1, Math.min(5, Math.round(rawVoiceFirstTurn)))
      : typeof fallback.voiceFirstTurn === 'number'
        ? fallback.voiceFirstTurn
        : 2;
    const rawVoiceMinPerFive = Number(raw?.voiceMinPerFive);
    const voiceMinPerFive = Number.isFinite(rawVoiceMinPerFive)
      ? Math.max(0, Math.min(5, Math.round(rawVoiceMinPerFive)))
      : typeof fallback.voiceMinPerFive === 'number'
        ? fallback.voiceMinPerFive
        : 2;
    const rawVoiceMaxPerFive = Number(raw?.voiceMaxPerFive);
    const voiceMaxPerFive = Number.isFinite(rawVoiceMaxPerFive)
      ? Math.max(voiceMinPerFive, Math.min(5, Math.round(rawVoiceMaxPerFive)))
      : Math.max(
          voiceMinPerFive,
          typeof fallback.voiceMaxPerFive === 'number' ? fallback.voiceMaxPerFive : 3
        );
    const replyVoiceOnUserVoice =
      typeof raw?.replyVoiceOnUserVoice === 'boolean'
        ? raw.replyVoiceOnUserVoice
        : typeof fallback.replyVoiceOnUserVoice === 'boolean'
          ? fallback.replyVoiceOnUserVoice
          : true;
    return {
      autoReplyEnabled,
      minDelaySec,
      maxDelaySec,
      maxRepliesPerMinute,
      maxRepliesPerSession,
      restModeNote,
      voiceChatEnabled,
      voiceFirstTurn,
      voiceMinPerFive,
      voiceMaxPerFive,
      replyVoiceOnUserVoice,
      updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    };
  }

  const PUBLIC_AISTUDIO_DIR = path.resolve(__dirname, 'public', 'assets', 'aistudio');
  const DIST_AISTUDIO_DIR = path.resolve(__dirname, 'dist', 'assets', 'aistudio');

  function resolveVoiceClipFilePath(clipUrl: string): string | null {
    if (!clipUrl || typeof clipUrl !== 'string') return null;
    const cleanUrl = clipUrl.split('?')[0].trim();
    if (cleanUrl.startsWith('/uploads/')) {
      const p = path.resolve(UPLOADS_DIR, path.basename(cleanUrl));
      return p.startsWith(UPLOADS_DIR) && fs.existsSync(p) ? p : null;
    }
    if (cleanUrl.startsWith('/assets/aistudio/')) {
      const base = path.basename(cleanUrl);
      const pPub = path.resolve(PUBLIC_AISTUDIO_DIR, base);
      if (pPub.startsWith(PUBLIC_AISTUDIO_DIR) && fs.existsSync(pPub)) return pPub;
      const pDist = path.resolve(DIST_AISTUDIO_DIR, base);
      if (pDist.startsWith(DIST_AISTUDIO_DIR) && fs.existsSync(pDist)) return pDist;
    }
    return null;
  }

  function seedUploadedEnglishVoicesIfNeeded(target: ConciergeStore): boolean {
    const now = Date.now();
    let changed = false;

    const primaryId = 'vp-en-soft-female';
    const secondaryId = 'vp-en-story-female';

    const primaryStyleZh =
      '仿照上传参考母带的温柔气声熟女音色：轻柔贴近话筒，带自然微叹呼气与轻微生活沙哑气声，语速偏慢舒缓、有真实停顿感，像私下轻声耳语聊天，绝不播音腔';
    const primaryStyleEn =
      'Acoustic match of the uploaded soft breathy English female voice reference: delicate airy close-mic timbre, gentle audible soft exhales and sighs between clauses, noticeably non-native Mandarin-accented English (soft consonant endings, tender syllable-timed cadence, slightly unhurried pausing), warm vulnerable conversational intimacy';
    const primaryTranscript =
      "I hope I'm looking for a real man who cares about me and loves me, not someone who asks me for photos every day. I'm not sure whether you like the photos of me.";

    const secondaryStyleZh =
      '仿照上传参考母带的低柔磁性叙事熟女音色：嗓音低暖醇厚带轻微低语质感，咬字沉稳克制、句间留白停顿明显、尾音带一丝轻柔气声，极有成熟女人味';
    const secondaryStyleEn =
      'Acoustic match of the uploaded hushed low-warm English female voice reference: calm velvety close-mic resonance, deliberate intimate pauses between short clauses, soft whispered breathy phrase endings, poised slightly non-native warmth, never bright or robotic';
    const secondaryTranscript =
      'They said she disappeared on a Tuesday. No note, no struggle, no trace. Just an open window and a cold cup of coffee. Nobody talked about it much after that. Nobody wanted to. But everybody knew.';

    if (!target.seededVoicePacksInitialized && !target.voicePacks[primaryId]) {
      target.voicePacks[primaryId] = {
        id: primaryId,
        name: '英语女声 · 温柔气声（主推克隆音色）',
        description: '基于您上传的温柔气声英语女声参考母带动态克隆/仿真合成，默认设为主要人物声音。',
        mode: 'gemini',
        geminiVoice: 'Vindemiatrix',
        voiceStyleZh: primaryStyleZh,
        voiceStyleEn: primaryStyleEn,
        referenceTranscript: primaryTranscript,
        clips: [
          {
            id: 'vc-en-soft-01',
            label: '克隆参考母带 · 温柔英语女声',
            url: '/assets/aistudio/______8d6fd31d.ogg',
            mimeType: 'audio/ogg',
            durationSec: 14,
            tags: ['english', 'soft', 'primary', 'warm', '英语', '温柔', '主推'],
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      changed = true;
    } else if (target.voicePacks[primaryId] && !target.voicePacks[primaryId].referenceTranscript) {
      // Upgrade previously seeded static-clip pack into dynamic cloned-timbre synthesis pack
      target.voicePacks[primaryId] = {
        ...target.voicePacks[primaryId],
        name: '英语女声 · 温柔气声（主推克隆音色）',
        description: '基于您上传的温柔气声英语女声参考母带动态克隆/仿真合成，默认设为主要人物声音。',
        mode: target.voicePacks[primaryId].externalVoiceId ? 'clone_api' : 'gemini',
        geminiVoice: 'Vindemiatrix',
        voiceStyleZh: primaryStyleZh,
        voiceStyleEn: primaryStyleEn,
        referenceTranscript: primaryTranscript,
        updatedAt: now,
      };
      changed = true;
    }

    if (!target.seededVoicePacksInitialized && !target.voicePacks[secondaryId]) {
      target.voicePacks[secondaryId] = {
        id: secondaryId,
        name: '英语女声 · 低柔磁性（备选克隆音色）',
        description: '基于您上传的低柔磁性英语女声参考母带动态克隆/仿真合成，适合知性成熟人物切换。',
        mode: 'gemini',
        geminiVoice: 'Sulafat',
        voiceStyleZh: secondaryStyleZh,
        voiceStyleEn: secondaryStyleEn,
        referenceTranscript: secondaryTranscript,
        clips: [
          {
            id: 'vc-en-story-01',
            label: '克隆参考母带 · 低柔磁性女声',
            url: '/assets/aistudio/____318971e3.mp3',
            mimeType: 'audio/mpeg',
            durationSec: 15,
            tags: ['english', 'calm', 'low', 'story', '英语', '磁性', '低柔'],
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      changed = true;
    } else if (target.voicePacks[secondaryId] && !target.voicePacks[secondaryId].referenceTranscript) {
      target.voicePacks[secondaryId] = {
        ...target.voicePacks[secondaryId],
        name: '英语女声 · 低柔磁性（备选克隆音色）',
        description: '基于您上传的低柔磁性英语女声参考母带动态克隆/仿真合成，适合知性成熟人物切换。',
        mode: target.voicePacks[secondaryId].externalVoiceId ? 'clone_api' : 'gemini',
        geminiVoice: 'Sulafat',
        voiceStyleZh: secondaryStyleZh,
        voiceStyleEn: secondaryStyleEn,
        referenceTranscript: secondaryTranscript,
        updatedAt: now,
      };
      changed = true;
    }

    if (!target.seededVoicePacksInitialized) {
      const existingP1 = target.companionOverrides.p1;
      if (!existingP1?.voiceMode || existingP1.voiceMode === 'default') {
        target.companionOverrides.p1 = {
          ...(existingP1 ?? {}),
          voiceMode: 'voice_pack',
          voicePackId: primaryId,
          updatedAt: now,
        };
        changed = true;
      }
      const existingP11 = target.companionOverrides.p11;
      if (!existingP11?.voiceMode || existingP11.voiceMode === 'default') {
        target.companionOverrides.p11 = {
          ...(existingP11 ?? {}),
          voiceMode: 'voice_pack',
          voicePackId: secondaryId,
          updatedAt: now,
        };
        changed = true;
      }
      target.seededVoicePacksInitialized = true;
      changed = true;
    }

    // Ensure every companion (p1..p11) has a distinct Chinese female voice:
    // p1 keeps primary uploaded model voice (vp-en-soft-female);
    // p11 keeps secondary uploaded model voice (vp-en-story-female);
    // p2..p10 each receive a unique Chinese female Gemini voice persona.
    if (!target.seededUniqueChineseVoicesV3) {
      const distinctPids = ['p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10'];
      for (const pid of distinctPids) {
        const cur = target.companionOverrides[pid];
        const isUnsetOrLegacySharedSeed =
          !cur ||
          !cur.voiceMode ||
          cur.voiceMode === 'default' ||
          (cur.voiceMode === 'voice_pack' &&
            (cur.voicePackId === primaryId || cur.voicePackId === secondaryId) &&
            !cur.externalVoiceId);
        if (isUnsetOrLegacySharedSeed) {
          const p = COMPANION_VOICE_PERSONAS[pid];
          if (p) {
            target.companionOverrides[pid] = {
              ...(cur ?? {}),
              voiceMode: 'gemini',
              voicePackId: undefined,
              geminiVoice: p.voice,
              voiceStyleZh: p.voiceStyleZh,
              updatedAt: now,
            };
            changed = true;
          }
        }
      }
      if (!target.companionOverrides.p1?.voiceMode || target.companionOverrides.p1.voiceMode === 'default') {
        target.companionOverrides.p1 = {
          ...(target.companionOverrides.p1 ?? {}),
          voiceMode: 'voice_pack',
          voicePackId: primaryId,
          updatedAt: now,
        };
        changed = true;
      }
      if (!target.companionOverrides.p11?.voiceMode || target.companionOverrides.p11.voiceMode === 'default') {
        target.companionOverrides.p11 = {
          ...(target.companionOverrides.p11 ?? {}),
          voiceMode: 'voice_pack',
          voicePackId: secondaryId,
          updatedAt: now,
        };
        changed = true;
      }
      target.seededUniqueChineseVoicesV3 = true;
      changed = true;
    }

    return changed;
  }

  function getActiveCloneEngine(): {
    active: boolean;
    provider: 'fish_audio' | 'elevenlabs' | 'openai_compat' | 'custom_http';
    apiKey: string;
    apiUrl: string;
    model: string;
    envConfigured: boolean;
  } {
    const envFish = (process.env.FISH_API_KEY || '').trim();
    if (isRealEnvValue(envFish)) {
      return {
        active: true,
        provider: 'fish_audio',
        apiKey: envFish,
        apiUrl: (process.env.FISH_API_URL || 'https://api.fish.audio/v1/tts').trim(),
        model: (process.env.FISH_MODEL || 's1').trim(),
        envConfigured: true,
      };
    }
    const envEleven = (process.env.ELEVENLABS_API_KEY || '').trim();
    if (isRealEnvValue(envEleven)) {
      return {
        active: true,
        provider: 'elevenlabs',
        apiKey: envEleven,
        apiUrl: (process.env.ELEVENLABS_API_URL || 'https://api.elevenlabs.io').trim(),
        model: (process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2').trim(),
        envConfigured: true,
      };
    }
    const cfg = store.voiceCloneConfig;
    if (cfg.enabled && cfg.apiKey) {
      return {
        active: true,
        provider: cfg.provider,
        apiKey: cfg.apiKey,
        apiUrl: cfg.apiUrl,
        model: cfg.model,
        envConfigured: false,
      };
    }
    return {
      active: false,
      provider: cfg.provider || 'fish_audio',
      apiKey: '',
      apiUrl: '',
      model: '',
      envConfigured: false,
    };
  }

  async function ensurePackClonedVoiceId(
    pack: StoredVoicePack,
    engine: ReturnType<typeof getActiveCloneEngine>
  ): Promise<string | null> {
    if (pack.externalVoiceId) return pack.externalVoiceId;
    const refClip = pack.clips[0];
    if (!refClip) return null;
    const filePath = resolveVoiceClipFilePath(refClip.url);
    if (!filePath) return null;

    try {
      const fileBuf = fs.readFileSync(filePath);
      const fileName = path.basename(filePath);
      const mime = refClip.mimeType || (fileName.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg');

      if (engine.provider === 'elevenlabs') {
        const base = (engine.apiUrl.trim() || 'https://api.elevenlabs.io').replace(/\/+$/, '');
        const form = new FormData();
        form.append('name', `UC-${pack.id}`);
        form.append('description', pack.description || pack.name);
        form.append('files', new Blob([fileBuf], { type: mime }), fileName);
        const resp = await fetch(`${base}/v1/voices/add`, {
          method: 'POST',
          headers: { 'xi-api-key': engine.apiKey },
          body: form,
        });
        if (resp.ok) {
          const data = (await resp.json()) as { voice_id?: string };
          if (data.voice_id) {
            pack.externalVoiceId = data.voice_id;
            pack.updatedAt = Date.now();
            persistStore();
            return data.voice_id;
          }
        } else if (isQuotaOrBillingError('', resp.status)) {
          voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
        }
      } else if (engine.provider === 'fish_audio') {
        const form = new FormData();
        form.append('visibility', 'private');
        form.append('type', 'tts');
        form.append('train_mode', 'fast');
        form.append('title', `UC-${pack.id}`);
        form.append('voices', new Blob([fileBuf], { type: mime }), fileName);
        if (pack.referenceTranscript) {
          form.append('texts', pack.referenceTranscript);
        }
        const resp = await fetch('https://api.fish.audio/model', {
          method: 'POST',
          headers: { Authorization: `Bearer ${engine.apiKey}` },
          body: form,
        });
        if (resp.ok) {
          const data = (await resp.json()) as { _id?: string; id?: string };
          const modelId = data._id || data.id;
          if (modelId) {
            pack.externalVoiceId = modelId;
            pack.updatedAt = Date.now();
            persistStore();
            return modelId;
          }
        } else if (isQuotaOrBillingError('', resp.status)) {
          voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
        }
      }
    } catch (err) {
      if (isQuotaOrBillingError(err)) {
        voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
      }
      console.warn('[voice-clone] Auto-cloning reference audio failed:', err);
    }
    return null;
  }

  // Sliding 60s window for per-minute auto-reply rate limiting per (profileId::userId)
  const autoReplyWindowMap = new Map<string, number[]>();

  let autoReplyMigrated = false;
  function loadStore(): ConciergeStore {
    const fallbackBot = defaultBotConfig();
    const fallbackVoiceClone = defaultVoiceCloneConfig();
    try {
      const candidatePaths = [STORE_PATH, STORE_BACKUP_PATH];
      for (const filePath of candidatePaths) {
        if (!fs.existsSync(filePath)) continue;
        try {
          const raw = fs.readFileSync(filePath, 'utf8');
          if (!raw.trim()) continue;
          const parsed = JSON.parse(raw) as Partial<ConciergeStore>;
        const rawBot =
          parsed.botConfig && typeof parsed.botConfig === 'object' ? parsed.botConfig : undefined;
        const rawVoiceClone =
          parsed.voiceCloneConfig && typeof parsed.voiceCloneConfig === 'object'
            ? parsed.voiceCloneConfig
            : undefined;
        const legacyThreads =
          parsed.threads && typeof parsed.threads === 'object' ? parsed.threads : {};
        const loadedUserThreads: Record<string, StoredCompanionChatSession> =
          parsed.userThreads && typeof parsed.userThreads === 'object'
            ? { ...parsed.userThreads }
            : {};

        // Seamless migration: populate userThreads from legacy per-profile threads if not already present
        for (const [pid, th] of Object.entries(legacyThreads)) {
          if (!th || !Array.isArray(th.messages) || th.messages.length === 0) continue;
          const uid = th.userMeta?.userId || `legacy-${pid}`;
          const key = makeSessionKey(pid, uid);
          if (!loadedUserThreads[key]) {
            const firstTs = th.messages[0]?.ts || th.updatedAt || Date.now();
            const lastUserMsg = [...th.messages].reverse().find((m) => m.sender === 'user');
            loadedUserThreads[key] = {
              sessionKey: key,
              profileId: pid,
              userId: uid,
              messages: th.messages,
              userCount: th.userCount || 0,
              firstMessageAt: firstTs,
              updatedAt: th.updatedAt || Date.now(),
              lastUserMessageAt: lastUserMsg?.ts,
              userMeta: th.userMeta,
            };
          }
        }

        return {
          adminPasscodeHash:
            typeof parsed.adminPasscodeHash === 'string' ? parsed.adminPasscodeHash : null,
          adminSessionSecret:
            typeof parsed.adminSessionSecret === 'string' ? parsed.adminSessionSecret : null,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          threads: legacyThreads,
          userThreads: loadedUserThreads,
          clearedThreads:
            parsed.clearedThreads && typeof parsed.clearedThreads === 'object'
              ? parsed.clearedThreads
              : {},
          clearedUserThreads:
            parsed.clearedUserThreads && typeof parsed.clearedUserThreads === 'object'
              ? parsed.clearedUserThreads
              : {},
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          blockedIps: Array.isArray(parsed.blockedIps)
            ? parsed.blockedIps.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [],
          telegramSubmissions: Array.isArray(parsed.telegramSubmissions)
            ? parsed.telegramSubmissions
            : [],
          companionOverrides:
            parsed.companionOverrides && typeof parsed.companionOverrides === 'object'
              ? parsed.companionOverrides
              : {},
          customCompanions:
            (parsed as Partial<ConciergeStore>).customCompanions &&
            typeof (parsed as Partial<ConciergeStore>).customCompanions === 'object'
              ? ((parsed as Partial<ConciergeStore>).customCompanions as Record<string, CustomCompanionRecord>)
              : {},
          voicePacks:
            parsed.voicePacks && typeof parsed.voicePacks === 'object' ? parsed.voicePacks : {},
          seededVoicePacksInitialized: Boolean(parsed.seededVoicePacksInitialized),
          seededUniqueChineseVoicesV3: Boolean(
            (parsed as Partial<ConciergeStore>).seededUniqueChineseVoicesV3
          ),
          voiceCloneConfig: rawVoiceClone
            ? {
                enabled: Boolean(rawVoiceClone.enabled),
                provider:
                  rawVoiceClone.provider === 'elevenlabs' ||
                  rawVoiceClone.provider === 'openai_compat' ||
                  rawVoiceClone.provider === 'custom_http'
                    ? rawVoiceClone.provider
                    : 'fish_audio',
                apiUrl: typeof rawVoiceClone.apiUrl === 'string' ? rawVoiceClone.apiUrl : '',
                apiKey: typeof rawVoiceClone.apiKey === 'string' ? rawVoiceClone.apiKey : '',
                model: typeof rawVoiceClone.model === 'string' ? rawVoiceClone.model : '',
              }
            : fallbackVoiceClone,
          botConfig: rawBot
            ? {
                enabled: typeof rawBot.enabled === 'boolean' ? rawBot.enabled : fallbackBot.enabled,
                endpoint: typeof rawBot.endpoint === 'string' ? rawBot.endpoint : fallbackBot.endpoint,
                apiKey: typeof rawBot.apiKey === 'string' ? rawBot.apiKey : fallbackBot.apiKey,
                model: typeof rawBot.model === 'string' ? rawBot.model : '',
                lastStatus: rawBot.lastStatus ?? 'untested',
                lastError: typeof rawBot.lastError === 'string' ? rawBot.lastError : undefined,
                lastCheckedAt:
                  typeof rawBot.lastCheckedAt === 'number' ? rawBot.lastCheckedAt : undefined,
              }
            : fallbackBot,
          autoReplySettings: (() => {
            const loaded = sanitizeAutoReplySettings(
              parsed.autoReplySettings && typeof parsed.autoReplySettings === 'object'
                ? parsed.autoReplySettings
                : undefined
            );
            if (
              loaded.minDelaySec === 30 &&
              loaded.maxDelaySec === 55 &&
              loaded.maxRepliesPerMinute === 2
            ) {
              autoReplyMigrated = true;
              return {
                ...loaded,
                minDelaySec: 8,
                maxDelaySec: 12,
                maxRepliesPerMinute: 6,
                maxRepliesPerSession: Math.max(24, loaded.maxRepliesPerSession),
                updatedAt: Date.now(),
              };
            }
            return loaded;
          })(),
          supportConfig: (() => {
            const rawSup = (parsed as Partial<ConciergeStore>).supportConfig;
            if (rawSup && typeof rawSup === 'object') {
              return sanitizeSupportConfig(rawSup);
            }
            return defaultSupportConfig();
          })(),
          visitStats: (() => {
            const rawVisits = (parsed as Partial<ConciergeStore>).visitStats;
            const userSum = Object.values(parsed.users && typeof parsed.users === 'object' ? parsed.users : {}).reduce(
              (acc, u) => acc + Math.max(0, Number((u as StoredUserRecord)?.pageViews) || 0),
              0
            );
            if (rawVisits && typeof rawVisits === 'object') {
              const daily: Record<string, StoredVisitDay> = {};
              if (rawVisits.daily && typeof rawVisits.daily === 'object') {
                for (const [k, v] of Object.entries(rawVisits.daily)) {
                  if (v && typeof v === 'object') {
                    daily[k] = {
                      pageViews: Math.max(0, Number(v.pageViews) || 0),
                      visitorIds: Array.isArray(v.visitorIds)
                        ? v.visitorIds.filter((x): x is string => typeof x === 'string')
                        : [],
                    };
                  }
                }
              }
              return {
                totalPageViews: Math.max(userSum, Number(rawVisits.totalPageViews) || 0),
                daily,
              };
            }
            return {
              totalPageViews: userSum,
              daily: {},
            };
          })(),
        };
        } catch (parseErr) {
          console.error(`[store] Failed to read ${filePath}:`, parseErr);
        }
      }
    } catch (err) {
      console.error('[store] loadStore failed:', err);
    }
    return {
      adminPasscodeHash: null,
      adminSessionSecret: null,
      orders: [],
      threads: {},
      userThreads: {},
      clearedThreads: {},
      clearedUserThreads: {},
      users: {},
      blockedIps: [],
      telegramSubmissions: [],
      companionOverrides: {},
      customCompanions: {},
      voicePacks: {},
      seededVoicePacksInitialized: false,
      seededUniqueChineseVoicesV3: false,
      voiceCloneConfig: fallbackVoiceClone,
      botConfig: fallbackBot,
      autoReplySettings: defaultAutoReplySettings(),
      supportConfig: defaultSupportConfig(),
      visitStats: { totalPageViews: 0, daily: {} },
    };
  }

  let store: ConciergeStore = loadStore();
  // Auto-recover any legacy batch-blocked visitors and clear shared IP blocks so no real visitor or chat is ever lost
  let recoveredAutoBlocked = false;
  if (Array.isArray(store.blockedIps) && store.blockedIps.length > 0) {
    store.blockedIps = [];
    recoveredAutoBlocked = true;
  }
  for (const u of Object.values(store.users ?? {})) {
    if (
      u &&
      u.isBlocked &&
      (!u.blockedReason ||
        u.blockedReason.includes('经平台筛选') ||
        u.customerQuality === 'useless')
    ) {
      u.isBlocked = false;
      u.blockedAt = undefined;
      u.blockedReason = undefined;
      u.blockIp = false;
      if (u.customerQuality === 'useless') {
        u.customerQuality = 'normal';
      }
      u.isValidUser = computeIsValidUser(u);
      recoveredAutoBlocked = true;
    }
  }
  if (seedUploadedEnglishVoicesIfNeeded(store) || autoReplyMigrated || recoveredAutoBlocked) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // ignore on read-only FS
    }
  }

  function getSupportTelegramHandle(entry: StoredSupportEntryKey = 'default'): string {
    const specific = store.supportConfig?.entryHandles?.[entry]?.trim();
    if (specific) return specific;
    const def = store.supportConfig?.entryHandles?.default?.trim();
    if (def) return def;
    return (store.supportConfig?.telegramHandle || '@Wendy990031').trim() || '@Wendy990031';
  }

  function getSupportWhatsapp(): string {
    return (store.supportConfig?.whatsapp || '').trim();
  }

  function getSortedCustomCompanions(): CustomCompanionRecord[] {
    return Object.values(store.customCompanions ?? {}).sort((a, b) => b.createdAt - a.createdAt);
  }

  function saveCompanionImageFromInput(profileId: string, rawInput: string, tag: string): string | undefined {
    const trimmed = rawInput.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/') || /^https?:\/\//i.test(trimmed)) {
      return cleanSafeImageUrl(trimmed);
    }
    const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([\s\S]+)$/i.exec(trimmed);
    if (!match) return undefined;
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const cleanedB64 = match[2].replace(/\s+/g, '');
    const buf = Buffer.from(cleanedB64, 'base64');
    if (buf.length === 0 || buf.length > 6 * 1024 * 1024) return undefined;
    const safePid = profileId.replace(/[^a-zA-Z0-9_-]/g, '') || 'comp';
    const filename = `${safePid}-${tag}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${ext}`;
    const filePath = path.resolve(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, buf);
    return `/uploads/${filename}`;
  }

  function recordVisitPageView(userId: string, delta: number) {
    if (!Number.isFinite(delta) || delta <= 0) return;
    const inc = Math.min(5, Math.round(delta));
    store.visitStats = store.visitStats ?? { totalPageViews: 0, daily: {} };
    store.visitStats.totalPageViews = Math.max(0, (store.visitStats.totalPageViews || 0) + inc);
    const todayKey = getUsDateKey();
    const dayEntry = store.visitStats.daily[todayKey] ?? { pageViews: 0, visitorIds: [] };
    dayEntry.pageViews += inc;
    if (userId && !dayEntry.visitorIds.includes(userId)) {
      dayEntry.visitorIds.push(userId);
    }
    store.visitStats.daily[todayKey] = dayEntry;
    // Prune older daily buckets beyond 60 days to keep store compact
    const keys = Object.keys(store.visitStats.daily).sort();
    while (keys.length > 60) {
      const oldest = keys.shift();
      if (oldest) delete store.visitStats.daily[oldest];
    }
  }

  function isClientBlocked(
    userId?: string,
    _clientIp?: string
  ): { blocked: boolean; reason?: string } {
    // Only check explicit per-user manual block; never block shared carrier/Wi-Fi IPs
    if (userId && store.users[userId]?.isBlocked) {
      return {
        blocked: true,
        reason: store.users[userId].blockedReason || '您的访问权限已被管理员关闭。',
      };
    }
    return { blocked: false };
  }

  function persistStore() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const serialized = JSON.stringify(store, null, 2);
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, serialized, 'utf8');
      if (fs.existsSync(STORE_PATH)) {
        try {
          fs.copyFileSync(STORE_PATH, STORE_BACKUP_PATH);
        } catch {
          // ignore backup error
        }
      }
      fs.renameSync(tmpPath, STORE_PATH);
    } catch (err) {
      console.error('[store] persistStore failed:', err);
    }
  }

  function hashPasscode(passcode: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  function verifyScryptPasscode(passcode: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    const derivedBuf = crypto.scryptSync(passcode, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  }

  function verifyPlainEqual(a: string, b: string): boolean {
    const aBuf = Buffer.from(a, 'utf8');
    const bBuf = Buffer.from(b, 'utf8');
    if (aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  }

  function getEnvAdminPasscode(): string {
    return (process.env.ADMIN_PASSCODE || '').trim();
  }

  const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

  function getSessionSecret(): string {
    if (!store.adminSessionSecret) {
      store.adminSessionSecret = crypto.randomBytes(32).toString('hex');
      persistStore();
    }
    return store.adminSessionSecret;
  }

  function issueAdminToken(): string {
    const exp = Date.now() + SESSION_TTL_MS;
    const nonce = crypto.randomBytes(16).toString('hex');
    const payload = `${exp}.${nonce}`;
    const sig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payload)
      .digest('hex');
    return `${payload}.${sig}`;
  }

  function verifyAdminToken(token: string): boolean {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [expStr, nonce, sigHex] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Date.now() || !nonce || !sigHex) return false;
    const expectedHex = crypto
      .createHmac('sha256', getSessionSecret())
      .update(`${expStr}.${nonce}`)
      .digest('hex');
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function requireAdminAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Admin session expired.' });
      return;
    }
    next();
  }

  function cleanStr(val: unknown, maxLen = 240, fallback = ''): string {
    if (typeof val !== 'string') return fallback;
    return val.trim().slice(0, maxLen);
  }

  function cleanPrice(val: unknown, fallback = 180): number {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 1 || n > 100000) return fallback;
    return Math.round(n);
  }

  function cleanSafeImageUrl(val: unknown): string | undefined {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim().slice(0, 500);
    if (
      trimmed.startsWith('/assets/') ||
      trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://')
    ) {
      return trimmed;
    }
    return undefined;
  }

  function normalizeServerTelegram(raw: string): string {
    const cleaned = raw
      .trim()
      .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
      .replace(/\/.*$/, '')
      .replace(/\s+/g, '');
    if (!cleaned) return '';
    if (/^\+?\d{7,15}$/.test(cleaned)) {
      return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
    }
    return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
  }

  function isValidServerTelegram(normalized: string): boolean {
    if (!normalized) return false;
    return /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(normalized) || /^\+\d{7,15}$/.test(normalized);
  }

  function upsertTelegramSubmission(params: {
    userId: string;
    telegramHandle?: string;
    whatsapp?: string;
    supportMessage: string;
    hasMessagedSupport: boolean;
    targetProfileId?: string;
    targetProfileName?: string;
    source: 'login' | 'application' | 'chat';
  }): TelegramSubmissionRecord {
    const now = Date.now();
    const cleanTg = params.telegramHandle ? cleanStr(params.telegramHandle, 64) : '';
    const lowerHandle = cleanTg.toLowerCase();
    const cleanWhatsapp = params.whatsapp ? cleanStr(params.whatsapp, 48) : undefined;
    const lowerWa = (cleanWhatsapp || '').toLowerCase();
    const existingIdx = store.telegramSubmissions.findIndex((s) => {
      if (s.userId !== params.userId) return false;
      if (lowerHandle && s.telegramHandle.toLowerCase() === lowerHandle) return true;
      if (!lowerHandle && lowerWa && (s.whatsapp || '').toLowerCase() === lowerWa) return true;
      if (lowerHandle && !s.telegramHandle && lowerWa && (s.whatsapp || '').toLowerCase() === lowerWa) {
        return true;
      }
      return false;
    });
    const existing = existingIdx >= 0 ? store.telegramSubmissions[existingIdx] : null;
    const record: TelegramSubmissionRecord = {
      submissionId:
        existing?.submissionId || `tgsub-${now}-${crypto.randomBytes(2).toString('hex')}`,
      userId: params.userId,
      telegramHandle: cleanTg || existing?.telegramHandle || '',
      whatsapp: cleanWhatsapp || existing?.whatsapp,
      supportMessage: params.supportMessage || existing?.supportMessage || '',
      hasMessagedSupport: params.hasMessagedSupport || Boolean(existing?.hasMessagedSupport),
      canLogin: Boolean(cleanTg || existing?.telegramHandle),
      verifiedByAdmin: existing?.verifiedByAdmin ?? false,
      targetProfileId: params.targetProfileId ?? existing?.targetProfileId,
      targetProfileName: params.targetProfileName ?? existing?.targetProfileName,
      source: params.source,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (existingIdx >= 0) {
      store.telegramSubmissions.splice(existingIdx, 1);
    }
    store.telegramSubmissions = [record, ...store.telegramSubmissions].slice(0, 2000);
    return record;
  }

  function saveUploadedUserPhoto(userId: string, photoDataUrl: string): string | undefined {
    const trimmed = photoDataUrl.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/uploads/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return cleanSafeImageUrl(trimmed);
    }
    const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([\s\S]+)$/i.exec(trimmed);
    if (!match) return undefined;
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const cleanedB64 = match[2].replace(/\s+/g, '');
    const buf = Buffer.from(cleanedB64, 'base64');
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) return undefined;
    const filename = `verify-${userId.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${ext}`;
    const filePath = path.resolve(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, buf);
    return `/uploads/${filename}`;
  }

  const GENERIC_DEVICE_MODELS = new Set([
    '',
    'web device',
    'apple mac',
    'windows 10/11 pc',
    'windows pc',
    'linux device',
    'android phone',
    'apple iphone',
    'apple ipad',
    'unknown',
  ]);

  function normalizeDeviceFamilyKey(model?: string): string {
    return (model || '')
      .trim()
      .toLowerCase()
      .replace(/\s*·\s*(ios|ipados|android)\s+[\d._]+$/i, '')
      .trim();
  }

  function isGenericDeviceModel(model?: string): boolean {
    return GENERIC_DEVICE_MODELS.has((model || '').trim().toLowerCase());
  }

  function hasConflictingUserContacts(
    a: { telegramHandle?: string; whatsapp?: string; email?: string },
    b: { telegramHandle?: string; whatsapp?: string; email?: string }
  ): boolean {
    const tgA = (a.telegramHandle || '').trim().toLowerCase();
    const tgB = (b.telegramHandle || '').trim().toLowerCase();
    if (tgA && tgB && tgA !== tgB) return true;
    const waA = (a.whatsapp || '').replace(/[^\d+]/g, '');
    const waB = (b.whatsapp || '').replace(/[^\d+]/g, '');
    if (waA.length >= 6 && waB.length >= 6 && waA !== waB) return true;
    const emA = (a.email || '').trim().toLowerCase();
    const emB = (b.email || '').trim().toLowerCase();
    if (emA && emB && emA.includes('@') && emB.includes('@') && emA !== emB) return true;
    return false;
  }

  function isSameDeviceProfile(
    incoming: { deviceModel?: string; deviceLabel?: string; timeZone?: string },
    existing: { deviceModel?: string; deviceLabel?: string; timeZone?: string }
  ): boolean {
    const mIn = (incoming.deviceModel || '').trim().toLowerCase();
    const mEx = (existing.deviceModel || '').trim().toLowerCase();
    if (!mIn || !mEx) return false;
    const famIn = normalizeDeviceFamilyKey(mIn);
    const famEx = normalizeDeviceFamilyKey(mEx);
    const modelMatches =
      mIn === mEx || (Boolean(famIn) && famIn === famEx && !isGenericDeviceModel(famIn));
    if (!modelMatches) return false;
    if (!isGenericDeviceModel(mIn) && !isGenericDeviceModel(mEx)) {
      return !incoming.timeZone || !existing.timeZone || incoming.timeZone === existing.timeZone;
    }
    const lblIn = (incoming.deviceLabel || '').trim().toLowerCase();
    const lblEx = (existing.deviceLabel || '').trim().toLowerCase();
    if (!lblIn || !lblEx || lblIn !== lblEx) return false;
    return !incoming.timeZone || !existing.timeZone || incoming.timeZone === existing.timeZone;
  }

  function userRichnessScore(u: StoredUserRecord): number {
    let score = 0;
    if (u.isBlocked) score += 100000;
    if (u.isCertifiedMember) score += 5000;
    if (u.verificationStatus === 'approved') score += 4000;
    if (u.verificationPhotoUrl) score += 1000;
    if (u.telegramHandle || u.whatsapp) score += 500;
    if (u.email) score += 300;
    score += Math.min(400, (u.messagesSent || 0) * 10);
    score += Math.min(100, (u.ordersCount || 0) * 20);
    return score;
  }

  function mergeDuplicateUserInto(canonicalId: string, duplicateId: string): boolean {
    if (!canonicalId || !duplicateId || canonicalId === duplicateId) return false;
    const dup = store.users[duplicateId];
    const canon = store.users[canonicalId];
    const hasDupThread = Object.values(store.userThreads).some((s) => s.userId === duplicateId);
    if (!dup && !hasDupThread) return false;
    if (!canon && dup) {
      store.users[canonicalId] = { ...dup, userId: canonicalId };
      delete store.users[duplicateId];
    } else if (canon && dup) {
      const mergedChatted = Array.from(
        new Set([...(canon.chattedProfiles ?? []), ...(dup.chattedProfiles ?? [])])
      ).slice(0, 20);
      const mergedUnlocked = Array.from(
        new Set([...(canon.unlockedCompanionIds ?? []), ...(dup.unlockedCompanionIds ?? [])])
      );
      const nextName =
        canon.verifiedRealName ||
        (canon.name && canon.name !== 'Guest Member' ? canon.name : '') ||
        dup.verifiedRealName ||
        (dup.name && dup.name !== 'Guest Member' ? dup.name : '') ||
        canon.name;
      const mergedCanon: StoredUserRecord = {
        ...dup,
        ...canon,
        userId: canonicalId,
        name: nextName || 'Guest Member',
        verifiedRealName: canon.verifiedRealName || dup.verifiedRealName,
        email: canon.email || dup.email,
        telegramHandle: canon.telegramHandle || dup.telegramHandle,
        whatsapp: canon.whatsapp || dup.whatsapp,
        loginProvider: canon.loginProvider || dup.loginProvider,
        avatarUrl:
          canon.verificationPhotoUrl ||
          canon.avatarUrl ||
          dup.verificationPhotoUrl ||
          dup.avatarUrl,
        verificationPhotoUrl: canon.verificationPhotoUrl || dup.verificationPhotoUrl,
        telegramMessagedSupport: Boolean(canon.telegramMessagedSupport || dup.telegramMessagedSupport),
        telegramSupportMessage: canon.telegramSupportMessage || dup.telegramSupportMessage,
        telegramVerifiedByAdmin: Boolean(canon.telegramVerifiedByAdmin || dup.telegramVerifiedByAdmin),
        telegramSubmittedAt: canon.telegramSubmittedAt || dup.telegramSubmittedAt,
        city: canon.city || dup.city,
        lang: canon.lang || dup.lang,
        lastIp: canon.lastIp || dup.lastIp,
        geoCountry: canon.geoCountry || dup.geoCountry,
        geoCountryCode: canon.geoCountryCode || dup.geoCountryCode,
        geoRegion: canon.geoRegion || dup.geoRegion,
        geoCity: canon.geoCity || dup.geoCity,
        geoLocation: canon.geoLocation || dup.geoLocation,
        timeZone: canon.timeZone || dup.timeZone,
        deviceLabel: canon.deviceLabel || dup.deviceLabel,
        deviceModel: canon.deviceModel || dup.deviceModel,
        chattedProfiles: mergedChatted,
        maxChatCompanions: Math.max(canon.maxChatCompanions ?? 1, dup.maxChatCompanions ?? 1),
        vipUnlimited: Boolean(canon.vipUnlimited || dup.vipUnlimited),
        unlockedCompanionIds: mergedUnlocked,
        isPhotoVerified: Boolean(canon.isPhotoVerified || dup.isPhotoVerified),
        isCertifiedMember: Boolean(canon.isCertifiedMember || dup.isCertifiedMember),
        isBlocked: Boolean(canon.isBlocked || dup.isBlocked),
        blockedReason: canon.blockedReason || dup.blockedReason,
        verificationStatus:
          canon.verificationStatus === 'approved' || dup.verificationStatus === 'approved'
            ? 'approved'
            : canon.verificationStatus && canon.verificationStatus !== 'unverified'
              ? canon.verificationStatus
              : dup.verificationStatus,
        verificationNote: canon.verificationNote || dup.verificationNote,
        messagesSent: Math.max(canon.messagesSent || 0, 0) + Math.max(dup.messagesSent || 0, 0),
        ordersCount: Math.max(canon.ordersCount || 0, 0) + Math.max(dup.ordersCount || 0, 0),
        totalSpent: Math.max(0, (canon.totalSpent || 0) + (dup.totalSpent || 0)),
        pageViews: Math.max(0, (canon.pageViews || 0) + (dup.pageViews || 0)),
        lastChatAt:
          Math.max(canon.lastChatAt ?? 0, dup.lastChatAt ?? 0) > 0
            ? Math.max(canon.lastChatAt ?? 0, dup.lastChatAt ?? 0)
            : undefined,
        lastActiveAt: Math.max(canon.lastActiveAt || 0, dup.lastActiveAt || 0),
        createdAt: Math.min(canon.createdAt || Date.now(), dup.createdAt || Date.now()),
        isValidUser: false,
      };
      mergedCanon.isValidUser = computeIsValidUser(mergedCanon);
      store.users[canonicalId] = mergedCanon;
      delete store.users[duplicateId];
    }

    for (const [sKey, sess] of Object.entries(store.userThreads)) {
      if (sess.userId !== duplicateId) continue;
      delete store.userThreads[sKey];
      const targetKey = makeSessionKey(sess.profileId, canonicalId);
      const existing = store.userThreads[targetKey];
      if (!existing) {
        store.userThreads[targetKey] = {
          ...sess,
          sessionKey: targetKey,
          userId: canonicalId,
          userMeta: sess.userMeta ? { ...sess.userMeta, userId: canonicalId } : undefined,
        };
      } else {
        const msgMap = new Map<string, StoredChatMessage>();
        for (const m of existing.messages) msgMap.set(m.id, m);
        for (const m of sess.messages) {
          if (!msgMap.has(m.id)) msgMap.set(m.id, m);
        }
        const mergedMsgs = Array.from(msgMap.values())
          .sort((a, b) => a.ts - b.ts)
          .slice(-500);
        const realUserMsgs = mergedMsgs.filter((m) => m.sender === 'user');
        store.userThreads[targetKey] = {
          ...existing,
          sessionKey: targetKey,
          userId: canonicalId,
          messages: mergedMsgs,
          userCount: Math.max(existing.userCount, sess.userCount, realUserMsgs.length),
          firstMessageAt: Math.min(
            existing.firstMessageAt || Date.now(),
            sess.firstMessageAt || Date.now()
          ),
          updatedAt: Math.max(existing.updatedAt || 0, sess.updatedAt || 0),
          lastUserMessageAt:
            Math.max(existing.lastUserMessageAt ?? 0, sess.lastUserMessageAt ?? 0) || undefined,
          userMeta: {
            ...(sess.userMeta ?? {}),
            ...(existing.userMeta ?? {}),
            userId: canonicalId,
          },
        };
      }
    }

    for (const ord of store.orders) {
      if (ord.userId === duplicateId) {
        ord.userId = canonicalId;
      }
    }

    const seenSubKeys = new Set<string>();
    const nextSubs: TelegramSubmissionRecord[] = [];
    for (const sub of store.telegramSubmissions) {
      const updatedSub = sub.userId === duplicateId ? { ...sub, userId: canonicalId } : sub;
      const dedupKey = `${updatedSub.userId}::${updatedSub.telegramHandle.toLowerCase()}::${(updatedSub.whatsapp || '').toLowerCase()}`;
      if (!seenSubKeys.has(dedupKey)) {
        seenSubKeys.add(dedupKey);
        nextSubs.push(updatedSub);
      }
    }
    store.telegramSubmissions = nextSubs;

    if (store.visitStats?.daily) {
      for (const bucket of Object.values(store.visitStats.daily)) {
        if (Array.isArray(bucket.visitorIds) && bucket.visitorIds.includes(duplicateId)) {
          bucket.visitorIds = Array.from(
            new Set(bucket.visitorIds.map((id) => (id === duplicateId ? canonicalId : id)))
          );
        }
      }
    }

    if (store.users[canonicalId]) {
      let realMsgs = 0;
      const profileSet = new Set<string>(store.users[canonicalId].chattedProfiles ?? []);
      for (const s of Object.values(store.userThreads)) {
        if (s.userId === canonicalId) {
          const uCount = s.messages.filter((m) => m.sender === 'user').length;
          if (uCount > 0) profileSet.add(s.profileId);
          realMsgs += uCount;
        }
      }
      store.users[canonicalId].messagesSent = Math.max(
        store.users[canonicalId].messagesSent,
        realMsgs
      );
      store.users[canonicalId].chattedProfiles = Array.from(profileSet).slice(0, 20);
      store.users[canonicalId].isValidUser = computeIsValidUser(store.users[canonicalId]);
      syncUserMetaAcrossThreads(canonicalId, store.users[canonicalId]);
    }
    return true;
  }

  function userHasPersonalOrChatState(u?: StoredUserRecord): boolean {
    if (!u) return false;
    if (
      (u.telegramHandle && u.telegramHandle.trim()) ||
      (u.whatsapp && u.whatsapp.trim()) ||
      (u.email && u.email.trim()) ||
      (u.verifiedRealName && u.verifiedRealName.trim()) ||
      (u.verificationPhotoUrl && u.verificationPhotoUrl.trim()) ||
      (u.messagesSent || 0) > 0
    ) {
      return true;
    }
    for (const s of Object.values(store.userThreads)) {
      if (s.userId === u.userId && s.messages.some((m) => m.sender === 'user')) {
        return true;
      }
    }
    return false;
  }

  function resolveCanonicalUserId(params: {
    rawUserId: string;
    clientIp?: string;
    deviceModel?: string;
    deviceLabel?: string;
    timeZone?: string;
    telegramHandle?: string;
    whatsapp?: string;
  }): { userId: string; merged: boolean } {
    const cleanRaw = cleanStr(params.rawUserId, 64);
    if (!cleanRaw || !/^[a-zA-Z0-9_-]+$/.test(cleanRaw) || cleanRaw.startsWith('anon-')) {
      return { userId: cleanRaw, merged: false };
    }
    const rawUser = store.users[cleanRaw];
    // Once a browser session/account has sent messages or submitted personal contact info,
    // keep it strictly isolated to its own userId (never merge or overwrite from IP/device/handle guesses).
    if (rawUser && userHasPersonalOrChatState(rawUser)) {
      return { userId: cleanRaw, merged: false };
    }
    const reqHasContact = Boolean(
      (params.telegramHandle || '').trim() ||
        (params.whatsapp || '').replace(/[^\d+]/g, '').length >= 5 ||
        rawUser?.email
    );
    if (reqHasContact) {
      return { userId: cleanRaw, merged: false };
    }

    const ip = (params.clientIp || rawUser?.lastIp || '').trim();
    const model = params.deviceModel || rawUser?.deviceModel || '';
    const label = params.deviceLabel || rawUser?.deviceLabel || '';
    const tz = params.timeZone || rawUser?.timeZone || '';

    // Only deduplicate purely idle, zero-message, un-contacted browse-only records on the same IP + exact device.
    const candidates: StoredUserRecord[] = [];
    for (const cand of Object.values(store.users)) {
      if (cand.userId === cleanRaw) continue;
      if (userHasPersonalOrChatState(cand)) continue;
      const deviceIpMatch =
        isPublicRoutableIp(ip) &&
        cand.lastIp === ip &&
        isSameDeviceProfile({ deviceModel: model, deviceLabel: label, timeZone: tz }, cand);
      if (deviceIpMatch) {
        candidates.push(cand);
      }
    }

    if (candidates.length === 0) {
      return { userId: cleanRaw, merged: false };
    }

    const pool = rawUser ? [rawUser, ...candidates] : candidates;
    pool.sort((a, b) => {
      const scoreDiff = userRichnessScore(b) - userRichnessScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    const best = pool[0];
    let mergedAny = false;
    for (const other of pool.slice(1)) {
      if (mergeDuplicateUserInto(best.userId, other.userId)) {
        mergedAny = true;
      }
    }
    if (!rawUser && best.userId !== cleanRaw) {
      if (mergeDuplicateUserInto(best.userId, cleanRaw)) {
        mergedAny = true;
      }
    }
    return { userId: best.userId, merged: mergedAny || best.userId !== cleanRaw };
  }

  function consolidateDuplicateDeviceUsers(): boolean {
    const byIp = new Map<string, StoredUserRecord[]>();
    for (const u of Object.values(store.users)) {
      if (!u.lastIp || !isPublicRoutableIp(u.lastIp)) continue;
      if (userHasPersonalOrChatState(u)) continue;
      const list = byIp.get(u.lastIp) ?? [];
      list.push(u);
      byIp.set(u.lastIp, list);
    }
    let changed = false;
    for (const group of byIp.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => {
        const scoreDiff = userRichnessScore(b) - userRichnessScore(a);
        if (scoreDiff !== 0) return scoreDiff;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
      const survivors: StoredUserRecord[] = [];
      for (const u of group) {
        if (!store.users[u.userId] || userHasPersonalOrChatState(u)) continue;
        const match = survivors.find(
          (canon) =>
            !hasConflictingUserContacts(canon, u) &&
            isSameDeviceProfile(
              { deviceModel: u.deviceModel, deviceLabel: u.deviceLabel, timeZone: u.timeZone },
              canon
            )
        );
        if (match) {
          if (mergeDuplicateUserInto(match.userId, u.userId)) {
            changed = true;
          }
        } else {
          survivors.push(u);
        }
      }
    }
    return changed;
  }

  if (consolidateDuplicateDeviceUsers()) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // ignore on read-only FS
    }
  }

  function upsertUserRecord(
    userIdRaw: string,
    patch: {
      name?: string;
      email?: string;
      telegramHandle?: string;
      whatsapp?: string;
      loginProvider?: 'google' | 'telegram' | 'email';
      avatarUrl?: string;
      verificationPhotoUrl?: string;
      telegramMessagedSupport?: boolean;
      telegramSupportMessage?: string;
      telegramVerifiedByAdmin?: boolean;
      telegramSubmittedAt?: number;
      city?: string;
      lang?: string;
      lastIp?: string;
      geoCountry?: string;
      geoCountryCode?: string;
      geoRegion?: string;
      geoCity?: string;
      geoLocation?: string;
      timeZone?: string;
      deviceLabel?: string;
      deviceModel?: string;
      chattedProfileId?: string;
      unlockedCompanionId?: string;
      lastChatAt?: number;
      isPhotoVerified?: boolean;
      isCertifiedMember?: boolean;
      messagesSent?: number;
      pageViewsDelta?: number;
      orderDelta?: number;
      spentDelta?: number;
    }
  ): StoredUserRecord {
    const userId = cleanStr(userIdRaw, 64, `u-${Date.now()}`);
    const now = Date.now();
    const existing: StoredUserRecord = store.users[userId] ?? {
      userId,
      name: 'Guest Member',
      isPhotoVerified: false,
      isCertifiedMember: false,
      maxChatCompanions: 1,
      vipUnlimited: false,
      unlockedCompanionIds: [],
      messagesSent: 0,
      ordersCount: 0,
      totalSpent: 0,
      pageViews: 0,
      lastActiveAt: now,
      createdAt: now,
      isValidUser: false,
    };

    const nextEmail = patch.email ? cleanStr(patch.email, 120) : existing.email;
    const nextTg = patch.telegramHandle
      ? cleanStr(patch.telegramHandle, 64)
      : existing.telegramHandle;
    const nextWhatsapp = patch.whatsapp
      ? cleanStr(patch.whatsapp, 48)
      : existing.whatsapp;
    const nextProvider = patch.loginProvider ?? existing.loginProvider;
    const nextVerifyPhoto = patch.verificationPhotoUrl
      ? cleanSafeImageUrl(patch.verificationPhotoUrl)
      : existing.verificationPhotoUrl;
    const nextAvatar =
      (patch.avatarUrl ? cleanSafeImageUrl(patch.avatarUrl) : undefined) ||
      nextVerifyPhoto ||
      existing.avatarUrl ||
      existing.verificationPhotoUrl;
    const nextName =
      patch.name && patch.name !== 'Guest Member'
        ? cleanStr(patch.name, 80)
        : existing.verifiedRealName
          ? existing.name
          : existing.name && existing.name !== 'Guest Member'
            ? existing.name
            : nextTg || nextWhatsapp || (nextEmail ? nextEmail.split('@')[0] : existing.name);
    const nextChattedProfiles = patch.chattedProfileId
      ? Array.from(new Set([...(existing.chattedProfiles ?? []), patch.chattedProfileId])).slice(0, 20)
      : existing.chattedProfiles;

    const currentMax = Math.max(1, Number(existing.maxChatCompanions) || 1);
    const isUnlimited = Boolean(existing.vipUnlimited);
    const candidateCompanionId = cleanStr(patch.unlockedCompanionId || patch.chattedProfileId, 32);
    let nextUnlockedCompanions = Array.isArray(existing.unlockedCompanionIds)
      ? [...existing.unlockedCompanionIds]
      : [];
    if (
      candidateCompanionId &&
      /^[a-zA-Z0-9_-]+$/.test(candidateCompanionId) &&
      !nextUnlockedCompanions.includes(candidateCompanionId)
    ) {
      if (isUnlimited || nextUnlockedCompanions.length < currentMax) {
        nextUnlockedCompanions.push(candidateCompanionId);
      }
    }

    const updated: StoredUserRecord = {
      ...existing,
      name: nextName || existing.name,
      email: nextEmail,
      telegramHandle: nextTg,
      whatsapp: nextWhatsapp,
      loginProvider: nextProvider,
      avatarUrl: nextAvatar,
      verificationPhotoUrl: nextVerifyPhoto,
      telegramMessagedSupport:
        typeof patch.telegramMessagedSupport === 'boolean'
          ? patch.telegramMessagedSupport || existing.telegramMessagedSupport
          : existing.telegramMessagedSupport,
      telegramSupportMessage: patch.telegramSupportMessage
        ? cleanStr(patch.telegramSupportMessage, 400)
        : existing.telegramSupportMessage,
      telegramVerifiedByAdmin:
        typeof patch.telegramVerifiedByAdmin === 'boolean'
          ? patch.telegramVerifiedByAdmin
          : existing.telegramVerifiedByAdmin,
      telegramSubmittedAt: patch.telegramSubmittedAt ?? existing.telegramSubmittedAt,
      city: patch.city ? cleanStr(patch.city, 80) : existing.city,
      lang: patch.lang ? cleanStr(patch.lang, 12) : existing.lang,
      lastIp: patch.lastIp ? cleanStr(patch.lastIp, 64) : existing.lastIp,
      geoCountry: patch.geoCountry ? cleanStr(patch.geoCountry, 64) : existing.geoCountry,
      geoCountryCode: patch.geoCountryCode
        ? cleanStr(patch.geoCountryCode, 12)
        : existing.geoCountryCode,
      geoRegion: patch.geoRegion ? cleanStr(patch.geoRegion, 80) : existing.geoRegion,
      geoCity: patch.geoCity ? cleanStr(patch.geoCity, 80) : existing.geoCity,
      geoLocation: patch.geoLocation ? cleanStr(patch.geoLocation, 140) : existing.geoLocation,
      timeZone: patch.timeZone ? cleanStr(patch.timeZone, 64) : existing.timeZone,
      deviceLabel: patch.deviceLabel ? cleanStr(patch.deviceLabel, 64) : existing.deviceLabel,
      deviceModel: patch.deviceModel ? cleanStr(patch.deviceModel, 100) : existing.deviceModel,
      chattedProfiles: nextChattedProfiles,
      maxChatCompanions: currentMax,
      vipUnlimited: isUnlimited,
      unlockedCompanionIds: nextUnlockedCompanions,
      lastChatAt: patch.lastChatAt ?? existing.lastChatAt,
      isPhotoVerified:
        typeof patch.isPhotoVerified === 'boolean'
          ? patch.isPhotoVerified || existing.isPhotoVerified
          : existing.isPhotoVerified,
      isCertifiedMember:
        typeof patch.isCertifiedMember === 'boolean'
          ? existing.isCertifiedMember || patch.isCertifiedMember
          : existing.isCertifiedMember,
      messagesSent:
        typeof patch.messagesSent === 'number'
          ? Math.max(existing.messagesSent, Math.round(patch.messagesSent))
          : existing.messagesSent,
      pageViews: existing.pageViews + (Number(patch.pageViewsDelta) || 0),
      ordersCount: existing.ordersCount + (Number(patch.orderDelta) || 0),
      totalSpent: Math.max(0, existing.totalSpent + (Number(patch.spentDelta) || 0)),
      lastActiveAt: now,
      isValidUser: false,
    };
    updated.isValidUser = computeIsValidUser(updated);
    store.users[userId] = updated;
    return updated;
  }

  function syncUserMetaAcrossThreads(userId: string, updated: StoredUserRecord) {
    const resolvedAvatar = updated.verificationPhotoUrl || updated.avatarUrl;
    for (const sess of Object.values(store.userThreads)) {
      if (sess.userId === userId) {
        sess.userMeta = {
          ...sess.userMeta,
          userId,
          name: updated.verifiedRealName || updated.name || sess.userMeta?.name,
          telegramHandle: updated.telegramHandle || sess.userMeta?.telegramHandle,
          whatsapp: updated.whatsapp || sess.userMeta?.whatsapp,
          lastIp: updated.lastIp || sess.userMeta?.lastIp,
          geoCountry: updated.geoCountry || sess.userMeta?.geoCountry,
          geoLocation: updated.geoLocation || sess.userMeta?.geoLocation,
          deviceLabel: updated.deviceLabel || sess.userMeta?.deviceLabel,
          deviceModel: updated.deviceModel || sess.userMeta?.deviceModel,
          isPhotoVerified: updated.isPhotoVerified,
          isCertifiedMember: updated.isCertifiedMember,
          verificationStatus: updated.verificationStatus,
          ...(resolvedAvatar ? { avatarUrl: resolvedAvatar } : {}),
          ...(updated.verificationPhotoUrl
            ? { verificationPhotoUrl: updated.verificationPhotoUrl }
            : {}),
        };
      }
    }
    for (const th of Object.values(store.threads)) {
      if (th.userMeta?.userId === userId) {
        th.userMeta = {
          ...th.userMeta,
          userId,
          name: updated.verifiedRealName || updated.name || th.userMeta?.name,
          telegramHandle: updated.telegramHandle || th.userMeta?.telegramHandle,
          whatsapp: updated.whatsapp || th.userMeta?.whatsapp,
          lastIp: updated.lastIp || th.userMeta?.lastIp,
          geoCountry: updated.geoCountry || th.userMeta?.geoCountry,
          geoLocation: updated.geoLocation || th.userMeta?.geoLocation,
          deviceLabel: updated.deviceLabel || th.userMeta?.deviceLabel,
          deviceModel: updated.deviceModel || th.userMeta?.deviceModel,
          isPhotoVerified: updated.isPhotoVerified,
          isCertifiedMember: updated.isCertifiedMember,
          verificationStatus: updated.verificationStatus,
          ...(resolvedAvatar ? { avatarUrl: resolvedAvatar } : {}),
          ...(updated.verificationPhotoUrl
            ? { verificationPhotoUrl: updated.verificationPhotoUrl }
            : {}),
        };
      }
    }
  }

  // Admin auth status
  app.get('/api/admin/status', (_req, res) => {
    const envSet = Boolean(getEnvAdminPasscode());
    const claimed = Boolean(store.adminPasscodeHash);
    res.json({
      needsSetup: !envSet && !claimed,
      envConfigured: envSet,
    });
  });

  // One-time first-run admin setup (locks permanently once claimed or when ADMIN_PASSCODE env is set)
  app.post('/api/admin/setup', (req, res) => {
    if (getEnvAdminPasscode() || store.adminPasscodeHash) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const passcode = cleanStr((req.body as { passcode?: unknown })?.passcode, 64);
    if (passcode.length < 4) {
      res.status(400).json({ error: 'Passcode must be at least 4 characters.' });
      return;
    }
    store.adminPasscodeHash = hashPasscode(passcode);
    persistStore();
    const token = issueAdminToken();
    res.status(201).json({ token });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const passcode = cleanStr((req.body as { passcode?: unknown })?.passcode, 64);
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }
    const envPass = getEnvAdminPasscode();
    let valid = false;
    if (envPass) {
      valid = verifyPlainEqual(passcode, envPass);
    } else if (store.adminPasscodeHash) {
      valid = verifyScryptPasscode(passcode, store.adminPasscodeHash);
    } else {
      res.status(409).json({ error: 'Admin passcode has not been initialized yet.' });
      return;
    }
    if (!valid) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const token = issueAdminToken();
    res.json({ token });
  });

  // Sync user chat thread to server store — isolated per (profileId, userId) so every companion has independent customer windows
  app.post('/api/chat-sync', (req, res) => {
    const body = (req.body ?? {}) as {
      profileId?: unknown;
      userId?: unknown;
      deviceModel?: unknown;
      timeZone?: unknown;
      thread?: StoredChatThread;
    };
    const profileId = cleanStr(body.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const rawUserId = cleanStr(body.userId || body.thread?.userMeta?.userId, 64);
    const clientIp = getClientIp(req);
    const headerGeo = extractGeoFromHeaders(req, body.timeZone);
    const parsedLabel = parseDeviceLabel(req.headers['user-agent']);
    const detailedDevice = parseDetailedDeviceModel(
      req,
      body.deviceModel ?? body.thread?.userMeta?.deviceModel
    );
    const initialUserId =
      rawUserId && /^[a-zA-Z0-9_-]+$/.test(rawUserId) ? rawUserId : `anon-${profileId}`;
    const canonicalResolved = resolveCanonicalUserId({
      rawUserId: initialUserId,
      clientIp,
      deviceModel: detailedDevice,
      deviceLabel: parsedLabel,
      timeZone: cleanStr(body.timeZone, 64) || undefined,
      telegramHandle: body.thread?.userMeta?.telegramHandle,
      whatsapp: body.thread?.userMeta?.whatsapp,
    });
    const userId = canonicalResolved.userId;
    const blockCheck = isClientBlocked(userId, clientIp);
    if (blockCheck.blocked) {
      res.status(403).json({ blocked: true, blockedReason: blockCheck.reason });
      return;
    }

    const rawMsgs = Array.isArray(body.thread?.messages) ? body.thread.messages.slice(-500) : [];
    const safeMessages: StoredChatMessage[] = rawMsgs.map((m) => {
      let safeOrder: StoredChatMessage['orderShare'] = undefined;
      if (m.orderShare && typeof m.orderShare === 'object') {
        const o = m.orderShare;
        const cat = ALLOWED_SHARE_CATEGORIES.has(o.category) ? o.category : 'restaurant';
        const mode = ALLOWED_SHARE_MODES.has(o.mode) ? o.mode : 'split';
        const status = ALLOWED_ORDER_STATUSES.has(o.status) ? o.status : 'pending';
        const orig = cleanPrice(o.originalPrice, 220);
        const disc = cleanPrice(o.discountedPrice, Math.round(orig * 0.8));
        safeOrder = {
          orderId: cleanStr(o.orderId, 64, `ord-${Date.now()}`),
          orderNo: cleanStr(o.orderNo, 32, 'UC-FD-0000'),
          category: cat,
          mode,
          initiatedBy: o.initiatedBy === 'companion' ? 'companion' : 'user',
          status,
          titleEn: cleanStr(o.titleEn, 160),
          titleZh: cleanStr(o.titleZh, 160),
          subtitleEn: cleanStr(o.subtitleEn, 240),
          subtitleZh: cleanStr(o.subtitleZh, 240),
          city: cleanStr(o.city, 120),
          dateLabel: cleanStr(o.dateLabel, 80),
          originalPrice: orig,
          discountedPrice: disc,
          splitBill: Boolean(o.splitBill),
          perPersonPrice: cleanPrice(o.perPersonPrice, Math.round(disc / 2)),
          provider: cleanStr(o.provider, 120) || undefined,
          image: cleanSafeImageUrl(o.image),
          note: cleanStr(o.note, 280) || undefined,
          telegramHandle: cleanStr(o.telegramHandle, 64) || getSupportTelegramHandle(),
        };
      }
      let safeVoice: StoredChatMessage['voice'] = undefined;
      if (m.voice && typeof m.voice === 'object') {
        const v = m.voice as Record<string, unknown>;
        const dur = Math.max(1, Math.min(120, Math.round(Number(v.durationSec) || 3)));
        const wf = Array.isArray(v.waveform)
          ? v.waveform
              .slice(0, 32)
              .map((n) => Math.max(15, Math.min(100, Math.round(Number(n) || 40))))
          : [30, 55, 80, 45, 70, 90, 50, 35, 65, 45];
        const rawAudioUrl = typeof v.audioUrl === 'string' ? v.audioUrl.trim() : '';
        const safeAudioUrl =
          rawAudioUrl.startsWith('/uploads/') || /^https?:\/\//i.test(rawAudioUrl)
            ? rawAudioUrl.slice(0, 320)
            : undefined;
        safeVoice = {
          durationSec: dur,
          ...(safeAudioUrl ? { audioUrl: safeAudioUrl } : {}),
          waveform: wf,
          transcript: cleanStr(v.transcript, 600) || undefined,
        };
      }
      let safeActivity: StoredChatMessage['activityInvite'] = undefined;
      if (m.activityInvite && typeof m.activityInvite === 'object') {
        const a = m.activityInvite as Record<string, unknown>;
        const kind = a.kind === 'ktv' ? 'ktv' : a.kind === 'cinema' ? 'cinema' : 'share';
        safeActivity = {
          kind,
          titleZh: cleanStr(a.titleZh, 140),
          titleEn: cleanStr(a.titleEn, 140),
          subtitleZh: cleanStr(a.subtitleZh, 220),
          subtitleEn: cleanStr(a.subtitleEn, 220),
          shareUrl: cleanStr(a.shareUrl, 300) || undefined,
        };
      }
      let safeContactCard: StoredChatMessage['contactCard'] = undefined;
      if (m.contactCard && typeof m.contactCard === 'object') {
        const c = m.contactCard as Record<string, unknown>;
        safeContactCard = {
          kind: c.kind === 'companion_direct' ? 'companion_direct' : 'support_apply',
          profileId: cleanStr(c.profileId, 32, profileId),
          profileName: cleanStr(c.profileName, 80),
          telegramHandle: cleanStr(c.telegramHandle, 64) || undefined,
          whatsapp: cleanStr(c.whatsapp, 48) || undefined,
          supportTelegram: cleanStr(c.supportTelegram, 64) || undefined,
          supportWhatsapp: cleanStr(c.supportWhatsapp, 48) || undefined,
        };
      }
      return {
        id: cleanStr(m.id, 64, `m-${Date.now()}`),
        sender: m.sender === 'user' ? 'user' : m.sender === 'system' ? 'system' : 'bot',
        text: cleanStr(m.text, 1000),
        ts: typeof m.ts === 'number' ? m.ts : Date.now(),
        orderShare: safeOrder,
        voice: safeVoice,
        activityInvite: safeActivity,
        contactCard: safeContactCard,
      };
    });

    const sessionKey = makeSessionKey(profileId, userId);
    const prevSession = store.userThreads[sessionKey];
    const existingMessages = prevSession?.messages ?? [];

    // Preserve all previously saved server messages by ID so an empty/partial tab sync never wipes chat history
    const mergedMap = new Map<string, StoredChatMessage>();
    for (const oldMsg of existingMessages) {
      mergedMap.set(oldMsg.id, oldMsg);
    }
    for (const newMsg of safeMessages) {
      // Preserve server-side guide if client sends a fresher duplicate only when content matches
      mergedMap.set(newMsg.id, newMsg);
    }
    const mergedMessages = Array.from(mergedMap.values())
      .sort((a, b) => a.ts - b.ts)
      .slice(-500);

    const rawMeta = body.thread?.userMeta;
    const legacyThreadMeta = store.threads[profileId]?.userMeta;
    const prevMeta =
      prevSession?.userMeta ??
      (legacyThreadMeta?.userId === userId ? legacyThreadMeta : undefined);
    const linkedUser = store.users[userId];
    const nextUserMeta: StoredThreadUserMeta = {
      userId,
      name:
        cleanStr(rawMeta?.name, 80) ||
        linkedUser?.verifiedRealName ||
        (linkedUser?.name && linkedUser.name !== 'Guest Member' ? linkedUser.name : undefined) ||
        prevMeta?.name,
      telegramHandle:
        cleanStr(rawMeta?.telegramHandle, 64) ||
        prevMeta?.telegramHandle ||
        linkedUser?.telegramHandle,
      whatsapp:
        cleanStr(rawMeta?.whatsapp, 48) ||
        prevMeta?.whatsapp ||
        linkedUser?.whatsapp,
      avatarUrl:
        cleanSafeImageUrl(rawMeta?.avatarUrl) ||
        linkedUser?.verificationPhotoUrl ||
        linkedUser?.avatarUrl ||
        prevMeta?.avatarUrl,
      verificationPhotoUrl:
        linkedUser?.verificationPhotoUrl || prevMeta?.verificationPhotoUrl,
      lastIp: clientIp || linkedUser?.lastIp || prevMeta?.lastIp,
      geoCountry: headerGeo.geoCountry || linkedUser?.geoCountry || prevMeta?.geoCountry,
      geoLocation: headerGeo.geoLocation || linkedUser?.geoLocation || prevMeta?.geoLocation,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice || linkedUser?.deviceModel || prevMeta?.deviceModel,
      isPhotoVerified:
        typeof rawMeta?.isPhotoVerified === 'boolean'
          ? rawMeta.isPhotoVerified || Boolean(linkedUser?.isPhotoVerified)
          : prevMeta?.isPhotoVerified ?? linkedUser?.isPhotoVerified,
      isCertifiedMember: linkedUser?.isCertifiedMember ?? prevMeta?.isCertifiedMember ?? false,
      verificationStatus: linkedUser?.verificationStatus ?? prevMeta?.verificationStatus ?? 'unverified',
    };

    const now = Date.now();
    const actualUserMsgs = mergedMessages.filter((m) => m.sender === 'user');
    const userMsgCount = Math.max(actualUserMsgs.length, Math.min(500, Number(body.thread?.userCount) || 0));
    const hasSpoken = actualUserMsgs.length > 0;
    const lastUserMsg = [...actualUserMsgs].reverse()[0];

    store.userThreads[sessionKey] = {
      sessionKey,
      profileId,
      userId,
      messages: mergedMessages,
      userCount: userMsgCount,
      firstMessageAt: prevSession?.firstMessageAt || mergedMessages[0]?.ts || now,
      updatedAt: now,
      lastUserMessageAt: lastUserMsg?.ts ?? prevSession?.lastUserMessageAt,
      userMeta: nextUserMeta,
    };

    // Keep legacy threads[profileId] updated with latest active thread for backward compatibility
    store.threads[profileId] = {
      messages: mergedMessages,
      userCount: userMsgCount,
      updatedAt: now,
      userMeta: nextUserMeta,
    };

    // Compute exact real visitor messages across all companion threads for this user
    let lifetimeUserMsgs = 0;
    for (const s of Object.values(store.userThreads)) {
      if (s.userId === userId) {
        lifetimeUserMsgs += s.messages.filter((m) => m.sender === 'user').length;
      }
    }

    // Auto-extract Telegram or WhatsApp if visitor explicitly typed their contact handle in chat
    let detectedTgFromChat = '';
    let detectedWaFromChat = '';
    if (lastUserMsg?.text && !lastUserMsg.text.startsWith('[提交飞机号]')) {
      const txt = lastUserMsg.text;
      const supportHandleLower = getSupportTelegramHandle().toLowerCase();
      const compHandleLower = (store.companionOverrides[profileId]?.telegramHandle || '').toLowerCase();
      const tgCandidateMatch = txt.match(/(?:^|[\s:：,，(])(@[a-zA-Z][a-zA-Z0-9_]{4,31})\b/);
      if (tgCandidateMatch) {
        const cand = tgCandidateMatch[1];
        const lowerCand = cand.toLowerCase();
        if (lowerCand !== supportHandleLower && lowerCand !== compHandleLower && isValidServerTelegram(cand)) {
          detectedTgFromChat = cand;
        }
      }
      if (!detectedTgFromChat && /(飞机|telegram|\btg\b)/i.test(txt)) {
        const bareMatch = txt.match(/(?:飞机|telegram|\btg\b)[\s:：是为号]*([a-zA-Z][a-zA-Z0-9_]{4,31})\b/i);
        if (bareMatch) {
          const cand = `@${bareMatch[1]}`;
          const lowerCand = cand.toLowerCase();
          if (lowerCand !== supportHandleLower && lowerCand !== compHandleLower && isValidServerTelegram(cand)) {
            detectedTgFromChat = cand;
          }
        }
      }
      if (/(whatsapp|\bws\b|\bw\.?a\.?\b)/i.test(txt)) {
        const waMatch = txt.match(/(?:whatsapp|\bws\b|\bw\.?a\.?\b)[\s:：是为号]*([+\d][\d\s\-()]{5,20}\d)/i);
        if (waMatch) {
          const candWa = waMatch[1].trim();
          if (candWa.replace(/\D/g, '').length >= 6) {
            detectedWaFromChat = candWa;
          }
        }
      }
    }

    // Keep user profile synced ONLY when visitor has actually sent a message (not on empty drawer open)
    if (!userId.startsWith('anon-')) {
      const syncedUser = upsertUserRecord(userId, {
        name: nextUserMeta.name,
        telegramHandle: detectedTgFromChat || nextUserMeta.telegramHandle,
        whatsapp: detectedWaFromChat || nextUserMeta.whatsapp,
        avatarUrl: nextUserMeta.avatarUrl,
        lastIp: clientIp,
        ...headerGeo,
        deviceLabel: parseDeviceLabel(req.headers['user-agent']),
        deviceModel: detailedDevice,
        chattedProfileId: hasSpoken ? profileId : undefined,
        lastChatAt: lastUserMsg ? lastUserMsg.ts : undefined,
        messagesSent: lifetimeUserMsgs,
      });
      if (detectedTgFromChat || detectedWaFromChat) {
        upsertTelegramSubmission({
          userId,
          telegramHandle: detectedTgFromChat || syncedUser.telegramHandle,
          whatsapp: detectedWaFromChat || syncedUser.whatsapp,
          supportMessage: lastUserMsg.text.slice(0, 200),
          hasMessagedSupport: false,
          targetProfileId: profileId,
          source: 'chat',
        });
      }
      scheduleIpGeoEnrichment(userId, clientIp);
    }

    if (mergedMessages.length > 0 && store.clearedUserThreads?.[sessionKey]) {
      delete store.clearedUserThreads[sessionKey];
    }
    if (mergedMessages.length > 0 && store.clearedThreads?.[profileId]) {
      delete store.clearedThreads[profileId];
    }
    persistStore();
    broadcastAdminEvent('chat_sync', {
      profileId,
      userId,
      userCount: userMsgCount,
      hasUserMessage: Boolean(lastUserMsg),
    });
    res.json({ ok: true, sessionKey, canonicalUserId: userId, thread: store.userThreads[sessionKey] });
  });

  // Allow public frontend to poll updates pushed from the standalone /admin backend (strictly isolated by userId)
  app.get('/api/chat-sync/:profileId', (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const rawQueryUserId = cleanStr(req.query.userId, 64);
    const clientIp = getClientIp(req);
    const resolvedPoll = rawQueryUserId
      ? resolveCanonicalUserId({
          rawUserId: rawQueryUserId,
          clientIp,
          deviceModel: parseDetailedDeviceModel(req, req.query.deviceModel),
          deviceLabel: parseDeviceLabel(req.headers['user-agent']),
          timeZone: cleanStr(req.query.timeZone, 64) || undefined,
        })
      : { userId: '', merged: false };
    const userId = resolvedPoll.userId;
    if (resolvedPoll.merged) {
      persistStore();
    }
    const blockCheck = isClientBlocked(userId || undefined, clientIp);
    if (blockCheck.blocked) {
      res.status(403).json({ blocked: true, blockedReason: blockCheck.reason });
      return;
    }

    if (userId && /^[a-zA-Z0-9_-]+$/.test(userId)) {
      const sessionKey = makeSessionKey(profileId, userId);
      const session = store.userThreads[sessionKey];
      res.json({
        canonicalUserId: userId,
        thread: session
          ? {
              messages: session.messages,
              userCount: session.userCount,
              updatedAt: session.updatedAt,
              userMeta: session.userMeta,
            }
          : null,
        clearedAt:
          store.clearedUserThreads?.[sessionKey] ?? store.clearedThreads?.[profileId] ?? 0,
      });
      return;
    }

    res.json({
      thread: null,
      clearedAt: 0,
    });
  });

  // Record a user-initiated or companion-initiated order share
  app.post('/api/chat-orders', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const profileId = cleanStr(b.profileId, 32);
    const profileName = cleanStr(b.profileName, 80, 'Companion');
    const category = ALLOWED_SHARE_CATEGORIES.has(b.category as StoredCategory)
      ? (b.category as StoredCategory)
      : 'restaurant';
    const mode = ALLOWED_SHARE_MODES.has(b.mode as StoredMode)
      ? (b.mode as StoredMode)
      : 'split';
    const initiatedBy = b.initiatedBy === 'companion' ? 'companion' : 'user';
    const requestedStatus = ALLOWED_ORDER_STATUSES.has(b.status as StoredStatus)
      ? (b.status as StoredStatus)
      : 'pending';
    const originalPrice = cleanPrice(b.originalPrice, 220);
    const discountedPrice = Math.round(originalPrice * 0.8);
    const splitBill = mode === 'split';
    const perPersonPrice = splitBill ? Math.round(discountedPrice / 2) : discountedPrice;

    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Valid profileId is required.' });
      return;
    }

    const now = Date.now();
    const orderId = cleanStr(b.orderId, 64) || `ord-${now}-${crypto.randomBytes(2).toString('hex')}`;
    const orderNo =
      cleanStr(b.orderNo, 32) ||
      `UC-${category.slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const rawOrderUserId = cleanStr(b.userId, 64);
    const orderClientIp = getClientIp(req);
    const resolvedOrderUser = rawOrderUserId
      ? resolveCanonicalUserId({
          rawUserId: rawOrderUserId,
          clientIp: orderClientIp,
          deviceModel: parseDetailedDeviceModel(req, b.deviceModel),
          deviceLabel: parseDeviceLabel(req.headers['user-agent']),
          telegramHandle: cleanStr(b.userTelegram, 64) || undefined,
        }).userId
      : undefined;
    const userId = resolvedOrderUser || undefined;
    const userTelegram = cleanStr(b.userTelegram, 64) || undefined;
    const blockState = isClientBlocked(userId, orderClientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: 'Access suspended by platform administrator.',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }

    const record: StoredOrderRecord = {
      orderId,
      orderNo,
      profileId,
      profileName,
      category,
      mode,
      initiatedBy,
      status: requestedStatus,
      titleEn: cleanStr(b.titleEn, 160, 'Curated Dining Order'),
      titleZh: cleanStr(b.titleZh, 160, '精致美食订单'),
      subtitleEn: cleanStr(b.subtitleEn, 240, ''),
      subtitleZh: cleanStr(b.subtitleZh, 240, ''),
      city: cleanStr(b.city, 120, 'New York, NY'),
      dateLabel: cleanStr(b.dateLabel, 80, '2026-12-24 – 2026-12-27'),
      originalPrice,
      discountedPrice,
      splitBill,
      perPersonPrice,
      provider: cleanStr(b.provider, 120) || undefined,
      image: cleanSafeImageUrl(b.image),
      note: cleanStr(b.note, 280) || undefined,
      telegramHandle: getSupportTelegramHandle(),
      userTelegram,
      userId,
      source: 'chat',
      itemCount: 1,
      createdAt: now,
      updatedAt: now,
    };

    store.orders = [record, ...store.orders.filter((o) => o.orderId !== orderId)].slice(0, 2000);
    if (userId) {
      const clientIp = getClientIp(req);
      const headerGeo = extractGeoFromHeaders(req, b.timeZone);
      const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
      upsertUserRecord(userId, {
        telegramHandle: userTelegram,
        lastIp: clientIp,
        ...headerGeo,
        deviceLabel: parseDeviceLabel(req.headers['user-agent']),
        deviceModel: detailedDevice,
        orderDelta: 1,
        spentDelta: discountedPrice,
      });
      scheduleIpGeoEnrichment(userId, clientIp);
    }
    persistStore();
    broadcastAdminEvent('order_created', { orderId, profileId, userId });
    res.status(201).json({ order: record });
  });

  // Record Travel Studio cart purchases and Booking coordination requests
  app.post('/api/travel-orders', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const profileId = cleanStr(b.profileId, 32, 'evelyn');
    const profileName = cleanStr(b.profileName, 80, 'Companion');
    const category = ALLOWED_SHARE_CATEGORIES.has(b.category as StoredCategory)
      ? (b.category as StoredCategory)
      : 'gift';
    const mode = ALLOWED_SHARE_MODES.has(b.mode as StoredMode)
      ? (b.mode as StoredMode)
      : 'full';
    const requestedStatus = ALLOWED_ORDER_STATUSES.has(b.status as StoredStatus)
      ? (b.status as StoredStatus)
      : 'pending';
    const source = b.source === 'booking' ? 'booking' : 'travel_cart';
    const originalPrice = cleanPrice(b.originalPrice, 220);
    const discountedPrice = cleanPrice(b.discountedPrice, Math.round(originalPrice * 0.8));
    const splitBill = Boolean(b.splitBill);
    const perPersonPrice = splitBill ? Math.round(discountedPrice / 2) : discountedPrice;

    const now = Date.now();
    const orderNo =
      cleanStr(b.orderNo, 32) || `UC-TRV-${Math.floor(1000 + Math.random() * 9000)}`;
    const orderId = `ord-${now}-${crypto.randomBytes(2).toString('hex')}`;
    const userId = cleanStr(b.userId, 64) || undefined;
    const userTelegram = cleanStr(b.userTelegram, 64) || undefined;
    const clientIp = getClientIp(req);
    const blockState = isClientBlocked(userId, clientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: 'Access suspended by platform administrator.',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }
    const userName = cleanStr(b.userName, 80) || undefined;
    const city = cleanStr(b.city, 120, 'New York, NY');

    const record: StoredOrderRecord = {
      orderId,
      orderNo,
      profileId,
      profileName,
      category,
      mode,
      initiatedBy: 'user',
      status: requestedStatus,
      titleEn: cleanStr(b.titleEn, 160, 'City Life Selection'),
      titleZh: cleanStr(b.titleZh, 160, '同城生活精选订单'),
      subtitleEn: cleanStr(b.subtitleEn, 240, ''),
      subtitleZh: cleanStr(b.subtitleZh, 240, ''),
      city,
      dateLabel: cleanStr(b.dateLabel, 80, '2026-12-24 – 2026-12-27'),
      originalPrice,
      discountedPrice,
      splitBill,
      perPersonPrice,
      provider: cleanStr(b.provider, 120) || undefined,
      image: cleanSafeImageUrl(b.image),
      note: cleanStr(b.note, 280) || undefined,
      telegramHandle: getSupportTelegramHandle(),
      userTelegram,
      userId,
      source,
      itemCount: Math.max(1, Math.min(99, Number(b.itemCount) || 1)),
      itemsSummary: cleanStr(b.itemsSummary, 320) || undefined,
      createdAt: now,
      updatedAt: now,
    };

    store.orders = [record, ...store.orders].slice(0, 2000);
    if (userId) {
      const headerGeo = extractGeoFromHeaders(req, b.timeZone);
      const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
      upsertUserRecord(userId, {
        name: userName,
        telegramHandle: userTelegram,
        city,
        lastIp: clientIp,
        ...headerGeo,
        deviceLabel: parseDeviceLabel(req.headers['user-agent']),
        deviceModel: detailedDevice,
        orderDelta: 1,
        spentDelta: discountedPrice,
      });
      scheduleIpGeoEnrichment(userId, clientIp);
    }
    persistStore();
    broadcastAdminEvent('order_created', { orderId, profileId, userId });
    res.status(201).json({ order: record });
  });

  // Google Auth Config & Direct Login (verifies idToken if GOOGLE_CLIENT_ID is set, otherwise direct Gmail binding)
  app.get('/api/auth/google/config', (_req, res) => {
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    res.json({
      enabled: Boolean(clientId),
      clientId: clientId || null,
    });
  });

  app.post('/api/auth/google/login', async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    const idToken = cleanStr(b.idToken, 4096);
    let email = cleanStr(b.email, 120).toLowerCase();
    let name = cleanStr(b.name, 80);
    let avatarUrl = cleanSafeImageUrl(b.avatarUrl);

    if (idToken) {
      try {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (!verifyRes.ok) {
          res.status(401).json({ error: 'Invalid Google credential.' });
          return;
        }
        const payload = (await verifyRes.json()) as {
          email?: string;
          name?: string;
          picture?: string;
          aud?: string;
        };
        const expectedAud = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
        if (expectedAud && payload.aud && payload.aud !== expectedAud) {
          res.status(401).json({ error: 'Google token audience mismatch.' });
          return;
        }
        if (payload.email) email = cleanStr(payload.email, 120).toLowerCase();
        if (payload.name) name = cleanStr(payload.name, 80);
        if (payload.picture) avatarUrl = cleanSafeImageUrl(payload.picture);
      } catch {
        res.status(502).json({ error: 'Unable to verify Google token.' });
        return;
      }
    }

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid Google email is required.' });
      return;
    }

    const clientIp = getClientIp(req);
    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const updated = upsertUserRecord(userId, {
      name: name || email.split('@')[0],
      email,
      loginProvider: 'google',
      avatarUrl,
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice,
      lang: typeof b.lang === 'string' ? b.lang : undefined,
      pageViewsDelta: 0,
    });
    scheduleIpGeoEnrichment(userId, clientIp);
    persistStore();
    broadcastAdminEvent('user_tracked', { userId });
    res.json({ user: updated });
  });

  // Telegram Account Login -> saves immediately to Admin & optional Customer Service (@Wendy990031) proof
  app.post('/api/auth/telegram/login', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    const clientIp = getClientIp(req);
    const blockState = isClientBlocked(userId, clientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: '您的平台访问权限已被管理员关闭。',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }
    const normalizedTg = normalizeServerTelegram(cleanStr(b.telegramHandle, 64));
    if (!isValidServerTelegram(normalizedTg)) {
      res.status(400).json({
        error:
          '请输入有效的 Telegram 飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）。',
      });
      return;
    }

    const lowerTg = normalizedTg.toLowerCase();
    const existingByTg = Object.values(store.users).find(
      (u) => (u.telegramHandle || '').toLowerCase() === lowerTg
    );
    const existingSubmission = store.telegramSubmissions.find(
      (s) => s.telegramHandle.toLowerCase() === lowerTg && s.hasMessagedSupport
    );

    const supportMessage = cleanStr(b.supportMessage, 400);
    const hasMessagedSupport =
      b.hasMessagedSupport === true ||
      Boolean(existingByTg?.telegramMessagedSupport) ||
      Boolean(existingSubmission);

    const effectiveMsg =
      supportMessage ||
      existingByTg?.telegramSupportMessage ||
      existingSubmission?.supportMessage ||
      '';
    const optionalWhatsapp = cleanStr(b.whatsapp, 48) || undefined;
    const now = Date.now();
    const targetUserId = existingByTg?.userId || userId;

    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const updated = upsertUserRecord(targetUserId, {
      name: normalizedTg,
      email: existingByTg?.email || normalizedTg,
      telegramHandle: normalizedTg,
      whatsapp: optionalWhatsapp,
      loginProvider: 'telegram',
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice,
      telegramMessagedSupport: hasMessagedSupport,
      telegramSupportMessage: effectiveMsg || undefined,
      telegramSubmittedAt: existingByTg?.telegramSubmittedAt ?? now,
      lang: typeof b.lang === 'string' ? b.lang : undefined,
      pageViewsDelta: 0,
    });
    scheduleIpGeoEnrichment(targetUserId, clientIp);

    const submission = upsertTelegramSubmission({
      userId: targetUserId,
      telegramHandle: normalizedTg,
      whatsapp: optionalWhatsapp,
      supportMessage: effectiveMsg,
      hasMessagedSupport,
      source: 'login',
    });

    syncUserMetaAcrossThreads(targetUserId, updated);
    persistStore();
    broadcastAdminEvent('user_tracked', { userId: targetUserId });
    res.json({
      ok: true,
      user: updated,
      submission,
      userId: targetUserId,
    });
  });

  // Submit Telegram application -> saves immediately to Admin & companion thread (no blocking)
  app.post('/api/telegram-applications', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const rawUserId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    const clientIp = getClientIp(req);
    const normalizedTg = normalizeServerTelegram(cleanStr(b.userTelegram, 64));

    if (!isValidServerTelegram(normalizedTg)) {
      res.status(400).json({
        error:
          '请输入有效的 Telegram 飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）。',
      });
      return;
    }

    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const whatsapp = cleanStr(b.whatsapp, 48) || undefined;
    const userId = resolveCanonicalUserId({
      rawUserId,
      clientIp,
      deviceModel: detailedDevice,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      timeZone: cleanStr(b.timeZone, 64) || undefined,
      telegramHandle: normalizedTg,
      whatsapp,
    }).userId;

    const blockState = isClientBlocked(userId, clientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: '您的平台访问权限已被管理员关闭。',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }

    const lowerTg = normalizedTg.toLowerCase();
    const existingByTg = Object.values(store.users).find(
      (u) => (u.telegramHandle || '').toLowerCase() === lowerTg
    );
    const existingSub = store.telegramSubmissions.find(
      (s) => s.telegramHandle.toLowerCase() === lowerTg && s.hasMessagedSupport
    );

    const supportMessage = cleanStr(b.supportMessage, 400);
    const hasMessagedSupport =
      b.hasMessagedSupport === true ||
      Boolean(existingByTg?.telegramMessagedSupport) ||
      Boolean(existingSub);

    const profileId = cleanStr(b.profileId, 32) || 'p1';
    const profileName = cleanStr(b.profileName, 80) || 'Companion';
    const email = cleanStr(b.email, 120) || undefined;
    const effectiveMsg =
      supportMessage ||
      existingByTg?.telegramSupportMessage ||
      existingSub?.supportMessage ||
      '';
    const now = Date.now();

    const user = upsertUserRecord(userId, {
      telegramHandle: normalizedTg,
      whatsapp,
      loginProvider: store.users[userId]?.loginProvider ?? 'telegram',
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice,
      telegramMessagedSupport: hasMessagedSupport,
      telegramSupportMessage: effectiveMsg || undefined,
      telegramSubmittedAt: now,
      unlockedCompanionId: profileId,
      email,
    });
    scheduleIpGeoEnrichment(userId, clientIp);

    const submission = upsertTelegramSubmission({
      userId,
      telegramHandle: normalizedTg,
      whatsapp,
      supportMessage: effectiveMsg,
      hasMessagedSupport,
      targetProfileId: profileId,
      targetProfileName: profileName,
      source: b.source === 'chat' ? 'chat' : 'application',
    });

    const whatsappNoteZh = whatsapp ? `（附加 WhatsApp：${whatsapp}）` : '';
    const sessionKey = makeSessionKey(profileId, userId);
    const existingSess = store.userThreads[sessionKey];
    const legacyThread = store.threads[profileId];
    const existingThread =
      existingSess ??
      (legacyThread?.userMeta?.userId === userId ? legacyThread : undefined) ?? {
        messages: [],
        userCount: 0,
        updatedAt: now,
      };
    const appMsg: StoredChatMessage = {
      id: `tg-app-${now}`,
      sender: 'user',
      text: `[提交飞机号] 我的 Telegram：${normalizedTg}${whatsappNoteZh}${effectiveMsg ? `（备注：${effectiveMsg}）` : ''}`,
      ts: now,
    };
    const sysMsg: StoredChatMessage = {
      id: `tg-ack-${now + 1}`,
      sender: 'system',
      text: `系统已实时记录您的飞机号 ${normalizedTg}${whatsapp ? `（WhatsApp：${whatsapp}）` : ''} 并同步至后台；如要获取对方联系方式或开通认证会员，请联系官方客服 ${getSupportTelegramHandle()}。`,
      ts: now + 1,
    };
    const mergedMessages = [...existingThread.messages, appMsg, sysMsg].slice(-500);
    const nextThread: StoredChatThread = {
      messages: mergedMessages,
      userCount: existingThread.userCount,
      updatedAt: now,
      userMeta: existingThread.userMeta,
    };
    store.userThreads[sessionKey] = {
      sessionKey,
      profileId,
      userId,
      messages: mergedMessages,
      userCount: existingThread.userCount,
      firstMessageAt: existingSess?.firstMessageAt ?? mergedMessages[0]?.ts ?? now,
      updatedAt: now,
      lastUserMessageAt: now,
      userMeta: existingThread.userMeta,
    };
    store.threads[profileId] = nextThread;
    syncUserMetaAcrossThreads(userId, user);

    const orderRecord: StoredOrderRecord = {
      orderId: `tg-${now}-${crypto.randomBytes(2).toString('hex')}`,
      orderNo: `UC-TG-${Math.floor(1000 + Math.random() * 9000)}`,
      profileId,
      profileName,
      category: 'restaurant',
      mode: 'split',
      initiatedBy: 'user',
      status: 'pending',
      titleEn: `Telegram Contact Application · ${profileName}`,
      titleZh: `提交飞机号联系 · ${profileName}`,
      subtitleEn: `Sent ${normalizedTg}${whatsapp ? ` · WhatsApp ${whatsapp}` : ''} to ${profileName}`,
      subtitleZh: `已提交飞机号 ${normalizedTg}${whatsapp ? ` · WhatsApp ${whatsapp}` : ''}（对象：${profileName}）`,
      city: 'Concierge Desk',
      dateLabel: new Date(now).toISOString().slice(0, 16).replace('T', ' '),
      originalPrice: 1,
      discountedPrice: 1,
      splitBill: false,
      perPersonPrice: 1,
      provider: 'Telegram Concierge',
      note: `${effectiveMsg ? `客服留言: ${effectiveMsg}` : '已提交飞机号'}${whatsapp ? ` · WhatsApp: ${whatsapp}` : ''}`,
      telegramHandle: getSupportTelegramHandle(),
      userTelegram: normalizedTg,
      userWhatsapp: whatsapp,
      userId,
      source: 'booking',
      itemCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    store.orders = [orderRecord, ...store.orders].slice(0, 2000);

    persistStore();
    broadcastAdminEvent('telegram_application', {
      userId,
      profileId,
      telegramHandle: normalizedTg,
    });
    res.status(201).json({
      ok: true,
      canonicalUserId: userId,
      userTelegram: normalizedTg,
      userWhatsapp: whatsapp,
      companionTelegram: getSupportTelegramHandle(),
      user,
      submission,
      thread: nextThread,
      order: orderRecord,
    });
  });

  // Unlock 1-on-1 chat immediately by submitting at least 1 contact (Telegram OR WhatsApp); avatar & face verification optional.
  // Certified Member status is ONLY granted later after contacting @Wendy990031 & admin approval.
  app.post('/api/users/unlock-contact', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const rawUserId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    if (!/^[a-zA-Z0-9_-]+$/.test(rawUserId)) {
      res.status(400).json({ error: 'Invalid userId.' });
      return;
    }
    const clientIp = getClientIp(req);

    const rawTg = cleanStr(b.telegramHandle, 64);
    const normalizedTg = rawTg ? normalizeServerTelegram(rawTg) : '';
    const hasValidTg = Boolean(normalizedTg && isValidServerTelegram(normalizedTg));
    if (rawTg && !hasValidTg) {
      res.status(400).json({
        error: '飞机号格式不正确（请填写5-32位字母开头的 @用户名 或带区号 +手机号）。',
      });
      return;
    }

    const rawWhatsapp = cleanStr(b.whatsapp, 48).replace(/[^\d+\-\s()a-zA-Z]/g, '').trim();
    const hasValidWhatsapp = rawWhatsapp.replace(/\s+/g, '').length >= 5;
    if (rawWhatsapp && !hasValidWhatsapp) {
      res.status(400).json({
        error: '请输入有效的 WhatsApp 号码或账号（至少5位字符）。',
      });
      return;
    }

    if (!hasValidTg && !hasValidWhatsapp) {
      res.status(400).json({
        error: '请至少填写一个联系账号：Telegram 飞机号 或 WhatsApp（二选一或都填），即可解锁继续聊天。',
      });
      return;
    }

    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const userId = resolveCanonicalUserId({
      rawUserId,
      clientIp,
      deviceModel: detailedDevice,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      timeZone: cleanStr(b.timeZone, 64) || undefined,
      telegramHandle: hasValidTg ? normalizedTg : undefined,
      whatsapp: hasValidWhatsapp ? rawWhatsapp : undefined,
    }).userId;

    const blockState = isClientBlocked(userId, clientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: '您的平台访问权限已被管理员关闭。',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }

    const realName = cleanStr(b.realName, 80);
    const city = cleanStr(b.city, 80);
    const profileId = cleanStr(b.profileId, 32);
    const profileName = cleanStr(b.profileName, 80) || 'Companion';
    const supportMessage = cleanStr(b.supportMessage, 400);
    const hasMessagedSupport = b.hasMessagedSupport === true;
    const photoDataUrl = typeof b.photoDataUrl === 'string' ? b.photoDataUrl.trim() : '';
    const savedPhotoUrl = photoDataUrl ? saveUploadedUserPhoto(userId, photoDataUrl) : undefined;
    const now = Date.now();

    const updated = upsertUserRecord(userId, {
      name: realName || normalizedTg || rawWhatsapp || undefined,
      telegramHandle: hasValidTg ? normalizedTg : undefined,
      whatsapp: hasValidWhatsapp ? rawWhatsapp : undefined,
      avatarUrl: savedPhotoUrl,
      verificationPhotoUrl: savedPhotoUrl,
      city: city || undefined,
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice,
      unlockedCompanionId: profileId || undefined,
      telegramMessagedSupport: hasMessagedSupport || undefined,
      telegramSupportMessage: supportMessage || undefined,
      telegramSubmittedAt: hasValidTg ? now : undefined,
      isPhotoVerified: savedPhotoUrl ? true : undefined,
    });
    scheduleIpGeoEnrichment(userId, clientIp);

    if (realName) updated.verifiedRealName = realName;
    if (savedPhotoUrl) {
      updated.verificationPhotoUrl = savedPhotoUrl;
      updated.avatarUrl = savedPhotoUrl;
      updated.isPhotoVerified = true;
      updated.verificationSubmittedAt = now;
      if (updated.verificationStatus !== 'approved') {
        updated.verificationStatus = 'pending_review';
      }
    }
    updated.isValidUser = computeIsValidUser(updated);
    store.users[userId] = updated;

    let submission: TelegramSubmissionRecord | null = null;
    if (hasValidTg || hasValidWhatsapp) {
      submission = upsertTelegramSubmission({
        userId,
        telegramHandle: hasValidTg ? normalizedTg : '',
        whatsapp: hasValidWhatsapp ? rawWhatsapp : undefined,
        supportMessage,
        hasMessagedSupport,
        targetProfileId: profileId || undefined,
        targetProfileName: profileId ? profileName : undefined,
        source: b.source === 'application' ? 'application' : 'chat',
      });
    }

    if (profileId && /^[a-zA-Z0-9_-]+$/.test(profileId)) {
      const sessionKey = makeSessionKey(profileId, userId);
      const prevSess = store.userThreads[sessionKey];
      const legacyThread = store.threads[profileId];
      const existingMsgs =
        prevSess?.messages ??
        (legacyThread?.userMeta?.userId === userId ? legacyThread?.messages : undefined) ??
        [];
      const contactParts = [
        hasValidTg ? `飞机号 ${normalizedTg}` : '',
        hasValidWhatsapp ? `WhatsApp ${rawWhatsapp}` : '',
      ].filter(Boolean);
      const sysMsg: StoredChatMessage = {
        id: `sys-unlock-${now}`,
        sender: 'system',
        text: `已提交联系方式（${contactParts.join(' · ')}），当前对话窗口已解锁并已同步给客服；找客服 ${getSupportTelegramHandle()} 获取联系方式并审核后即可成为认证会员。`,
        ts: now,
      };
      const merged = [...existingMsgs, sysMsg].slice(-500);
      store.userThreads[sessionKey] = {
        sessionKey,
        profileId,
        userId,
        messages: merged,
        userCount: prevSess?.userCount ?? 0,
        firstMessageAt: prevSess?.firstMessageAt ?? merged[0]?.ts ?? now,
        updatedAt: now,
        lastUserMessageAt: prevSess?.lastUserMessageAt,
        userMeta: prevSess?.userMeta,
      };
      store.threads[profileId] = {
        messages: merged,
        userCount: store.userThreads[sessionKey].userCount,
        updatedAt: now,
        userMeta: prevSess?.userMeta,
      };
    }

    syncUserMetaAcrossThreads(userId, updated);
    persistStore();
    broadcastAdminEvent('contact_unlocked', { userId, profileId });

    res.status(201).json({
      ok: true,
      canonicalUserId: userId,
      user: updated,
      telegramHandle: updated.telegramHandle,
      whatsapp: updated.whatsapp,
      submission,
    });
  });

  // Track user sessions, identity bindings, verification, and engagement for Admin statistics
  app.post('/api/users/track', (req, res) => {
    if (isLikelyBotRequest(req)) {
      res.json({ skippedBot: true, user: null });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const rawUserId = cleanStr(b.userId, 64);
    if (!rawUserId || !/^[a-zA-Z0-9_-]+$/.test(rawUserId)) {
      res.status(400).json({ error: 'Valid userId is required.' });
      return;
    }
    const clientIp = getClientIp(req);
    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const parsedLabel = parseDeviceLabel(req.headers['user-agent']);
    const userId = resolveCanonicalUserId({
      rawUserId,
      clientIp,
      deviceModel: detailedDevice,
      deviceLabel: parsedLabel,
      timeZone: cleanStr(b.timeZone, 64) || undefined,
      telegramHandle: typeof b.telegramHandle === 'string' ? b.telegramHandle : undefined,
      whatsapp: typeof b.whatsapp === 'string' ? b.whatsapp : undefined,
    }).userId;

    const blockCheck = isClientBlocked(userId, clientIp);
    if (blockCheck.blocked) {
      res.status(403).json({
        blocked: true,
        blockedReason: blockCheck.reason,
        user: { isBlocked: true, blockedReason: blockCheck.reason },
      });
      return;
    }

    const pvDelta = typeof b.pageViewsDelta === 'number' && b.pageViewsDelta > 0 ? Math.min(5, Math.round(b.pageViewsDelta)) : 0;
    if (pvDelta > 0) {
      recordVisitPageView(userId, pvDelta);
    }

    const existedBefore = Boolean(store.users[userId]);
    const updated = upsertUserRecord(userId, {
      name: typeof b.name === 'string' ? b.name : undefined,
      email: typeof b.email === 'string' ? b.email : undefined,
      telegramHandle: typeof b.telegramHandle === 'string' ? b.telegramHandle : undefined,
      whatsapp: typeof b.whatsapp === 'string' ? b.whatsapp : undefined,
      loginProvider:
        b.loginProvider === 'google' || b.loginProvider === 'telegram' || b.loginProvider === 'email'
          ? b.loginProvider
          : undefined,
      avatarUrl: typeof b.avatarUrl === 'string' ? b.avatarUrl : undefined,
      telegramMessagedSupport:
        typeof b.telegramMessagedSupport === 'boolean' ? b.telegramMessagedSupport : undefined,
      telegramSupportMessage:
        typeof b.telegramSupportMessage === 'string' ? b.telegramSupportMessage : undefined,
      city: typeof b.city === 'string' ? b.city : undefined,
      lang: typeof b.lang === 'string' ? b.lang : undefined,
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parsedLabel,
      deviceModel: detailedDevice,
      isPhotoVerified:
        typeof b.isPhotoVerified === 'boolean' ? b.isPhotoVerified : undefined,
      isCertifiedMember:
        typeof b.isCertifiedMember === 'boolean' ? b.isCertifiedMember : undefined,
      unlockedCompanionId:
        typeof b.activeCompanionId === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(b.activeCompanionId)
          ? b.activeCompanionId
          : undefined,
      messagesSent: typeof b.messagesSent === 'number' ? b.messagesSent : undefined,
      pageViewsDelta: pvDelta,
    });
    scheduleIpGeoEnrichment(userId, clientIp);
    syncUserMetaAcrossThreads(userId, updated);
    persistStore();
    if (
      !existedBefore ||
      typeof b.name === 'string' ||
      typeof b.telegramHandle === 'string' ||
      typeof b.whatsapp === 'string'
    ) {
      broadcastAdminEvent('user_tracked', { userId, isNew: !existedBefore });
    }
    res.json({ user: updated, canonicalUserId: userId });
  });

  // Submit personal identity / avatar upload -> preserves uploaded avatar, userId, and client IP for Admin
  app.post('/api/users/verify-identity', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const rawUserId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    if (!/^[a-zA-Z0-9_-]+$/.test(rawUserId)) {
      res.status(400).json({ error: 'Invalid userId.' });
      return;
    }
    const clientIp = getClientIp(req);
    const realName = cleanStr(b.realName, 80) || cleanStr(b.name, 80);
    const city = cleanStr(b.city, 80);
    const email = cleanStr(b.email, 120) || undefined;
    const rawTg = cleanStr(b.telegramHandle, 64);
    const normalizedTg = rawTg ? normalizeServerTelegram(rawTg) : '';
    const telegramHandle =
      normalizedTg && isValidServerTelegram(normalizedTg) ? normalizedTg : undefined;
    const whatsapp = cleanStr(b.whatsapp, 48) || undefined;
    const photoDataUrl = typeof b.photoDataUrl === 'string' ? b.photoDataUrl.trim() : '';

    const headerGeo = extractGeoFromHeaders(req, b.timeZone);
    const detailedDevice = parseDetailedDeviceModel(req, b.deviceModel);
    const userId = resolveCanonicalUserId({
      rawUserId,
      clientIp,
      deviceModel: detailedDevice,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      timeZone: cleanStr(b.timeZone, 64) || undefined,
      telegramHandle,
      whatsapp,
    }).userId;

    const blockState = isClientBlocked(userId, clientIp);
    if (blockState.blocked) {
      res.status(403).json({
        error: '您的平台访问权限已被管理员关闭。',
        blocked: true,
        blockedReason: blockState.reason,
      });
      return;
    }

    const verificationPhotoUrl = photoDataUrl
      ? saveUploadedUserPhoto(userId, photoDataUrl)
      : undefined;

    const updated = upsertUserRecord(userId, {
      name: realName || undefined,
      email,
      telegramHandle,
      whatsapp,
      avatarUrl: verificationPhotoUrl,
      verificationPhotoUrl,
      city: city || undefined,
      lastIp: clientIp,
      ...headerGeo,
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      deviceModel: detailedDevice,
      isPhotoVerified: Boolean(verificationPhotoUrl) ? true : undefined,
    });
    scheduleIpGeoEnrichment(userId, clientIp);

    const now = Date.now();
    if (realName) updated.verifiedRealName = realName;
    if (verificationPhotoUrl) {
      updated.verificationPhotoUrl = verificationPhotoUrl;
      updated.avatarUrl = verificationPhotoUrl;
      updated.isPhotoVerified = true;
      updated.verificationStatus =
        updated.verificationStatus === 'approved' && updated.isCertifiedMember
          ? 'approved'
          : 'pending_review';
      updated.verificationNote = undefined;
      updated.verificationSubmittedAt = now;
    } else {
      updated.verificationStatus = updated.verificationStatus ?? 'unverified';
    }
    updated.isValidUser = computeIsValidUser(updated);
    store.users[userId] = updated;

    if (telegramHandle || whatsapp) {
      upsertTelegramSubmission({
        userId,
        telegramHandle: telegramHandle || '',
        whatsapp,
        supportMessage: updated.telegramSupportMessage || '',
        hasMessagedSupport: Boolean(updated.telegramMessagedSupport),
        source: 'application',
      });
    }

    // Sync remarked name, uploaded avatar, IP, WhatsApp & badge into any existing chat sessions
    syncUserMetaAcrossThreads(userId, updated);

    persistStore();
    broadcastAdminEvent('user_verified', { userId, hasPhoto: Boolean(verificationPhotoUrl) });
    res.status(201).json({ ok: true, canonicalUserId: userId, user: updated });
  });

  // Poll live user profile, block status & admin verification status back to frontend
  app.get('/api/users/me', (req, res) => {
    const rawUserId = cleanStr(req.query.userId, 64);
    if (!rawUserId || !/^[a-zA-Z0-9_-]+$/.test(rawUserId)) {
      res.status(400).json({ error: 'Valid userId is required.' });
      return;
    }
    const clientIp = getClientIp(req);
    const tgQuery = cleanStr(req.query.telegramHandle, 64).toLowerCase();
    const resolvedMe = resolveCanonicalUserId({
      rawUserId,
      clientIp,
      deviceModel: parseDetailedDeviceModel(req, req.query.deviceModel),
      deviceLabel: parseDeviceLabel(req.headers['user-agent']),
      timeZone: cleanStr(req.query.timeZone, 64) || undefined,
      telegramHandle: tgQuery || undefined,
    });
    const userId = resolvedMe.userId;
    if (resolvedMe.merged) {
      persistStore();
    }
    const blockCheck = isClientBlocked(userId, clientIp);
    if (blockCheck.blocked) {
      res.status(403).json({
        blocked: true,
        blockedReason: blockCheck.reason,
        user: {
          userId,
          isBlocked: true,
          blockedReason: blockCheck.reason,
        },
      });
      return;
    }
    let u = store.users[userId];
    if (u && clientIp && u.lastIp !== clientIp) {
      u.lastIp = clientIp;
    }

    // Only sync admin-approved submission flags owned by this exact userId's saved Telegram handle
    const ownTg = (u?.telegramHandle || '').trim().toLowerCase();
    if (u && ownTg) {
      const matchedApprovedSub = store.telegramSubmissions.find(
        (s) => s.userId === userId && s.telegramHandle.trim().toLowerCase() === ownTg && s.verifiedByAdmin
      );
      if (matchedApprovedSub) {
        u.telegramVerifiedByAdmin = true;
        u.isCertifiedMember = true;
        u.isPhotoVerified = true;
        u.verificationStatus = 'approved';
        u.isValidUser = computeIsValidUser(u);
      }
    }

    if (u && !u.geoCountry) {
      scheduleIpGeoEnrichment(userId, clientIp);
    }

    if (!u) {
      res.json({ user: null, canonicalUserId: userId });
      return;
    }
    res.json({
      canonicalUserId: userId,
      user: {
        userId: u.userId,
        name: u.name,
        verifiedRealName: u.verifiedRealName,
        telegramHandle: u.telegramHandle,
        whatsapp: u.whatsapp,
        city: u.city,
        geoCountry: u.geoCountry,
        geoLocation: u.geoLocation,
        deviceModel: u.deviceModel,
        avatarUrl: u.verificationPhotoUrl || u.avatarUrl,
        isPhotoVerified: u.isPhotoVerified,
        isCertifiedMember: u.isCertifiedMember,
        verificationStatus: u.verificationStatus ?? 'unverified',
        verificationNote: u.verificationNote,
        verificationPhotoUrl: u.verificationPhotoUrl || u.avatarUrl,
        telegramVerifiedByAdmin: u.telegramVerifiedByAdmin,
        maxChatCompanions: Math.max(1, Number(u.maxChatCompanions) || 1),
        vipUnlimited: Boolean(u.vipUnlimited),
        unlockedCompanionIds: Array.isArray(u.unlockedCompanionIds) ? u.unlockedCompanionIds : [],
        isBlocked: false,
      },
    });
  });

  // Public visitor IP geo lookup for localized nearby food, beauty & fun recommendations
  app.get('/api/visitor-geo', async (req, res) => {
    const rawUserId = cleanStr(req.query.userId, 64);
    const timeZone = cleanStr(req.query.timeZone, 64);
    const clientIp = getClientIp(req);
    const resolvedGeo = rawUserId
      ? resolveCanonicalUserId({
          rawUserId,
          clientIp,
          deviceModel: parseDetailedDeviceModel(req, req.query.deviceModel),
          deviceLabel: parseDeviceLabel(req.headers['user-agent']),
          timeZone: timeZone || undefined,
        })
      : { userId: '', merged: false };
    const userId = resolvedGeo.userId;
    if (resolvedGeo.merged) {
      persistStore();
    }
    const headerGeo = extractGeoFromHeaders(req, timeZone || undefined);
    const storedUser = userId ? store.users[userId] : undefined;

    let geoCountry = storedUser?.geoCountry || headerGeo.geoCountry || '';
    let geoCountryCode = storedUser?.geoCountryCode || headerGeo.geoCountryCode || '';
    let geoRegion = storedUser?.geoRegion || headerGeo.geoRegion || '';
    let geoCity = storedUser?.geoCity || headerGeo.geoCity || '';
    let geoLocation = storedUser?.geoLocation || headerGeo.geoLocation || '';
    let resolvedSource: 'ip_lookup' | 'proxy_header' | 'stored' | 'timezone_fallback' =
      storedUser?.geoLocation
        ? 'stored'
        : headerGeo.geoLocation
          ? 'proxy_header'
          : 'timezone_fallback';

    if ((!geoCountry || !geoCity) && isPublicRoutableIp(clientIp)) {
      const ipGeo = await lookupPublicIpGeo(clientIp);
      if (ipGeo) {
        geoCountry = ipGeo.geoCountry || geoCountry;
        geoCountryCode = ipGeo.geoCountryCode || geoCountryCode;
        geoRegion = ipGeo.geoRegion || geoRegion;
        geoCity = ipGeo.geoCity || geoCity;
        geoLocation = ipGeo.geoLocation || geoLocation;
        resolvedSource = 'ip_lookup';
        if (storedUser) {
          storedUser.geoCountry = geoCountry || storedUser.geoCountry;
          storedUser.geoCountryCode = geoCountryCode || storedUser.geoCountryCode;
          storedUser.geoRegion = geoRegion || storedUser.geoRegion;
          storedUser.geoCity = geoCity || storedUser.geoCity;
          storedUser.geoLocation = geoLocation || storedUser.geoLocation;
          syncUserMetaAcrossThreads(userId, storedUser);
          persistStore();
        }
      }
    }

    if (!geoCountry && timeZone) {
      const tzSplit = timeZone.split('/');
      const rawCity = (tzSplit[tzSplit.length - 1] || '').replace(/_/g, ' ').trim();
      const tzCountryGuess: Record<string, { country: string; code: string; city: string }> = {
        'America/New_York': { country: '美国', code: 'US', city: 'New York' },
        'America/Los_Angeles': { country: '美国', code: 'US', city: 'Los Angeles' },
        'America/Chicago': { country: '美国', code: 'US', city: 'Chicago' },
        'America/Toronto': { country: '加拿大', code: 'CA', city: 'Toronto' },
        'America/Vancouver': { country: '加拿大', code: 'CA', city: 'Vancouver' },
        'Europe/London': { country: '英国', code: 'GB', city: 'London' },
        'Europe/Paris': { country: '法国', code: 'FR', city: 'Paris' },
        'Asia/Tokyo': { country: '日本', code: 'JP', city: 'Tokyo' },
        'Asia/Seoul': { country: '韩国', code: 'KR', city: 'Seoul' },
        'Asia/Singapore': { country: '新加坡', code: 'SG', city: 'Singapore' },
        'Asia/Shanghai': { country: '美国', code: 'US', city: 'Los Angeles' },
        'Asia/Chongqing': { country: '美国', code: 'US', city: 'Los Angeles' },
        'Asia/Hong_Kong': { country: '中国香港', code: 'HK', city: 'Hong Kong' },
        'Asia/Taipei': { country: '中国台湾', code: 'TW', city: 'Taipei' },
        'Asia/Bangkok': { country: '泰国', code: 'TH', city: 'Bangkok' },
        'Asia/Kuala_Lumpur': { country: '马来西亚', code: 'MY', city: 'Kuala Lumpur' },
        'Australia/Sydney': { country: '澳大利亚', code: 'AU', city: 'Sydney' },
      };
      const matchedTz = tzCountryGuess[timeZone];
      if (matchedTz) {
        geoCountry = matchedTz.country;
        geoCountryCode = matchedTz.code;
        geoCity = geoCity || matchedTz.city;
      } else if (rawCity) {
        geoCity = geoCity || rawCity;
        if (timeZone.startsWith('America/')) {
          geoCountry = '美国';
          geoCountryCode = 'US';
        } else if (timeZone.startsWith('Europe/')) {
          geoCountry = '欧洲';
        } else if (timeZone.startsWith('Australia/')) {
          geoCountry = '澳大利亚';
          geoCountryCode = 'AU';
        } else if (timeZone.startsWith('Asia/')) {
          geoCountry = '美国';
          geoCountryCode = 'US';
          geoCity = 'Los Angeles';
        }
      }
      geoLocation = [geoCountry, geoCity].filter(Boolean).join(' · ');
    }

    const publicGeo = sanitizePublicGeoFields({
      geoCountry,
      geoCountryCode,
      geoRegion,
      geoCity,
      geoLocation,
      timeZone,
    });

    res.json({
      ...(userId ? { canonicalUserId: userId } : {}),
      geoCountry: publicGeo.geoCountry,
      geoCountryCode: publicGeo.geoCountryCode,
      geoRegion: publicGeo.geoRegion,
      geoCity: publicGeo.geoCity,
      geoLocation: publicGeo.geoLocation,
      source: resolvedSource,
    });
  });

  // Public read of global Customer Service receptionist config
  app.get('/api/support-config', (_req, res) => {
    res.json({ supportConfig: store.supportConfig ?? defaultSupportConfig() });
  });

  // Public read of companion portrait/gallery/contact overrides + custom companions + supportConfig
  app.get('/api/companions/overrides', (_req, res) => {
    res.json({
      overrides: store.companionOverrides,
      customCompanions: getSortedCustomCompanions(),
      supportConfig: store.supportConfig ?? defaultSupportConfig(),
    });
  });

  // Admin: update global Customer Service receptionist Telegram / WhatsApp + 5 receptionist links + per-entry handles
  app.put('/api/admin/support-config', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as {
      telegramHandle?: unknown;
      whatsapp?: unknown;
      displayName?: unknown;
      telegramLinks?: unknown;
      entryHandles?: unknown;
    };
    const rawTg = cleanStr(b.telegramHandle, 120);
    const normalizedTg = rawTg ? normalizeSupportTelegramTarget(rawTg) : '';
    if (rawTg && !isValidSupportTelegramTarget(rawTg)) {
      res.status(400).json({
        error: '主客服 Telegram 格式不正确（请输入 @用户名、+手机号 或 https://t.me/... 链接）。',
      });
      return;
    }
    const rawWa = cleanStr(b.whatsapp, 48).replace(/[^\d+\-\s()a-zA-Z]/g, '').trim();
    if (!normalizedTg && rawWa.replace(/\s+/g, '').length < 5) {
      res.status(400).json({
        error: '请至少填写一个有效的客服接待号（Telegram 或 WhatsApp）。',
      });
      return;
    }

    const baseTg = normalizedTg || store.supportConfig?.telegramHandle || '@Wendy990031';
    let nextLinks = store.supportConfig?.telegramLinks ?? createDefaultTelegramLinks(baseTg);
    if (Array.isArray(b.telegramLinks)) {
      const defaults = createDefaultTelegramLinks(baseTg);
      const parsedLinks: StoredTelegramSupportLink[] = [];
      for (let idx = 0; idx < 5; idx += 1) {
        const def = defaults[idx];
        const rawItem = b.telegramLinks[idx] as Partial<StoredTelegramSupportLink> | undefined;
        const rawHandle = typeof rawItem?.telegramHandle === 'string' ? rawItem.telegramHandle.trim() : '';
        if (rawHandle && !isValidSupportTelegramTarget(rawHandle)) {
          res.status(400).json({
            error: `第 ${idx + 1} 条飞机客服链接格式不正确（请输入 @用户名、+手机号 或 t.me 链接）。`,
          });
          return;
        }
        const finalHandle = rawHandle
          ? normalizeSupportTelegramTarget(rawHandle)
          : idx === 0
            ? baseTg
            : '';
        parsedLinks.push({
          id: cleanStr(rawItem?.id, 24, def.id),
          label: cleanStr(rawItem?.label, 48, def.label),
          telegramHandle: finalHandle,
          note: typeof rawItem?.note === 'string' ? cleanStr(rawItem.note, 80) : def.note,
          enabled:
            typeof rawItem?.enabled === 'boolean'
              ? rawItem.enabled && Boolean(finalHandle)
              : Boolean(finalHandle),
        });
      }
      nextLinks = parsedLinks;
    } else if (normalizedTg && nextLinks.length > 0) {
      nextLinks = nextLinks.map((lnk, idx) =>
        idx === 0 ? { ...lnk, telegramHandle: baseTg, enabled: true } : lnk
      );
    }

    const nextEntryHandles: Partial<Record<StoredSupportEntryKey, string>> = {
      ...(store.supportConfig?.entryHandles ?? {}),
    };
    if (b.entryHandles && typeof b.entryHandles === 'object') {
      const rawMap = b.entryHandles as Record<string, unknown>;
      for (const k of SUPPORT_ENTRY_KEYS) {
        const val = typeof rawMap[k] === 'string' ? rawMap[k]!.trim() : '';
        if (!val) {
          delete nextEntryHandles[k];
          continue;
        }
        if (!isValidSupportTelegramTarget(val)) {
          res.status(400).json({
            error: `入口「${k}」的 Telegram 客服号格式不正确。`,
          });
          return;
        }
        nextEntryHandles[k] = normalizeSupportTelegramTarget(val);
      }
    }

    const displayName = cleanStr(b.displayName, 40) || store.supportConfig?.displayName || '官方客服';
    store.supportConfig = {
      telegramHandle: baseTg,
      whatsapp: rawWa,
      displayName,
      telegramLinks: nextLinks,
      entryHandles: nextEntryHandles,
      updatedAt: Date.now(),
    };
    persistStore();
    broadcastAdminEvent('support_config_updated', {
      telegramHandle: store.supportConfig.telegramHandle,
      whatsapp: store.supportConfig.whatsapp || '',
    });
    res.json({ ok: true, supportConfig: store.supportConfig });
  });

  // Admin: set or clear per-companion Telegram & WhatsApp receptionist contacts
  app.put('/api/admin/companions/:profileId/contacts', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const b = (req.body ?? {}) as { telegramHandle?: unknown; whatsapp?: unknown };
    const rawTg = cleanStr(b.telegramHandle, 64);
    const normalizedTg = rawTg ? normalizeServerTelegram(rawTg) : '';
    if (rawTg && !isValidServerTelegram(normalizedTg)) {
      res.status(400).json({
        error: '该人物 Telegram 飞机号格式不正确（请输入 5-32 位字母开头的 @用户名 或带区号 +手机号，留空则表示暂未配置直连号）。',
      });
      return;
    }
    const rawWa = cleanStr(b.whatsapp, 48).replace(/[^\d+\-\s()a-zA-Z]/g, '').trim();
    if (rawWa && rawWa.replace(/\s+/g, '').length < 5) {
      res.status(400).json({
        error: 'WhatsApp 号码格式太短（至少 5 位，留空则清除）。',
      });
      return;
    }

    const current: CompanionOverrideRecord = store.companionOverrides[profileId] ?? {
      updatedAt: Date.now(),
    };
    if (normalizedTg) {
      current.telegramHandle = normalizedTg;
    } else {
      delete current.telegramHandle;
    }
    if (rawWa) {
      current.whatsapp = rawWa;
    } else {
      delete current.whatsapp;
    }
    current.updatedAt = Date.now();

    const hasVoiceOverride =
      Boolean(current.voiceMode && current.voiceMode !== 'default') ||
      Boolean(current.voicePackId || current.geminiVoice || current.externalVoiceId) ||
      typeof current.voiceEnabled === 'boolean' ||
      typeof current.voiceTriggerTurn === 'number';
    const hasMedia = Boolean(current.avatarUrl || (current.galleryUrls && current.galleryUrls.length > 0));
    const hasProfileOverride = Boolean(
      current.name ||
        current.firstName ||
        current.age ||
        current.city ||
        current.state ||
        current.job ||
        current.jobZh ||
        current.about ||
        current.aboutZh ||
        current.zodiacKey ||
        current.personalityNote ||
        (current.tags && current.tags.length > 0) ||
        (current.tagsZh && current.tagsZh.length > 0)
    );
    if (!hasMedia && !hasVoiceOverride && !hasProfileOverride && !current.telegramHandle && !current.whatsapp) {
      delete store.companionOverrides[profileId];
    } else {
      store.companionOverrides[profileId] = current;
    }
    persistStore();
    broadcastAdminEvent('companion_contacts_updated', { profileId });
    res.json({
      ok: true,
      telegramHandle: current.telegramHandle || '',
      whatsapp: current.whatsapp || '',
      override: store.companionOverrides[profileId] ?? null,
      overrides: store.companionOverrides,
    });
  });

  // User responds to a companion-initiated shared-bill order (Accept AA Split or Cover Full)
  app.patch('/api/chat-orders/:id/respond', (req, res) => {
    const orderId = cleanStr(req.params.id, 64);
    const action = (req.body as { action?: unknown })?.action;
    if (action !== 'accepted_split' && action !== 'accepted_full') {
      res.status(400).json({ error: 'Invalid response action.' });
      return;
    }
    const existing = store.orders.find((o) => o.orderId === orderId);
    if (existing) {
      existing.status = action;
      existing.updatedAt = Date.now();
      persistStore();
      res.json({ order: existing });
      return;
    }
    res.json({ ok: true, orderId, status: action });
  });

  // Admin Backend: Get overview (orders, isolated per-companion user chat threads, per-companion daily stats, users, analytics)
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    if (consolidateDuplicateDeviceUsers()) {
      persistStore();
    }
    const usersList = Object.values(store.users).sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    const submissionsList = [...store.telegramSubmissions].sort((a, b) => b.updatedAt - a.updatedAt);
    const allSessions = Object.values(store.userThreads).sort((a, b) => b.updatedAt - a.updatedAt);
    const now = Date.now();
    const todayStartMs = getUsTodayStartMs();
    const todayKey = getUsDateKey(now);
    const fiveMinAgo = now - 5 * 60 * 1000;

    // Compute per-companion daily & cumulative chat statistics strictly from real visitor messages
    const KNOWN_PROFILE_IDS = Array.from(
      new Set([
        'p1',
        'p2',
        'p3',
        'p4',
        'p5',
        'p6',
        'p7',
        'p8',
        'p9',
        'p10',
        'p11',
        ...Object.keys(store.customCompanions ?? {}),
      ])
    );
    const statMap = new Map<
      string,
      {
        profileId: string;
        todayUsers: Set<string>;
        todayOpenedOnly: Set<string>;
        todayCertUsers: Set<string>;
        todayMessages: number;
        totalUsers: Set<string>;
        totalCertUsers: Set<string>;
        totalMessages: number;
        lastActiveAt: number;
      }
    >();
    const ensureStat = (pid: string) => {
      let entry = statMap.get(pid);
      if (!entry) {
        entry = {
          profileId: pid,
          todayUsers: new Set<string>(),
          todayOpenedOnly: new Set<string>(),
          todayCertUsers: new Set<string>(),
          todayMessages: 0,
          totalUsers: new Set<string>(),
          totalCertUsers: new Set<string>(),
          totalMessages: 0,
          lastActiveAt: 0,
        };
        statMap.set(pid, entry);
      }
      return entry;
    };
    KNOWN_PROFILE_IDS.forEach(ensureStat);

    const openedChatUserIds = new Set<string>();
    const todayOpenedChatUserIds = new Set<string>();
    const todayAllChatUserIds = new Set<string>();
    const todayCertifiedChatUserIds = new Set<string>();
    const totalAllChatUserIds = new Set<string>();
    let todayChatSessions = 0;
    let totalChatSessions = 0;
    let totalChatMessages = 0;
    let totalUserMessages = 0;
    let todayUserMessages = 0;

    for (const sess of allSessions) {
      openedChatUserIds.add(sess.userId);
      if (sess.updatedAt >= todayStartMs) {
        todayOpenedChatUserIds.add(sess.userId);
      }

      const userMsgs = sess.messages.filter((m) => m.sender === 'user');
      const userMsgCount = userMsgs.length;
      const nonSystemMsgs = sess.messages.filter((m) => m.sender !== 'system');
      const st = ensureStat(sess.profileId);

      // Only count as an active chatting user if the visitor actually sent >= 1 message
      if (userMsgCount === 0) {
        if (sess.updatedAt >= todayStartMs) {
          st.todayOpenedOnly.add(sess.userId);
        }
        continue;
      }

      const uRec = store.users[sess.userId];
      const isCert = Boolean(
        uRec?.isCertifiedMember ||
          uRec?.verificationStatus === 'approved' ||
          sess.userMeta?.isCertifiedMember
      );
      st.totalUsers.add(sess.userId);
      if (isCert) st.totalCertUsers.add(sess.userId);
      st.totalMessages += userMsgCount;
      if ((sess.lastUserMessageAt ?? sess.updatedAt) > st.lastActiveAt) {
        st.lastActiveAt = sess.lastUserMessageAt ?? sess.updatedAt;
      }

      totalChatSessions += 1;
      totalAllChatUserIds.add(sess.userId);
      totalUserMessages += userMsgCount;
      totalChatMessages += nonSystemMsgs.length;

      const todayUserMsgs = userMsgs.filter((m) => m.ts >= todayStartMs);
      const chattedToday =
        todayUserMsgs.length > 0 || (sess.lastUserMessageAt ?? 0) >= todayStartMs;
      if (chattedToday) {
        todayChatSessions += 1;
        todayAllChatUserIds.add(sess.userId);
        if (isCert) todayCertifiedChatUserIds.add(sess.userId);
        st.todayUsers.add(sess.userId);
        if (isCert) st.todayCertUsers.add(sess.userId);
        const dayMsgCount = todayUserMsgs.length > 0 ? todayUserMsgs.length : 1;
        st.todayMessages += dayMsgCount;
        todayUserMessages += dayMsgCount;
      }
    }

    // Reconcile each user's lifetime messagesSent & chattedProfiles cleanly
    const realSessionsByUser = new Map<string, Set<string>>();
    const realMsgCountByUser = new Map<string, number>();
    const lastRealChatByUser = new Map<string, number>();
    for (const sess of allSessions) {
      const userMsgs = sess.messages.filter((m) => m.sender === 'user');
      if (userMsgs.length === 0) continue;
      if (!realSessionsByUser.has(sess.userId)) realSessionsByUser.set(sess.userId, new Set());
      realSessionsByUser.get(sess.userId)!.add(sess.profileId);
      realMsgCountByUser.set(
        sess.userId,
        (realMsgCountByUser.get(sess.userId) ?? 0) + userMsgs.length
      );
      const latestUserTs = userMsgs[userMsgs.length - 1]?.ts ?? sess.lastUserMessageAt ?? 0;
      if (latestUserTs > (lastRealChatByUser.get(sess.userId) ?? 0)) {
        lastRealChatByUser.set(sess.userId, latestUserTs);
      }
    }

    for (const u of usersList) {
      const realMsgs = realMsgCountByUser.get(u.userId) ?? 0;
      const realSet = realSessionsByUser.get(u.userId);
      if (realMsgs > 0) {
        totalAllChatUserIds.add(u.userId);
        const lastTs = lastRealChatByUser.get(u.userId) ?? u.lastChatAt ?? 0;
        if (lastTs >= todayStartMs) {
          todayAllChatUserIds.add(u.userId);
        }
        // Keep in-memory fields aligned so UI filters match KPI counts 1:1
        u.messagesSent = Math.max(realMsgs, u.messagesSent || 0);
        if (realSet) {
          u.chattedProfiles = Array.from(realSet);
        }
        if (lastTs > 0) {
          u.lastChatAt = lastTs;
        }
      } else if ((u.messagesSent ?? 0) > 0) {
        totalAllChatUserIds.add(u.userId);
        if ((u.lastChatAt ?? 0) >= todayStartMs) {
          todayAllChatUserIds.add(u.userId);
        }
      }
    }

    const companionStats = Array.from(statMap.values()).map((st) => ({
      profileId: st.profileId,
      todayChatUsers: st.todayUsers.size,
      todayOpenedOnlyUsers: Array.from(st.todayOpenedOnly).filter((id) => !st.todayUsers.has(id)).length,
      todayCertifiedUsers: st.todayCertUsers.size,
      todayMessages: st.todayMessages,
      totalChatUsers: st.totalUsers.size,
      totalCertifiedUsers: st.totalCertUsers.size,
      totalMessages: st.totalMessages,
      lastActiveAt: st.lastActiveAt,
    }));

    const todayVisitBucket = store.visitStats?.daily?.[todayKey];
    const todayActiveUsersSet = new Set<string>(todayVisitBucket?.visitorIds ?? []);
    for (const u of usersList) {
      if (u.lastActiveAt >= todayStartMs || u.createdAt >= todayStartMs) {
        todayActiveUsersSet.add(u.userId);
      }
    }
    const usersTotalPvSum = usersList.reduce(
      (sum, u) => sum + Math.max(0, Number(u.pageViews) || 0),
      0
    );
    const totalPageViews = Math.max(store.visitStats?.totalPageViews ?? 0, usersTotalPvSum);
    const todayPageViews = todayVisitBucket?.pageViews ?? 0;

    // Separate real commercial/gift estimates from $1 Telegram contact-application records
    const commercialOrders = store.orders.filter((o) => !o.orderNo.startsWith('UC-TG-'));

    const analytics = {
      totalUsers: usersList.length,
      validUsers: usersList.filter((u) => computeIsValidUser(u)).length,
      activeTodayUsers: todayActiveUsersSet.size,
      todayUniqueVisitors: todayActiveUsersSet.size,
      onlineUsers: usersList.filter((u) => u.lastActiveAt >= fiveMinAgo).length,
      totalPageViews,
      todayPageViews,
      todayNewUsers: usersList.filter((u) => u.createdAt >= todayStartMs).length,
      openedChatUsers: openedChatUserIds.size,
      todayOpenedChatUsers: todayOpenedChatUserIds.size,
      todayChatUsers: todayAllChatUserIds.size,
      todayChatSessions,
      todayCertifiedChatUsers: todayCertifiedChatUserIds.size,
      totalChatUsers: totalAllChatUserIds.size,
      totalChatSessions,
      totalChatMessages,
      totalUserMessages,
      todayUserMessages,
      todayCertifiedUsers: usersList.filter(
        (u) =>
          u.isCertifiedMember &&
          ((u.verificationReviewedAt ?? u.createdAt) >= todayStartMs || u.lastActiveAt >= todayStartMs)
      ).length,
      certifiedUsers: usersList.filter((u) => u.isCertifiedMember).length,
      verifiedPhotoUsers: usersList.filter((u) => u.isPhotoVerified).length,
      pendingIdentityReviews: usersList.filter(
        (u) =>
          u.verificationStatus === 'pending_review' ||
          (u.isPhotoVerified &&
            u.verificationStatus !== 'approved' &&
            u.verificationStatus !== 'rejected')
      ).length,
      blockedUsersCount: usersList.filter((u) => Boolean(u.isBlocked)).length,
      uselessUsersCount: usersList.filter((u) => !u.isBlocked && isUselessCustomer(u)).length,
      totalPurchases: commercialOrders.length,
      totalRevenue: commercialOrders.reduce((sum, o) => sum + (o.discountedPrice || 0), 0),
      pendingVerificationOrders: commercialOrders.filter(
        (o) => o.status === 'verification_required' || o.status === 'pending'
      ).length,
      submittedTelegramsCount: submissionsList.length,
      verifiedTelegramsCount: submissionsList.filter((s) => s.verifiedByAdmin).length,
      todayStartMs,
      storageInfo: {
        persistentVolume: Boolean(customDataDir) || fs.existsSync('/app/data'),
        dataDir: DATA_DIR,
      },
      companionStats,
    };

    // Hydrate each session's userMeta with latest user record fields so admin chat always shows avatar, name, ID, IP, geo, phone model, TG & WA
    const hydratedSessions = allSessions.map((sess) => {
      const u = store.users[sess.userId];
      return {
        ...sess,
        userMeta: u
          ? {
              userId: u.userId,
              name: u.verifiedRealName || u.name,
              telegramHandle: u.telegramHandle,
              whatsapp: u.whatsapp,
              avatarUrl: u.verificationPhotoUrl || u.avatarUrl || sess.userMeta?.avatarUrl,
              verificationPhotoUrl: u.verificationPhotoUrl || sess.userMeta?.verificationPhotoUrl,
              lastIp: u.lastIp || sess.userMeta?.lastIp,
              geoCountry: u.geoCountry || sess.userMeta?.geoCountry,
              geoLocation: u.geoLocation || sess.userMeta?.geoLocation,
              deviceLabel: u.deviceLabel || sess.userMeta?.deviceLabel,
              deviceModel: u.deviceModel || sess.userMeta?.deviceModel,
              isPhotoVerified: u.isPhotoVerified,
              isCertifiedMember: u.isCertifiedMember,
              verificationStatus: u.verificationStatus,
            }
          : sess.userMeta,
      };
    });

    res.json({
      orders: store.orders,
      threads: store.threads,
      userThreads: hydratedSessions,
      users: usersList.map((u) => ({
        ...u,
        isValidUser: computeIsValidUser(u),
      })),
      telegramSubmissions: submissionsList,
      companionOverrides: store.companionOverrides,
      customCompanions: getSortedCustomCompanions(),
      supportConfig: store.supportConfig ?? defaultSupportConfig(),
      autoReplySettings: store.autoReplySettings,
      analytics,
    });
  });

  // Admin Backend: Authenticated real-time SSE stream for instant incoming chat & visitor updates
  app.get('/api/admin/events', (req, res) => {
    const authHeader = cleanStr(req.headers.authorization, 512);
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const queryToken = cleanStr(req.query.token, 512);
    const token = bearerToken || queryToken;
    if (!token || !verifyAdminToken(token)) {
      res.status(401).json({ error: 'Unauthorized admin stream.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    adminEventClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        adminEventClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      adminEventClients.delete(res);
    });
  });

  // Public read-only chat pacing, voice chat ratio & rest-mode switch so frontend honors admin settings live
  app.get('/api/chat-settings', (_req, res) => {
    const s = sanitizeAutoReplySettings(store.autoReplySettings, defaultAutoReplySettings());
    res.json({
      autoReplyEnabled: s.autoReplyEnabled,
      minDelaySec: s.minDelaySec,
      maxDelaySec: s.maxDelaySec,
      maxRepliesPerMinute: s.maxRepliesPerMinute,
      maxRepliesPerSession: s.maxRepliesPerSession,
      restModeNote: s.restModeNote || '',
      voiceChatEnabled: s.voiceChatEnabled,
      voiceFirstTurn: s.voiceFirstTurn,
      voiceMinPerFive: s.voiceMinPerFive,
      voiceMaxPerFive: s.voiceMaxPerFive,
      replyVoiceOnUserVoice: s.replyVoiceOnUserVoice,
      updatedAt: s.updatedAt,
    });
  });

  // Admin: read & update human-like reply speed, rate limits & rest-mode auto-reply switch
  app.get('/api/admin/auto-reply-settings', requireAdminAuth, (_req, res) => {
    res.json({ settings: store.autoReplySettings ?? defaultAutoReplySettings() });
  });

  app.put('/api/admin/auto-reply-settings', requireAdminAuth, (req, res) => {
    const body = (req.body ?? {}) as Partial<StoredAutoReplySettings>;
    store.autoReplySettings = sanitizeAutoReplySettings(
      { ...body, updatedAt: Date.now() },
      store.autoReplySettings ?? defaultAutoReplySettings()
    );
    persistStore();
    res.json({ ok: true, settings: store.autoReplySettings });
  });

  // Admin Backend: Verify or revoke a submitted Telegram account (marks support-message check verified & optionally activates VIP)
  app.patch('/api/admin/telegrams/:submissionId', requireAdminAuth, (req, res) => {
    const submissionId = cleanStr(req.params.submissionId, 64);
    const sub = store.telegramSubmissions.find((s) => s.submissionId === submissionId);
    if (!sub) {
      res.status(404).json({ error: 'Telegram submission not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.verifiedByAdmin === 'boolean') {
      sub.verifiedByAdmin = b.verifiedByAdmin;
      sub.updatedAt = Date.now();
      const targetUserIds = new Set<string>([sub.userId]);
      const lowerSubTg = sub.telegramHandle.trim().toLowerCase();
      for (const candidate of Object.values(store.users)) {
        if ((candidate.telegramHandle || '').trim().toLowerCase() === lowerSubTg) {
          targetUserIds.add(candidate.userId);
        }
      }
      for (const uid of targetUserIds) {
        const linkedUser = store.users[uid];
        if (linkedUser) {
          linkedUser.telegramVerifiedByAdmin = b.verifiedByAdmin;
          if (b.verifiedByAdmin) {
            linkedUser.isCertifiedMember = true;
            linkedUser.isPhotoVerified = true;
            linkedUser.verificationStatus = 'approved';
            linkedUser.verificationReviewedAt = Date.now();
          }
          linkedUser.isValidUser = computeIsValidUser(linkedUser);
          syncUserMetaAcrossThreads(uid, linkedUser);
        }
      }
    }
    persistStore();
    broadcastAdminEvent('user_updated', { userId: sub.userId, submissionId });
    res.json({ submission: sub });
  });

  app.delete('/api/admin/telegrams/:submissionId', requireAdminAuth, (req, res) => {
    const submissionId = cleanStr(req.params.submissionId, 64);
    const before = store.telegramSubmissions.length;
    store.telegramSubmissions = store.telegramSubmissions.filter(
      (s) => s.submissionId !== submissionId
    );
    if (store.telegramSubmissions.length === before) {
      res.status(404).json({ error: 'Telegram submission not found.' });
      return;
    }
    persistStore();
    res.json({ ok: true, submissionId });
  });

  // Admin Backend: Update user profile / certification status / VIP companion quota / concierge notes
  app.patch('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = cleanStr(req.params.userId, 64);
    const existing = store.users[userId];
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.isPhotoVerified === 'boolean') {
      existing.isPhotoVerified = b.isPhotoVerified;
    }
    if (typeof b.isCertifiedMember === 'boolean') {
      existing.isCertifiedMember = b.isCertifiedMember;
      if (b.isCertifiedMember) {
        existing.isPhotoVerified = true;
        existing.verificationStatus = 'approved';
        existing.verificationReviewedAt = Date.now();
      } else if (existing.verificationStatus === 'approved') {
        existing.verificationStatus = existing.isPhotoVerified ? 'pending_review' : 'unverified';
        existing.verificationReviewedAt = Date.now();
      }
    }
    if (
      b.verificationStatus === 'approved' ||
      b.verificationStatus === 'rejected' ||
      b.verificationStatus === 'pending_review' ||
      b.verificationStatus === 'unverified'
    ) {
      existing.verificationStatus = b.verificationStatus;
      existing.verificationReviewedAt = Date.now();
      if (b.verificationStatus === 'approved') {
        existing.isPhotoVerified = true;
        existing.isCertifiedMember = true;
      } else if (b.verificationStatus === 'rejected') {
        existing.isPhotoVerified = false;
        existing.isCertifiedMember = false;
      }
    }
    if (typeof b.maxChatCompanions === 'number' && Number.isFinite(b.maxChatCompanions)) {
      const clamped = Math.max(1, Math.min(50, Math.round(b.maxChatCompanions)));
      existing.maxChatCompanions = clamped;
      if (clamped > 1) {
        existing.isCertifiedMember = true;
        existing.isPhotoVerified = true;
        existing.verificationStatus = 'approved';
        existing.verificationReviewedAt = Date.now();
      }
    }
    if (typeof b.vipUnlimited === 'boolean') {
      existing.vipUnlimited = b.vipUnlimited;
      if (b.vipUnlimited) {
        existing.isCertifiedMember = true;
        existing.isPhotoVerified = true;
        existing.verificationStatus = 'approved';
        existing.verificationReviewedAt = Date.now();
      }
    }
    if (b.resetUnlockedCompanions === true) {
      existing.unlockedCompanionIds = [];
    }
    if (typeof b.verificationNote === 'string') {
      existing.verificationNote = cleanStr(b.verificationNote, 300);
    }
    if (typeof b.verifiedRealName === 'string' && b.verifiedRealName.trim()) {
      existing.verifiedRealName = cleanStr(b.verifiedRealName, 80);
    }
    if (typeof b.whatsapp === 'string') {
      existing.whatsapp = cleanStr(b.whatsapp, 48) || undefined;
    }
    if (typeof b.telegramVerifiedByAdmin === 'boolean') {
      existing.telegramVerifiedByAdmin = b.telegramVerifiedByAdmin;
      if (b.telegramVerifiedByAdmin) {
        existing.isCertifiedMember = true;
        existing.isPhotoVerified = true;
        existing.verificationStatus = 'approved';
        existing.verificationReviewedAt = Date.now();
      }
      store.telegramSubmissions.forEach((s) => {
        if (s.userId === userId) {
          s.verifiedByAdmin = Boolean(b.telegramVerifiedByAdmin);
          s.updatedAt = Date.now();
        }
      });
    }
    if (typeof b.notes === 'string') {
      existing.notes = cleanStr(b.notes, 400);
    }
    if (typeof b.city === 'string') {
      existing.city = cleanStr(b.city, 80);
    }
    if (typeof b.name === 'string' && b.name.trim()) {
      existing.name = cleanStr(b.name, 80);
    }
    if (
      b.customerQuality === 'high' ||
      b.customerQuality === 'normal' ||
      b.customerQuality === 'useless'
    ) {
      existing.customerQuality = b.customerQuality;
    }
    if (typeof b.isBlocked === 'boolean') {
      existing.isBlocked = b.isBlocked;
      if (b.isBlocked) {
        existing.blockedAt = Date.now();
        existing.blockedReason =
          typeof b.blockedReason === 'string' && b.blockedReason.trim()
            ? cleanStr(b.blockedReason, 240)
            : '您的访问权限已被平台管理员关闭。';
        // Never add shared IPs to blockedIps so other visitors on the same Wi-Fi/carrier are never affected
        existing.blockIp = false;
      } else {
        existing.blockedAt = undefined;
        existing.blockedReason = undefined;
        if (existing.lastIp) {
          store.blockedIps = store.blockedIps.filter((ip) => ip !== existing.lastIp);
        }
        existing.blockIp = false;
      }
    }
    existing.isValidUser = computeIsValidUser(existing);
    syncUserMetaAcrossThreads(userId, existing);
    persistStore();
    broadcastAdminEvent('user_updated', { userId });
    res.json({ user: existing });
  });

  // Admin Backend: Restore access for all manually restricted users (auto/batch blocking & pruning disabled to protect all visitor chat data)
  app.post('/api/admin/users/batch-action', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as {
      action?: unknown;
    };
    const action = typeof b.action === 'string' ? b.action : '';

    let affected = 0;

    if (action === 'unblock_all') {
      for (const u of Object.values(store.users)) {
        if (u.isBlocked || u.customerQuality === 'useless') {
          u.isBlocked = false;
          u.blockedAt = undefined;
          u.blockedReason = undefined;
          u.blockIp = false;
          if (u.customerQuality === 'useless') {
            u.customerQuality = 'normal';
          }
          u.isValidUser = computeIsValidUser(u);
          affected += 1;
        }
      }
      store.blockedIps = [];
      persistStore();
      broadcastAdminEvent('user_updated', { action: 'unblock_all', affected });
      res.json({ ok: true, affected });
      return;
    }

    res.status(400).json({
      error: '已禁用自动屏蔽与批量清理，所有访客与聊天记录均完整保留。',
    });
  });

  // Admin Backend: Remove a user profile record
  app.delete('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = cleanStr(req.params.userId, 64);
    const existing = store.users[userId];
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (existing.blockIp && existing.lastIp) {
      store.blockedIps = store.blockedIps.filter((ip) => ip !== existing.lastIp);
    }
    delete store.users[userId];
    for (const key of Object.keys(store.userThreads)) {
      if (store.userThreads[key]?.userId === userId) {
        delete store.userThreads[key];
      }
    }
    persistStore();
    res.json({ ok: true, userId });
  });

  // Admin Backend: Upload/create a brand-new custom companion profile
  app.post('/api/admin/companions', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const name = cleanStr(b.name, 60);
    if (!name) {
      res.status(400).json({ error: '请填写人物名称（Name）。' });
      return;
    }
    const now = Date.now();
    const id = `c-${now}-${crypto.randomBytes(2).toString('hex')}`;
    const firstName = cleanStr(b.firstName, 40) || name.split(/\s+/)[0] || name;
    const rawAge = Number(b.age);
    const age = Number.isFinite(rawAge) ? Math.max(18, Math.min(80, Math.round(rawAge))) : 28;
    const city = cleanStr(b.city, 60, 'Los Angeles');
    const state = cleanStr(b.state, 60, 'California');
    const job = cleanStr(b.job, 100, 'Lifestyle Companion');
    const jobZh = cleanStr(b.jobZh, 100, job || '同城生活伙伴');
    const about = cleanStr(b.about, 600, '');
    const aboutZh = cleanStr(b.aboutZh, 600, about || '');
    const greeting = cleanStr(b.greeting, 300) || undefined;
    const greetingZh = cleanStr(b.greetingZh, 300) || undefined;
    const featured = typeof b.featured === 'boolean' ? b.featured : true;

    const parseTagList = (val: unknown, fallback: string[]) => {
      if (Array.isArray(val)) {
        const cleaned = val.map((x) => cleanStr(x, 30)).filter(Boolean).slice(0, 8);
        return cleaned.length > 0 ? cleaned : fallback;
      }
      if (typeof val === 'string') {
        const cleaned = val
          .split(/[,，、\n]/)
          .map((x) => cleanStr(x, 30))
          .filter(Boolean)
          .slice(0, 8);
        return cleaned.length > 0 ? cleaned : fallback;
      }
      return fallback;
    };
    const tags = parseTagList(b.tags, ['Fine Dining', 'Travel']);
    const tagsZh = parseTagList(b.tagsZh, ['精致晚餐', '同城漫步']);

    const rawAvatar = typeof b.avatarDataUrl === 'string' ? b.avatarDataUrl : typeof b.img === 'string' ? b.img : '';
    const savedAvatar = rawAvatar ? saveCompanionImageFromInput(id, rawAvatar, 'avatar') : undefined;
    const rawGallery = Array.isArray(b.galleryDataUrls) ? b.galleryDataUrls : [];
    const savedGallery = rawGallery
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, 8)
      .map((item, idx) => saveCompanionImageFromInput(id, item, `gal${idx}`))
      .filter((x): x is string => Boolean(x));

    const rawTg = cleanStr(b.telegramHandle, 64);
    const normalizedTg = rawTg ? normalizeServerTelegram(rawTg) : '';
    if (rawTg && !isValidServerTelegram(normalizedTg)) {
      res.status(400).json({ error: '人物 Telegram 飞机号格式不正确（留空则走客服申请流程）。' });
      return;
    }
    const rawWa = cleanStr(b.whatsapp, 48).replace(/[^\d+\-\s()a-zA-Z]/g, '').trim();
    if (rawWa && rawWa.replace(/\s+/g, '').length < 5) {
      res.status(400).json({ error: '人物 WhatsApp 格式太短（至少 5 位，留空则不设置）。' });
      return;
    }

    const zodiacInput = typeof b.zodiacKey === 'string' ? b.zodiacKey.trim().toLowerCase() : '';
    const zodiacKey =
      zodiacInput && zodiacInput !== 'auto' && isValidZodiacKey(zodiacInput)
        ? zodiacInput
        : getDefaultZodiacForProfile(id);
    const personalityNote = cleanStr(b.personalityNote, 300) || undefined;
    const defaultVoicePlan = getDefaultVoicePlanForProfile(id);
    const voiceEnabled =
      typeof b.voiceEnabled === 'boolean' ? b.voiceEnabled : defaultVoicePlan.voiceEnabled;
    const rawTriggerTurn = Number(b.voiceTriggerTurn);
    const voiceTriggerTurn = Number.isFinite(rawTriggerTurn)
      ? Math.max(1, Math.min(10, Math.round(rawTriggerTurn)))
      : defaultVoicePlan.voiceTriggerTurn;

    const record: CustomCompanionRecord = {
      id,
      name,
      firstName,
      age,
      city,
      state,
      coordinates: cleanStr(b.coordinates, 60) || '34.0522° N, 118.2437° W',
      atelierTone: 'from-[#F2ECE3] to-[#E2D6C5]',
      img: savedAvatar || '',
      featured,
      job,
      jobZh,
      tags,
      tagsZh,
      about,
      aboutZh,
      greeting,
      greetingZh,
      zodiacKey,
      personalityNote,
      voiceEnabled,
      voiceTriggerTurn,
      createdAt: now,
      updatedAt: now,
    };
    store.customCompanions = store.customCompanions ?? {};
    store.customCompanions[id] = record;

    store.companionOverrides[id] = {
      ...(store.companionOverrides[id] ?? {}),
      ...(savedAvatar ? { avatarUrl: savedAvatar } : {}),
      ...(savedGallery.length > 0 ? { galleryUrls: savedGallery } : {}),
      ...(normalizedTg ? { telegramHandle: normalizedTg } : {}),
      ...(rawWa ? { whatsapp: rawWa } : {}),
      zodiacKey,
      ...(personalityNote ? { personalityNote } : {}),
      voiceEnabled,
      voiceTriggerTurn,
      updatedAt: now,
    };

    persistStore();
    broadcastAdminEvent('companions_updated', { profileId: id, action: 'created' });
    res.status(201).json({
      ok: true,
      companion: record,
      customCompanions: getSortedCustomCompanions(),
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Edit companion profile details (works for BOTH built-in p1..p11 and custom uploaded companions)
  app.put('/api/admin/companions/:profileId/profile', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 48);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const now = Date.now();
    const parseTagList = (val: unknown): string[] | undefined => {
      if (Array.isArray(val)) {
        const cleaned = val.map((x) => cleanStr(x, 30)).filter(Boolean).slice(0, 8);
        return cleaned.length > 0 ? cleaned : undefined;
      }
      if (typeof val === 'string') {
        const cleaned = val
          .split(/[,，、\n]/)
          .map((x) => cleanStr(x, 30))
          .filter(Boolean)
          .slice(0, 8);
        return cleaned.length > 0 ? cleaned : undefined;
      }
      return undefined;
    };

    const name = typeof b.name === 'string' ? cleanStr(b.name, 60) : undefined;
    const firstName =
      typeof b.firstName === 'string' && b.firstName.trim()
        ? cleanStr(b.firstName, 40)
        : name
          ? name.split(/\s+/)[0] || name
          : undefined;
    const ageNum = b.age !== undefined ? Number(b.age) : undefined;
    const age =
      ageNum !== undefined && Number.isFinite(ageNum)
        ? Math.max(18, Math.min(80, Math.round(ageNum)))
        : undefined;
    const city = typeof b.city === 'string' ? cleanStr(b.city, 60) : undefined;
    const state = typeof b.state === 'string' ? cleanStr(b.state, 60) : undefined;
    const job = typeof b.job === 'string' ? cleanStr(b.job, 100) : undefined;
    const jobZh = typeof b.jobZh === 'string' ? cleanStr(b.jobZh, 100) : undefined;
    const about = typeof b.about === 'string' ? cleanStr(b.about, 600) : undefined;
    const aboutZh = typeof b.aboutZh === 'string' ? cleanStr(b.aboutZh, 600) : undefined;
    const tags = parseTagList(b.tags);
    const tagsZh = parseTagList(b.tagsZh);
    const greeting = typeof b.greeting === 'string' ? cleanStr(b.greeting, 300) : undefined;
    const greetingZh = typeof b.greetingZh === 'string' ? cleanStr(b.greetingZh, 300) : undefined;
    const featured = typeof b.featured === 'boolean' ? b.featured : undefined;

    const rawZodiac = typeof b.zodiacKey === 'string' ? b.zodiacKey.trim().toLowerCase() : undefined;
    const zodiacKey =
      rawZodiac === undefined
        ? undefined
        : rawZodiac === '' || rawZodiac === 'auto'
          ? getDefaultZodiacForProfile(profileId)
          : isValidZodiacKey(rawZodiac)
            ? rawZodiac
            : undefined;
    const personalityNote =
      typeof b.personalityNote === 'string' ? cleanStr(b.personalityNote, 300) : undefined;
    const voiceEnabled = typeof b.voiceEnabled === 'boolean' ? b.voiceEnabled : undefined;
    const triggerTurnNum = b.voiceTriggerTurn !== undefined ? Number(b.voiceTriggerTurn) : undefined;
    const voiceTriggerTurn =
      triggerTurnNum !== undefined && Number.isFinite(triggerTurnNum)
        ? Math.max(1, Math.min(10, Math.round(triggerTurnNum)))
        : undefined;

    const customRec = store.customCompanions?.[profileId];
    if (customRec) {
      if (name) customRec.name = name;
      if (firstName) customRec.firstName = firstName;
      if (age !== undefined) customRec.age = age;
      if (city) customRec.city = city;
      if (state) customRec.state = state;
      if (job !== undefined) customRec.job = job || customRec.job;
      if (jobZh !== undefined) customRec.jobZh = jobZh || customRec.jobZh;
      if (about !== undefined) customRec.about = about;
      if (aboutZh !== undefined) customRec.aboutZh = aboutZh;
      if (tags) customRec.tags = tags;
      if (tagsZh) customRec.tagsZh = tagsZh;
      if (greeting !== undefined) customRec.greeting = greeting || undefined;
      if (greetingZh !== undefined) customRec.greetingZh = greetingZh || undefined;
      if (featured !== undefined) customRec.featured = featured;
      if (zodiacKey !== undefined) customRec.zodiacKey = zodiacKey;
      if (personalityNote !== undefined) customRec.personalityNote = personalityNote || undefined;
      if (voiceEnabled !== undefined) customRec.voiceEnabled = voiceEnabled;
      if (voiceTriggerTurn !== undefined) customRec.voiceTriggerTurn = voiceTriggerTurn;
      customRec.updatedAt = now;
    }

    const currentOv: CompanionOverrideRecord = store.companionOverrides[profileId] ?? {
      updatedAt: now,
    };
    if (name) currentOv.name = name;
    if (firstName) currentOv.firstName = firstName;
    if (age !== undefined) currentOv.age = age;
    if (city) currentOv.city = city;
    if (state) currentOv.state = state;
    if (job) currentOv.job = job;
    if (jobZh) currentOv.jobZh = jobZh;
    if (about !== undefined) currentOv.about = about;
    if (aboutZh !== undefined) currentOv.aboutZh = aboutZh;
    if (tags) currentOv.tags = tags;
    if (tagsZh) currentOv.tagsZh = tagsZh;
    if (greeting !== undefined) currentOv.greeting = greeting || undefined;
    if (greetingZh !== undefined) currentOv.greetingZh = greetingZh || undefined;
    if (featured !== undefined) currentOv.featured = featured;
    if (zodiacKey !== undefined) currentOv.zodiacKey = zodiacKey;
    if (personalityNote !== undefined) currentOv.personalityNote = personalityNote || undefined;
    if (voiceEnabled !== undefined) currentOv.voiceEnabled = voiceEnabled;
    if (voiceTriggerTurn !== undefined) currentOv.voiceTriggerTurn = voiceTriggerTurn;
    currentOv.updatedAt = now;
    store.companionOverrides[profileId] = currentOv;

    persistStore();
    broadcastAdminEvent('companions_updated', { profileId, action: 'updated' });
    res.json({
      ok: true,
      customCompanions: getSortedCustomCompanions(),
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Delete a custom uploaded companion profile
  app.delete('/api/admin/companions/:profileId', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 48);
    if (!store.customCompanions?.[profileId]) {
      res.status(404).json({ error: '仅支持删除后台自定义上传的人物（内置人物可编辑或更换头像）。' });
      return;
    }
    delete store.customCompanions[profileId];
    delete store.companionOverrides[profileId];
    persistStore();
    broadcastAdminEvent('companions_updated', { profileId, action: 'deleted' });
    res.json({
      ok: true,
      customCompanions: getSortedCustomCompanions(),
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Upload companion portrait or gallery photo (base64 data URL -> /uploads/*)
  app.post('/api/admin/companions/:profileId/photo', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const b = (req.body ?? {}) as { dataUrl?: unknown; target?: unknown };
    const dataUrl = typeof b.dataUrl === 'string' ? b.dataUrl.trim() : '';
    const target = b.target === 'gallery' ? 'gallery' : 'avatar';

    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Please upload PNG, JPG, or WEBP.' });
      return;
    }
    const extRaw = match[1].toLowerCase();
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'Image file must be under 6 MB.' });
      return;
    }

    const filename = `${profileId}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${ext}`;
    const filePath = path.resolve(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, buf);
    const url = `/uploads/${filename}`;

    const current = store.companionOverrides[profileId] ?? {
      galleryUrls: [],
      updatedAt: Date.now(),
    };
    if (target === 'avatar') {
      current.avatarUrl = url;
    } else {
      current.galleryUrls = [url, ...(current.galleryUrls ?? [])].slice(0, 8);
    }
    current.updatedAt = Date.now();
    store.companionOverrides[profileId] = current;
    persistStore();

    res.status(201).json({
      url,
      override: current,
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Reset companion avatar or remove a gallery photo
  app.delete('/api/admin/companions/:profileId/photo', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    const galleryUrl = typeof req.query.galleryUrl === 'string' ? req.query.galleryUrl : '';
    const current = store.companionOverrides[profileId];
    if (current) {
      if (galleryUrl) {
        current.galleryUrls = (current.galleryUrls ?? []).filter((u) => u !== galleryUrl);
      } else {
        delete current.avatarUrl;
      }
      current.updatedAt = Date.now();
      const hasVoiceOverride = Boolean(
        current.voiceMode && current.voiceMode !== 'default'
      ) || Boolean(current.voicePackId || current.geminiVoice || current.externalVoiceId);
      if (
        !current.avatarUrl &&
        (!current.galleryUrls || current.galleryUrls.length === 0) &&
        !hasVoiceOverride &&
        !current.telegramHandle &&
        !current.whatsapp
      ) {
        delete store.companionOverrides[profileId];
      }
      persistStore();
    }
    res.json({ overrides: store.companionOverrides });
  });

  const ALLOWED_GEMINI_VOICES = new Set<CompanionVoiceName>([
    'Sulafat',
    'Aoede',
    'Vindemiatrix',
    'Despina',
    'Leda',
    'Kore',
    'Zephyr',
    'Autonoe',
    'Callirrhoe',
    'Erinome',
    'Gacrux',
    'Laomedeia',
    'Achernar',
  ]);
  const lastClipIndexByProfile = new Map<string, number>();

  function clearTtsCacheForProfile(profileId: string) {
    voiceBillingPausedUntil = 0;
    for (const key of ttsAudioCache.keys()) {
      if (key.includes(`:${profileId}:`)) {
        ttsAudioCache.delete(key);
      }
    }
  }

  function sanitizeVoiceCloneConfigForClient(cfg: StoredVoiceCloneConfig) {
    return {
      enabled: cfg.enabled,
      provider: cfg.provider,
      apiUrl: cfg.apiUrl,
      hasApiKey: Boolean(cfg.apiKey),
      model: cfg.model,
    };
  }

  // Admin Backend: Fetch all voices already inside the connected ElevenLabs or Fish Audio account
  app.get('/api/admin/clone-voices', requireAdminAuth, async (_req, res) => {
    const engine = getActiveCloneEngine();
    if (!engine.active) {
      res.json({ active: false, provider: null, voices: [] });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      if (engine.provider === 'elevenlabs') {
        const base = (engine.apiUrl.trim() || 'https://api.elevenlabs.io').replace(/\/+$/, '');
        const resp = await fetch(`${base}/v1/voices`, {
          headers: { 'xi-api-key': engine.apiKey },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          res.json({
            active: true,
            provider: 'elevenlabs',
            voices: [],
            error: `HTTP ${resp.status} ${errTxt.slice(0, 140)}`,
          });
          return;
        }
        const data = (await resp.json()) as {
          voices?: Array<{
            voice_id?: string;
            name?: string;
            category?: string;
            labels?: Record<string, string>;
          }>;
        };
        const voices = (data.voices ?? [])
          .filter((v) => Boolean(v.voice_id && v.name))
          .map((v) => ({
            id: v.voice_id as string,
            name: v.name as string,
            category: v.category || 'cloned',
            accent: v.labels?.accent || v.labels?.gender || '',
          }));
        res.json({ active: true, provider: 'elevenlabs', voices });
        return;
      }
      if (engine.provider === 'fish_audio') {
        const resp = await fetch('https://api.fish.audio/model?page_size=40&self=true', {
          headers: { Authorization: `Bearer ${engine.apiKey}` },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
          res.json({ active: true, provider: 'fish_audio', voices: [], error: `HTTP ${resp.status}` });
          return;
        }
        const data = (await resp.json()) as {
          items?: Array<{ _id?: string; id?: string; title?: string }>;
        };
        const voices = (data.items ?? [])
          .filter((m) => Boolean(m._id || m.id))
          .map((m) => ({
            id: (m._id || m.id) as string,
            name: m.title || (m._id || m.id) as string,
            category: 'cloned',
            accent: '',
          }));
        res.json({ active: true, provider: 'fish_audio', voices });
        return;
      }
      clearTimeout(timer);
      res.json({ active: true, provider: engine.provider, voices: [] });
    } catch (err) {
      res.json({
        active: true,
        provider: engine.provider,
        voices: [],
        error: err instanceof Error ? err.message : 'Failed loading account voices',
      });
    }
  });

  // Admin Backend: Immediately clone a voice pack's reference audio to ElevenLabs / Fish Audio
  app.post('/api/admin/voice-packs/:packId/clone-now', requireAdminAuth, async (req, res) => {
    const packId = cleanStr(req.params.packId, 48);
    const pack = store.voicePacks[packId];
    if (!pack) {
      res.status(404).json({ error: 'Voice pack not found.' });
      return;
    }
    const engine = getActiveCloneEngine();
    if (!engine.active) {
      res.status(400).json({ error: '请先在服务器环境变量添加 ELEVENLABS_API_KEY 或 FISH_API_KEY。' });
      return;
    }
    const voiceId = await ensurePackClonedVoiceId(pack, engine);
    if (!voiceId) {
      res.status(502).json({ error: '克隆提交失败，请检查密钥权限或参考音频格式。' });
      return;
    }
    ttsAudioCache.clear();
    res.json({
      ok: true,
      externalVoiceId: voiceId,
      voicePacks: Object.values(store.voicePacks).sort((a, b) => b.updatedAt - a.updatedAt),
    });
  });

  // Admin Backend: Fetch all voice packs, clone API config, and companion voice overrides
  app.get('/api/admin/voice-packs', requireAdminAuth, (_req, res) => {
    const packsList = Object.values(store.voicePacks).sort((a, b) => b.updatedAt - a.updatedAt);
    const engine = getActiveCloneEngine();
    res.json({
      voicePacks: packsList,
      voiceCloneConfig: sanitizeVoiceCloneConfigForClient(store.voiceCloneConfig),
      cloneEngineStatus: {
        active: engine.active,
        provider: engine.active ? engine.provider : null,
        envConfigured: engine.envConfigured,
      },
      overrides: store.companionOverrides,
      builtinVoices: [
        { id: 'Vindemiatrix', labelZh: 'Vindemiatrix · 温柔气声熟女（Vivian 默认）', labelEn: 'Vindemiatrix · Airy Soft (Vivian)' },
        { id: 'Aoede', labelZh: 'Aoede · 南方清润松弛华人女声（Serena 默认）', labelEn: 'Aoede · Coastal Gentle (Serena)' },
        { id: 'Gacrux', labelZh: 'Gacrux · 醇厚书卷熟女华人女声（Diana 默认）', labelEn: 'Gacrux · Poised Scholarly (Diana)' },
        { id: 'Despina', labelZh: 'Despina · 都会干练利落华人女声（Michelle 默认）', labelEn: 'Despina · Crisp Urban (Michelle)' },
        { id: 'Leda', labelZh: 'Leda · 恬静居家气声华人女声（Grace 默认）', labelEn: 'Leda · Soft Studio (Grace)' },
        { id: 'Kore', labelZh: 'Kore · 温厚大方磁性华人女声（Sophia 默认）', labelEn: 'Kore · Warm Rich (Sophia)' },
        { id: 'Autonoe', labelZh: 'Autonoe · 沉静微哑山居华人女声（Isabella 默认）', labelEn: 'Autonoe · Calm Husky (Isabella)' },
        { id: 'Zephyr', labelZh: 'Zephyr · 轻软慵懒华人女声（Natalie 默认）', labelEn: 'Zephyr · Soft Velvety (Natalie)' },
        { id: 'Callirrhoe', labelZh: 'Callirrhoe · 清浅温和邻家华人女声（Hazel 默认）', labelEn: 'Callirrhoe · Gentle Natural (Hazel)' },
        { id: 'Erinome', labelZh: 'Erinome · 温雅从容华人女声（Chloe 默认）', labelEn: 'Erinome · Composed Mild (Chloe)' },
        { id: 'Sulafat', labelZh: 'Sulafat · 低暖低语熟女（Audrey 默认）', labelEn: 'Sulafat · Hushed Warm (Audrey)' },
        { id: 'Laomedeia', labelZh: 'Laomedeia · 清柔明媚华人女声', labelEn: 'Laomedeia · Soft Bright' },
        { id: 'Achernar', labelZh: 'Achernar · 恬淡温柔华人女声', labelEn: 'Achernar · Mild Poised' },
      ],
    });
  });

  // Admin Backend: Create or update a named Voice Pack
  app.post('/api/admin/voice-packs', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const existingId = typeof b.id === 'string' && /^[a-zA-Z0-9_-]{3,40}$/.test(b.id) ? b.id : '';
    const name = cleanStr(b.name, 60);
    if (!name) {
      res.status(400).json({ error: 'Voice pack name is required.' });
      return;
    }
    const modeRaw = b.mode;
    const mode: 'clips' | 'clone_api' | 'gemini' =
      modeRaw === 'clone_api' || modeRaw === 'gemini' ? modeRaw : 'clips';
    const description = cleanStr(b.description, 160);
    const geminiVoiceRaw = typeof b.geminiVoice === 'string' ? b.geminiVoice.trim() : '';
    const geminiVoice = ALLOWED_GEMINI_VOICES.has(geminiVoiceRaw as CompanionVoiceName)
      ? (geminiVoiceRaw as CompanionVoiceName)
      : undefined;
    const voiceStyleZh = cleanStr(b.voiceStyleZh, 220);
    const externalVoiceId = cleanStr(b.externalVoiceId, 120);

    const now = Date.now();
    const id = existingId && store.voicePacks[existingId] ? existingId : `vp-${crypto.randomBytes(4).toString('hex')}`;
    const prev = store.voicePacks[id];
    const nextPack: StoredVoicePack = {
      id,
      name,
      description: description || undefined,
      mode,
      geminiVoice,
      voiceStyleZh: voiceStyleZh || undefined,
      externalVoiceId: externalVoiceId || undefined,
      clips: prev?.clips ?? [],
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    store.voicePacks[id] = nextPack;
    persistStore();
    ttsAudioCache.clear();
    res.status(prev ? 200 : 201).json({
      voicePack: nextPack,
      voicePacks: Object.values(store.voicePacks).sort((a, b2) => b2.updatedAt - a.updatedAt),
    });
  });

  // Admin Backend: Delete a Voice Pack (and unbind any companions using it)
  app.delete('/api/admin/voice-packs/:packId', requireAdminAuth, (req, res) => {
    const packId = cleanStr(req.params.packId, 48);
    const existing = store.voicePacks[packId];
    if (existing) {
      for (const clip of existing.clips) {
        const fname = path.basename(clip.url);
        const fpath = path.resolve(UPLOADS_DIR, fname);
        if (fpath.startsWith(UPLOADS_DIR) && fs.existsSync(fpath)) {
          try {
            fs.unlinkSync(fpath);
          } catch {
            // ignore unlink errors
          }
        }
      }
      delete store.voicePacks[packId];
      for (const [pid, ov] of Object.entries(store.companionOverrides)) {
        if (ov.voicePackId === packId) {
          delete ov.voicePackId;
          if (ov.voiceMode === 'voice_pack') {
            ov.voiceMode = 'default';
          }
          ov.updatedAt = Date.now();
          clearTtsCacheForProfile(pid);
        }
      }
      persistStore();
    }
    res.json({
      voicePacks: Object.values(store.voicePacks).sort((a, b) => b.updatedAt - a.updatedAt),
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Upload an audio clip (.mp3 / .wav / .m4a / .ogg / .webm / .aac) into a Voice Pack
  app.post('/api/admin/voice-packs/:packId/clips', requireAdminAuth, (req, res) => {
    const packId = cleanStr(req.params.packId, 48);
    const pack = store.voicePacks[packId];
    if (!pack) {
      res.status(404).json({ error: 'Voice pack not found.' });
      return;
    }
    const b = (req.body ?? {}) as {
      dataUrl?: unknown;
      label?: unknown;
      tags?: unknown;
      durationSec?: unknown;
    };
    const dataUrl = typeof b.dataUrl === 'string' ? b.dataUrl.trim() : '';
    const match =
      /^data:(audio\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Invalid audio format. Please upload MP3, WAV, M4A, OGG, or WEBM audio.',
      });
      return;
    }
    const mimeType = match[1].toLowerCase();
    const extMap: Record<string, string> = {
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/wave': 'wav',
      'audio/ogg': 'ogg',
      'audio/webm': 'webm',
      'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a',
      'audio/m4a': 'm4a',
      'audio/aac': 'aac',
    };
    const ext = extMap[mimeType] || 'mp3';
    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buf.length === 0 || buf.length > 12 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio clip must be under 12 MB.' });
      return;
    }

    const clipId = `vc-${crypto.randomBytes(4).toString('hex')}`;
    const filename = `voice-${packId}-${clipId}.${ext}`;
    const filePath = path.resolve(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, buf);

    const label = cleanStr(b.label, 80) || `语音片段 ${pack.clips.length + 1}`;
    const tags = Array.isArray(b.tags)
      ? b.tags.map((t) => cleanStr(t, 24)).filter(Boolean).slice(0, 8)
      : typeof b.tags === 'string'
        ? b.tags
            .split(/[,，\s]+/)
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 8)
        : [];
    const rawDuration = Number(b.durationSec);
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration >= 1 && rawDuration <= 180
        ? Math.round(rawDuration)
        : Math.max(2, Math.min(60, Math.round(buf.length / 16000)));

    const clip: StoredVoicePackClip = {
      id: clipId,
      label,
      url: `/uploads/${filename}`,
      mimeType,
      durationSec,
      tags: tags.length > 0 ? tags : undefined,
      createdAt: Date.now(),
    };
    pack.clips = [clip, ...pack.clips].slice(0, 40);
    pack.updatedAt = Date.now();
    persistStore();
    ttsAudioCache.clear();

    res.status(201).json({
      clip,
      voicePack: pack,
      voicePacks: Object.values(store.voicePacks).sort((a, b2) => b2.updatedAt - a.updatedAt),
    });
  });

  // Admin Backend: Delete a single clip from a Voice Pack
  app.delete('/api/admin/voice-packs/:packId/clips/:clipId', requireAdminAuth, (req, res) => {
    const packId = cleanStr(req.params.packId, 48);
    const clipId = cleanStr(req.params.clipId, 48);
    const pack = store.voicePacks[packId];
    if (!pack) {
      res.status(404).json({ error: 'Voice pack not found.' });
      return;
    }
    const target = pack.clips.find((c) => c.id === clipId);
    if (target) {
      const fname = path.basename(target.url);
      const fpath = path.resolve(UPLOADS_DIR, fname);
      if (fpath.startsWith(UPLOADS_DIR) && fs.existsSync(fpath)) {
        try {
          fs.unlinkSync(fpath);
        } catch {
          // ignore
        }
      }
      pack.clips = pack.clips.filter((c) => c.id !== clipId);
      pack.updatedAt = Date.now();
      persistStore();
      ttsAudioCache.clear();
    }
    res.json({
      voicePack: pack,
      voicePacks: Object.values(store.voicePacks).sort((a, b2) => b2.updatedAt - a.updatedAt),
    });
  });

  // Admin Backend: Bind or switch any companion's voice (Voice Pack, Cloned Voice ID, or Gemini Timbre)
  app.put('/api/admin/companions/:profileId/voice', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const modeRaw = b.voiceMode;
    const voiceMode: 'default' | 'voice_pack' | 'gemini' | 'clone_api' =
      modeRaw === 'voice_pack' || modeRaw === 'gemini' || modeRaw === 'clone_api'
        ? modeRaw
        : 'default';
    const voicePackId = cleanStr(b.voicePackId, 48);
    const geminiVoiceRaw = typeof b.geminiVoice === 'string' ? b.geminiVoice.trim() : '';
    const geminiVoice = ALLOWED_GEMINI_VOICES.has(geminiVoiceRaw as CompanionVoiceName)
      ? (geminiVoiceRaw as CompanionVoiceName)
      : undefined;
    const voiceStyleZh = cleanStr(b.voiceStyleZh, 220);
    const externalVoiceId = cleanStr(b.externalVoiceId, 120);

    const current: CompanionOverrideRecord = store.companionOverrides[profileId] ?? {
      updatedAt: Date.now(),
    };

    if (voiceMode === 'default') {
      delete current.voiceMode;
      delete current.voicePackId;
      delete current.geminiVoice;
      delete current.voiceStyleZh;
      delete current.externalVoiceId;
    } else {
      current.voiceMode = voiceMode;
      if (voicePackId && store.voicePacks[voicePackId]) {
        current.voicePackId = voicePackId;
      } else {
        delete current.voicePackId;
      }
      if (geminiVoice) current.geminiVoice = geminiVoice;
      else delete current.geminiVoice;
      if (voiceStyleZh) current.voiceStyleZh = voiceStyleZh;
      else delete current.voiceStyleZh;
      if (externalVoiceId) current.externalVoiceId = externalVoiceId;
      else delete current.externalVoiceId;
    }

    current.updatedAt = Date.now();
    const hasPhoto = Boolean(current.avatarUrl || (current.galleryUrls && current.galleryUrls.length > 0));
    if (voiceMode === 'default' && !hasPhoto) {
      delete store.companionOverrides[profileId];
    } else {
      store.companionOverrides[profileId] = current;
    }

    persistStore();
    clearTtsCacheForProfile(profileId);
    res.json({
      override: store.companionOverrides[profileId] ?? null,
      overrides: store.companionOverrides,
    });
  });

  // Admin Backend: Configure optional external cloned-voice TTS provider (Fish Audio / ElevenLabs / OpenAI-compatible)
  app.put('/api/admin/voice-clone-config', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const providerRaw = b.provider;
    const provider: StoredVoiceCloneConfig['provider'] =
      providerRaw === 'elevenlabs' ||
      providerRaw === 'openai_compat' ||
      providerRaw === 'custom_http'
        ? providerRaw
        : 'fish_audio';
    const apiUrl = cleanStr(b.apiUrl, 300);
    const model = cleanStr(b.model, 80);
    const enabled = Boolean(b.enabled);

    store.voiceCloneConfig.enabled = enabled;
    store.voiceCloneConfig.provider = provider;
    store.voiceCloneConfig.apiUrl = apiUrl;
    store.voiceCloneConfig.model = model;
    if (typeof b.apiKey === 'string' && b.apiKey.trim()) {
      store.voiceCloneConfig.apiKey = b.apiKey.trim().slice(0, 300);
    } else if (b.clearApiKey === true) {
      store.voiceCloneConfig.apiKey = '';
    }
    persistStore();
    ttsAudioCache.clear();
    res.json({
      voiceCloneConfig: sanitizeVoiceCloneConfigForClient(store.voiceCloneConfig),
    });
  });

  // Admin Backend: Update order status (confirmed / paid / pending)
  app.patch('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const orderId = cleanStr(req.params.id, 64);
    const nextStatus = (req.body as { status?: unknown })?.status as StoredStatus;
    if (!ALLOWED_ORDER_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const existing = store.orders.find((o) => o.orderId === orderId);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    existing.status = nextStatus;
    existing.updatedAt = Date.now();
    // Keep matching orderShare card inside thread synced
    const thread = store.threads[existing.profileId];
    if (thread) {
      thread.messages = thread.messages.map((m) =>
        m.orderShare?.orderId === orderId
          ? { ...m, orderShare: { ...m.orderShare, status: nextStatus } }
          : m
      );
      thread.updatedAt = Date.now();
    }
    persistStore();
    broadcastAdminEvent('order_updated', { orderId, status: nextStatus });
    res.json({ order: existing });
  });

  // Admin Backend: Delete a purchase/order record
  app.delete('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const orderId = cleanStr(req.params.id, 64);
    const before = store.orders.length;
    store.orders = store.orders.filter((o) => o.orderId !== orderId);
    if (store.orders.length === before) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    persistStore();
    res.json({ ok: true, orderId });
  });

  // Admin Backend: Clear a companion's chat thread (for a specific userId or legacy profileId)
  app.delete('/api/admin/threads/:profileId', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    const userId = cleanStr(req.query.userId, 64);
    const now = Date.now();
    if (userId) {
      const sessionKey = makeSessionKey(profileId, userId);
      if (store.userThreads[sessionKey]) {
        delete store.userThreads[sessionKey];
      }
      store.clearedUserThreads = store.clearedUserThreads ?? {};
      store.clearedUserThreads[sessionKey] = now;
      if (store.threads[profileId]?.userMeta?.userId === userId) {
        delete store.threads[profileId];
      }
      persistStore();
      broadcastAdminEvent('thread_cleared', { profileId, userId });
      res.json({ ok: true, profileId, userId, sessionKey, clearedAt: now });
      return;
    }

    if (store.threads[profileId]) {
      delete store.threads[profileId];
    }
    store.clearedThreads = store.clearedThreads ?? {};
    store.clearedThreads[profileId] = now;
    persistStore();
    broadcastAdminEvent('thread_cleared', { profileId });
    res.json({ ok: true, profileId, clearedAt: now });
  });

  // Admin Backend: Send message (text or text-to-voice) and/or companion-initiated shared-bill/gift order card
  app.post('/api/admin/reply', requireAdminAuth, async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const profileId = cleanStr(b.profileId, 32);
    const targetUserId = cleanStr(b.userId, 64);
    const profileName = cleanStr(b.profileName, 80, 'Companion');
    const text = cleanStr(b.text, 1000);
    const sendAsVoice = Boolean(b.sendAsVoice);
    const voiceLang = cleanStr(b.lang, 12, /[\u4e00-\u9fa5]/.test(text) ? 'zh' : 'en');
    const orderPayload =
      b.order && typeof b.order === 'object' ? (b.order as Record<string, unknown>) : null;

    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Valid profileId is required.' });
      return;
    }
    if (!text && !orderPayload) {
      res.status(400).json({ error: 'Message text or order payload is required.' });
      return;
    }

    const now = Date.now();
    let createdOrder: StoredOrderRecord | null = null;
    let message: StoredChatMessage;

    if (orderPayload) {
      const category = ALLOWED_SHARE_CATEGORIES.has(orderPayload.category as StoredCategory)
        ? (orderPayload.category as StoredCategory)
        : 'restaurant';
      const mode = ALLOWED_SHARE_MODES.has(orderPayload.mode as StoredMode)
        ? (orderPayload.mode as StoredMode)
        : 'split';
      const originalPrice = cleanPrice(orderPayload.originalPrice, 260);
      const discountedPrice = Math.round(originalPrice * 0.8);
      const splitBill = mode === 'split';
      const perPersonPrice = splitBill ? Math.round(discountedPrice / 2) : discountedPrice;
      const orderId = `ord-${now}-${crypto.randomBytes(2).toString('hex')}`;
      const orderNo = `UC-${category.slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const linkedUser = targetUserId ? store.users[targetUserId] : undefined;

      createdOrder = {
        orderId,
        orderNo,
        profileId,
        profileName,
        category,
        mode,
        initiatedBy: 'companion',
        status: 'pending',
        titleEn: cleanStr(orderPayload.titleEn, 160, 'Chef’s Tasting Dinner for Two'),
        titleZh: cleanStr(orderPayload.titleZh, 160, '主厨双人品鉴晚餐'),
        subtitleEn: cleanStr(orderPayload.subtitleEn, 240, ''),
        subtitleZh: cleanStr(orderPayload.subtitleZh, 240, ''),
        city: cleanStr(orderPayload.city, 120, 'New York, NY'),
        dateLabel: cleanStr(orderPayload.dateLabel, 80, '2026-12-24 19:30'),
        originalPrice,
        discountedPrice,
        splitBill,
        perPersonPrice,
        provider: cleanStr(orderPayload.provider, 120) || undefined,
        image: cleanSafeImageUrl(orderPayload.image),
        note: cleanStr(orderPayload.note, 280) || text || undefined,
        telegramHandle: getSupportTelegramHandle(),
        userTelegram: linkedUser?.telegramHandle,
        userId: targetUserId || undefined,
        source: 'chat',
        itemCount: 1,
        createdAt: now,
        updatedAt: now,
      };

      store.orders = [createdOrder, ...store.orders].slice(0, 2000);
      const {
        profileId: _pid,
        profileName: _pn,
        userTelegram: _ut,
        userId: _uid,
        source: _src,
        itemCount: _ic,
        itemsSummary: _is,
        createdAt: _ca,
        updatedAt: _ua,
        ...cardData
      } = createdOrder;
      message = {
        id: `adm-ord-${now}`,
        sender: 'bot',
        text:
          text ||
          `[女方发起订单] ${createdOrder.titleZh} · $${createdOrder.discountedPrice}`,
        ts: now,
        orderShare: cardData,
      };
    } else if (sendAsVoice) {
      const synth = await synthesizeCompanionSpeech({
        profileId,
        text: text.slice(0, 320),
        lang: voiceLang,
        mouthCue: 'casual',
        mood: 'warm',
      });
      if (!synth.ok) {
        const reasonHint =
          synth.reason === 'billing_or_quota'
            ? '语音合成额度不足或克隆声线暂不可用，请检查语音包配置或改发文字。'
            : synth.reason === 'tts_not_configured'
              ? '尚未配置可用语音引擎（请先在「人物照片与语音」绑定语音包或配置 API Key）。'
              : '语音合成暂时不可用，请稍后重试或改发文字。';
        res.status(422).json({ error: reasonHint, reason: synth.reason });
        return;
      }

      let savedAudioUrl = synth.audioUrl;
      if (synth.audioBase64 && !savedAudioUrl) {
        const mime = (synth.mimeType || 'audio/wav').toLowerCase();
        const ext = mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : mime.includes('ogg') ? 'ogg' : 'wav';
        const voiceFilename = `adm-voice-${profileId.replace(/[^a-zA-Z0-9_-]/g, '')}-${now}.${ext}`;
        const voicePath = path.resolve(UPLOADS_DIR, voiceFilename);
        fs.writeFileSync(voicePath, Buffer.from(synth.audioBase64, 'base64'));
        savedAudioUrl = `/uploads/${voiceFilename}`;
      }

      const waveform = Array.from({ length: 16 }, (_, idx) => {
        const wave =
          Math.sin((idx + 1) * 0.72 + now * 0.013) * 0.45 +
          Math.cos((idx + 2) * 1.35 + now * 0.007) * 0.35 +
          0.55;
        return Math.max(22, Math.min(96, Math.round(wave * 76)));
      });

      message = {
        id: `adm-voice-${now}`,
        sender: 'bot',
        text,
        ts: now,
        voice: {
          durationSec: synth.durationSec,
          audioUrl: savedAudioUrl,
          waveform,
          transcript: text,
        },
      };
    } else {
      message = {
        id: `adm-msg-${now}`,
        sender: 'bot',
        text,
        ts: now,
      };
    }

    // Resolve target userId for isolated per-companion session
    const resolvedUserId =
      targetUserId ||
      store.threads[profileId]?.userMeta?.userId ||
      Object.values(store.userThreads)
        .filter((s) => s.profileId === profileId)
        .sort((a, b2) => b2.updatedAt - a.updatedAt)[0]?.userId ||
      `direct-${profileId}`;

    const sessionKey = makeSessionKey(profileId, resolvedUserId);
    const prevSession = store.userThreads[sessionKey];
    const linkedUserRec = store.users[resolvedUserId];
    const nextMeta: StoredThreadUserMeta | undefined = linkedUserRec
      ? {
          userId: linkedUserRec.userId,
          name: linkedUserRec.verifiedRealName || linkedUserRec.name,
          telegramHandle: linkedUserRec.telegramHandle,
          whatsapp: linkedUserRec.whatsapp,
          avatarUrl: linkedUserRec.verificationPhotoUrl || linkedUserRec.avatarUrl,
          verificationPhotoUrl: linkedUserRec.verificationPhotoUrl,
          lastIp: linkedUserRec.lastIp,
          geoCountry: linkedUserRec.geoCountry,
          geoLocation: linkedUserRec.geoLocation,
          deviceLabel: linkedUserRec.deviceLabel,
          deviceModel: linkedUserRec.deviceModel,
          isPhotoVerified: linkedUserRec.isPhotoVerified,
          isCertifiedMember: linkedUserRec.isCertifiedMember,
          verificationStatus: linkedUserRec.verificationStatus,
        }
      : prevSession?.userMeta;

    const nextSession: StoredCompanionChatSession = {
      sessionKey,
      profileId,
      userId: resolvedUserId,
      messages: [...(prevSession?.messages ?? []), message],
      userCount: prevSession?.userCount ?? 0,
      firstMessageAt: prevSession?.firstMessageAt ?? now,
      updatedAt: now,
      lastUserMessageAt: prevSession?.lastUserMessageAt,
      userMeta: nextMeta,
    };
    store.userThreads[sessionKey] = nextSession;

    const nextThread: StoredChatThread = {
      messages: nextSession.messages,
      userCount: nextSession.userCount,
      updatedAt: now,
      userMeta: nextMeta,
    };
    store.threads[profileId] = nextThread;
    persistStore();
    broadcastAdminEvent('chat_reply', { profileId, userId: resolvedUserId });

    res.status(201).json({
      message,
      order: createdOrder,
      thread: nextThread,
      session: nextSession,
    });
  });

  // Helper: invoke external auto-chat website (webhook or OpenAI-compatible chat completions)
  async function callExternalAutoChat(params: {
    endpoint: string;
    apiKey?: string;
    model?: string;
    profileId: string;
    profileName: string;
    message: string;
    lang: string;
    history: Array<{ sender: 'user' | 'bot'; text: string }>;
    city?: string;
    job?: string;
  }): Promise<{ ok: boolean; reply?: string; statusCode?: number; error?: string }> {
    const url = params.endpoint.trim();
    if (!/^https?:\/\//i.test(url)) {
      return { ok: false, error: 'External auto-chat URL must start with http:// or https://' };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain;q=0.9',
    };
    if (params.apiKey?.trim()) {
      const k = params.apiKey.trim();
      headers.Authorization = k.toLowerCase().startsWith('bearer ') ? k : `Bearer ${k}`;
      headers['X-API-Key'] = k;
    }

    const isOpenAiFormat = /\/chat\/completions\/?$/i.test(url) || Boolean(params.model?.trim());
    const extTimeCtx = getUsCityTimeContext(params.city || 'New York, NY');
    const payload = isOpenAiFormat
      ? {
          model: params.model?.trim() || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: `You are ${params.profileName} (${params.job || 'Lifestyle companion'} in ${params.city || 'the city'}). Reply naturally, warmly, and concisely in ${params.lang === 'zh' ? 'Chinese' : params.lang}. ${params.lang === 'zh' ? extTimeCtx.promptRuleZh : extTimeCtx.promptRuleEn}`,
            },
            ...params.history.slice(-8).map((h) => ({
              role: h.sender === 'user' ? 'user' : 'assistant',
              content: h.text,
            })),
            { role: 'user', content: params.message },
          ],
          profile_id: params.profileId,
          name: params.profileName,
          lang: params.lang,
        }
      : {
          profile_id: params.profileId,
          name: params.profileName,
          message: params.message,
          text: params.message,
          prompt: params.message,
          lang: params.lang,
          city: params.city,
          local_time: `${extTimeCtx.hhmm} (${extTimeCtx.timeZone})`,
          job: params.job,
          history: params.history.slice(-8),
          ts: Date.now(),
        };

    try {
      const upstream = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(9500),
      });
      const rawBody = await upstream.text();
      if (!upstream.ok) {
        return {
          ok: false,
          statusCode: upstream.status,
          error: `HTTP ${upstream.status}: ${rawBody.slice(0, 160)}`,
        };
      }

      let extracted = '';
      try {
        const json = JSON.parse(rawBody) as Record<string, unknown>;
        const nestedData =
          json.data && typeof json.data === 'object'
            ? (json.data as Record<string, unknown>)
            : undefined;
        const choices = Array.isArray(json.choices)
          ? (json.choices as Array<{ message?: { content?: string }; text?: string }>)
          : undefined;
        const candidate =
          json.reply ??
          json.message ??
          json.content ??
          json.text ??
          json.answer ??
          json.output ??
          json.response ??
          nestedData?.reply ??
          nestedData?.message ??
          nestedData?.content ??
          nestedData?.text ??
          choices?.[0]?.message?.content ??
          choices?.[0]?.text;
        if (typeof candidate === 'string') {
          extracted = candidate.trim();
        }
      } catch {
        const trimmed = rawBody.trim();
        if (trimmed && !trimmed.startsWith('<!DOCTYPE') && !trimmed.startsWith('<html')) {
          extracted = trimmed.slice(0, 600);
        }
      }

      if (!extracted) {
        return {
          ok: false,
          statusCode: upstream.status,
          error: 'Endpoint responded 200 OK but returned an empty or HTML payload.',
        };
      }
      return { ok: true, reply: extracted, statusCode: upstream.status };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error calling auto-chat website.',
      };
    }
  }

  // Admin: read & update external auto-chat website connection
  app.get('/api/admin/bot-config', requireAdminAuth, (_req, res) => {
    const cfg = store.botConfig ?? defaultBotConfig();
    res.json({
      enabled: Boolean(cfg.enabled),
      endpoint: cfg.endpoint || '',
      hasApiKey: Boolean(cfg.apiKey),
      apiKeyMask: cfg.apiKey ? `${cfg.apiKey.slice(0, 4)}••••${cfg.apiKey.slice(-4)}` : '',
      model: cfg.model || '',
      lastStatus: cfg.lastStatus || 'untested',
      lastError: cfg.lastError || '',
      lastCheckedAt: cfg.lastCheckedAt || null,
    });
  });

  app.put('/api/admin/bot-config', requireAdminAuth, (req, res) => {
    const body = (req.body ?? {}) as {
      enabled?: boolean;
      endpoint?: string;
      apiKey?: string;
      clearApiKey?: boolean;
      model?: string;
    };
    const prev = store.botConfig ?? defaultBotConfig();
    const nextEndpoint = typeof body.endpoint === 'string' ? body.endpoint.trim().slice(0, 500) : prev.endpoint;
    const nextEnabled =
      typeof body.enabled === 'boolean' ? body.enabled : Boolean(nextEndpoint);
    const nextApiKey = body.clearApiKey
      ? ''
      : typeof body.apiKey === 'string' && body.apiKey.trim()
        ? body.apiKey.trim().slice(0, 300)
        : prev.apiKey;
    const nextModel = typeof body.model === 'string' ? body.model.trim().slice(0, 120) : prev.model;

    store.botConfig = {
      enabled: nextEnabled && Boolean(nextEndpoint),
      endpoint: nextEndpoint,
      apiKey: nextApiKey,
      model: nextModel,
      lastStatus: nextEndpoint !== prev.endpoint ? 'untested' : prev.lastStatus,
      lastError: nextEndpoint !== prev.endpoint ? undefined : prev.lastError,
      lastCheckedAt: prev.lastCheckedAt,
    };
    persistStore();
    res.json({
      ok: true,
      enabled: store.botConfig.enabled,
      endpoint: store.botConfig.endpoint,
      hasApiKey: Boolean(store.botConfig.apiKey),
      model: store.botConfig.model,
      lastStatus: store.botConfig.lastStatus,
    });
  });

  app.post('/api/admin/bot-config/test', requireAdminAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      endpoint?: string;
      apiKey?: string;
      model?: string;
      testMessage?: string;
    };
    const prev = store.botConfig ?? defaultBotConfig();
    const endpoint =
      typeof body.endpoint === 'string' && body.endpoint.trim()
        ? body.endpoint.trim()
        : prev.endpoint;
    const apiKey =
      typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : prev.apiKey;
    const model =
      typeof body.model === 'string' ? body.model.trim() : prev.model;

    if (!endpoint) {
      res.status(400).json({ ok: false, error: 'Please enter an auto-chat website URL first.' });
      return;
    }

    const startedAt = Date.now();
    const result = await callExternalAutoChat({
      endpoint,
      apiKey,
      model,
      profileId: 'p1',
      profileName: 'Serena',
      message: body.testMessage?.trim() || '你好，在忙吗？周末一起喝杯咖啡吗？',
      lang: 'zh',
      history: [],
      city: 'New York, NY',
      job: 'Luxury Hospitality Consultant',
    });
    const latencyMs = Date.now() - startedAt;

    store.botConfig = {
      ...prev,
      endpoint,
      apiKey,
      model,
      enabled: true,
      lastStatus: result.ok ? 'ok' : 'error',
      lastError: result.error,
      lastCheckedAt: Date.now(),
    };
    persistStore();

    res.json({
      ok: result.ok,
      latencyMs,
      statusCode: result.statusCode,
      replyPreview: result.reply || '',
      error: result.error || '',
    });
  });

  // Intelligent context-aware companion chat reply:
  // 1) Optional audio transcription -> 2) Connected external auto-chat website -> 3) Persona-grounded Gemini chat
  app.post('/api/chat-reply', async (req, res) => {
    const body = (req.body ?? {}) as {
      userId?: string;
      profileId?: string;
      profileName?: string;
      profileAge?: number;
      profileJob?: string;
      profileCity?: string;
      profileAbout?: string;
      profileTags?: string[];
      zodiacKey?: string;
      visitorCountry?: string;
      visitorCity?: string;
      visitorLocation?: string;
      message?: string;
      audioBase64?: string;
      audioMimeType?: string;
      lang?: string;
      replyMode?: 'voice' | 'text';
      isFinalVoice?: boolean;
      shouldInviteContact?: boolean;
      history?: Array<{ sender?: string; text?: string }>;
      customEndpoint?: string;
      customKey?: string;
    };

    const reqUserId = cleanStr(body.userId, 64);
    const clientIp = getClientIp(req);
    const blockCheck = isClientBlocked(reqUserId || undefined, clientIp);
    if (blockCheck.blocked) {
      res.status(403).json({ blocked: true, blockedReason: blockCheck.reason });
      return;
    }

    const profileId = cleanStr(body.profileId, 32, 'p1');

    // Enforce Admin Rest-Mode Switch & Per-Minute / Per-Session Auto-Reply Limits
    const replyCfg = store.autoReplySettings ?? defaultAutoReplySettings();
    if (!replyCfg.autoReplyEnabled) {
      res.json({
        reply: '',
        autoReplyPaused: true,
        pauseReason: 'rest_mode',
        restModeNote: replyCfg.restModeNote || '',
      });
      return;
    }

    const rateKey = `${profileId}::${reqUserId || clientIp || 'anon'}`;
    const nowTs = Date.now();
    const recentTs = (autoReplyWindowMap.get(rateKey) ?? []).filter((t) => nowTs - t < 60_000);
    if (recentTs.length >= replyCfg.maxRepliesPerMinute) {
      autoReplyWindowMap.set(rateKey, recentTs);
      res.json({
        reply: '',
        autoReplyPaused: true,
        pauseReason: 'rate_limit',
      });
      return;
    }

    if (replyCfg.maxRepliesPerSession > 0 && Array.isArray(body.history)) {
      const botRepliesSoFar = body.history.filter((h) => h && h.sender === 'bot').length;
      if (botRepliesSoFar >= replyCfg.maxRepliesPerSession) {
        res.json({
          reply: '',
          autoReplyPaused: true,
          pauseReason: 'session_limit',
        });
        return;
      }
    }

    // Reserve this auto-reply slot in the 60s sliding window
    recentTs.push(nowTs);
    autoReplyWindowMap.set(rateKey, recentTs);

    const customComp = store.customCompanions?.[profileId];
    const compOv = store.companionOverrides?.[profileId];
    const profileName = cleanStr(
      body.profileName,
      60,
      compOv?.firstName || customComp?.firstName || 'Serena'
    );
    const profileAge = Number.isFinite(Number(body.profileAge))
      ? Number(body.profileAge)
      : compOv?.age ?? customComp?.age ?? 37;
    const profileJobTitle = cleanStr(
      body.profileJob,
      100,
      compOv?.jobZh || compOv?.job || customComp?.jobZh || customComp?.job || 'Consultant'
    );
    const profileCity = cleanStr(
      body.profileCity,
      80,
      compOv?.city || customComp?.city || 'New York, NY'
    );
    const profileBio = cleanStr(
      body.profileAbout,
      360,
      compOv?.aboutZh || compOv?.about || customComp?.aboutZh || customComp?.about || ''
    );
    const profileTagList = Array.isArray(body.profileTags)
      ? body.profileTags.map((t) => cleanStr(t, 40)).filter(Boolean).slice(0, 6)
      : (compOv?.tagsZh ?? customComp?.tagsZh ?? compOv?.tags ?? customComp?.tags ?? []).slice(0, 6);
    const lang = cleanStr(body.lang, 8, 'zh');
    const replyMode = body.replyMode === 'voice' ? 'voice' : 'text';
    const isFinalVoice = Boolean(body.isFinalVoice);
    const shouldInviteContact = Boolean(body.shouldInviteContact);

    const resolvedZodiac = getZodiacPreset(
      compOv?.zodiacKey || customComp?.zodiacKey || cleanStr(body.zodiacKey, 24),
      profileId
    );
    const customPersonalityNote = cleanStr(
      compOv?.personalityNote || customComp?.personalityNote,
      300
    );

    const storedUserForGeo = reqUserId ? store.users[reqUserId] : undefined;
    const headerGeo = extractGeoFromHeaders(req);
    const ipGeoResolved =
      !body.visitorCountry && !storedUserForGeo?.geoCountry && !headerGeo.geoCountry && isPublicRoutableIp(clientIp)
        ? await lookupPublicIpGeo(clientIp)
        : null;
    const rawVisitorCountry = cleanStr(
      body.visitorCountry,
      48,
      storedUserForGeo?.geoCountry || headerGeo.geoCountry || ipGeoResolved?.geoCountry || ''
    );
    const rawVisitorCity = cleanStr(
      body.visitorCity,
      64,
      storedUserForGeo?.geoCity || headerGeo.geoCity || ipGeoResolved?.geoCity || ''
    );
    const rawVisitorLocation =
      cleanStr(
        body.visitorLocation,
        100,
        storedUserForGeo?.geoLocation || headerGeo.geoLocation || ipGeoResolved?.geoLocation || ''
      ) || [rawVisitorCountry, rawVisitorCity].filter(Boolean).join(' · ');
    const safeChatGeo = sanitizePublicGeoFields(
      {
        geoCountry: rawVisitorCountry,
        geoCountryCode: storedUserForGeo?.geoCountryCode || headerGeo.geoCountryCode || ipGeoResolved?.geoCountryCode,
        geoCity: rawVisitorCity,
        geoLocation: rawVisitorLocation,
      },
      profileCity
    );
    const visitorCountry = safeChatGeo.geoCountry;
    const visitorCity = safeChatGeo.geoCity;
    const visitorLocation = safeChatGeo.geoLocation;

    let userMessage = cleanStr(body.message, 600);
    let userTranscript = '';

    // 1. If user sent a recorded audio bar, transcribe it first so the reply matches what they spoke
    if (audioAi && typeof body.audioBase64 === 'string' && body.audioBase64.length > 64) {
      try {
        const mimeType = cleanStr(body.audioMimeType, 48, 'audio/webm').split(';')[0] || 'audio/webm';
        const txInteraction = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: body.audioBase64,
              mime_type: mimeType,
            } as Record<string, unknown>,
            {
              type: 'text',
              text:
                lang === 'zh'
                  ? '请准确转录这段语音内容，只输出说话原文，不要加解释。'
                  : 'Transcribe this audio accurately. Output only the spoken words.',
            } as Record<string, unknown>,
          ] as unknown as string,
          store: false,
        });
        const txText = (txInteraction.output_text || '').trim();
        if (txText) {
          userTranscript = txText;
          userMessage = txText;
        }
      } catch (txErr) {
        console.warn('[chat-reply] voice transcription skipped:', txErr);
      }
    }

    const hasAudioInput = typeof body.audioBase64 === 'string' && body.audioBase64.length > 64;
    if (!userMessage) {
      userMessage = hasAudioInput
        ? lang === 'zh'
          ? '嗨，刚才给你发了一段语音。'
          : 'Hi, I just sent a short voice message.'
        : lang === 'zh'
          ? '你好，很高兴认识你。'
          : 'Hi there, nice to meet you.';
    }

    const cleanHistory: Array<{ sender: 'user' | 'bot'; text: string }> = Array.isArray(body.history)
      ? body.history
          .filter(
            (h) =>
              h &&
              (h.sender === 'user' || h.sender === 'bot') &&
              typeof h.text === 'string' &&
              h.text.trim().length > 0
          )
          .slice(-10)
          .map((h) => ({
            sender: h.sender === 'user' ? 'user' : 'bot',
            text: cleanStr(h.text, 300),
          }))
      : [];

    // 2. Try user's external auto-chat website first (server-configured or client-synced endpoint)
    const serverBot = store.botConfig;
    const activeEndpoint =
      serverBot?.enabled && serverBot.endpoint
        ? serverBot.endpoint
        : typeof body.customEndpoint === 'string' && /^https?:\/\//i.test(body.customEndpoint.trim())
          ? body.customEndpoint.trim()
          : '';
    const activeKey =
      serverBot?.enabled && serverBot.endpoint
        ? serverBot.apiKey
        : typeof body.customKey === 'string'
          ? body.customKey.trim()
          : '';

    const sanitizeChatTextOutput = (raw: string, replyLang: string): string => {
      let s = (raw || '').trim().replace(/^["“]|["”]$/g, '');
      if (!s) return '';
      // Strip robotic parenthetical zodiac tags like "（双鱼座·浪漫文艺微醺系）"
      s = s.replace(/[（(]\s*[白羊金牛双子巨蟹狮子处女天秤天蝎射手摩羯水瓶双鱼]座[^)）]{0,24}[)）]/g, '');
      // Remove messy ellipses / trailing dots ("……", "...", "..", "…")
      s = s
        .replace(/[…]+/g, '，')
        .replace(/\.{2,}/g, replyLang === 'zh' || replyLang === 'ja' || replyLang === 'ko' ? '，' : ', ')
        .replace(/([，,。.!?！？])\s*[，,]+/g, '$1')
        .replace(/^[，,\s]+|[，,\s]+$/g, '')
        .trim();
      // Hard safety filter: NEVER leak "系统后台", "后台", "IP", "定位系统", "服务器", "管理员", "AI"
      const backendLeakPattern =
        /(系统后台|管理后台|平台后台|后台显示|后台看到|后台记录|后台数据|后台查|系统显示|定位系统|IP定位|IP地址|IP显示|根据IP|服务器|管理员|人工智能|AI助手|机器人|backend|admin panel|system log|ip address|ip location)/i;
      if (backendLeakPattern.test(s)) {
        const areaLabel = (visitorCity || visitorLocation || '').trim();
        if (replyLang === 'zh') {
          return areaLabel
            ? `上面看你资料显示离得挺近的呀，你也在${areaLabel}这边吗？`
            : '上面看你资料显示离得挺近的呀，你平时也在附近这边吗？';
        }
        return areaLabel
          ? `I saw on your profile that you are nearby, are you in ${areaLabel} too?`
          : 'I saw on your profile that you are nearby, do you live around here too?';
      }
      return s;
    };

    if (activeEndpoint) {
      const ext = await callExternalAutoChat({
        endpoint: activeEndpoint,
        apiKey: activeKey,
        model: serverBot?.model,
        profileId,
        profileName,
        message: userMessage,
        lang,
        history: cleanHistory,
        city: profileCity,
        job: profileJobTitle,
      });

      if (ext.ok && ext.reply) {
        if (serverBot && serverBot.endpoint === activeEndpoint) {
          serverBot.lastStatus = 'ok';
          serverBot.lastError = undefined;
          serverBot.lastCheckedAt = Date.now();
          persistStore();
        }
        res.json({
          reply: sanitizeChatTextOutput(ext.reply, lang) || ext.reply,
          source: 'external_bot',
          userTranscript,
        });
        return;
      }

      if (serverBot && serverBot.endpoint === activeEndpoint) {
        serverBot.lastStatus = 'error';
        serverBot.lastError = ext.error;
        serverBot.lastCheckedAt = Date.now();
        persistStore();
      }
      console.warn('[chat-reply] external auto-chat website fallback:', ext.error);
    }

    // 3. Built-in Persona-Grounded AI Chat (ensures direct, coherent, warm first-person replies)
    if (isRealEnvValue(process.env.GEMINI_API_KEY) && Date.now() >= aiBackoffUntil) {
      const effectiveChatLang =
        /[\u4e00-\u9fa5]/.test(userMessage)
          ? 'zh'
          : !/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/.test(userMessage) &&
              /[A-Za-z]{3,}/.test(userMessage)
            ? 'en'
            : lang;
      const ai = getAiClient();
      const langLabel =
        effectiveChatLang === 'zh'
          ? 'Simplified Chinese (简体中文)'
          : effectiveChatLang === 'ko'
            ? 'Korean'
            : effectiveChatLang === 'ja'
              ? 'Japanese'
              : effectiveChatLang === 'fr'
                ? 'French'
                : 'English';
      const historyTranscript = cleanHistory
        .map((h) => `${h.sender === 'user' ? 'User' : 'Me (' + profileName + ')'}: ${h.text}`)
        .join('\n');

      const persona = getCompanionVoicePersona(profileId);
      const personaDesc = effectiveChatLang === 'zh' ? persona.personalityZh : persona.personalityEn;
      const recentBotLines = cleanHistory
        .filter((h) => h.sender === 'bot')
        .slice(-4)
        .map((h) => h.text.slice(0, 12));

      const englishAccentStyleRule =
        effectiveChatLang === 'en'
          ? ' ENGLISH STYLE (CRITICAL): Write simple, polite, natural everyday overseas-Chinese English using ONLY clean standard punctuation (comma, period, or question mark). NEVER use ellipsis dots ("...", "..", "……") or trailing dots.'
          : ' CHINESE STYLE (CRITICAL): Write natural, everyday Mandarin using ONLY clean standard punctuation (comma `，`, period `。`, or question mark `？`). NEVER insert ellipsis dots (`……`, `...`, `..`, `…`) or hesitation fillers (`嗯`, `呃`).';

      const lengthAndToneRule =
        replyMode === 'voice'
          ? `This will be spoken aloud as your single short voice note (${profileAge}yo Chinese woman). Keep it VERY SHORT and natural (6-22 Chinese characters or 5-16 English words — strictly 1 short sentence, NEVER a long paragraph!). Respond directly to what the user said in your ${resolvedZodiac.nameEn} (${resolvedZodiac.nameZh}) style; NEVER start with "嗯", "嗯嗯", "其实呢".${englishAccentStyleRule}${
              isFinalVoice
                ? ' You can naturally add a friendly closing like chatting more here or exchanging contact info later if they want.'
                : ''
            }`
          : `Write a concise, natural, personality-rich reply (1-2 short sentences, roughly 10-32 Chinese characters or 8-22 English words). Match your ${resolvedZodiac.nameEn} (${resolvedZodiac.nameZh}) personality closely, and NEVER use "..." or "……" dots.${englishAccentStyleRule}`;

      const companionOv = store.companionOverrides[profileId];
      const companionTg = (companionOv?.telegramHandle || '').trim();
      const companionWa = (companionOv?.whatsapp || '').trim();
      const supportTg = getSupportTelegramHandle('chat');
      const supportWa = getSupportWhatsapp();
      const companionHasDirect = Boolean(companionTg || companionWa);
      const userTurnCount = cleanHistory.filter((h) => h.sender === 'user').length;
      const reachedFourTurns = userTurnCount >= 4;
      const contactPromptContext = !reachedFourTurns
        ? `CONTACT RULE: For verified real-person social protection, direct contact unlocks automatically after 4 messages (currently ${userTurnCount}/4). Do NOT share raw Telegram/WhatsApp handles or push customer service before 4 messages; if the user asks early, warmly mention chatting a couple more messages will unlock contact automatically.`
        : companionHasDirect
          ? `CONTACT RULE: The user has reached 4+ messages, so your direct contact IS now automatically unlocked and shared in chat (${[
              companionTg ? `Telegram: ${companionTg}` : '',
              companionWa ? `WhatsApp: ${companionWa}` : '',
            ]
              .filter(Boolean)
              .join(', ')}). Happily welcome them to add you directly via the unlocked card — NEVER redirect them to customer service.`
          : `CONTACT RULE: The user has reached 4+ messages, and you have NOT published a direct Telegram/WhatsApp yet. NEVER invent a fake handle or phone number; politely mention that to ensure verified real-person social safety, they can contact our Matchmaking Concierge (交友客服 ${supportTg}${
              supportWa ? ` / WhatsApp ${supportWa}` : ''
            }) to get your contact info, or submit their own Telegram/WhatsApp in the popup window.`;

      const contactRule = shouldInviteContact
        ? ' Also keep it relaxed and friendly (only mention leaving Telegram/WhatsApp optionally if the conversation feels mutual, never pushy or blocking).'
        : '';

      const usTime = getUsCityTimeContext(profileCity);
      const isJustMet = userTurnCount <= 2;

      const noSelfNarrationRule =
        'NO UNSOLICITED SELF-NARRATION & HIGH-EQ CONVERSATION (CRITICAL): If the user did NOT ask what you are doing right now, NEVER narrate random chores ("I just drank water", "just got out of the shower", "lying in bed"). Focus on natural social banter and local lifestyle sharing.';

      const acquaintanceBoundaryRule = isJustMet
        ? 'EARLY-ACQUAINTANCE BOUNDARY: Be warm, distinct, and easygoing — match your zodiac personality without acting overly clingy or giving sleep orders.'
        : 'CONVERSATION RAPPORT: Chat warmly and naturally in your distinct zodiac tone.';

      const zodiacPromptContext = [
        `ZODIAC PERSONALITY (${resolvedZodiac.symbol} ${resolvedZodiac.nameZh} / ${resolvedZodiac.nameEn}): ${resolvedZodiac.promptRuleZh}`,
        customPersonalityNote ? `Extra custom personality trait: ${customPersonalityNote}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const localTopicsContext = visitorLocation
        ? `NEARBY CITY CONTEXT (STRICT NATURALNESS RULE): The user's profile area is "${visitorLocation}" (city: ${visitorCity || visitorLocation}). When chatting, you may casually relate to their city just like a real person on a social app (for example: "你也在${visitorCity || visitorLocation}这边吗？" or "好巧，平时常在这一带逛吗？"). STRICTLY FORBIDDEN: NEVER EVER say "系统后台", "后台", "后台显示", "系统显示", "IP", "定位", "服务器", or anything technical! If the user asks how you knew where they are (e.g. "你从哪里看到我在..." / "你怎么知道我在..."), reply naturally and casually like "看你主页资料显示离得挺近的呀，你也在${visitorCity || visitorLocation}这边吗？" — NEVER mention any system or backend. ZERO PAYMENT RULE: Never mention buying orders, discounts, prices, checkout, bills, or splitting payments.`
        : `LOCAL TOPICS (IMPORTANT): Focus naturally on casual real-life chatting — good places to eat, coffee/dessert spots, skincare/relaxation, or fun places to hang out around ${profileCity}. ZERO PAYMENT RULE: Never mention buying orders, discounts, prices, bills, checkout, or splitting payments.`;

      const antiRoboticRule =
        'REAL HUMAN VIBE (CRITICAL): Chat like a genuine woman texting on WeChat/WhatsApp — warm, spontaneous, natural, and specific to what the user just said. NEVER give stiff self-introductions like "你好呀，我是 Grace（双鱼座·浪漫文艺微醺系）", NEVER put your zodiac label in parentheses, NEVER use robotic canned openers like "有道理，顺便问一句..." or "看你好像在XX附近，那边最近天气和美食怎么样？". NEVER mention "系统后台", "后台", "IP", "定位系统", "管理员", "AI", or "机器人".';

      const systemInstruction = [
        `You are ${profileName}, a ${profileAge}-year-old (${persona.ageLabel}) woman working as ${profileJobTitle} based in ${profileCity}.`,
        'STRICT FIRST-PERSON RULE (CRITICAL): You are chatting directly 1-on-1 as YOURSELF. ALWAYS speak strictly in the FIRST PERSON ("I", "me", "my" / "我"). NEVER refer to yourself in the third person.',
        antiRoboticRule,
        `Voice/Vibe baseline: ${personaDesc}`,
        zodiacPromptContext,
        localTopicsContext,
        profileTagList.length ? `Your interests: ${profileTagList.join(', ')}.` : '',
        profileBio ? `Background context (never copy verbatim as third-person bio): ${profileBio}` : '',
        effectiveChatLang === 'zh' ? usTime.promptRuleZh : usTime.promptRuleEn,
        noSelfNarrationRule,
        acquaintanceBoundaryRule,
        contactPromptContext,
        `Always reply in ${langLabel}.`,
        recentBotLines.length
          ? `Avoid repeating these recent openings/patterns: ${recentBotLines.join(' | ')}.`
          : '',
        lengthAndToneRule,
        contactRule,
        'Never mention being an AI or assistant. Output ONLY valid compact JSON with keys: "reply" (string, strictly first-person spoken/chat text only, no stage directions in brackets), "mood" (one word mood), and "mouthCue" (strictly one of: casual, exhale, smiling, sleepy, surprised — prefer "casual" or subtle "smiling"/"exhale").',
      ]
        .filter(Boolean)
        .join(' ');

      const promptInput = historyTranscript
        ? `Recent conversation:\n${historyTranscript}\n\nUser's latest message: ${userMessage}\n\nReply directly to the user in first person ("I"/"我") as ${profileName} in JSON:`
        : `User's message: ${userMessage}\n\nReply directly to the user in first person ("I"/"我") as ${profileName} in JSON:`;

      const chatModels = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
      let allRateLimited = true;
      for (const chatModel of chatModels) {
        try {
          const interaction = await raceTimeout(
            ai.interactions.create({
              model: chatModel,
              input: promptInput,
              system_instruction: systemInstruction,
              ...(chatModel === 'gemini-helium'
                ? { generation_config: { thinking_level: 'low' as const } }
                : {}),
              store: false,
            }),
            5_500 + 3_500,
            `chat:${chatModel}`
          );

          const rawOut = (interaction.output_text || '').trim();
          let replyText = '';
          let mood = 'casual';
          let mouthCue: DynamicVoiceCue = 'casual';

          try {
            const jsonMatch = rawOut.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              const parsed = JSON.parse(jsonMatch[0]) as {
                reply?: string;
                mood?: string;
                mouthCue?: string;
              };
              if (typeof parsed.reply === 'string') {
                replyText = parsed.reply.trim().replace(/^["“]|["”]$/g, '');
              }
              if (typeof parsed.mood === 'string' && parsed.mood.trim()) {
                mood = parsed.mood.trim().slice(0, 24);
              }
              mouthCue = normalizeVoiceCue(parsed.mouthCue);
              if (isJustMet && (mouthCue === 'enthusiastic' || mouthCue === 'happy')) {
                mouthCue = 'casual';
              }
            }
          } catch {
            // fall back to plain text below
          }

          if (!replyText && rawOut) {
            replyText = rawOut
              .replace(/^```(?:json)?\s*|\s*```$/gi, '')
              .replace(/^["“]|["”]$/g, '')
              .trim();
          }

          // Strip accidental robotic "嗯" prefix and sanitize messy dots/ellipses
          if (effectiveChatLang === 'zh' && /^嗯[嗯\.…，,、\s]+/.test(replyText)) {
            replyText = replyText.replace(/^嗯[嗯\.…，,、\s]+/, '').trim();
          }
          replyText = sanitizeChatTextOutput(replyText, effectiveChatLang);

          // Reject accidental third-person bio leakage
          if (
            /^(she is|her name is|she works as|she enjoys|她叫|她的年龄|她目前常驻)/i.test(
              replyText.trim()
            )
          ) {
            replyText = '';
          }

          if (replyText) {
            allRateLimited = false;
            res.json({
              reply: replyText,
              mood,
              mouthCue,
              source: 'gemini_chat',
              userTranscript,
            });
            return;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          const is429 =
            msg.includes('429') ||
            msg.toLowerCase().includes('quota') ||
            msg.toLowerCase().includes('rate limit');
          if (chatModel === 'gemini-helium' && (is429 || msg.includes('timed out'))) {
            heliumRateLimitedUntil = Date.now() + 30 * 60_000;
          }
          if (!is429) {
            allRateLimited = false;
          }
          console.warn(`[chat-reply] ${chatModel} failed:`, msg);
        }
      }
      if (allRateLimited) {
        aiBackoffUntil = Date.now() + 5_000;
      }
    }

    res.json({
      reply: '',
      mood: 'casual',
      mouthCue: 'casual',
      source: 'local_fallback',
      userTranscript,
    });
  });

  type SynthesizedSpeechResult =
    | {
        ok: true;
        audioBase64: string;
        mimeType: string;
        durationSec: number;
        audioUrl?: string;
        source?: string;
        clipLabel?: string;
      }
    | {
        ok: false;
        reason: string;
      };

  function scaleWavPcmVolume(base64Audio: string, gain: number): string {
    if (!base64Audio || gain >= 0.99 || gain <= 0.05) return base64Audio;
    try {
      const buf = Buffer.from(base64Audio, 'base64');
      if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
        return base64Audio;
      }
      let offset = 12;
      let audioFormat = 0;
      let bitsPerSample = 0;
      let dataOffset = -1;
      let dataSize = 0;
      while (offset + 8 <= buf.length) {
        const chunkId = buf.toString('ascii', offset, offset + 4);
        const chunkSize = buf.readUInt32LE(offset + 4);
        const chunkDataStart = offset + 8;
        if (chunkId === 'fmt ' && chunkDataStart + 16 <= buf.length) {
          audioFormat = buf.readUInt16LE(chunkDataStart);
          bitsPerSample = buf.readUInt16LE(chunkDataStart + 14);
        } else if (chunkId === 'data') {
          dataOffset = chunkDataStart;
          dataSize = Math.min(chunkSize, buf.length - chunkDataStart);
          break;
        }
        offset = chunkDataStart + chunkSize + (chunkSize % 2);
      }
      if (audioFormat !== 1 || bitsPerSample !== 16 || dataOffset < 0 || dataSize < 2) {
        return base64Audio;
      }
      const out = Buffer.from(buf);
      const end = dataOffset + dataSize - (dataSize % 2);
      for (let i = dataOffset; i < end; i += 2) {
        const sample = out.readInt16LE(i);
        const scaled = Math.max(-32768, Math.min(32767, Math.round(sample * gain)));
        out.writeInt16LE(scaled, i);
      }
      return out.toString('base64');
    } catch {
      return base64Audio;
    }
  }

  async function synthesizeCompanionSpeech(params: {
    profileId: string;
    text: string;
    lang?: string;
    mood?: string;
    mouthCue?: string;
    familiarity?: 'new' | 'warm';
  }): Promise<SynthesizedSpeechResult> {
    const rawText = params.text.trim().slice(0, 320);
    const lang = params.lang || 'zh';
    const profileId = params.profileId || 'default';
    const familiarity = params.familiarity === 'warm' ? 'warm' : 'new';
    let mouthCue = normalizeVoiceCue(params.mouthCue);
    if (familiarity === 'new' && (mouthCue === 'enthusiastic' || mouthCue === 'happy')) {
      mouthCue = 'casual';
    }
    const mood = typeof params.mood === 'string' ? params.mood.trim().slice(0, 32) : '';

    if (!rawText) {
      return { ok: false, reason: 'empty_text' };
    }

    const override = store.companionOverrides[profileId];
    const boundPack =
      override?.voicePackId && store.voicePacks[override.voicePackId]
        ? store.voicePacks[override.voicePackId]
        : undefined;

    // 0. PRIORITY 0: True 1:1 Waveform Voice Cloning (Fish Audio / ElevenLabs)
    const activeCloneEngine = getActiveCloneEngine();
    const canAutoCloneBoundPack =
      activeCloneEngine.active &&
      Boolean(
        override?.externalVoiceId ||
          boundPack?.externalVoiceId ||
          (boundPack && boundPack.clips.length > 0)
      );

    if (canAutoCloneBoundPack) {
      if (Date.now() < voiceBillingPausedUntil) {
        return { ok: false, reason: 'billing_or_quota' };
      }
      try {
        let targetVoiceId = override?.externalVoiceId || boundPack?.externalVoiceId || null;
        if (!targetVoiceId && boundPack) {
          targetVoiceId = await ensurePackClonedVoiceId(boundPack, activeCloneEngine);
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        let upstreamRes: globalThis.Response | null = null;

        if (activeCloneEngine.provider === 'fish_audio') {
          const url = activeCloneEngine.apiUrl.trim() || 'https://api.fish.audio/v1/tts';
          const bodyPayload: Record<string, unknown> = {
            text: rawText,
            format: 'mp3',
            latency: 'balanced',
          };
          if (targetVoiceId) {
            bodyPayload.reference_id = targetVoiceId;
          } else if (boundPack?.clips[0]) {
            const refPath = resolveVoiceClipFilePath(boundPack.clips[0].url);
            if (refPath) {
              bodyPayload.references = [
                {
                  audio: fs.readFileSync(refPath).toString('base64'),
                  text: boundPack.referenceTranscript || '',
                },
              ];
            }
          }
          if (bodyPayload.reference_id || bodyPayload.references) {
            upstreamRes = await fetch(url, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${activeCloneEngine.apiKey}`,
                'Content-Type': 'application/json',
                ...(activeCloneEngine.model ? { model: activeCloneEngine.model } : {}),
              },
              body: JSON.stringify(bodyPayload),
              signal: controller.signal,
            });
          }
        } else if (activeCloneEngine.provider === 'elevenlabs' && targetVoiceId) {
          const base = (activeCloneEngine.apiUrl.trim() || 'https://api.elevenlabs.io').replace(/\/+$/, '');
          upstreamRes = await fetch(
            `${base}/v1/text-to-speech/${encodeURIComponent(targetVoiceId)}`,
            {
              method: 'POST',
              headers: {
                'xi-api-key': activeCloneEngine.apiKey,
                'Content-Type': 'application/json',
                Accept: 'audio/mpeg',
              },
              body: JSON.stringify({
                text: rawText,
                model_id: activeCloneEngine.model || 'eleven_multilingual_v2',
                voice_settings: {
                  stability: familiarity === 'new' ? 0.68 : 0.6,
                  similarity_boost: 0.85,
                  style: familiarity === 'new' ? 0.08 : 0.16,
                  use_speaker_boost: false,
                },
              }),
              signal: controller.signal,
            }
          );
        } else if (targetVoiceId) {
          const url = activeCloneEngine.apiUrl.trim();
          if (url && /^https?:\/\//i.test(url)) {
            upstreamRes = await fetch(url, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${activeCloneEngine.apiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: activeCloneEngine.model || 'tts-1',
                voice: targetVoiceId,
                input: rawText,
                text: rawText,
                response_format: 'mp3',
              }),
              signal: controller.signal,
            });
          }
        }
        clearTimeout(timer);
        if (upstreamRes && upstreamRes.ok) {
          const arrayBuf = await upstreamRes.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          if (buf.length > 256) {
            const ct = upstreamRes.headers.get('content-type') || 'audio/mpeg';
            const durationSec = Math.max(2, Math.min(30, Math.round(rawText.length / 4.2)));
            return {
              ok: true,
              audioBase64: buf.toString('base64'),
              mimeType: ct.split(';')[0],
              durationSec,
              source: 'clone_api',
            };
          }
        } else if (upstreamRes && isQuotaOrBillingError('', upstreamRes.status)) {
          voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
        }
      } catch (cloneErr) {
        if (isQuotaOrBillingError(cloneErr)) {
          voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
        }
        console.warn('[companion-tts] Cloned voice engine unavailable; silencing voice to avoid AI fallback:', cloneErr);
      }
      return { ok: false, reason: 'billing_or_quota' };
    }

    // 1. PRIORITY 1: Manual Static Clips Voice Pack (ONLY if admin explicitly created a mode==='clips' pack)
    const shouldUseVoicePackClips =
      (override?.voiceMode === 'voice_pack' || (!override?.voiceMode && Boolean(boundPack))) &&
      boundPack &&
      boundPack.mode === 'clips' &&
      boundPack.clips.length > 0;

    if (shouldUseVoicePackClips && boundPack) {
      const lowerText = rawText.toLowerCase();
      let chosenIdx = -1;
      let bestScore = 0;
      boundPack.clips.forEach((clip, idx) => {
        let score = 0;
        const keywords = [clip.label, ...(clip.tags ?? [])]
          .join(' ')
          .toLowerCase()
          .split(/[\s,，、/]+/)
          .filter((w) => w.length >= 2);
        for (const kw of keywords) {
          if (lowerText.includes(kw)) score += 3;
        }
        if (mood && clip.label.toLowerCase().includes(mood.toLowerCase())) {
          score += 2;
        }
        if (score > bestScore) {
          bestScore = score;
          chosenIdx = idx;
        }
      });

      if (chosenIdx < 0) {
        const prevIdx = lastClipIndexByProfile.get(profileId) ?? -1;
        chosenIdx = (prevIdx + 1) % boundPack.clips.length;
      }
      lastClipIndexByProfile.set(profileId, chosenIdx);
      const chosenClip = boundPack.clips[chosenIdx];
      const clipFilePath = resolveVoiceClipFilePath(chosenClip.url);
      if (clipFilePath) {
        try {
          const clipBuf = fs.readFileSync(clipFilePath);
          return {
            ok: true,
            audioBase64: clipBuf.toString('base64'),
            mimeType: chosenClip.mimeType || 'audio/mpeg',
            durationSec: chosenClip.durationSec || 4,
            audioUrl: chosenClip.url,
            source: 'voice_pack',
            clipLabel: chosenClip.label,
          };
        } catch (clipErr) {
          console.warn('[companion-tts] Failed reading voice pack clip:', clipErr);
        }
      }
    }

    if (override?.voiceMode === 'voice_pack' && boundPack && boundPack.mode === 'clips') {
      return { ok: false, reason: 'voice_pack_empty' };
    }

    if (Date.now() < voiceBillingPausedUntil) {
      return { ok: false, reason: 'billing_or_quota' };
    }

    if (!audioAi) {
      return { ok: false, reason: 'tts_not_configured' };
    }

    const persona = getCompanionVoicePersona(profileId);
    const overriddenGeminiVoice =
      (override?.voiceMode === 'gemini' && override.geminiVoice) ||
      (boundPack?.mode === 'gemini' && boundPack.geminiVoice) ||
      override?.geminiVoice;
    const voice: CompanionVoiceName =
      overriddenGeminiVoice && ALLOWED_GEMINI_VOICES.has(overriddenGeminiVoice)
        ? overriddenGeminiVoice
        : persona.voice;
    const customVoiceStyleZh =
      (override?.voiceMode === 'gemini' && override.voiceStyleZh) ||
      (boundPack?.mode === 'gemini' && boundPack.voiceStyleZh) ||
      override?.voiceStyleZh ||
      '';
    const customVoiceStyleEn =
      (boundPack?.mode === 'gemini' && boundPack.voiceStyleEn) || '';

    const effectiveLang =
      /[\u4e00-\u9fa5]{2,}/.test(rawText)
        ? 'zh'
        : !/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/.test(rawText) && /[A-Za-z]{3,}/.test(rawText)
          ? 'en'
          : lang;

    const cacheKey = `v7:${familiarity}:${profileId}:${boundPack?.id || 'none'}:${voice}:${effectiveLang}:${mouthCue}:${mood}:${rawText}`;
    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      return { ok: true, ...cached };
    }

    const locale = langToTtsLocale(effectiveLang);
    const expressiveScript = buildExpressiveVoiceScript(rawText, effectiveLang, mouthCue);
    const liteScript = buildLitePausedText(rawText, effectiveLang, mouthCue);
    const cueDirection =
      effectiveLang === 'zh' ? VOICE_CUE_DIRECTIONS_ZH[mouthCue] : VOICE_CUE_DIRECTIONS_EN[mouthCue];
    const baseStyle =
      effectiveLang === 'zh'
        ? customVoiceStyleZh || persona.voiceStyleZh
        : customVoiceStyleEn || customVoiceStyleZh || persona.voiceStyleEn;
    const acquaintanceVoiceDirectiveZh =
      familiarity === 'new'
        ? '【初识分寸与音量要求】两人刚认识不久，保持礼貌淡定与轻微距离感，绝对不要过分热情、甜腻或刻意关心对方；讲话声音一定要轻柔偏低（像安静室内低声近距离私语，绝对不要大声喊、高音亮嗓或饱满用力发声）。'
        : '【音量与语感】始终保持轻柔偏低的近距离私语音量，稳重平缓，不要大声高亢或用力喊话。';
    const acquaintanceVoiceDirectiveEn =
      familiarity === 'new'
        ? '[FIRST-MEETING POISE & LOW VOLUME] You just met this person — keep calm, understated, polite distance (NEVER overly warm, bubbly, caring, or eager). Speak VERY SOFTLY at low conversational volume, like speaking gently into a phone in a quiet room — NEVER loud or projecting.'
        : '[SOFT LOW VOLUME] Speak gently at a low, relaxed, intimate close-mic volume — never loud, projecting, or bright.';
    const styleDirective =
      effectiveLang === 'zh'
        ? `${baseStyle}。${acquaintanceVoiceDirectiveZh} 本句真实神态：${cueDirection}${mood ? `（情绪：${mood}）` : ''}。讲话节奏像真人随手按住语音轻声回一句：带自然停顿与轻微气息感，绝对不要念稿或大声播音。`
        : `${baseStyle}. ${acquaintanceVoiceDirectiveEn} Vocal cue: ${cueDirection}${mood ? ` (mood: ${mood})` : ''}. CRITICAL DELIVERY: Speak English with an authentic, noticeable Chinese (Mandarin) accent — NOT fluent native American or British speech. Keep a relaxed, slightly slower unhurried rhythm with subtle pauses, soft consonant endings, and quiet phone-mic realism.`;

    let audioBase64 = '';
    let mimeType = 'audio/wav';
    let quotaHit = false;

    try {
      const interaction = await raceTimeout(
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: [
            {
              type: 'text',
              text: expressiveScript,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: styleDirective,
                } as Record<string, unknown>,
              ],
            } as Record<string, unknown>,
          ] as unknown as string,
          response_format: { type: 'audio' } as unknown as Record<string, unknown>,
          generation_config: {
            speech_config: [
              {
                language: locale,
                voice,
              },
            ],
          } as Record<string, unknown>,
          store: false,
        }),
        11_000,
        'tts:gemini-3.8-flash-tts'
      );

      const out = (interaction as unknown as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
      if (out?.data) {
        audioBase64 = out.data;
        mimeType = out.mime_type || 'audio/wav';
      }
    } catch (primaryErr) {
      if (isQuotaOrBillingError(primaryErr)) {
        quotaHit = true;
        voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
      }
      console.warn('[companion-tts] gemini-3.8-flash-tts failed:', primaryErr);
    }

    if (!audioBase64 && !quotaHit) {
      try {
        const fallbackInteraction = await raceTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: liteScript || rawText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: styleDirective,
                  } as Record<string, unknown>,
                ],
              } as Record<string, unknown>,
            ] as unknown as string,
            response_format: { type: 'audio' } as unknown as Record<string, unknown>,
            generation_config: {
              speech_config: [
                {
                  language: locale,
                  voice,
                },
              ],
            } as Record<string, unknown>,
            store: false,
          }),
          11_000,
          'tts:gemini-3.8-flash-lite-tts'
        );

        const out = (fallbackInteraction as unknown as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
        if (out?.data) {
          audioBase64 = out.data;
          mimeType = out.mime_type || 'audio/wav';
        }
      } catch (fallbackErr) {
        if (isQuotaOrBillingError(fallbackErr)) {
          quotaHit = true;
          voiceBillingPausedUntil = Date.now() + 15 * 60 * 1000;
        }
        console.warn('[companion-tts] gemini-3.8-flash-lite-tts failed:', fallbackErr);
      }
    }

    if (!audioBase64) {
      return { ok: false, reason: quotaHit ? 'billing_or_quota' : 'tts_unavailable' };
    }

    const gentleGain = familiarity === 'new' ? 0.45 : 0.54;
    const softenedAudioBase64 = scaleWavPcmVolume(audioBase64, gentleGain);
    const byteLen = Buffer.from(softenedAudioBase64, 'base64').length;
    const durationSec = Math.max(2, Math.min(28, Math.round(Math.max(0, byteLen - 44) / 48000)));
    const payload = { audioBase64: softenedAudioBase64, mimeType, durationSec };
    if (ttsAudioCache.size >= 40) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(cacheKey, payload);
    return { ok: true, ...payload };
  }

  // Authentic 35-40yo mature Chinese woman conversational voice synthesis with quiet restrained delivery
  app.post('/api/companion-tts', async (req, res) => {
    const body = (req.body ?? {}) as {
      userId?: string;
      text?: string;
      lang?: string;
      profileId?: string;
      profileName?: string;
      mood?: string;
      mouthCue?: string;
      familiarity?: string;
    };
    const reqUserId = cleanStr(body.userId, 64);
    const blockCheck = isClientBlocked(reqUserId || undefined, getClientIp(req));
    if (blockCheck.blocked) {
      res.status(403).json({ blocked: true, voiceDisabled: true, blockedReason: blockCheck.reason });
      return;
    }
    const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, 320) : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for TTS.' });
      return;
    }

    const result = await synthesizeCompanionSpeech({
      profileId: typeof body.profileId === 'string' ? body.profileId : 'default',
      text: rawText,
      lang: typeof body.lang === 'string' ? body.lang : 'zh',
      mood: typeof body.mood === 'string' ? body.mood : '',
      mouthCue: body.mouthCue,
      familiarity: body.familiarity === 'warm' ? 'warm' : 'new',
    });

    if (!result.ok) {
      res.json({ voiceDisabled: true, reason: result.reason });
      return;
    }

    res.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      durationSec: result.durationSec,
      ...(result.audioUrl ? { audioUrl: result.audioUrl } : {}),
      ...(result.source ? { source: result.source } : {}),
      ...(result.clipLabel ? { clipLabel: result.clipLabel } : {}),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    // When HMR/WS is disabled in middlewareMode, Vite 8's default /@vite/client still
    // attempts a WebSocket connection to port 24678, causing an uncaught rejection.
    // Serve a clean WebSocket-free shim with the exact Vite client exports so CSS & modules work seamlessly.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
const noop = () => {};
export function createHotContext() {
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (path.basename(filePath) === 'index.html') {
            res.setHeader('Cache-Control', 'no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Urban Companion server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
