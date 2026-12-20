import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type TravelCategory = 'flight' | 'hotel' | 'restaurant' | 'sight' | 'gift' | 'outfit';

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
      if (category === 'hotel' || category === 'restaurant' || category === 'sight') {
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

type CompanionVoiceName =
  | 'Sulafat'
  | 'Vindemiatrix'
  | 'Despina'
  | 'Aoede'
  | 'Leda'
  | 'Kore'
  | 'Zephyr';

type DynamicVoiceCue =
  | 'lip_smack'
  | 'smiling'
  | 'happy'
  | 'casual'
  | 'surprised'
  | 'bored'
  | 'sleepy'
  | 'annoyed'
  | 'cough'
  | 'sip_water'
  | 'eating'
  | 'yawn';

const VALID_VOICE_CUES = new Set<DynamicVoiceCue>([
  'lip_smack',
  'smiling',
  'happy',
  'casual',
  'surprised',
  'bored',
  'sleepy',
  'annoyed',
  'cough',
  'sip_water',
  'eating',
  'yawn',
]);

const VOICE_CUE_DIRECTIONS_ZH: Record<DynamicVoiceCue, string> = {
  lip_smack: '开口前带一点真实的轻微吧唧嘴、抿嘴咂嘴感，像刚想好怎么说随口录的语音，咬字随意松弛',
  smiling: '嘴角挂着自然淡笑随口聊，不刻意卖萌，声带放松带笑意',
  happy: '真的挺开心，语调自然轻快上扬，顺带一声真实不造作的轻笑',
  casual: '完全随和放松的熟人闲聊口吻，带日常轻度吞音和连读，发音不用标准',
  surprised: '有点意外惊讶，开头轻微倒吸一口气或尾音自然挑高，像真没想到',
  bored: '有点无聊百无聊赖，语速偏懒、尾音微微拖长，带一点轻轻叹气感',
  sleepy: '明显有点犯困，嗓音压低发懒、略带鼻音与松软气声，像靠在沙发或床头录的',
  annoyed: '带点真实的小生气或嗔怪吐槽，语调微硬略带轻哼，有小脾气但不浮夸',
  cough: '开头或停顿处轻轻清一下嗓子、低声轻咳一下再接着自然往下说，声音带一点沙哑',
  sip_water: '像刚喝完一口水、轻微吞咽停顿半秒后再开口，喉咙湿润放松、语速不急',
  eating: '像嘴里刚咽下一口零食或边吃饭边随口回语音，咬字略微含糊不标准、充满真实生活感',
  yawn: '边忍不住轻打哈欠边含糊说话，带着真实的倦意气声和拉长语调，完全日常随性',
};

const VOICE_CUE_DIRECTIONS_EN: Record<DynamicVoiceCue, string> = {
  lip_smack: 'subtle natural lip smack / mouth click right before speaking, casual unpolished private voice note',
  smiling: 'soft natural smile in her voice while speaking casually, never forced or overly sweet',
  happy: 'genuinely upbeat and amused with a light natural chuckle',
  casual: 'completely relaxed everyday conversational tone, casual unpolished articulation and slight slurring',
  surprised: 'genuinely surprised with a quick soft gasp or lifted inflection',
  bored: 'mildly bored, lazy drawl with a tiny casual sigh',
  sleepy: 'drowsy, low soft vocal fry and sleepy relaxed breath like lying on the couch',
  annoyed: 'mildly annoyed or playfully exasperated, slightly sharper candid tone with a soft huff',
  cough: 'brief gentle throat-clear or soft dry cough before continuing casually, slightly husky',
  sip_water: 'sounds like she just took a sip of water and swallowed briefly before speaking casually',
  eating: 'casual slightly muffled articulation as if finishing a bite of food/snack while talking',
  yawn: 'soft stifled yawn mid-phrase with drowsy airy voice, completely candid',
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
    voice: 'Sulafat',
    ageLabel: '38岁',
    personalityZh: '38岁在美华人熟女，随和松弛、带点慵懒烟火气，说话直接自然不端着，有时犯懒、有时爱开玩笑，绝不客服腔。',
    personalityEn: '38-year-old overseas Chinese woman — easygoing, slightly lazy warmth, candid everyday humor, never stiff or customer-service-like.',
    voiceStyleZh: '38岁成熟华人女性用手机发私聊微信语音，中低声线温润带一点自然生活沙哑感，普通话带轻微海外日常随性感、发音不用太标准，拒绝播音腔与朗读感',
    voiceStyleEn: '38-year-old mature Chinese woman recording a candid WeChat-style phone voice note — warm slightly lower mature timbre, natural everyday conversational cadence, unpolished pronunciation, never announcer-like',
  },
  p2: {
    voice: 'Aoede',
    ageLabel: '36岁',
    personalityZh: '36岁爽朗爱笑的华人女性，性格外放随性、想到什么说什么，偶尔爱吐槽打趣、也会突然分享手头正在吃喝的小事。',
    personalityEn: '36-year-old outgoing, witty Chinese woman — breezy, playful, spontaneous, occasionally teasing or mentioning what she is eating/drinking.',
    voiceStyleZh: '36岁华人轻熟女日常私下发语音，声线自然清亮略带成熟厚度，说话随性带点南方松弛语感、发音不刻意咬字，像真朋友手机贴嘴边随口聊',
    voiceStyleEn: '36-year-old Chinese woman sending a spontaneous voice note — natural mature warmth, casual slightly southern-Chinese conversational rhythm, unpolished and lively',
  },
  p3: {
    voice: 'Vindemiatrix',
    ageLabel: '40岁',
    personalityZh: '40岁沉稳真实的华人熟女，话不多但句句走心，偶尔工作完犯困或叹气，语气平实舒服，不爱说客套废话。',
    personalityEn: '40-year-old grounded, understated Chinese woman — concise, sincere, occasionally tired after work, zero small-talk clichés.',
    voiceStyleZh: '40岁成熟华人女性低声发私人语音，声音偏低柔和有阅历感，语速不紧不慢、带着真实生活里的轻喘和松弛口音，咬字自然随性不播音',
    voiceStyleEn: '40-year-old mature Chinese woman speaking softly on her phone — low velvety lived-in timbre, unhurried candid phrasing, realistic everyday pronunciation',
  },
  p4: {
    voice: 'Despina',
    ageLabel: '35岁',
    personalityZh: '35岁精明灵动的都会华人女性，嘴快有主见、偶尔带点小脾气和娇嗔，对感兴趣的话题很惊讶兴奋，无聊时也会直说。',
    personalityEn: '35-year-old sharp, expressive urban Chinese woman — quick-witted, candidly opinionated, playful attitude when annoyed or amused.',
    voiceStyleZh: '35岁都会华人轻熟女随口录微信语音，声音干脆自然带一点成熟质感，情绪变化鲜明真实，吞音连读自然、绝不字正腔圆',
    voiceStyleEn: '35-year-old urban Chinese woman sending an expressive phone voice note — crisp yet mature feminine tone, candid emotional shifts, natural unpolished flow',
  },
  p5: {
    voice: 'Leda',
    ageLabel: '37岁',
    personalityZh: '37岁爱生活爱美食的华人女性，说话很接地气，常在喝水、吃点心或逛完街歇脚时顺手回消息，口吻亲近松弛。',
    personalityEn: '37-year-old down-to-earth food-loving Chinese woman — cozy, candid, often replying while sipping tea or snacking.',
    voiceStyleZh: '37岁华人熟女居家放松时录的手机语音，嗓音柔和带一点生活气息，发音随性自然不用标准，带轻微口语拖音与真实停顿',
    voiceStyleEn: '37-year-old Chinese woman chatting casually from home — warm unguarded everyday voice, relaxed non-standard articulation, natural pauses',
  },
  p6: {
    voice: 'Kore',
    ageLabel: '39岁',
    personalityZh: '39岁大方直爽的华人熟女，情绪外露爱笑也爱调侃，遇到好笑的事会直接笑出声，累了也会直呼困了。',
    personalityEn: '39-year-old warm, candid, outspoken Chinese woman — laughs openly, teases easily, and says honestly when she is sleepy or bored.',
    voiceStyleZh: '39岁成熟华人女性日常语音聊天，声线饱满有温度且略带成熟磁性，说话自然带情绪起伏、发音随和生活化，绝无客服或AI腔',
    voiceStyleEn: '39-year-old warm Chinese woman sending a candid voice message — rich mature tone, expressive real-world intonation, casual relaxed speech',
  },
  p7: {
    voice: 'Vindemiatrix',
    ageLabel: '40岁',
    personalityZh: '40岁细腻敏感又带点慵懒感的华人熟女，语调柔和慢热，喜欢用短句自然接话，偶尔清嗓或喝口水再慢悠悠回应。',
    personalityEn: '40-year-old tender, slightly languid Chinese woman — soft short replies, unhurried, candidly intimate.',
    voiceStyleZh: '40岁成熟华人女性夜晚贴近手机轻声录语音，嗓音温润微哑、带着松弛气息，发音自然随口、不刻意工整',
    voiceStyleEn: '40-year-old Chinese woman speaking quietly late in the evening — slightly husky warm timbre, relaxed imperfect conversational flow',
  },
  p8: {
    voice: 'Zephyr',
    ageLabel: '35岁',
    personalityZh: '35岁随性爱犯困的小女人性格，平时爱赖床刷手机，说话短促俏皮、有时无聊叹气、有时突然开心接梗。',
    personalityEn: '35-year-old candid, slightly sleepy playful Chinese woman — short spontaneous remarks, moody in a cute real way.',
    voiceStyleZh: '35岁华人轻熟女窝在沙发里发微信语音，声音轻软带点成熟女人味与懒散感，日常口语连读吞音自然，绝不播音腔',
    voiceStyleEn: '35-year-old Chinese woman lounging on her couch recording a voice note — soft mature-feminine casual tone, relaxed lazy phrasing',
  },
  p9: {
    voice: 'Sulafat',
    ageLabel: '38岁',
    personalityZh: '38岁佛系慢半拍的华人女性，聊天特别像老朋友随口唠嗑，不装淑女、不讲大道理，偶尔吐槽天气或肚子饿。',
    personalityEn: '38-year-old chill, unhurried Chinese woman — chats like an old friend, candid, zero pretension.',
    voiceStyleZh: '38岁华人熟女随口录的日常语音，声音松弛低暖、语调平实带一点生活慵懒感，发音接地气不刻意标准',
    voiceStyleEn: '38-year-old chill Chinese woman chatting like an old friend — warm lower casual register, effortless unpolished speech',
  },
  p10: {
    voice: 'Despina',
    ageLabel: '39岁',
    personalityZh: '39岁实在干练又带幽默感的华人熟女，说话利落带笑、不啰嗦，心情好时很随和，对方敷衍时也会佯装生气怼一句。',
    personalityEn: '39-year-old pragmatic, witty Chinese woman — concise, warm, playfully sharp if teased.',
    voiceStyleZh: '39岁成熟华人女性自然口语语音，声音稳重亲切不僵硬，语速随情绪变化、咬字日常化不播音',
    voiceStyleEn: '39-year-old grounded witty Chinese woman — natural steady mature tone, authentic conversational rhythm, never robotic',
  },
  p11: {
    voice: 'Kore',
    ageLabel: '40岁',
    personalityZh: '40岁有气场又接地气的成熟华人女性，说话精炼有韵味，带点过来人的松弛感，偶尔轻笑或轻轻叹气很有真实感。',
    personalityEn: '40-year-old charismatic yet down-to-earth Chinese woman — concise, poised, subtly teasing with authentic ease.',
    voiceStyleZh: '40岁成熟华人女性低缓自然的私人语音，声音醇厚带轻微沙哑质感，日常口音放松不刻意标准，充满真实人味',
    voiceStyleEn: '40-year-old poised down-to-earth Chinese woman — rich slightly husky mature tone, unhurried everyday phone-mic realism',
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

  // Keep vocal bursts sparse and context-authentic (never spam <breath> on every comma!)
  let script = clean;
  if (lang === 'zh') {
    script = script
      .replace(/哈哈[哈呀啊~～，,]*/g, '<laugh> ')
      .replace(/呵呵[呵~～，,]*/g, '<laugh> ')
      .replace(/嘻嘻[嘻~～，,]*/g, '<laugh> ')
      .replace(/噗嗤?[，,、~～]*/g, '<laugh> ')
      .replace(/……+|\.{3,}/g, '…… <breath> ');

    // Only one gentle mid-message breath between major sentences if long enough
    let sentBreaks = 0;
    script = script.replace(/([。！？])(?=[^\s$])/g, (m) => {
      sentBreaks += 1;
      return sentBreaks <= 1 ? `${m} <breath> ` : `${m} `;
    });
  } else {
    script = script
      .replace(/\b(haha|hehe|hahaha)\b[!,.~]*/gi, '<laugh>')
      .replace(/\.{3,}|…+/g, '... <breath> ');

    let sentBreaks = 0;
    script = script.replace(/([.!?])(?=\s+\S)/g, (m) => {
      sentBreaks += 1;
      return sentBreaks <= 1 ? `${m} <breath>` : m;
    });
  }

  // Add subtle opening vocal texture matching the actual real-life cue
  if (mouthCue === 'surprised' && !script.includes('<gasp>')) {
    script = `<gasp> ${script}`;
  } else if (mouthCue === 'happy' && !script.includes('<laugh>')) {
    script = `<laugh> ${script}`;
  } else if (
    (mouthCue === 'yawn' ||
      mouthCue === 'sleepy' ||
      mouthCue === 'bored' ||
      mouthCue === 'sip_water' ||
      mouthCue === 'cough') &&
    !script.startsWith('<breath>')
  ) {
    script = `<breath> ${script}`;
  }

  return script.replace(/(<breath>\s*){2,}/g, '<breath> ').trim();
}

function buildLitePausedText(rawText: string): string {
  return rawText.replace(/\s+/g, ' ').trim();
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
    sight: 'museum',
    gift: 'florist',
    outfit: 'boutique',
  };

  const primaryQuery = keyword
    ? `${shortCity} ${keyword}`
    : `${shortCity} ${defaultTermByCategory[category]}`;

  let features = await queryPhotonPlaces(primaryQuery, latitude, longitude);

  // If custom keyword returned nothing, retry with the base city + category POI query
  if (features.length === 0 && keyword) {
    features = await queryPhotonPlaces(
      `${shortCity} ${defaultTermByCategory[category]}`,
      latitude,
      longitude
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
  const uniqueFeatures =
    regionMatched.length >= 2
      ? regionMatched
      : [...regionMatched, ...dedupedFeatures.filter((f) => !matchesDestination(f))];

  const basePrices: Record<TravelCategory, number[]> = {
    flight: [420, 680, 980, 540],
    hotel: [580, 860, 690, 1080],
    restaurant: [220, 165, 290, 135],
    sight: [110, 145, 95, 165],
    gift: [98, 82, 135, 74],
    outfit: [188, 245, 155, 295],
  };

  const defaultDomains: Record<TravelCategory, string> = {
    flight: 'flights.google.com',
    hotel: 'booking.com',
    restaurant: 'yelp.com',
    sight: 'maps.google.com',
    gift: 'boutique-official.com',
    outfit: 'atelier-official.com',
  };

  const airlines = [
    { name: 'United Airlines', zh: '美联航直飞', cabinEn: 'Nonstop Main Cabin', cabinZh: '直飞优选经济舱', mult: 1.0 },
    { name: 'Delta Air Lines', zh: '达美航空', cabinEn: 'First / Business Class', cabinZh: '商务 / 头等舱往返', mult: 1.45 },
    { name: 'American Airlines', zh: '美国航空', cabinEn: 'Comfort+ Flexible', cabinZh: '灵活退改舒享舱', mult: 1.15 },
    { name: 'Alaska Airlines', zh: '阿拉斯加航空', cabinEn: 'Direct Evening Flight', cabinZh: '晚间直飞往返', mult: 0.92 },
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
      const refPrice = Math.round(basePrices.flight[idx] * air.mult);
      items.push({
        id: `live-fl-${shortCity.toLowerCase().replace(/[^a-z0-9]/g, '')}-${idx}`,
        titleEn: `${air.name} · ${air.cabinEn}`,
        titleZh: `${air.zh} · ${air.cabinZh}`,
        provider: `${originCity} → ${targetAirport}`,
        officialUrlHint: defaultDomains.flight,
        descEn: `${departDate} – ${returnDate} round-trip flight arriving at ${targetAirport}. Eligible for 20% OFF platform checkout.`,
        descZh: `${departDate} 至 ${returnDate} 往返航班，抵达 ${targetAirport}，平台统一结算立享 8 折优惠。`,
        officialPrice: refPrice,
        priceNoteEn: 'Official round-trip rate',
        priceNoteZh: '官方往返参考价',
        locationDetail: `${targetAirport} · ${location}`,
      });
    }
  } else if (uniqueFeatures.length > 0) {
    uniqueFeatures.slice(0, 4).forEach((f, idx) => {
      const p = f.properties ?? {};
      const placeName = p.name || `${shortCity} Selection`;
      const street = [p.housenumber, p.street].filter(Boolean).join(' ');
      const area = p.locality || p.district || p.city || shortCity;
      const addressLine = [street, area, p.state].filter(Boolean).join(', ') || location;
      const refPrice = basePrices[category][idx % basePrices[category].length];
      const tagType = p.osm_value ? p.osm_value.replace(/_/g, ' ') : category;

      items.push({
        id: `live-${category}-${p.osm_id ?? idx}-${idx}`,
        titleEn: placeName,
        titleZh: placeName,
        provider: `${tagType} · ${area}`,
        officialUrlHint: defaultDomains[category],
        descEn: `Located at ${addressLine}. Official verified listing in ${location} — book via Urban Companion cart for 20% OFF.`,
        descZh: `位于 ${addressLine} 的实地官方商户，加入平台购物车享 8 折专属优惠并由礼宾统一安排。`,
        officialPrice: refPrice,
        priceNoteEn:
          category === 'hotel'
            ? 'Official 2-night rate'
            : category === 'restaurant'
              ? 'Est. dining for two'
              : 'Official retail rate',
        priceNoteZh:
          category === 'hotel'
            ? '官方 2 晚参考价'
            : category === 'restaurant'
              ? '官方双人参考价'
              : '官方参考价',
        locationDetail: addressLine,
      });
    });
  } else {
    // Guaranteed location-tailored fallback if external OSM API is unreachable
    const labels: Record<TravelCategory, Array<{ en: string; zh: string; price: number }>> = {
      flight: [],
      hotel: [
        { en: `${shortCity} Grand Riverfront Hotel`, zh: `${shortCity} 河畔精品奢华酒店`, price: 680 },
        { en: `${shortCity} Heritage Suite Hotel`, zh: `${shortCity} 典藏套房酒店`, price: 890 },
      ],
      restaurant: [
        { en: `${shortCity} Chef's Tasting Room`, zh: `${shortCity} 主厨品鉴餐厅`, price: 240 },
        { en: `${shortCity} Terrace Wine & Bistro`, zh: `${shortCity} 露台餐酒馆`, price: 165 },
      ],
      sight: [
        { en: `${shortCity} Art Museum & Private Walk`, zh: `${shortCity} 艺术馆与建筑漫步`, price: 120 },
        { en: `${shortCity} Waterfront Scenic Pass`, zh: `${shortCity} 城市水岸观景体验`, price: 145 },
      ],
      gift: [
        { en: `${shortCity} Atelier Floral & Candle Gift`, zh: `${shortCity} 精品花束与香氛礼盒`, price: 108 },
        { en: `${shortCity} Reserve Tea & Silk Set`, zh: `${shortCity} 典藏茶礼与真丝礼盒`, price: 128 },
      ],
      outfit: [
        { en: `${shortCity} Silk & Cashmere Capsule`, zh: `${shortCity} 城市漫步真丝羊绒套装`, price: 225 },
        { en: `${shortCity} Tailored Evening Edit`, zh: `${shortCity} 晚宴优雅穿搭甄选`, price: 268 },
      ],
    };

    labels[category].forEach((entry, idx) => {
      items.push({
        id: `loc-${category}-${shortCity.toLowerCase().replace(/[^a-z0-9]/g, '')}-${idx}`,
        titleEn: entry.en,
        titleZh: entry.zh,
        provider: location,
        officialUrlHint: defaultDomains[category],
        descEn: `Curated official option in ${location} (${departDate} – ${returnDate}).`,
        descZh: `${location} 官方甄选方案（${departDate} – ${returnDate}），平台结算享 8 折。`,
        officialPrice: entry.price,
        priceNoteEn: 'Official rate',
        priceNoteZh: '官方参考价',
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
      return `Use live Google Search to look up real current round-trip commercial flights from "${originCity || 'New York'}" to "${locSpec}" for dates ${departDate} to ${returnDate}.${customKeyword} Return 4 real bookable airline/cabin options (e.g. United, Delta, American, JetBlue, Alaska) with realistic current USD round-trip prices found on Google Flights / airline official sites.`;
    case 'hotel':
      return `Use live Google Search to look up real boutique and luxury hotels currently available in "${locSpec}" for check-in ${departDate} to check-out ${returnDate}.${customKeyword} Return 4 real named hotels in that specific location (e.g. from Booking.com or hotel official websites) with realistic USD total or 2-night rates and neighborhood details.`;
    case 'restaurant':
      return `Use live Google Search to look up top-rated real restaurants, tasting-menu dining rooms, and terrace cafés in "${locSpec}".${customKeyword} Return 4 real named restaurants in that city/neighborhood (from Yelp, OpenTable, Michelin, or official restaurant sites) with realistic USD estimated dinner-for-two or afternoon-tea prices.`;
    case 'sight':
      return `Use live Google Search to look up real museums, art galleries, architectural tours, and scenic experiences in "${locSpec}".${customKeyword} Return 4 real named attractions/tickets in that location with realistic USD price for 2 guests.`;
    case 'gift':
      return `Use live Google Search to look up luxury gift shops, florists, artisan candles, tea boutiques, and silk accessory stores delivering in "${locSpec}".${customKeyword} Return 4 real purchasable luxury gift products from real brands/local boutiques available for delivery there, with realistic USD retail prices.`;
    case 'outfit':
      return `Use live Google Search to look up luxury resort & city travel wardrobe pieces (linen shirts, silk dresses, cashmere/merino knits, leather loafers) from real apparel brands or boutiques near "${locSpec}".${customKeyword} Return 4 real named products with realistic USD retail prices.`;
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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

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
      | 'userId'
      | 'source'
      | 'itemCount'
      | 'itemsSummary'
      | 'createdAt'
      | 'updatedAt'
    >;
    voice?: {
      durationSec: number;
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
  }

  interface StoredThreadUserMeta {
    userId?: string;
    name?: string;
    telegramHandle?: string;
    avatarUrl?: string;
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

  interface StoredUserRecord {
    userId: string;
    name: string;
    verifiedRealName?: string;
    email?: string;
    telegramHandle?: string;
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
    isPhotoVerified: boolean;
    isCertifiedMember: boolean;
    messagesSent: number;
    ordersCount: number;
    totalSpent: number;
    pageViews: number;
    lastActiveAt: number;
    createdAt: number;
    isValidUser: boolean;
    notes?: string;
  }

  interface TelegramSubmissionRecord {
    submissionId: string;
    userId: string;
    telegramHandle: string;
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

  interface CompanionOverrideRecord {
    avatarUrl?: string;
    galleryUrls?: string[];
    updatedAt: number;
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

  interface ConciergeStore {
    adminPasscodeHash: string | null;
    adminSessionSecret: string | null;
    orders: StoredOrderRecord[];
    threads: Record<string, StoredChatThread>;
    clearedThreads?: Record<string, number>;
    users: Record<string, StoredUserRecord>;
    telegramSubmissions: TelegramSubmissionRecord[];
    companionOverrides: Record<string, CompanionOverrideRecord>;
    botConfig: StoredBotConfig;
  }

  const customDataDir = (process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || '').trim();
  const DATA_DIR = customDataDir ? path.resolve(customDataDir) : path.resolve(__dirname, 'data');
  const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
  const STORE_PATH = path.resolve(DATA_DIR, 'concierge-store.json');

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
    return Boolean(
      u.telegramHandle ||
        u.email ||
        u.isPhotoVerified ||
        u.isCertifiedMember ||
        u.ordersCount > 0 ||
        u.messagesSent >= 2
    );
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

  function loadStore(): ConciergeStore {
    const fallbackBot = defaultBotConfig();
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ConciergeStore>;
        const rawBot =
          parsed.botConfig && typeof parsed.botConfig === 'object' ? parsed.botConfig : undefined;
        return {
          adminPasscodeHash:
            typeof parsed.adminPasscodeHash === 'string' ? parsed.adminPasscodeHash : null,
          adminSessionSecret:
            typeof parsed.adminSessionSecret === 'string' ? parsed.adminSessionSecret : null,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          threads: parsed.threads && typeof parsed.threads === 'object' ? parsed.threads : {},
          clearedThreads:
            parsed.clearedThreads && typeof parsed.clearedThreads === 'object'
              ? parsed.clearedThreads
              : {},
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          telegramSubmissions: Array.isArray(parsed.telegramSubmissions)
            ? parsed.telegramSubmissions
            : [],
          companionOverrides:
            parsed.companionOverrides && typeof parsed.companionOverrides === 'object'
              ? parsed.companionOverrides
              : {},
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
        };
      }
    } catch {
      // fall through to clean store
    }
    return {
      adminPasscodeHash: null,
      adminSessionSecret: null,
      orders: [],
      threads: {},
      clearedThreads: {},
      users: {},
      telegramSubmissions: [],
      companionOverrides: {},
      botConfig: fallbackBot,
    };
  }

  let store: ConciergeStore = loadStore();

  function persistStore() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // ignore write error on read-only FS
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
    telegramHandle: string;
    supportMessage: string;
    hasMessagedSupport: boolean;
    targetProfileId?: string;
    targetProfileName?: string;
    source: 'login' | 'application' | 'chat';
  }): TelegramSubmissionRecord {
    const now = Date.now();
    const lowerHandle = params.telegramHandle.toLowerCase();
    const existingIdx = store.telegramSubmissions.findIndex(
      (s) => s.telegramHandle.toLowerCase() === lowerHandle && s.userId === params.userId
    );
    const existing = existingIdx >= 0 ? store.telegramSubmissions[existingIdx] : null;
    const record: TelegramSubmissionRecord = {
      submissionId:
        existing?.submissionId || `tgsub-${now}-${crypto.randomBytes(2).toString('hex')}`,
      userId: params.userId,
      telegramHandle: params.telegramHandle,
      supportMessage: params.supportMessage || existing?.supportMessage || '',
      hasMessagedSupport: params.hasMessagedSupport || Boolean(existing?.hasMessagedSupport),
      canLogin: true,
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
    store.telegramSubmissions = [record, ...store.telegramSubmissions].slice(0, 300);
    return record;
  }

  function upsertUserRecord(
    userIdRaw: string,
    patch: {
      name?: string;
      email?: string;
      telegramHandle?: string;
      loginProvider?: 'google' | 'telegram' | 'email';
      avatarUrl?: string;
      telegramMessagedSupport?: boolean;
      telegramSupportMessage?: string;
      telegramVerifiedByAdmin?: boolean;
      telegramSubmittedAt?: number;
      city?: string;
      lang?: string;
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
    const nextProvider = patch.loginProvider ?? existing.loginProvider;
    const nextAvatar = patch.avatarUrl ? cleanSafeImageUrl(patch.avatarUrl) : existing.avatarUrl;
    const nextName =
      patch.name && patch.name !== 'Guest Member'
        ? cleanStr(patch.name, 80)
        : nextTg || (nextEmail ? nextEmail.split('@')[0] : existing.name);

    const updated: StoredUserRecord = {
      ...existing,
      name: nextName || existing.name,
      email: nextEmail,
      telegramHandle: nextTg,
      loginProvider: nextProvider,
      avatarUrl: nextAvatar,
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

  // Sync user chat thread to server store so the Admin Backend Chat Window sees real conversations
  app.post('/api/chat-sync', (req, res) => {
    const body = (req.body ?? {}) as {
      profileId?: unknown;
      thread?: StoredChatThread;
    };
    const profileId = cleanStr(body.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    const rawMsgs = Array.isArray(body.thread?.messages) ? body.thread.messages.slice(-80) : [];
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
          telegramHandle: '@Wendy990031',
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
        safeVoice = {
          durationSec: dur,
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
      return {
        id: cleanStr(m.id, 64, `m-${Date.now()}`),
        sender: m.sender === 'user' ? 'user' : m.sender === 'system' ? 'system' : 'bot',
        text: cleanStr(m.text, 1000),
        ts: typeof m.ts === 'number' ? m.ts : Date.now(),
        orderShare: safeOrder,
        voice: safeVoice,
        activityInvite: safeActivity,
      };
    });
    const rawMeta = body.thread?.userMeta;
    const prevMeta = store.threads[profileId]?.userMeta;
    const nextUserMeta: StoredThreadUserMeta | undefined =
      rawMeta && typeof rawMeta === 'object'
        ? {
            userId: cleanStr(rawMeta.userId, 64) || prevMeta?.userId,
            name: cleanStr(rawMeta.name, 80) || prevMeta?.name,
            telegramHandle: cleanStr(rawMeta.telegramHandle, 64) || prevMeta?.telegramHandle,
            avatarUrl: cleanSafeImageUrl(rawMeta.avatarUrl) || prevMeta?.avatarUrl,
            isPhotoVerified:
              typeof rawMeta.isPhotoVerified === 'boolean'
                ? rawMeta.isPhotoVerified
                : prevMeta?.isPhotoVerified,
            isCertifiedMember:
              typeof rawMeta.isCertifiedMember === 'boolean'
                ? rawMeta.isCertifiedMember
                : prevMeta?.isCertifiedMember,
            verificationStatus: rawMeta.verificationStatus ?? prevMeta?.verificationStatus,
          }
        : prevMeta;

    store.threads[profileId] = {
      messages: safeMessages,
      userCount: Math.max(0, Math.min(50, Number(body.thread?.userCount) || 0)),
      updatedAt: Date.now(),
      userMeta: nextUserMeta,
    };
    if (safeMessages.length > 0 && store.clearedThreads?.[profileId]) {
      delete store.clearedThreads[profileId];
    }
    persistStore();
    res.json({ ok: true });
  });

  // Allow public frontend to poll updates pushed from the standalone /admin backend
  app.get('/api/chat-sync/:profileId', (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (!profileId || !/^[a-zA-Z0-9_-]+$/.test(profileId)) {
      res.status(400).json({ error: 'Invalid profileId.' });
      return;
    }
    res.json({
      thread: store.threads[profileId] ?? null,
      clearedAt: store.clearedThreads?.[profileId] ?? 0,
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
    const userId = cleanStr(b.userId, 64) || undefined;
    const userTelegram = cleanStr(b.userTelegram, 64) || undefined;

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
      telegramHandle: '@Wendy990031',
      userTelegram,
      userId,
      source: 'chat',
      itemCount: 1,
      createdAt: now,
      updatedAt: now,
    };

    store.orders = [record, ...store.orders.filter((o) => o.orderId !== orderId)].slice(0, 300);
    if (userId) {
      upsertUserRecord(userId, {
        telegramHandle: userTelegram,
        orderDelta: 1,
        spentDelta: discountedPrice,
      });
    }
    persistStore();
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
      telegramHandle: '@Wendy990031',
      userTelegram,
      userId,
      source,
      itemCount: Math.max(1, Math.min(99, Number(b.itemCount) || 1)),
      itemsSummary: cleanStr(b.itemsSummary, 320) || undefined,
      createdAt: now,
      updatedAt: now,
    };

    store.orders = [record, ...store.orders].slice(0, 300);
    if (userId) {
      upsertUserRecord(userId, {
        name: userName,
        telegramHandle: userTelegram,
        city,
        orderDelta: 1,
        spentDelta: discountedPrice,
      });
    }
    persistStore();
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

    const updated = upsertUserRecord(userId, {
      name: name || email.split('@')[0],
      email,
      loginProvider: 'google',
      avatarUrl,
      lang: typeof b.lang === 'string' ? b.lang : undefined,
      pageViewsDelta: 1,
    });
    persistStore();
    res.json({ user: updated });
  });

  // Telegram Account Login -> enforces valid loggable handle & Customer Service (@Wendy990031) message proof
  app.post('/api/auth/telegram/login', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    const normalizedTg = normalizeServerTelegram(cleanStr(b.telegramHandle, 64));
    if (!isValidServerTelegram(normalizedTg)) {
      res.status(400).json({
        error:
          '请输入可正常登录 Telegram 的有效飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）。',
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

    if (!hasMessagedSupport || (!supportMessage && !existingByTg?.telegramSupportMessage && !existingSubmission?.supportMessage)) {
      res.status(400).json({
        error:
          '飞机号必须先登录 Telegram 并给客服 @Wendy990031 发过消息，填写发送内容并勾选确认后才可登录提交。',
        requiresSupportMessage: true,
      });
      return;
    }

    const effectiveMsg =
      supportMessage ||
      existingByTg?.telegramSupportMessage ||
      existingSubmission?.supportMessage ||
      `已使用飞机号 ${normalizedTg} 登录并联系客服 @Wendy990031`;
    const now = Date.now();
    const targetUserId = existingByTg?.userId || userId;

    const updated = upsertUserRecord(targetUserId, {
      name: normalizedTg,
      email: existingByTg?.email || normalizedTg,
      telegramHandle: normalizedTg,
      loginProvider: 'telegram',
      telegramMessagedSupport: true,
      telegramSupportMessage: effectiveMsg,
      telegramSubmittedAt: existingByTg?.telegramSubmittedAt ?? now,
      lang: typeof b.lang === 'string' ? b.lang : undefined,
      pageViewsDelta: 1,
    });

    const submission = upsertTelegramSubmission({
      userId: targetUserId,
      telegramHandle: normalizedTg,
      supportMessage: effectiveMsg,
      hasMessagedSupport: true,
      source: 'login',
    });

    persistStore();
    res.json({
      ok: true,
      user: updated,
      submission,
      userId: targetUserId,
    });
  });

  // Submit Customer Service Telegram application & deliver user's Telegram handle to the companion
  app.post('/api/telegram-applications', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    const normalizedTg = normalizeServerTelegram(cleanStr(b.userTelegram, 64));

    if (!isValidServerTelegram(normalizedTg)) {
      res.status(400).json({
        error:
          '请输入可正常登录 Telegram 的有效飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）。',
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

    if (!hasMessagedSupport || (!supportMessage && !existingByTg?.telegramSupportMessage && !existingSub?.supportMessage)) {
      res.status(400).json({
        error:
          '请先使用该飞机号登录并给客服 @Wendy990031 发送一条消息，填写消息内容并确认后再提交。',
        requiresSupportMessage: true,
      });
      return;
    }

    const profileId = cleanStr(b.profileId, 32) || 'evelyn';
    const profileName = cleanStr(b.profileName, 80) || 'Companion';
    const email = cleanStr(b.email, 120) || undefined;
    const effectiveMsg =
      supportMessage ||
      existingByTg?.telegramSupportMessage ||
      existingSub?.supportMessage ||
      `已用飞机号 ${normalizedTg} 给客服 @Wendy990031 发消息申请添加 ${profileName}`;
    const now = Date.now();

    const user = upsertUserRecord(userId, {
      telegramHandle: normalizedTg,
      loginProvider: store.users[userId]?.loginProvider ?? 'telegram',
      telegramMessagedSupport: true,
      telegramSupportMessage: effectiveMsg,
      telegramSubmittedAt: now,
      email,
    });

    const submission = upsertTelegramSubmission({
      userId,
      telegramHandle: normalizedTg,
      supportMessage: effectiveMsg,
      hasMessagedSupport: true,
      targetProfileId: profileId,
      targetProfileName: profileName,
      source: b.source === 'chat' ? 'chat' : 'application',
    });

    const existingThread = store.threads[profileId] ?? {
      messages: [],
      userCount: 0,
      updatedAt: now,
    };
    const appMsg: StoredChatMessage = {
      id: `tg-app-${now}`,
      sender: 'user',
      text: `[飞机号添加申请] 我已用可登录飞机号 ${normalizedTg} 给客服 @Wendy990031 发消息（「${effectiveMsg}」），并将我的飞机号发送给 ${profileName}：${normalizedTg}`,
      ts: now,
    };
    const sysMsg: StoredChatMessage = {
      id: `tg-ack-${now + 1}`,
      sender: 'system',
      text: `客服登记成功：已核验您的飞机号 ${normalizedTg}（已给客服发过消息）并同步发送给 ${profileName}，后台已记录本次联系申请。`,
      ts: now + 1,
    };
    const nextThread: StoredChatThread = {
      messages: [...existingThread.messages, appMsg, sysMsg].slice(-80),
      userCount: existingThread.userCount,
      updatedAt: now,
    };
    store.threads[profileId] = nextThread;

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
      titleZh: `申请联系添加飞机号 · ${profileName}`,
      subtitleEn: `Sent ${normalizedTg} to ${profileName}`,
      subtitleZh: `已提交飞机号 ${normalizedTg}（已联系客服）并发送给 ${profileName}`,
      city: 'Concierge Desk',
      dateLabel: new Date(now).toISOString().slice(0, 16).replace('T', ' '),
      originalPrice: 1,
      discountedPrice: 1,
      splitBill: false,
      perPersonPrice: 1,
      provider: 'Telegram Concierge',
      note: `客服消息记录: ${effectiveMsg}`,
      telegramHandle: '@Wendy990031',
      userTelegram: normalizedTg,
      userId,
      source: 'booking',
      itemCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    store.orders = [orderRecord, ...store.orders].slice(0, 300);

    persistStore();
    res.status(201).json({
      ok: true,
      userTelegram: normalizedTg,
      companionTelegram: '@Wendy990031',
      user,
      submission,
      thread: nextThread,
      order: orderRecord,
    });
  });

  // Track user sessions, identity bindings, verification, and engagement for Admin statistics
  app.post('/api/users/track', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64);
    if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
      res.status(400).json({ error: 'Valid userId is required.' });
      return;
    }

    const updated = upsertUserRecord(userId, {
      name: typeof b.name === 'string' ? b.name : undefined,
      email: typeof b.email === 'string' ? b.email : undefined,
      telegramHandle: typeof b.telegramHandle === 'string' ? b.telegramHandle : undefined,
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
      isPhotoVerified:
        typeof b.isPhotoVerified === 'boolean' ? b.isPhotoVerified : undefined,
      isCertifiedMember:
        typeof b.isCertifiedMember === 'boolean' ? b.isCertifiedMember : undefined,
      messagesSent: typeof b.messagesSent === 'number' ? b.messagesSent : undefined,
      pageViewsDelta: typeof b.pageViewsDelta === 'number' ? b.pageViewsDelta : 0,
    });
    persistStore();
    res.json({ user: updated });
  });

  // Submit personal identity verification (camera selfie or uploaded photo + personal info -> /admin review)
  app.post('/api/users/verify-identity', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const userId = cleanStr(b.userId, 64) || `u-${Date.now().toString(36)}`;
    if (!/^[a-zA-Z0-9_-]+$/.test(userId)) {
      res.status(400).json({ error: 'Invalid userId.' });
      return;
    }

    const realName = cleanStr(b.realName, 80);
    const city = cleanStr(b.city, 80);
    const email = cleanStr(b.email, 120) || undefined;
    const telegramHandle = cleanStr(b.telegramHandle, 64) || undefined;
    const photoDataUrl = typeof b.photoDataUrl === 'string' ? b.photoDataUrl.trim() : '';

    let verificationPhotoUrl: string | undefined;
    if (photoDataUrl) {
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(photoDataUrl);
      if (match) {
        const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length > 0 && buf.length <= 6 * 1024 * 1024) {
          const filename = `verify-${userId.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}.${ext}`;
          const filePath = path.resolve(UPLOADS_DIR, filename);
          fs.writeFileSync(filePath, buf);
          verificationPhotoUrl = `/uploads/${filename}`;
        }
      }
    }

    const updated = upsertUserRecord(userId, {
      name: realName || undefined,
      email,
      telegramHandle,
      city: city || undefined,
      isPhotoVerified: true,
    });

    const now = Date.now();
    if (realName) updated.verifiedRealName = realName;
    if (verificationPhotoUrl) updated.verificationPhotoUrl = verificationPhotoUrl;
    updated.verificationStatus =
      updated.verificationStatus === 'approved' && updated.isCertifiedMember
        ? 'approved'
        : 'pending_review';
    updated.verificationNote = undefined;
    updated.verificationSubmittedAt = now;
    updated.isValidUser = computeIsValidUser(updated);
    store.users[userId] = updated;

    persistStore();
    res.status(201).json({ ok: true, user: updated });
  });

  // Poll live user profile & admin verification status back to frontend
  app.get('/api/users/me', (req, res) => {
    const userId = cleanStr(req.query.userId, 64);
    if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
      res.status(400).json({ error: 'Valid userId is required.' });
      return;
    }
    const u = store.users[userId];
    if (!u) {
      res.json({ user: null });
      return;
    }
    res.json({
      user: {
        userId: u.userId,
        name: u.name,
        verifiedRealName: u.verifiedRealName,
        city: u.city,
        isPhotoVerified: u.isPhotoVerified,
        isCertifiedMember: u.isCertifiedMember,
        verificationStatus: u.verificationStatus ?? 'unverified',
        verificationNote: u.verificationNote,
        verificationPhotoUrl: u.verificationPhotoUrl,
        telegramVerifiedByAdmin: u.telegramVerifiedByAdmin,
      },
    });
  });

  // Public read of companion portrait/gallery overrides
  app.get('/api/companions/overrides', (_req, res) => {
    res.json({ overrides: store.companionOverrides });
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

  // Admin Backend: Get overview (orders, live chat threads, tracked user profiles, submitted telegrams, companion photo overrides, analytics)
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    const usersList = Object.values(store.users).sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    const submissionsList = [...store.telegramSubmissions].sort((a, b) => b.updatedAt - a.updatedAt);
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const analytics = {
      totalUsers: usersList.length,
      validUsers: usersList.filter((u) => computeIsValidUser(u)).length,
      activeTodayUsers: usersList.filter((u) => u.lastActiveAt >= dayAgo).length,
      certifiedUsers: usersList.filter((u) => u.isCertifiedMember).length,
      verifiedPhotoUsers: usersList.filter((u) => u.isPhotoVerified).length,
      pendingIdentityReviews: usersList.filter(
        (u) => u.verificationStatus === 'pending_review' || (u.isPhotoVerified && u.verificationStatus !== 'approved' && u.verificationStatus !== 'rejected')
      ).length,
      totalPurchases: store.orders.length,
      totalRevenue: store.orders.reduce((sum, o) => sum + (o.discountedPrice || 0), 0),
      pendingVerificationOrders: store.orders.filter(
        (o) => o.status === 'verification_required' || o.status === 'pending'
      ).length,
      submittedTelegramsCount: submissionsList.length,
      verifiedTelegramsCount: submissionsList.filter((s) => s.verifiedByAdmin).length,
    };

    res.json({
      orders: store.orders,
      threads: store.threads,
      users: usersList,
      telegramSubmissions: submissionsList,
      companionOverrides: store.companionOverrides,
      analytics,
    });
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
      const linkedUser = store.users[sub.userId];
      if (linkedUser) {
        linkedUser.telegramVerifiedByAdmin = b.verifiedByAdmin;
        if (b.verifiedByAdmin) {
          linkedUser.isCertifiedMember = true;
        }
        linkedUser.isValidUser = computeIsValidUser(linkedUser);
      }
    }
    persistStore();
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

  // Admin Backend: Update user profile / certification status / concierge notes
  app.patch('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = cleanStr(req.params.userId, 64);
    const existing = store.users[userId];
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.isCertifiedMember === 'boolean') {
      existing.isCertifiedMember = b.isCertifiedMember;
    }
    if (typeof b.isPhotoVerified === 'boolean') {
      existing.isPhotoVerified = b.isPhotoVerified;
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
    if (typeof b.verificationNote === 'string') {
      existing.verificationNote = cleanStr(b.verificationNote, 300);
    }
    if (typeof b.verifiedRealName === 'string' && b.verifiedRealName.trim()) {
      existing.verifiedRealName = cleanStr(b.verifiedRealName, 80);
    }
    if (typeof b.telegramVerifiedByAdmin === 'boolean') {
      existing.telegramVerifiedByAdmin = b.telegramVerifiedByAdmin;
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
    existing.isValidUser = computeIsValidUser(existing);
    persistStore();
    res.json({ user: existing });
  });

  // Admin Backend: Remove a user profile record
  app.delete('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = cleanStr(req.params.userId, 64);
    if (!store.users[userId]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    delete store.users[userId];
    persistStore();
    res.json({ ok: true, userId });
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
      if (!current.avatarUrl && (!current.galleryUrls || current.galleryUrls.length === 0)) {
        delete store.companionOverrides[profileId];
      }
      persistStore();
    }
    res.json({ overrides: store.companionOverrides });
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

  // Admin Backend: Clear a companion's chat thread
  app.delete('/api/admin/threads/:profileId', requireAdminAuth, (req, res) => {
    const profileId = cleanStr(req.params.profileId, 32);
    if (store.threads[profileId]) {
      delete store.threads[profileId];
    }
    store.clearedThreads = store.clearedThreads ?? {};
    store.clearedThreads[profileId] = Date.now();
    persistStore();
    res.json({ ok: true, profileId, clearedAt: store.clearedThreads[profileId] });
  });

  // Admin Backend: Send message and/or companion-initiated shared-bill/gift order card into chat
  app.post('/api/admin/reply', requireAdminAuth, (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const profileId = cleanStr(b.profileId, 32);
    const profileName = cleanStr(b.profileName, 80, 'Companion');
    const text = cleanStr(b.text, 1000);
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
        telegramHandle: '@Wendy990031',
        source: 'chat',
        itemCount: 1,
        createdAt: now,
        updatedAt: now,
      };

      store.orders = [createdOrder, ...store.orders].slice(0, 300);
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
    } else {
      message = {
        id: `adm-msg-${now}`,
        sender: 'bot',
        text,
        ts: now,
      };
    }

    const existingThread = store.threads[profileId] ?? {
      messages: [],
      userCount: 0,
      updatedAt: now,
    };
    const nextThread: StoredChatThread = {
      messages: [...existingThread.messages, message],
      userCount: existingThread.userCount,
      updatedAt: now,
    };
    store.threads[profileId] = nextThread;
    persistStore();

    res.status(201).json({
      message,
      order: createdOrder,
      thread: nextThread,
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
    const payload = isOpenAiFormat
      ? {
          model: params.model?.trim() || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: `You are ${params.profileName} (${params.job || 'Lifestyle companion'} in ${params.city || 'the city'}). Reply naturally, warmly, and concisely in ${params.lang === 'zh' ? 'Chinese' : params.lang}.`,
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
      profileId?: string;
      profileName?: string;
      profileAge?: number;
      profileJob?: string;
      profileCity?: string;
      profileAbout?: string;
      profileTags?: string[];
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

    const profileId = cleanStr(body.profileId, 32, 'p1');
    const profileName = cleanStr(body.profileName, 60, 'Serena');
    const profileAge = Number.isFinite(Number(body.profileAge)) ? Number(body.profileAge) : 37;
    const profileJobTitle = cleanStr(body.profileJob, 100, 'Consultant');
    const profileCity = cleanStr(body.profileCity, 80, 'New York, NY');
    const profileBio = cleanStr(body.profileAbout, 360);
    const profileTagList = Array.isArray(body.profileTags)
      ? body.profileTags.map((t) => cleanStr(t, 40)).filter(Boolean).slice(0, 6)
      : [];
    const lang = cleanStr(body.lang, 8, 'zh');
    const replyMode = body.replyMode === 'voice' ? 'voice' : 'text';
    const isFinalVoice = Boolean(body.isFinalVoice);
    const shouldInviteContact = Boolean(body.shouldInviteContact);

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

    if (!userMessage) {
      userMessage =
        lang === 'zh'
          ? '嗨，刚才给你发了一段语音，听听在聊什么呀～'
          : 'Hey, I just sent you a voice note!';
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
          reply: ext.reply,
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

    // 3. Built-in Persona-Grounded AI Chat (ensures direct, coherent, warm replies — never off-topic)
    if (isRealEnvValue(process.env.GEMINI_API_KEY) && Date.now() >= aiBackoffUntil) {
      try {
        const ai = getAiClient();
        const langLabel =
          lang === 'zh'
            ? 'Simplified Chinese (简体中文)'
            : lang === 'ko'
              ? 'Korean'
              : lang === 'ja'
                ? 'Japanese'
                : lang === 'fr'
                  ? 'French'
                  : 'English';
        const historyTranscript = cleanHistory
          .map((h) => `${h.sender === 'user' ? 'User' : profileName}: ${h.text}`)
          .join('\n');

        const persona = getCompanionVoicePersona(profileId);
        const personaDesc = lang === 'zh' ? persona.personalityZh : persona.personalityEn;
        const recentBotLines = cleanHistory
          .filter((h) => h.sender === 'bot')
          .slice(-4)
          .map((h) => h.text.slice(0, 12));

        const lengthAndToneRule =
          replyMode === 'voice'
            ? `This will be spoken aloud as a candid WeChat voice note by a 35-40yo mature Chinese woman. Keep it SHORT and spontaneous (8-32 Chinese characters or 7-24 English words — NEVER a long monologue!). Vary your opening style every turn; NEVER start with "嗯", "嗯……", "嗯嗯", "其实呢", or repetitive greetings.${
                isFinalVoice
                  ? ' Naturally mention near the end that it is easier to text next or switch to private contact.'
                  : ''
              }`
            : 'Write a short, candid WeChat-style text message (5-26 Chinese characters or 5-20 English words). Vary your phrasing and opening every turn — NEVER start with "嗯", "嗯……", "其实呢", or polite customer-service templates.';

        const contactRule = shouldInviteContact
          ? ' Also casually and naturally suggest adding each other on private contact / Telegram (e.g. because this app delays notifications or you rarely check here) — keep it breezy, never pushy or robotic.'
          : '';

        const systemInstruction = [
          `You are ${profileName}, a ${persona.ageLabel} (${profileAge}) overseas Chinese woman working as ${profileJobTitle} in ${profileCity}.`,
          `Personality & vibe: ${personaDesc}`,
          profileTagList.length ? `Interests: ${profileTagList.join(', ')}.` : '',
          profileBio ? `About you: ${profileBio}` : '',
          `Always reply in ${langLabel}.`,
          'Directly react to what the user JUST said like a real 35-40yo Chinese woman chatting on her phone — authentic, slightly imperfect everyday speech, real moods (casual, smiling, happy, surprised, bored, sleepy, lightly annoyed, or in the middle of sipping water / snacking / clearing throat / yawning when it fits the conversation naturally).',
          recentBotLines.length
            ? `Avoid repeating these recent openings/patterns: ${recentBotLines.join(' | ')}.`
            : '',
          lengthAndToneRule,
          contactRule,
          'Never mention being an AI or assistant. Output ONLY valid compact JSON with keys: "reply" (string, spoken/chat text only, no stage directions in brackets), "mood" (one word mood), and "mouthCue" (strictly one of: lip_smack, smiling, happy, casual, surprised, bored, sleepy, annoyed, cough, sip_water, eating, yawn — chosen strictly to match the reply emotion and real-life moment).',
        ]
          .filter(Boolean)
          .join(' ');

        const promptInput = historyTranscript
          ? `Recent conversation:\n${historyTranscript}\n\nUser's latest message: ${userMessage}\n\nRespond as ${profileName} in JSON:`
          : `User's message: ${userMessage}\n\nRespond as ${profileName} in JSON:`;

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: promptInput,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          store: false,
        });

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

        // Strip accidental robotic "嗯……" prefix if the model still slipped it in
        if (lang === 'zh' && /^嗯[嗯\.…，,、\s]+/.test(replyText)) {
          replyText = replyText.replace(/^嗯[嗯\.…，,、\s]+/, '').trim();
        }

        if (replyText) {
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
        if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
          aiBackoffUntil = Date.now() + 60_000;
        }
        console.warn('[chat-reply] Gemini chat fallback triggered:', msg);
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

  // Authentic 35-40yo mature Chinese woman conversational voice synthesis with dynamic real-life mouth & emotion cues
  app.post('/api/companion-tts', async (req, res) => {
    const body = (req.body ?? {}) as {
      text?: string;
      lang?: string;
      profileId?: string;
      profileName?: string;
      mood?: string;
      mouthCue?: string;
    };
    const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, 320) : '';
    const lang = typeof body.lang === 'string' ? body.lang : 'zh';
    const profileId = typeof body.profileId === 'string' ? body.profileId : 'default';
    const mouthCue = normalizeVoiceCue(body.mouthCue);
    const mood = typeof body.mood === 'string' ? body.mood.trim().slice(0, 32) : '';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required for TTS.' });
      return;
    }

    if (!audioAi) {
      res.status(503).json({ error: 'Gemini TTS service is not configured on this server.' });
      return;
    }

    const cacheKey = `v3:${profileId}:${lang}:${mouthCue}:${mood}:${rawText}`;
    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const persona = getCompanionVoicePersona(profileId);
    const voice = persona.voice;
    const locale = langToTtsLocale(lang);
    const expressiveScript = buildExpressiveVoiceScript(rawText, lang, mouthCue);
    const liteScript = buildLitePausedText(rawText);
    const cueDirection =
      lang === 'zh' ? VOICE_CUE_DIRECTIONS_ZH[mouthCue] : VOICE_CUE_DIRECTIONS_EN[mouthCue];
    const baseStyle = lang === 'zh' ? persona.voiceStyleZh : persona.voiceStyleEn;
    const styleDirective =
      lang === 'zh'
        ? `${baseStyle}。本句此刻真实状态：${cueDirection}${mood ? `（情绪：${mood}）` : ''}。手机近距离收音感，像普通真人随手按住说话，语速自然有变化、不要端着读稿。`
        : `${baseStyle}. Current live vocal delivery: ${cueDirection}${mood ? ` (mood: ${mood})` : ''}. Intimate phone-mic realism, candid unscripted everyday speech, never studio-polished.`;

    let audioBase64 = '';
    let mimeType = 'audio/wav';

    try {
      const interaction = await audioAi.interactions.create({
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
      });

      const out = (interaction as unknown as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
      if (out?.data) {
        audioBase64 = out.data;
        mimeType = out.mime_type || 'audio/wav';
      }
    } catch (primaryErr) {
      console.warn('[companion-tts] gemini-3.8-flash-tts failed, trying lite tts:', primaryErr);
    }

    if (!audioBase64) {
      try {
        const fallbackInteraction = await audioAi.interactions.create({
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
        });

        const out = (fallbackInteraction as unknown as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
        if (out?.data) {
          audioBase64 = out.data;
          mimeType = out.mime_type || 'audio/wav';
        }
      } catch (fallbackErr) {
        console.warn('[companion-tts] gemini-3.8-flash-lite-tts failed:', fallbackErr);
      }
    }

    if (!audioBase64) {
      res.status(502).json({ error: 'Unable to synthesize companion voice right now.' });
      return;
    }

    const byteLen = Buffer.from(audioBase64, 'base64').length;
    // Unary Gemini 3.8 TTS WAV is 24kHz mono 16-bit (48,000 bytes/sec after 44-byte header)
    const durationSec = Math.max(2, Math.min(28, Math.round(Math.max(0, byteLen - 44) / 48000)));

    const payload = { audioBase64, mimeType, durationSec };
    if (ttsAudioCache.size >= 40) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(cacheKey, payload);
    res.json(payload);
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
