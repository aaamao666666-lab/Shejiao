import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioWaveform,
  Heart,
  ListMusic,
  Loader2,
  Mic,
  MicOff,
  Music2,
  Plus,
  Search,
  Send,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { Lang } from '../catalog/i18n';
import { type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { YouTubeLogo } from './BrandLogos';
import { useCompanions } from '../lib/companionOverrides';

export interface KtvTrack {
  videoId: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string;
  requestedBy?: string;
}

interface BoothComment {
  id: string;
  sender: 'user' | 'friend';
  author: string;
  profile?: CompanionProfile;
  text: string;
  badge?: string;
  timeLabel: string;
}

type ReverbPreset = 'clean' | 'studio' | 'concert' | 'warm';

const CURATED_KTV_CATALOG: KtvTrack[] = [
  {
    videoId: 'DYptgVvkVLQ',
    title: '晴天 · Sunny Day (KTV 伴奏)',
    artist: '周杰伦 Jay Chou',
    duration: '04:29',
    thumbnail: 'https://i.ytimg.com/vi/DYptgVvkVLQ/hqdefault.jpg',
  },
  {
    videoId: 'JMFlzM4C2e4',
    title: '十年 · Ten Years (KTV 歌词伴奏)',
    artist: '陈奕迅 Eason Chan',
    duration: '03:26',
    thumbnail: 'https://i.ytimg.com/vi/JMFlzM4C2e4/hqdefault.jpg',
  },
  {
    videoId: 'T4SimnaiktU',
    title: '光年之外 · Light Years Away (KTV)',
    artist: '邓紫棋 G.E.M.',
    duration: '03:55',
    thumbnail: 'https://i.ytimg.com/vi/T4SimnaiktU/hqdefault.jpg',
  },
  {
    videoId: '2Vv-BfVoq4g',
    title: 'Perfect · Acoustic Karaoke (KTV)',
    artist: 'Ed Sheeran',
    duration: '04:23',
    thumbnail: 'https://i.ytimg.com/vi/2Vv-BfVoq4g/hqdefault.jpg',
  },
  {
    videoId: 'bo_efYhYU2A',
    title: 'Shallow · Duet Karaoke Version',
    artist: 'Lady Gaga & Bradley Cooper',
    duration: '03:37',
    thumbnail: 'https://i.ytimg.com/vi/bo_efYhYU2A/hqdefault.jpg',
  },
  {
    videoId: 'hLQl3WQQoQ0',
    title: 'Someone Like You (Karaoke Piano)',
    artist: 'Adele',
    duration: '04:45',
    thumbnail: 'https://i.ytimg.com/vi/hLQl3WQQoQ0/hqdefault.jpg',
  },
];

interface KtvLoungeModuleProps {
  lang: Lang;
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
}

export function KtvLoungeModule({ lang, onFriendMessageAlert }: KtvLoungeModuleProps) {
  const isZh = lang === 'zh';
  const allCompanions = useCompanions();
  const companions = useMemo(() => {
    const feat = allCompanions.filter((p) => p.featured);
    return (feat.length > 0 ? feat : allCompanions).slice(0, 6);
  }, [allCompanions]);

  const [queue, setQueue] = useState<KtvTrack[]>(() => [
    { ...CURATED_KTV_CATALOG[0], requestedBy: isZh ? 'Vivian 点唱' : 'Vivian' },
    { ...CURATED_KTV_CATALOG[1], requestedBy: isZh ? '我 点唱' : 'You' },
    { ...CURATED_KTV_CATALOG[3], requestedBy: isZh ? 'Serena 点唱' : 'Serena' },
  ]);
  const [currentTrack, setCurrentTrack] = useState<KtvTrack>(CURATED_KTV_CATALOG[0]);
  const [rightTab, setRightTab] = useState<'queue' | 'booth'>('queue');

  // Song search
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<KtvTrack[]>(CURATED_KTV_CATALOG);

  // Companion VIP Booth
  const [partnerId, setPartnerId] = useState(companions[0].id);
  const activePartner = companions.find((c) => c.id === partnerId) ?? companions[0];
  const [comments, setComments] = useState<BoothComment[]>([
    {
      id: 'ktv-init-1',
      sender: 'friend',
      author: companions[0].firstName,
      profile: companions[0],
      text: isZh
        ? `VIP KTV 包厢已准备好啦～ 我点了一首《晴天》，你开启麦克风就能一起合唱或轮流献唱！`
        : `Our VIP KTV suite is ready! I queued Sunny Day — turn on your mic anytime to sing together.`,
      timeLabel: isZh ? '刚刚' : 'Just now',
    },
  ]);
  const [chatInput, setChatInput] = useState('');

  // Web Audio Microphone & Spectrum Visualizer
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micVolume, setMicVolume] = useState(82);
  const [monitorSelf, setMonitorSelf] = useState(false);
  const [preset, setPreset] = useState<ReverbPreset>('studio');
  const [micLevel, setMicLevel] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const monitorGainRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMicrophone = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    monitorGainRef.current = null;
    setMicActive(false);
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      stopMicrophone();
    };
  }, []);

  useEffect(() => {
    if (monitorGainRef.current && audioCtxRef.current) {
      const targetGain = monitorSelf ? (micVolume / 100) * 0.45 : 0;
      monitorGainRef.current.gain.setTargetAtTime(
        targetGain,
        audioCtxRef.current.currentTime,
        0.04
      );
    }
  }, [monitorSelf, micVolume]);

  // Draw live spectrum or gentle idle wave (throttled to ~24fps; throttles React setMicLevel to prevent 60fps re-renders)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;
    let lastDrawAt = 0;
    let lastLevelPushAt = 0;
    let lastPushedLevel = -1;
    let disposed = false;
    const binCount = analyserRef.current?.frequencyBinCount ?? 64;
    const freqBuffer = new Uint8Array(binCount);

    const render = (nowTs: number) => {
      if (disposed) return;
      if (document.hidden) {
        rafRef.current = null;
        return;
      }
      if (nowTs - lastDrawAt < 40) {
        rafRef.current = requestAnimationFrame(render);
        return;
      }
      lastDrawAt = nowTs;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 32;
      const gap = 4;
      const barWidth = Math.max(3, (w - gap * (bars - 1)) / bars);

      let hasLiveFreq = false;
      if (micActive && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqBuffer);
        hasLiveFreq = true;
        if (nowTs - lastLevelPushAt >= 120) {
          lastLevelPushAt = nowTs;
          let sum = 0;
          const sampleLen = Math.min(24, freqBuffer.length);
          for (let i = 0; i < sampleLen; i++) sum += freqBuffer[i] ?? 0;
          const nextLevel = Math.min(100, Math.round((sum / Math.max(1, sampleLen) / 255) * 140));
          if (Math.abs(nextLevel - lastPushedLevel) >= 4) {
            lastPushedLevel = nextLevel;
            setMicLevel(nextLevel);
          }
        }
      }

      phase += 0.14;
      for (let i = 0; i < bars; i++) {
        let ratio = 0.12 + 0.08 * Math.sin(phase + i * 0.45);
        if (hasLiveFreq) {
          const val = freqBuffer[Math.min(freqBuffer.length - 1, i * 2)] ?? 0;
          ratio = Math.max(0.1, (val / 255) * (micVolume / 80));
        }
        const barH = Math.max(4, Math.min(h - 4, ratio * (h - 6)));
        const x = i * (barWidth + gap);
        const y = (h - barH) / 2;

        ctx.fillStyle = micActive
          ? i % 2 === 0
            ? 'rgba(16, 185, 129, 0.88)'
            : 'rgba(229, 212, 179, 0.88)'
          : 'rgba(229, 212, 179, 0.32)';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 3);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    const onVisibility = () => {
      if (!document.hidden && !disposed && rafRef.current === null) {
        lastDrawAt = 0;
        rafRef.current = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) {
      rafRef.current = requestAnimationFrame(render);
    }
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [micActive, micVolume]);

  const toggleMicrophone = async () => {
    if (micActive) {
      stopMicrophone();
      return;
    }
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(
        isZh
          ? '当前浏览器不支持麦克风权限，您可以继续播放 KTV 伴奏歌词视频。'
          : 'Microphone capture is unavailable here — you can still play KTV tracks.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      streamRef.current = stream;
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextCtor();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      analyserRef.current = analyser;

      const gain = ctx.createGain();
      gain.gain.value = monitorSelf ? (micVolume / 100) * 0.45 : 0;
      monitorGainRef.current = gain;

      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);

      setMicActive(true);
    } catch {
      setMicError(
        isZh
          ? '未获取到麦克风授权，请在浏览器地址栏允许麦克风后再试。'
          : 'Microphone permission declined. Please allow mic access in your browser.'
      );
    }
  };

  const handleSearchSongs = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    if (!raw) {
      setSearchResults(CURATED_KTV_CATALOG);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `/api/youtube-search?q=${encodeURIComponent(`${raw} karaoke ktv`)}`
      );
      if (!res.ok) throw new Error('search failed');
      const data = (await res.json()) as {
        videos?: Array<{
          videoId: string;
          title: string;
          channel: string;
          thumbnail: string;
        }>;
      };
      if (Array.isArray(data.videos) && data.videos.length > 0) {
        setSearchResults(
          data.videos.slice(0, 6).map((v) => ({
            videoId: v.videoId,
            title: v.title,
            artist: v.channel || 'KTV Studio',
            duration: 'LIVE',
            thumbnail: v.thumbnail,
          }))
        );
      } else {
        setSearchResults(
          CURATED_KTV_CATALOG.filter(
            (item) =>
              item.title.toLowerCase().includes(raw.toLowerCase()) ||
              item.artist.toLowerCase().includes(raw.toLowerCase())
          )
        );
      }
    } catch {
      setSearchResults(
        CURATED_KTV_CATALOG.filter(
          (item) =>
            item.title.toLowerCase().includes(raw.toLowerCase()) ||
            item.artist.toLowerCase().includes(raw.toLowerCase())
        )
      );
    } finally {
      setSearching(false);
    }
  };

  const handleQueueTrack = (track: KtvTrack, playNow = false) => {
    const labeled: KtvTrack = {
      ...track,
      requestedBy: isZh ? '我 点唱' : 'You',
    };
    if (playNow) {
      setCurrentTrack(labeled);
      setQueue((prev) => [
        labeled,
        ...prev.filter((item) => item.videoId !== track.videoId),
      ]);
      return;
    }
    setQueue((prev) => {
      if (prev.some((item) => item.videoId === track.videoId)) return prev;
      return [...prev, labeled];
    });
  };

  const handlePlayNext = () => {
    if (queue.length === 0) return;
    const idx = queue.findIndex((item) => item.videoId === currentTrack.videoId);
    const nextTrack = queue[(idx + 1) % queue.length];
    if (nextTrack) setCurrentTrack(nextTrack);
  };

  const handleMoveTop = (videoId: string) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.videoId === videoId);
      if (!target) return prev;
      return [target, ...prev.filter((i) => i.videoId !== videoId)];
    });
  };

  const handleRemoveTrack = (videoId: string) => {
    setQueue((prev) => prev.filter((i) => i.videoId !== videoId));
  };

  const appendBoothInteraction = (text: string, badge?: string) => {
    const partner = activePartner;
    const now = Date.now();
    setComments((prev) => [
      ...prev,
      {
        id: `u-ktv-${now}`,
        sender: 'user',
        author: isZh ? '我' : 'You',
        text,
        badge,
        timeLabel: isZh ? '刚刚' : 'Just now',
      },
    ]);

    window.setTimeout(() => {
      const replyPool = badge
        ? isZh
          ? [
              `收到你的${badge}！这首《${currentTrack.title.split('·')[0].trim()}》唱得很有质感～`,
              `太棒了！给你疯狂鼓掌，下一首咱们来首男女对唱怎么样？🎤`,
            ]
          : [
              `Thank you for the ${badge}! Your voice fits this song so well.`,
              `Bravo! Let's queue a duet together for the next song!`,
            ]
        : isZh
          ? [
              `包厢音效调成「${preset === 'concert' ? '演唱会' : '豪华混响'}」真的好有氛围！`,
              `这首我也很喜欢，副歌部分我跟你一起和声～`,
            ]
          : [
              `The studio acoustics sound awesome right now — joining you on the chorus!`,
              `Love this track! Ready to sing the next verse with you.`,
            ];
      const reply = replyPool[Math.floor(Math.random() * replyPool.length)];
      setComments((prev) => [
        ...prev,
        {
          id: `f-ktv-${Date.now()}`,
          sender: 'friend',
          author: partner.firstName,
          profile: partner,
          text: reply,
          timeLabel: isZh ? '刚刚' : 'Just now',
        },
      ]);
      if (Math.random() < 0.45) {
        onFriendMessageAlert?.(partner, reply);
      }
    }, 650);
  };

  const presetLabels: Array<{ id: ReverbPreset; zh: string; en: string }> = [
    { id: 'clean', zh: '原声模式', en: 'Clean' },
    { id: 'studio', zh: '录音棚', en: 'Studio' },
    { id: 'concert', zh: '演唱会', en: 'Concert' },
    { id: 'warm', zh: '温暖复古', en: 'Warm' },
  ];

  const cheerActions = [
    { labelZh: '👏 鼓掌喝彩', labelEn: '👏 Applause', textZh: '送出热烈的掌声！', textEn: 'Sent warm applause!' },
    { labelZh: '💐 献上一束花', labelEn: '💐 Send Flowers', textZh: '送出一束精致香槟玫瑰～', textEn: 'Sent champagne roses!' },
    { labelZh: '🎤 邀请合唱', labelEn: '🎤 Invite Duet', textZh: '邀请你一起开麦合唱这首歌！', textEn: 'Invited you to duet!' },
    { labelZh: '🥂 干杯致意', labelEn: '🥂 Cheers', textZh: '举杯致意，夜色刚刚好。', textEn: 'Raised a glass — cheers!' },
  ];

  return (
    <div className="space-y-6">
      {/* Main Split KTV Stage + Queue/Booth */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Obsidian VIP KTV Stage & Live Mic Studio */}
        <div className="lg:col-span-7 bg-[#141311] text-white rounded-2xl border border-[#2B2823] overflow-hidden shadow-xl flex flex-col">
          {/* Top Suite Status Bar */}
          <div className="px-4 sm:px-5 py-3 bg-[#100F0E] border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <YouTubeLogo size="sm" />
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#8A7452] text-white text-[10.5px] font-bold tracking-wider uppercase shrink-0">
                VIP KTV
              </span>
              <h3 className="text-[14px] font-semibold text-white truncate">
                {currentTrack.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={handlePlayNext}
              className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5 text-[#E5D4B3]" />
              <span>{isZh ? '切下一首' : 'Next Song'}</span>
            </button>
          </div>

          {/* Embedded KTV MV / Accompaniment Screen */}
          <div className="relative aspect-video bg-black">
            <iframe
              key={currentTrack.videoId}
              src={`https://www.youtube.com/embed/${currentTrack.videoId}?rel=0&modestbranding=1`}
              title={currentTrack.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>

          {/* Live Microphone & Vocal Mixing Console */}
          <div className="p-4 sm:p-5 bg-[#181614] border-t border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={toggleMicrophone}
                  className={`h-10 px-4 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    micActive
                      ? 'bg-[#10B981] text-white shadow-[0_0_20px_rgba(16,185,129,0.35)]'
                      : 'bg-[#8A7452] hover:bg-[#9D855F] text-white'
                  }`}
                >
                  {micActive ? <Mic className="w-4 h-4 animate-pulse" /> : <MicOff className="w-4 h-4" />}
                  <span>
                    {micActive
                      ? isZh
                        ? '正在收音开唱 · 点击关闭'
                        : 'Mic Live · Stop'
                      : isZh
                        ? '开启麦克风开唱'
                        : 'Turn On Mic & Sing'}
                  </span>
                </button>

                <div className="hidden sm:block">
                  <p className="text-[12px] font-semibold text-[#E5D4B3]">
                    {micActive
                      ? isZh
                        ? `实时人声强度 ${micLevel}%`
                        : `Vocal Level ${micLevel}%`
                      : isZh
                        ? '专业包厢声场待命'
                        : 'Studio Mic Ready'}
                  </p>
                  <p className="text-[11px] text-white/55">
                    {isZh ? `演唱者：${currentTrack.requestedBy || 'VIP 贵宾'}` : `Singer: ${currentTrack.requestedBy || 'VIP'}`}
                  </p>
                </div>
              </div>

              {/* Acoustic Reverb Preset Buttons */}
              <div className="flex items-center gap-1 bg-white/6 p-1 rounded-xl border border-white/10">
                {presetLabels.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      preset === p.id
                        ? 'bg-[#E5D4B3] text-[#171614]'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {isZh ? p.zh : p.en}
                  </button>
                ))}
              </div>
            </div>

            {/* Real-Time Canvas Frequency Spectrum + Controls */}
            <div className="p-3 rounded-xl bg-[#100F0E] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <AudioWaveform className={`w-4 h-4 ${micActive ? 'text-[#10B981]' : 'text-[#8A7452]'}`} />
                <span className="text-[11.5px] font-mono-tabular text-white/75">
                  {micActive ? 'LIVE EQ' : 'STANDBY'}
                </span>
              </div>
              <canvas
                ref={canvasRef}
                width={320}
                height={38}
                className="w-full sm:flex-1 h-[38px] rounded-lg"
              />
              <div className="flex items-center gap-3 shrink-0">
                <label className="inline-flex items-center gap-1.5 text-[11.5px] text-white/75">
                  <Volume2 className="w-3.5 h-3.5 text-[#E5D4B3]" />
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={micVolume}
                    onChange={(e) => setMicVolume(Number(e.target.value))}
                    className="w-16 accent-[#E5D4B3] cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setMonitorSelf((v) => !v)}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    monitorSelf
                      ? 'bg-white text-[#171614] border-white'
                      : 'bg-white/5 border-white/15 text-white/70 hover:text-white'
                  }`}
                >
                  {isZh ? (monitorSelf ? '耳返开' : '耳返关') : monitorSelf ? 'Monitor On' : 'Monitor Off'}
                </button>
              </div>
            </div>

            {micError && (
              <p className="text-[12px] text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-lg px-3 py-2">
                {micError}
              </p>
            )}
          </div>
        </div>

        {/* Right: Song Queue / VIP Companion Booth */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6E1D8] overflow-hidden flex flex-col min-h-[520px] shadow-xs">
          {/* Segmented Header */}
          <div className="px-4 py-3 bg-[#F8F7F4] border-b border-[#E6E1D8] flex items-center justify-between gap-2 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFECE6] border border-[#E6E1D8] w-full">
              <button
                type="button"
                onClick={() => setRightTab('queue')}
                className={`h-8.5 rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rightTab === 'queue'
                    ? 'bg-[#171614] text-white shadow-xs'
                    : 'text-[#4D4943] hover:text-[#171614]'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>{isZh ? `点歌队列 (${queue.length})` : `Song Queue (${queue.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('booth')}
                className={`h-8.5 rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rightTab === 'booth'
                    ? 'bg-[#171614] text-white shadow-xs'
                    : 'text-[#4D4943] hover:text-[#171614]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C5AE87]" />
                <span>{isZh ? '包厢合唱互动' : 'VIP Booth Chat'}</span>
              </button>
            </div>
          </div>

          {rightTab === 'queue' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Song Search Input */}
              <form
                onSubmit={handleSearchSongs}
                className="p-3.5 border-b border-[#EFECE6] flex items-center gap-2 shrink-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#7C766D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isZh ? '搜索歌名 / 歌手 (自动找伴奏)…' : 'Search song or artist (KTV)…'}
                    className="w-full h-9.5 pl-8.5 pr-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="h-9.5 px-3.5 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Music2 className="w-3.5 h-3.5" />}
                  <span>{isZh ? '搜歌' : 'Search'}</span>
                </button>
              </form>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
                {/* Active Queue */}
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#8A7452] uppercase mb-2">
                    {isZh ? '已点歌曲 · 待唱清单' : 'Queued Up Next'}
                  </p>
                  <div className="space-y-2">
                    {queue.map((item, idx) => {
                      const isPlaying = item.videoId === currentTrack.videoId;
                      return (
                        <div
                          key={item.videoId}
                          className={`p-2.5 rounded-xl border flex items-center gap-2.5 transition-colors ${
                            isPlaying
                              ? 'bg-[#171614] border-[#171614] text-white'
                              : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#171614]'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg text-[11px] font-mono-tabular font-bold flex items-center justify-center shrink-0 ${
                              isPlaying ? 'bg-[#8A7452] text-white' : 'bg-white border border-[#E6E1D8] text-[#7C766D]'
                            }`}
                          >
                            {isPlaying ? '▶' : idx + 1}
                          </span>
                          <div
                            onClick={() => setCurrentTrack(item)}
                            className="min-w-0 flex-1 cursor-pointer"
                          >
                            <p className="text-[12.5px] font-semibold truncate">{item.title}</p>
                            <p className={`text-[11px] truncate ${isPlaying ? 'text-[#E5D4B3]' : 'text-[#7C766D]'}`}>
                              {item.artist} · {item.requestedBy || 'VIP'}
                            </p>
                          </div>
                          {!isPlaying && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveTop(item.videoId)}
                                title={isZh ? '置顶' : 'Top'}
                                className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#171614] text-[#4D4943] flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveTrack(item.videoId)}
                                title={isZh ? '移除' : 'Remove'}
                                className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#B3402F] text-[#7C766D] hover:text-[#B3402F] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Hot KTV Catalog / Search Results */}
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#8A7452] uppercase mb-2">
                    {isZh ? '热门点唱曲库' : 'KTV Catalog'}
                  </p>
                  <div className="space-y-2">
                    {searchResults.map((song) => {
                      const alreadyQueued = queue.some((q) => q.videoId === song.videoId);
                      return (
                        <div
                          key={song.videoId}
                          className="p-2.5 rounded-xl bg-white border border-[#E6E1D8] hover:border-[#8A7452] flex items-center gap-2.5 transition-colors"
                        >
                          <img
                            src={song.thumbnail}
                            alt={song.title}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                            className="w-12 h-9 rounded-lg object-cover bg-[#EAE5DC] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-semibold text-[#171614] truncate">
                              {song.title}
                            </p>
                            <p className="text-[11px] text-[#7C766D] truncate">
                              {song.artist} · {song.duration}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleQueueTrack(song, true)}
                              className="h-7.5 px-2.5 rounded-lg bg-[#171614] text-white text-[11px] font-semibold hover:bg-[#2E2C28] cursor-pointer"
                            >
                              {isZh ? '立即唱' : 'Sing'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQueueTrack(song, false)}
                              disabled={alreadyQueued}
                              className="h-7.5 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[#171614] text-[11px] font-semibold hover:border-[#171614] disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{alreadyQueued ? (isZh ? '已点' : 'Added') : isZh ? '点歌' : 'Add'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Companion VIP Booth Chat & Cheers */
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Partner selector */}
              <div className="p-3 bg-white border-b border-[#EFECE6] flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
                {companions.map((c) => {
                  const selected = c.id === activePartner.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPartnerId(c.id)}
                      className={`h-8 pl-1 pr-3 rounded-full border inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#171614] border-[#171614] text-white'
                          : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#8A7452]'
                      }`}
                    >
                      <span className="w-5.5 h-5.5 rounded-full overflow-hidden shrink-0">
                        <EditorialPortrait profile={c} compact className="w-full h-full" />
                      </span>
                      <span>{c.firstName}</span>
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />}
                    </button>
                  );
                })}
              </div>

              {/* Booth Comment Stream */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5 bg-[#F8F7F4]">
                {comments.map((m) => {
                  const isUser = m.sender === 'user';
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl border ${
                        isUser
                          ? 'bg-[#171614] border-[#171614] text-white'
                          : 'bg-white border-[#E6E1D8] text-[#171614]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {m.profile ? (
                          <div className="w-7 h-7 rounded-full overflow-hidden border border-[#E6E1D8] shrink-0">
                            <EditorialPortrait profile={m.profile} compact className="w-full h-full" />
                          </div>
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#8A7452] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {isZh ? '我' : 'Me'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[12px] font-semibold ${isUser ? 'text-[#E5D4B3]' : 'text-[#171614]'}`}>
                              {m.author}
                            </span>
                            <span className={`text-[10.5px] ${isUser ? 'text-white/55' : 'text-[#7C766D]'}`}>
                              {m.timeLabel}
                            </span>
                          </div>
                          {m.badge && (
                            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#8A7452]/20 text-[#E5D4B3] text-[11px] font-semibold">
                              <Heart className="w-3 h-3" />
                              {m.badge}
                            </span>
                          )}
                          <p className={`mt-1 text-[13px] leading-relaxed ${isUser ? 'text-white' : 'text-[#4D4943]'}`}>
                            {m.text}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cheer Actions + Comment Form */}
              <div className="p-3 bg-white border-t border-[#E6E1D8] space-y-2.5 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {cheerActions.map((act) => (
                    <button
                      key={act.labelEn}
                      type="button"
                      onClick={() =>
                        appendBoothInteraction(
                          isZh ? act.textZh : act.textEn,
                          isZh ? act.labelZh : act.labelEn
                        )
                      }
                      className="h-7.5 px-2.5 rounded-lg bg-[#F4EFE6] border border-[#E6E1D8] hover:border-[#8A7452] text-[11.5px] font-semibold text-[#171614] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {isZh ? act.labelZh : act.labelEn}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = chatInput.trim();
                    if (!cleaned) return;
                    setChatInput('');
                    appendBoothInteraction(cleaned);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      isZh
                        ? `在 KTV 包厢和 ${activePartner.firstName} 互动…`
                        : `Chat with ${activePartner.firstName} in VIP booth…`
                    }
                    className="flex-1 min-w-0 h-9.5 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    className="h-9.5 px-3.5 rounded-xl bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] disabled:opacity-45 cursor-pointer shrink-0 inline-flex items-center justify-center"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
