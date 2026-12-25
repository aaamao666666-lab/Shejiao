import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Loader2,
  MessageSquare,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Trophy,
  Tv,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { YouTubeLogo } from './BrandLogos';
import { getWabotChatAttrs, useCompanionOverrides, useCompanions } from '../lib/companionOverrides';
import {
  FALLBACK_SPORTS,
  extractMatchup,
  type CinemaPartyPayload,
  type SportType,
} from './SportsWatchPartyModal';

interface CinemaLiveSectionProps {
  lang: Lang;
  partySession?: CinemaPartyPayload | null;
  onStartChat: (profile: CompanionProfile) => void;
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
}

type CinemaMode = 'sports' | 'movie' | 'live';
type CompanionPanelTab = 'chat' | 'guess';

interface YouTubeItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  isLive: boolean;
  thumbnail: string;
  url: string;
  homeTeam?: string;
  awayTeam?: string;
}

interface WatchChatMsg {
  id: string;
  sender: 'user' | 'friend' | 'system';
  text: string;
  guessBadge?: string;
  ts: number;
}

const MOVIE_PRESETS: Array<{ id: string; query: string; en: string; zh: string }> = [
  { id: 'romance', query: 'classic romance full movie english', en: 'Classic Romance', zh: '浪漫电影' },
  { id: 'travel', query: '4k scenic travel documentary film', en: 'Scenic Travel', zh: '旅行风光' },
  { id: 'culinary', query: 'michelin fine dining documentary full', en: 'Culinary', zh: '美食纪录片' },
  { id: 'art', query: 'independent art cinema short film festival', en: 'Art Cinema', zh: '艺术影展' },
];

const LIVE_PRESETS: Array<{ id: string; query: string; en: string; zh: string }> = [
  { id: 'jazz', query: 'jazz cafe lofi 24/7 live', en: 'Jazz Lounge', zh: '爵士咖啡' },
  { id: 'paris', query: 'live cam paris venice tokyo scenic walk', en: 'City Cams', zh: '城市实景' },
  { id: 'fireplace', query: 'luxury fireplace rain ambience live', en: 'Fireplace Rain', zh: '壁炉雨声' },
  { id: 'fashion', query: 'paris milan fashion runway show stream', en: 'Runway', zh: '高定秀场' },
];

const FALLBACK_CATALOG: Record<CinemaMode, YouTubeItem[]> = {
  sports: FALLBACK_SPORTS.football.map((m) => ({
    ...m,
    duration: 'LIVE',
  })),
  movie: [
    {
      videoId: 'dz67JtQOPwU',
      title: 'My Last Love | Romance Drama Full Movie',
      channel: 'TheArchiveMovies',
      duration: '1:33:04',
      isLive: false,
      thumbnail: 'https://i.ytimg.com/vi/dz67JtQOPwU/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=dz67JtQOPwU',
    },
    {
      videoId: 'BTZ4cjut2ac',
      title: 'Classic Cinema Feature Presentation',
      channel: 'Classic Cinema Vault',
      duration: '57:00',
      isLive: false,
      thumbnail: 'https://i.ytimg.com/vi/BTZ4cjut2ac/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=BTZ4cjut2ac',
    },
  ],
  live: [
    {
      videoId: 'jfKfPfyJRdk',
      title: 'Lofi & Jazz Café Beats — 24/7 Live Radio',
      channel: 'Lofi Girl',
      duration: 'LIVE',
      isLive: true,
      thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    },
    {
      videoId: '4xDzrJKXOOY',
      title: 'Synthwave & Evening Lounge 24/7 Stream',
      channel: 'Lofi Lounge',
      duration: 'LIVE',
      isLive: true,
      thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    },
  ],
};

function parseYouTubeIdFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (!url.hostname.includes('youtube.com') && !url.hostname.includes('youtu.be')) {
      return null;
    }
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const vParam = url.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const parts = url.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      ['live', 'embed', 'shorts', 'v'].includes(parts[0]) &&
      /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
    ) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function CinemaLiveSection({
  lang,
  partySession,
  onStartChat,
  onFriendMessageAlert,
}: CinemaLiveSectionProps) {
  const [mode, setMode] = useState<CinemaMode>(partySession ? 'sports' : 'sports');
  const [sportType, setSportType] = useState<SportType>(partySession?.sport ?? 'football');
  const [activePresetId, setActivePresetId] = useState<string>('romance');
  const [searchInput, setSearchInput] = useState('');
  const [videos, setVideos] = useState<YouTubeItem[]>(
    partySession
      ? partySession.matches.map((m) => ({ ...m, duration: 'LIVE' }))
      : FALLBACK_CATALOG.sports
  );
  const [activeVideo, setActiveVideo] = useState<YouTubeItem>(
    partySession ? { ...partySession.match, duration: 'LIVE' } : FALLBACK_CATALOG.sports[0]
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  // Docked non-overlapping companion panel (below video on mobile, right column on desktop)
  const allCompanions = useCompanions();
  const featuredCompanions = useMemo(() => {
    const feat = allCompanions.filter((p) => p.featured);
    return (feat.length > 0 ? feat : allCompanions).slice(0, 6);
  }, [allCompanions]);
  const [invitedCompanionId, setInvitedCompanionId] = useState<string>(
    partySession?.friend.id ?? featuredCompanions[0]?.id ?? 'p1'
  );
  const [panelVisible, setPanelVisible] = useState<boolean>(true);
  const [panelTab, setPanelTab] = useState<CompanionPanelTab>('chat');
  const [friendPickerOpen, setFriendPickerOpen] = useState<boolean>(false);
  const [chatUnread, setChatUnread] = useState<number>(0);
  const [chatInput, setChatInput] = useState('');
  const [chatTyping, setChatTyping] = useState(false);
  const [messages, setMessages] = useState<WatchChatMsg[]>([]);

  // Friendly Score Guess (strictly non-betting, cleanly tabbed inside companion panel)
  const [homeScore, setHomeScore] = useState<number>(2);
  const [awayScore, setAwayScore] = useState<number>(1);
  const [lockedGuess, setLockedGuess] = useState<{ home: number; away: number } | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const panelVisibleRef = useRef(panelVisible);
  panelVisibleRef.current = panelVisible;
  const skipNextModeFetchRef = useRef<boolean>(Boolean(partySession));

  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);
  const isZh = lang === 'zh';
  const overrides = useCompanionOverrides();

  const activeCompanion =
    featuredCompanions.find((p) => p.id === invitedCompanionId) ?? featuredCompanions[0];

  const matchup = useMemo(() => {
    if (activeVideo.homeTeam && activeVideo.awayTeam) {
      return { home: activeVideo.homeTeam, away: activeVideo.awayTeam };
    }
    return extractMatchup(activeVideo.title, sportType);
  }, [activeVideo.homeTeam, activeVideo.awayTeam, activeVideo.title, sportType]);

  const friendScore = useMemo(() => {
    const seed = (activeCompanion.id.charCodeAt(1) || 1) + activeVideo.videoId.charCodeAt(0);
    if (sportType === 'basketball') {
      return { home: 106 + (seed % 11), away: 101 + ((seed * 3) % 10) };
    }
    return { home: 1 + (seed % 3), away: seed % 2 };
  }, [activeCompanion.id, activeVideo.videoId, sportType]);

  const seedWatchGreeting = (friend: CompanionProfile, item: YouTubeItem, currentMode: CinemaMode) => {
    const teams =
      item.homeTeam && item.awayTeam
        ? { home: item.homeTeam, away: item.awayTeam }
        : extractMatchup(item.title, sportType);

    const setupText =
      currentMode === 'sports'
        ? isZh
          ? `系统双人对话设定：已为您与 ${friend.firstName} 匹配同步看球窗口（${teams.home} vs ${teams.away}）。双方可在此自由发送赛况点评或各自猜比分；开启 1 对 1 私聊及找另一半对接需通过客服认证。`
          : `System Room Setup: Synchronized match space ready for you and ${friend.firstName} (${teams.home} vs ${teams.away}). Both sides may share comments or score guesses; 1-on-1 DM & partner matching require verified member support.`
        : isZh
          ? `系统双人对话设定：已为您与 ${friend.firstName} 开启同屏观影交流窗（${item.title.slice(0, 26)}）。双方均可随时发言互动；深度私聊与寻伴邀约请通过平台客服对接。`
          : `System Room Setup: Shared screening space opened for you and ${friend.firstName} (${item.title.slice(0, 30)}). Both sides can chat here; private DMs & partner matching are coordinated by concierge support.`;

    setMessages([
      {
        id: `sys-${Date.now()}`,
        sender: 'system',
        text: setupText,
        ts: Date.now(),
      },
    ]);
  };

  useEffect(() => {
    if (!partySession) return;
    skipNextModeFetchRef.current = true;
    setMode('sports');
    setSportType(partySession.sport);
    const list = partySession.matches.map((m) => ({ ...m, duration: 'LIVE' }));
    setVideos(list);
    const current = { ...partySession.match, duration: 'LIVE' };
    setActiveVideo(current);
    setInvitedCompanionId(partySession.friend.id);
    setPanelVisible(true);
    setPanelTab('chat');
    setChatUnread(0);
    seedWatchGreeting(partySession.friend, current, 'sports');
  }, [partySession]);

  useEffect(() => {
    if (messages.length === 0) {
      seedWatchGreeting(activeCompanion, activeVideo, mode);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'sports' && panelTab === 'guess') {
      setPanelTab('chat');
    }
  }, [mode, panelTab]);

  const fetchYouTubeCatalog = async (query: string, nextMode: CinemaMode, nextSport = sportType) => {
    setLoading(true);
    setErrorMsg('');
    const ytMode = nextMode === 'movie' ? 'movie' : 'live';
    try {
      const res = await fetch(
        `/api/youtube-search?q=${encodeURIComponent(query)}&mode=${ytMode}`
      );
      const data = (await res.json()) as {
        videos?: YouTubeItem[];
        error?: string;
      };
      if (res.ok && Array.isArray(data.videos) && data.videos.length > 0) {
        const mapped = data.videos.map((v) => {
          if (nextMode === 'sports') {
            const teams = extractMatchup(v.title, nextSport);
            return { ...v, homeTeam: teams.home, awayTeam: teams.away };
          }
          return v;
        });
        setVideos(mapped);
        setActiveVideo(mapped[0]);
      } else {
        const fallback =
          nextMode === 'sports'
            ? FALLBACK_SPORTS[nextSport].map((m) => ({ ...m, duration: 'LIVE' }))
            : FALLBACK_CATALOG[nextMode];
        setVideos(fallback);
        setActiveVideo(fallback[0]);
        if (data.error) setErrorMsg(data.error);
      }
    } catch {
      const fallback =
        nextMode === 'sports'
          ? FALLBACK_SPORTS[nextSport].map((m) => ({ ...m, duration: 'LIVE' }))
          : FALLBACK_CATALOG[nextMode];
      setVideos(fallback);
      setActiveVideo(fallback[0]);
      setErrorMsg(t('cinema.noResults'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (skipNextModeFetchRef.current) {
      skipNextModeFetchRef.current = false;
      return;
    }
    if (mode === 'sports') {
      const q =
        sportType === 'football'
          ? 'live football soccer match stream'
          : 'live nba basketball game stream highlights';
      void fetchYouTubeCatalog(q, 'sports', sportType);
    } else {
      const firstPreset = (mode === 'movie' ? MOVIE_PRESETS : LIVE_PRESETS)[0];
      setActivePresetId(firstPreset.id);
      void fetchYouTubeCatalog(firstPreset.query, mode);
    }
  }, [mode, sportType]);

  useEffect(() => {
    if (sportType === 'basketball') {
      setHomeScore(112);
      setAwayScore(106);
    } else {
      setHomeScore(2);
      setAwayScore(1);
    }
    setLockedGuess(null);
  }, [sportType, activeVideo.videoId]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length, chatTyping, panelVisible, panelTab]);

  const handleOpenPanel = (tab: CompanionPanelTab = 'chat') => {
    setPanelTab(tab);
    setPanelVisible(true);
    setChatUnread(0);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const directId = parseYouTubeIdFromInput(searchInput);
    if (directId) {
      const directItem: YouTubeItem = {
        videoId: directId,
        title: isZh ? '已连接指定的 YouTube 视频 / 直播' : 'Connected YouTube Link',
        channel: 'YouTube Direct',
        duration: mode === 'movie' ? 'YouTube' : 'LIVE',
        isLive: mode !== 'movie',
        thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${directId}`,
      };
      setActiveVideo(directItem);
      setVideos((prev) => [directItem, ...prev.filter((v) => v.videoId !== directId)]);
      return;
    }

    const fallbackQ =
      mode === 'sports'
        ? sportType === 'football'
          ? 'live football soccer match stream'
          : 'live nba basketball game stream'
        : (mode === 'movie' ? MOVIE_PRESETS : LIVE_PRESETS)[0].query;
    const cleaned = searchInput.trim() || fallbackQ;
    void fetchYouTubeCatalog(cleaned, mode);
  };

  const triggerFriendReply = (userText: string, isGuess = false) => {
    const replyingFriend = activeCompanion;
    setChatTyping(true);
    window.setTimeout(() => {
      setChatTyping(false);
      let reply = '';
      if (isGuess) {
        reply = isZh
          ? `哈哈你猜的 ${homeScore}:${awayScore} 很有想法！待会儿看看谁猜得更准，赢的下次一起喝下午茶点单～`
          : `Love your ${homeScore}:${awayScore} prediction! Let's see whose friendly guess lands closer!`;
      } else {
        const lower = userText.toLowerCase();
        if (lower.includes('进球') || lower.includes('goal') || lower.includes('漂亮')) {
          reply = isZh
            ? '刚刚那一下太精彩了！边看画面边聊天气氛真舒服。'
            : 'What a brilliant moment! Watching together like this is so relaxing.';
        } else {
          const pool =
            mode === 'sports'
              ? isZh
                ? [
                    '这场节奏好紧凑，边喝杯茶边和你聊球赛太放松了。',
                    '我觉得接下来这几分钟很关键，你更看好主队还是客队？',
                    `嗯嗯我也在看呢！你平时最喜欢看${sportType === 'football' ? '足球' : '篮球'}的哪支队伍？`,
                  ]
                : [
                    'This match has great energy — relaxing with live video and good company.',
                    'The next few minutes will be huge. Are you cheering for the home side?',
                    'Right there with you! Who do you usually support?',
                  ]
              : isZh
                ? [
                    '这一段的镜头氛围好高级，我很喜欢这种慢慢欣赏的节奏。',
                    '和你一起看片聊天挺惬意的，下次我们也可以约线下精品影院或晚餐。',
                    '你平时最喜欢什么题材的电影或纪录片？',
                  ]
                : [
                    'The cinematography in this scene is gorgeous — love this unhurried pace.',
                    'Watching together like this is lovely. We should plan a real dinner & film night soon.',
                    'What kind of films or documentaries do you usually gravitate toward?',
                  ];
          reply = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `fr-rep-${Date.now()}`,
          sender: 'friend',
          text: reply,
          ts: Date.now(),
        },
      ]);

      if (!panelVisibleRef.current) {
        setChatUnread((c) => c + 1);
        onFriendMessageAlert?.(replyingFriend, reply);
      }
    }, 700);
  };

  const handleSendChat = (textToSend: string) => {
    const cleaned = textToSend.trim();
    if (!cleaned || chatTyping) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `u-cm-${Date.now()}`,
        sender: 'user',
        text: cleaned,
        ts: Date.now(),
      },
    ]);
    setChatInput('');
    triggerFriendReply(cleaned, false);
  };

  const handleLockFriendlyGuess = () => {
    setLockedGuess({ home: homeScore, away: awayScore });
    const badge = `${matchup.home} ${homeScore} : ${awayScore} ${matchup.away}`;
    const msgText = isZh
      ? `我的趣味猜比分：${badge}（纯交流互动，不涉及任何下注）`
      : `My friendly score guess: ${badge} (just for fun, no betting)`;

    setMessages((prev) => [
      ...prev,
      {
        id: `guess-${Date.now()}`,
        sender: 'user',
        text: msgText,
        guessBadge: badge,
        ts: Date.now(),
      },
    ]);
    setPanelTab('chat');
    triggerFriendReply(msgText, true);
  };

  const handleSwitchFriend = (friend: CompanionProfile) => {
    setInvitedCompanionId(friend.id);
    setFriendPickerOpen(false);
    seedWatchGreeting(friend, activeVideo, mode);
    handleOpenPanel('chat');
  };

  const presets = mode === 'movie' ? MOVIE_PRESETS : mode === 'live' ? LIVE_PRESETS : [];
  const scorePresets =
    sportType === 'basketball'
      ? [
          { h: 108, a: 102 },
          { h: 114, a: 109 },
          { h: 105, a: 98 },
          { h: 118, a: 115 },
        ]
      : [
          { h: 1, a: 0 },
          { h: 2, a: 1 },
          { h: 2, a: 2 },
          { h: 3, a: 1 },
        ];

  const quickCheers =
    mode === 'sports'
      ? isZh
        ? ['漂亮配合！', '防守太稳了', '这波精彩', '看好主队']
        : ['Great play!', 'Solid defense', 'Brilliant!', 'Go home team']
      : isZh
        ? ['画面好有质感', '配乐很舒服', '下次一起看', '挺喜欢的']
        : ['Love the vibe', 'Great soundtrack', 'Let’s meet soon', 'Really enjoying this'];

  return (
    <section className="py-5 sm:py-8 pb-28 sm:pb-16">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-7 space-y-5">
        {/* Clean Editorial Top Row — No Bloat, Video Immediately Accessible */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <YouTubeLogo size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-[24px] sm:text-[30px] font-medium leading-tight text-[#171614] truncate">
                {t('cinema.title')}
              </h1>
            </div>
          </div>

          {/* Spacious 3-Mode Segmented Control */}
          <div className="grid grid-cols-3 md:inline-flex items-center p-1 bg-[#EFECE6] rounded-xl border border-[#E6E1D8] w-full md:w-auto">
            <button
              type="button"
              onClick={() => setMode('sports')}
              className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'sports'
                  ? 'bg-[#171614] text-white shadow-xs'
                  : 'text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{isZh ? '球赛直播' : 'Sports'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('movie')}
              className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'movie'
                  ? 'bg-[#171614] text-white shadow-xs'
                  : 'text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{t('cinema.tabMovies')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'live'
                  ? 'bg-[#171614] text-white shadow-xs'
                  : 'text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{t('cinema.tabLive')}</span>
            </button>
          </div>
        </div>

        {/* Single-Row Slim Search + Subtle Channel Sub-Tabs (No Crowded Button Piles!) */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#7C766D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  isZh
                    ? '搜索球赛、电影，或粘贴 YouTube 链接'
                    : 'Search matches, movies, or paste YouTube link'
                }
                className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#E6E1D8] bg-white text-[13.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>{isZh ? '播放' : 'Go'}</span>
            </button>
          </form>

          {/* Clean Single-Line Scrollable Sub-Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5 lg:pb-0">
            {mode === 'sports' ? (
              <>
                <button
                  type="button"
                  onClick={() => setSportType('football')}
                  className={`h-9 px-3.5 rounded-xl text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    sportType === 'football'
                      ? 'bg-[#8A7452] text-white'
                      : 'bg-white border border-[#E6E1D8] text-[#4D4943] hover:border-[#8A7452]'
                  }`}
                >
                  {t('sports.tabFootball')}
                </button>
                <button
                  type="button"
                  onClick={() => setSportType('basketball')}
                  className={`h-9 px-3.5 rounded-xl text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    sportType === 'basketball'
                      ? 'bg-[#8A7452] text-white'
                      : 'bg-white border border-[#E6E1D8] text-[#4D4943] hover:border-[#8A7452]'
                  }`}
                >
                  {t('sports.tabBasketball')}
                </button>
              </>
            ) : (
              presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setActivePresetId(preset.id);
                    setSearchInput('');
                    void fetchYouTubeCatalog(preset.query, mode);
                  }}
                  className={`h-9 px-3.5 rounded-xl text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activePresetId === preset.id
                      ? 'bg-[#8A7452] text-white'
                      : 'bg-white border border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                  }`}
                >
                  {isZh ? preset.zh : preset.en}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Main Theater Stage + Non-Overlapping Companion Panel (Video ALWAYS Visible, Chat Below on Mobile / Side on Desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Video Theater */}
          <div className={`${panelVisible ? 'lg:col-span-8' : 'lg:col-span-12'} transition-all`}>
            <div className="bg-[#171614] rounded-2xl overflow-hidden border border-[#2E2C28] shadow-lg">
              <div className="relative aspect-video w-full bg-black">
                <iframe
                  key={activeVideo.videoId}
                  src={`https://www.youtube.com/embed/${activeVideo.videoId}?rel=0&modestbranding=1`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>

              {/* Clean Minimal Video Footer (Max 2 Controls — Zero Crowding) */}
              <div className="px-4 py-3.5 sm:px-5 sm:py-4 text-white flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] text-[#C5AE87] font-medium">
                    <span className="truncate">{activeVideo.channel}</span>
                    {activeVideo.isLive && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#EF4444] font-semibold">LIVE</span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-0.5 text-[14.5px] sm:text-[17px] font-semibold leading-snug line-clamp-1">
                    {activeVideo.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!panelVisible && (
                    <button
                      type="button"
                      onClick={() => handleOpenPanel('chat')}
                      className="hidden lg:inline-flex h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-[12.5px] font-semibold items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <PanelRightOpen className="w-4 h-4 text-[#C5AE87]" />
                      <span>{isZh ? '展开聊天' : 'Open Chat'}</span>
                      {chatUnread > 0 && (
                        <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#10B981] text-white font-mono-tabular text-[10px] font-bold inline-flex items-center justify-center">
                          {chatUnread}
                        </span>
                      )}
                    </button>
                  )}

                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/18 text-white text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C5AE87]" />
                    <span className="hidden sm:inline">{t('cinema.openYt')}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Non-Overlapping Docked Companion Comment & Score Guess Panel */}
          <div className={`${panelVisible ? 'lg:col-span-4' : 'lg:hidden'}`}>
            {panelVisible ? (
              <div className="bg-white rounded-2xl border border-[#E6E1D8] shadow-sm overflow-hidden flex flex-col h-[500px] sm:h-[540px] lg:h-[600px] lg:sticky lg:top-20">
                {/* Compact Panel Header: Friend Toggle + Actions */}
                <div className="px-4 py-2.5 bg-white border-b border-[#EFECE6] shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFriendPickerOpen((v) => !v)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <div className="relative w-8.5 h-8.5 shrink-0">
                        <div className="w-8.5 h-8.5 rounded-full overflow-hidden border border-[#E6E1D8]">
                          <EditorialPortrait
                            profile={activeCompanion}
                            compact
                            className="w-full h-full"
                          />
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-[13.5px] font-semibold text-[#171614] truncate leading-tight">
                            {activeCompanion.name}
                          </p>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#7C766D] transition-transform ${
                              friendPickerOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                        <p className="text-[11px] text-[#059669] font-medium truncate">
                          {isZh ? '放映厅评论互动中' : 'Live Watch Comments'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        {...getWabotChatAttrs(activeCompanion, overrides)}
                        onClick={() => onStartChat(activeCompanion)}
                        className="h-8 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#171614] text-[11.5px] font-semibold text-[#171614] whitespace-nowrap cursor-pointer"
                      >
                        {isZh ? '私聊' : 'DM'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPanelVisible(false)}
                        aria-label={isZh ? '收起评论窗' : 'Hide comment panel'}
                        className="h-8 px-2.5 rounded-lg bg-[#F8F7F4] border border-[#E6E1D8] hover:border-[#171614] text-[#4D4943] hover:text-[#171614] text-[11.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5 lg:hidden" />
                        <PanelRightClose className="w-3.5 h-3.5 hidden lg:block" />
                        <span>{isZh ? '收起' : 'Hide'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Friend Switcher */}
                  {friendPickerOpen && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#EFECE6] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {featuredCompanions.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleSwitchFriend(f)}
                          className={`h-7 pl-1 pr-2.5 rounded-full border inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            f.id === activeCompanion.id
                              ? 'bg-[#171614] border-[#171614] text-white'
                              : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#8A7452]'
                          }`}
                        >
                          <span className="w-4.5 h-4.5 rounded-full overflow-hidden shrink-0">
                            <EditorialPortrait profile={f} compact className="w-full h-full" />
                          </span>
                          <span>{f.firstName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Clean 2-Tab Bar inside Panel when in Sports Mode (Comments | Friendly Score Guess) */}
                {mode === 'sports' && (
                  <div className="grid grid-cols-2 border-b border-[#EFECE6] bg-[#FAF9F7] shrink-0">
                    <button
                      type="button"
                      onClick={() => setPanelTab('chat')}
                      className={`h-9 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                        panelTab === 'chat'
                          ? 'border-[#171614] text-[#171614] bg-white'
                          : 'border-transparent text-[#7C766D] hover:text-[#171614]'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{isZh ? '评论互动' : 'Comments'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelTab('guess')}
                      className={`h-9 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                        panelTab === 'guess'
                          ? 'border-[#8A7452] text-[#171614] bg-white'
                          : 'border-transparent text-[#7C766D] hover:text-[#171614]'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 text-[#8A7452]" />
                      <span>{isZh ? '趣味猜比分' : 'Score Guess'}</span>
                    </button>
                  </div>
                )}

                {/* Panel Body: Interactive Comment Feed OR Friendly Score Guess */}
                {panelTab === 'chat' ? (
                  <>
                    <div
                      ref={chatScrollRef}
                      className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-2.5 bg-[#F8F7F4]"
                    >
                      {messages.map((m) => {
                        if (m.sender === 'system') {
                          return (
                            <div
                              key={m.id}
                              className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] text-left space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#8A7452] uppercase">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{isZh ? '系统设定 · 双人对话' : 'System Conversation Setup'}</span>
                                </span>
                              </div>
                              <p className="text-[12.5px] leading-relaxed text-[#4D4943]">
                                {m.text}
                              </p>
                            </div>
                          );
                        }

                        const isUser = m.sender === 'user';
                        return (
                          <div
                            key={m.id}
                            className={`p-3 rounded-xl border ${
                              m.guessBadge
                                ? 'bg-[#ECFDF5] border-[#10B981]/35 text-[#065F46]'
                                : isUser
                                  ? 'bg-[#171614] border-[#171614] text-white'
                                  : 'bg-white border-[#E6E1D8] text-[#171614]'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              {!isUser ? (
                                <div className="w-7.5 h-7.5 rounded-full overflow-hidden border border-[#E6E1D8] shrink-0 mt-0.5">
                                  <EditorialPortrait
                                    profile={activeCompanion}
                                    compact
                                    className="w-full h-full"
                                  />
                                </div>
                              ) : (
                                <div
                                  className={`w-7.5 h-7.5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                                    m.guessBadge
                                      ? 'bg-[#10B981] text-white'
                                      : 'bg-[#8A7452] text-white'
                                  }`}
                                >
                                  {isZh ? '我' : 'Me'}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[12px] font-semibold ${
                                      m.guessBadge
                                        ? 'text-[#065F46]'
                                        : isUser
                                          ? 'text-[#E5D4B3]'
                                          : 'text-[#171614]'
                                    }`}
                                  >
                                    {isUser ? (isZh ? '我' : 'You') : activeCompanion.firstName}
                                  </span>
                                </div>
                                {m.guessBadge && (
                                  <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 text-[11px] font-bold text-[#047857]">
                                    <Trophy className="w-3 h-3" />
                                    <span className="font-mono-tabular">{m.guessBadge}</span>
                                  </div>
                                )}
                                <p className="mt-1 text-[13px] leading-relaxed">{m.text}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {chatTyping && (
                        <div className="p-2.5 rounded-xl bg-white border border-[#E6E1D8] inline-flex items-center gap-2">
                          <div className="w-6.5 h-6.5 rounded-full overflow-hidden border border-[#E6E1D8]">
                            <EditorialPortrait
                              profile={activeCompanion}
                              compact
                              className="w-full h-full"
                            />
                          </div>
                          <span className="text-[12px] text-[#7C766D]">
                            {activeCompanion.firstName} {isZh ? '正在输入…' : 'typing…'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] typing-dot" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] typing-dot" />
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Clean Single-Row Comment Composer (No Extra Chip Row Crowding) */}
                    <div className="px-3.5 py-2.5 bg-white border-t border-[#EFECE6] shrink-0">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSendChat(chatInput);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder={
                            isZh
                              ? `发表评论，和 ${activeCompanion.firstName} 互动…`
                              : `Write a comment to ${activeCompanion.firstName}…`
                          }
                          className="flex-1 h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                        />
                        <button
                          type="submit"
                          disabled={chatTyping || !chatInput.trim()}
                          aria-label={t('sports.chatSend')}
                          className="h-10 px-3.5 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13px] font-semibold inline-flex items-center justify-center disabled:opacity-45 cursor-pointer shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 bg-[#F8F7F4] space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#171614]">
                        {t('sports.guessTitle')}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {t('sports.noBettingTag')}
                      </span>
                    </div>

                    <p className="text-[11.5px] text-[#7C766D] leading-relaxed">
                      {t('sports.noBettingRule')}
                    </p>

                    <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] grid grid-cols-11 items-center gap-2">
                      <div className="col-span-5 text-center space-y-1.5">
                        <p className="text-[12px] font-semibold text-[#8A7452] truncate">
                          {matchup.home}
                        </p>
                        <div className="inline-flex items-center gap-1.5 bg-[#F8F7F4] border border-[#E6E1D8] rounded-xl px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => setHomeScore((s) => Math.max(0, s - 1))}
                            aria-label="Decrease home score"
                            className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center font-mono-tabular text-[18px] font-bold text-[#171614]">
                            {homeScore}
                          </span>
                          <button
                            type="button"
                            onClick={() => setHomeScore((s) => Math.min(180, s + 1))}
                            aria-label="Increase home score"
                            className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="col-span-1 text-center font-mono-tabular text-[18px] font-bold text-[#BDB6A9]">
                        :
                      </div>

                      <div className="col-span-5 text-center space-y-1.5">
                        <p className="text-[12px] font-semibold text-[#4D4943] truncate">
                          {matchup.away}
                        </p>
                        <div className="inline-flex items-center gap-1.5 bg-[#F8F7F4] border border-[#E6E1D8] rounded-xl px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => setAwayScore((s) => Math.max(0, s - 1))}
                            aria-label="Decrease away score"
                            className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center font-mono-tabular text-[18px] font-bold text-[#171614]">
                            {awayScore}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAwayScore((s) => Math.min(180, s + 1))}
                            aria-label="Increase away score"
                            className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {scorePresets.map((p) => (
                        <button
                          key={`${p.h}-${p.a}`}
                          type="button"
                          onClick={() => {
                            setHomeScore(p.h);
                            setAwayScore(p.a);
                          }}
                          className={`h-8 px-3 rounded-lg font-mono-tabular text-[12px] font-semibold border transition-colors cursor-pointer ${
                            homeScore === p.h && awayScore === p.a
                              ? 'bg-[#171614] border-[#171614] text-white'
                              : 'bg-white border-[#E6E1D8] text-[#4D4943] hover:border-[#8A7452]'
                          }`}
                        >
                          {p.h}:{p.a}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleLockFriendlyGuess}
                      className="w-full h-10 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {lockedGuess ? t('sports.updateGuess') : t('sports.lockGuess')}
                      </span>
                    </button>

                    <div className="flex items-center justify-between text-[11.5px] text-[#7C766D] font-mono-tabular">
                      <span>
                        {activeCompanion.firstName}:{' '}
                        <strong className="text-[#8A7452]">
                          {friendScore.home}:{friendScore.away}
                        </strong>
                      </span>
                      <span>
                        {t('sports.yourGuess')}:{' '}
                        <strong className="text-[#059669]">
                          {lockedGuess ? `${lockedGuess.home}:${lockedGuess.away}` : '— : —'}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Slim Inline Re-Open Bar on Mobile (No Floating Overlap with Concierge Button!) */
              <button
                type="button"
                onClick={() => handleOpenPanel('chat')}
                className="w-full px-4 py-3 rounded-2xl bg-white border border-[#E6E1D8] hover:border-[#8A7452] flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative w-8 h-8 shrink-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden border border-[#E6E1D8]">
                      <EditorialPortrait
                        profile={activeCompanion}
                        compact
                        className="w-full h-full"
                      />
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white" />
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#171614] truncate">
                    {isZh
                      ? `展开与 ${activeCompanion.firstName} 聊天`
                      : `Open Watch Chat with ${activeCompanion.firstName}`}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {chatUnread > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#10B981] text-white font-mono-tabular text-[10.5px] font-bold inline-flex items-center justify-center">
                      {chatUnread}
                    </span>
                  )}
                  <ChevronDown className="w-4 h-4 text-[#7C766D]" />
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Clean, Spacious Channel / Movie Playlist Grid */}
        <div className="pt-2 bg-white rounded-2xl border border-[#E6E1D8] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#EFECE6] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#171614]">
              <YouTubeLogo size="xs" />
              <span>
                {mode === 'sports'
                  ? isZh
                    ? '更多球赛直播频道'
                    : 'More Live Match Channels'
                  : mode === 'live'
                    ? isZh
                      ? '精选实景直播'
                      : 'Curated Live Streams'
                    : isZh
                      ? '精选影院片单'
                      : 'Featured Cinema Selection'}
              </span>
            </span>
            <span className="font-mono-tabular text-[12px] text-[#8A7452]">
              {videos.length} {isZh ? '个频道' : 'items'}
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center space-y-2 text-[#7C766D]">
              <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8A7452]" />
              <p className="text-[13px]">{t('cinema.loading')}</p>
            </div>
          ) : (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {errorMsg && (
                <p className="sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-lg text-[11.5px] text-[#8A7452] bg-[#F8F7F4]">
                  {errorMsg}
                </p>
              )}
              {videos.map((item) => {
                const selected = item.videoId === activeVideo.videoId;
                const thumbBroken = Boolean(failedThumbIds[item.videoId]);
                return (
                  <button
                    key={item.videoId}
                    type="button"
                    onClick={() => setActiveVideo(item)}
                    className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex flex-col gap-2.5 ${
                      selected
                        ? 'bg-[#F4EFE6] border-[#8A7452]'
                        : 'bg-[#FAF9F7] border-[#E6E1D8] hover:border-[#C5AE87]'
                    }`}
                  >
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-[#23211E]">
                      {thumbBroken ? (
                        <div className="w-full h-full flex items-center justify-center text-white/60">
                          <Tv className="w-5 h-5" />
                        </div>
                      ) : (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedThumbIds((prev) => ({
                              ...prev,
                              [item.videoId]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono-tabular text-white">
                        {item.isLive ? t('cinema.liveBadge') : item.duration || t('cinema.movieBadge')}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#171614] leading-snug line-clamp-2">
                        {item.title}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#7C766D] truncate">
                        {item.channel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
