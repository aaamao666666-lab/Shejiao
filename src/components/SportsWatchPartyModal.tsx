import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import { type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { YouTubeLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useCompanions } from '../lib/companionOverrides';

export type SportType = 'football' | 'basketball';

export interface LiveMatchVideo {
  videoId: string;
  title: string;
  channel: string;
  isLive: boolean;
  thumbnail: string;
  url: string;
  homeTeam: string;
  awayTeam: string;
}

export interface CinemaPartyPayload {
  sport: SportType;
  match: LiveMatchVideo;
  matches: LiveMatchVideo[];
  friend: CompanionProfile;
}

interface PopupCommentMessage {
  id: string;
  sender: 'user' | 'friend' | 'guest' | 'system';
  authorName?: string;
  authorProfile?: CompanionProfile;
  text: string;
  guessBadge?: string;
  timeLabel?: string;
  ts: number;
}

interface SportsWatchPartyModalProps {
  lang: Lang;
  open: boolean;
  defaultFriendId?: string | null;
  onClose: () => void;
  onEnterCinemaParty: (payload: CinemaPartyPayload) => void;
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
}

export const FALLBACK_SPORTS: Record<SportType, LiveMatchVideo[]> = {
  football: [
    {
      videoId: 'onuY-PGbMns',
      title: 'Real Ávila vs Real Madrid LIVE | Match Updates & Watchalong',
      channel: 'Football Live Channel',
      isLive: true,
      thumbnail: 'https://i.ytimg.com/vi/onuY-PGbMns/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=onuY-PGbMns',
      homeTeam: 'Real Madrid',
      awayTeam: 'Real Ávila',
    },
    {
      videoId: 'srSh4WleNQ8',
      title: 'PSG vs Mamelodi Sundowns LIVE | International Football Match',
      channel: 'Global Football Live',
      isLive: true,
      thumbnail: 'https://i.ytimg.com/vi/srSh4WleNQ8/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=srSh4WleNQ8',
      homeTeam: 'PSG',
      awayTeam: 'Sundowns',
    },
  ],
  basketball: [
    {
      videoId: 'jfKfPfyJRdk',
      title: 'Lakers vs Celtics | Courtside Live Stream & Game Lounge',
      channel: 'Basketball Live Studio',
      isLive: true,
      thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      homeTeam: 'Lakers',
      awayTeam: 'Celtics',
    },
  ],
};

export function extractMatchup(
  title: string,
  sport: SportType
): { home: string; away: string } {
  const vsMatch = title.match(
    /([A-Za-z0-9\u4e00-\u9fa5.'\-\s]{2,24})\s+(?:vs\.?|v\.?)\s+([A-Za-z0-9\u4e00-\u9fa5.'\-\s]{2,24})/i
  );
  if (vsMatch) {
    const clean = (s: string) =>
      s
        .replace(/live|stream|watchalong|full|match|highlights|copa|nba|fifa|\||:/gi, '')
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join(' ');
    const h = clean(vsMatch[1]);
    const a = clean(vsMatch[2]);
    if (h.length >= 2 && a.length >= 2) {
      return { home: h, away: a };
    }
  }
  return sport === 'football'
    ? { home: 'Home FC', away: 'Away Utd' }
    : { home: 'Lakers', away: 'Celtics' };
}

export function SportsWatchPartyModal({
  lang,
  open,
  defaultFriendId,
  onClose,
  onEnterCinemaParty,
  onFriendMessageAlert,
}: SportsWatchPartyModalProps) {
  const [sport, setSport] = useState<SportType>('football');
  const [matches, setMatches] = useState<LiveMatchVideo[]>(FALLBACK_SPORTS.football);
  const [activeMatch, setActiveMatch] = useState<LiveMatchVideo>(FALLBACK_SPORTS.football[0]);
  const [loadingLive, setLoadingLive] = useState(false);

  const [panelTab, setPanelTab] = useState<'comments' | 'guess'>('comments');
  const [friendPickerOpen, setFriendPickerOpen] = useState(false);

  const allCompanions = useCompanions();
  const featuredFriends = useMemo(() => {
    const feat = allCompanions.filter((p) => p.featured);
    return (feat.length > 0 ? feat : allCompanions).slice(0, 6);
  }, [allCompanions]);
  const [friendId, setFriendId] = useState<string>(
    defaultFriendId && featuredFriends.some((p) => p.id === defaultFriendId)
      ? defaultFriendId
      : featuredFriends[0]?.id ?? 'p1'
  );

  const [comments, setComments] = useState<PopupCommentMessage[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [friendTyping, setFriendTyping] = useState(false);

  const [homeScore, setHomeScore] = useState(2);
  const [awayScore, setAwayScore] = useState(1);
  const [lockedGuess, setLockedGuess] = useState<{ home: number; away: number } | null>(null);

  const commentsScrollRef = useRef<HTMLDivElement | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });

  const isZh = lang === 'zh';
  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);
  const activeFriend =
    featuredFriends.find((p) => p.id === friendId) ?? featuredFriends[0];
  const secondaryFriend =
    featuredFriends.find((p) => p.id !== activeFriend.id) ?? featuredFriends[1] ?? activeFriend;

  const friendScore = useMemo(() => {
    const seed = (activeFriend.id.charCodeAt(1) || 1) + activeMatch.videoId.charCodeAt(0);
    if (sport === 'basketball') {
      return { home: 108 + (seed % 10), away: 102 + ((seed * 3) % 9) };
    }
    return { home: 1 + (seed % 3), away: seed % 2 };
  }, [activeFriend.id, activeMatch.videoId, sport]);

  const seedInitialComments = (friend: CompanionProfile, match: LiveMatchVideo) => {
    const now = Date.now();
    setComments([
      {
        id: `sys-inv-${now}`,
        sender: 'system',
        authorName: isZh ? '系统对话设定' : 'System Room Setup',
        timeLabel: isZh ? '同步席位' : 'Live Sync',
        text: isZh
          ? `系统已为您与 ${friend.firstName} 设定双人观赛对话窗（${match.homeTeam} vs ${match.awayTeam}）。双方可在此互动评论与各自猜比分；如需开启私人聊天或寻找另一半对接，请联系官方客服开通会员权限。`
          : `System Room Setup: Synchronized match space prepared for you and ${friend.firstName} (${match.homeTeam} vs ${match.awayTeam}). Share comments or score guesses below; private DMs and partner matching require verified concierge access.`,
        ts: now,
      },
    ]);
  };

  useEffect(() => {
    if (!open) return;
    if (comments.length === 0) {
      seedInitialComments(activeFriend, activeMatch);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const query =
      sport === 'football'
        ? 'live football soccer match stream'
        : 'live nba basketball game stream highlights';

    const fetchLiveMatches = async () => {
      setLoadingLive(true);
      try {
        const res = await fetch(
          `/api/youtube-search?q=${encodeURIComponent(query)}&mode=live`
        );
        if (!res.ok) throw new Error('search failed');
        const data = (await res.json()) as {
          videos?: Array<{
            videoId: string;
            title: string;
            channel: string;
            isLive: boolean;
            thumbnail: string;
            url: string;
          }>;
        };
        if (cancelled) return;
        if (Array.isArray(data.videos) && data.videos.length > 0) {
          const parsed: LiveMatchVideo[] = data.videos.slice(0, 4).map((v) => {
            const teams = extractMatchup(v.title, sport);
            return {
              ...v,
              homeTeam: teams.home,
              awayTeam: teams.away,
            };
          });
          setMatches(parsed);
          setActiveMatch(parsed[0]);
        } else {
          setMatches(FALLBACK_SPORTS[sport]);
          setActiveMatch(FALLBACK_SPORTS[sport][0]);
        }
      } catch {
        if (!cancelled) {
          setMatches(FALLBACK_SPORTS[sport]);
          setActiveMatch(FALLBACK_SPORTS[sport][0]);
        }
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    };

    void fetchLiveMatches();
    return () => {
      cancelled = true;
    };
  }, [sport, open]);

  useEffect(() => {
    if (sport === 'basketball') {
      setHomeScore(112);
      setAwayScore(106);
    } else {
      setHomeScore(2);
      setAwayScore(1);
    }
    setLockedGuess(null);
  }, [sport, activeMatch.videoId]);

  useEffect(() => {
    if (commentsScrollRef.current) {
      commentsScrollRef.current.scrollTop = commentsScrollRef.current.scrollHeight;
    }
  }, [comments.length, friendTyping, panelTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const triggerFriendReply = (text: string, isGuess = false) => {
    const replyingFriend = activeFriend;
    setFriendTyping(true);
    window.setTimeout(() => {
      setFriendTyping(false);
      let reply = '';
      if (isGuess) {
        reply = isZh
          ? `你猜的 ${homeScore}:${awayScore} 很有见解！我猜 ${friendScore.home}:${friendScore.away}，待会儿看谁更准～`
          : `Nice prediction at ${homeScore}:${awayScore}! My guess is ${friendScore.home}:${friendScore.away} — let's see who wins!`;
      } else {
        const lower = text.toLowerCase();
        if (lower.includes('进球') || lower.includes('goal') || lower.includes('漂亮')) {
          reply = isZh
            ? '刚刚那球配合太漂亮了！边看直播边互动真的很有氛围。'
            : 'What a goal play! Commenting live together makes it so fun.';
        } else {
          const pool = isZh
            ? [
                '这场攻防节奏真快呀，你更支持主队还是客队？',
                '一起看球赛聊聊天挺放松的，待会儿还能点进影院大屏看。',
                '哈哈同感！接下来的几分钟感觉会有惊喜。',
              ]
            : [
                'Such a fast-paced match — which side are you cheering for?',
                'Love watching live and chatting in the comments together.',
                'Agreed! Feel like the next few minutes could bring a big moment.',
              ];
          reply = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      setComments((prev) => [
        ...prev,
        {
          id: `fr-${Date.now()}`,
          sender: 'friend',
          authorName: replyingFriend.firstName,
          authorProfile: replyingFriend,
          timeLabel: isZh ? '刚刚' : 'Just now',
          text: reply,
          ts: Date.now(),
        },
      ]);

      if (!open) {
        onFriendMessageAlert?.(replyingFriend, reply);
      }
    }, 600);
  };

  const handleSendComment = (textToSend: string) => {
    const cleaned = textToSend.trim();
    if (!cleaned || friendTyping) return;
    setComments((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        sender: 'user',
        authorName: isZh ? '我' : 'You',
        timeLabel: isZh ? '刚刚' : 'Just now',
        text: cleaned,
        ts: Date.now(),
      },
    ]);
    setCommentInput('');
    triggerFriendReply(cleaned, false);
  };

  const handleLockGuess = () => {
    setLockedGuess({ home: homeScore, away: awayScore });
    const badge = `${activeMatch.homeTeam} ${homeScore} : ${awayScore} ${activeMatch.awayTeam}`;
    const msgText = isZh
      ? `发表了趣味猜比分：${badge}（纯交流互动，不涉及任何下注）`
      : `Posted friendly score guess: ${badge} (just for fun, no betting)`;

    setComments((prev) => [
      ...prev,
      {
        id: `g-${Date.now()}`,
        sender: 'user',
        authorName: isZh ? '我' : 'You',
        timeLabel: isZh ? '刚刚' : 'Just now',
        text: msgText,
        guessBadge: badge,
        ts: Date.now(),
      },
    ]);
    setPanelTab('comments');
    triggerFriendReply(msgText, true);
  };

  const handleSwitchFriend = (friend: CompanionProfile) => {
    setFriendId(friend.id);
    setFriendPickerOpen(false);
    seedInitialComments(friend, activeMatch);
    setPanelTab('comments');
  };

  const handleJumpToCinema = () => {
    onEnterCinemaParty({
      sport,
      match: activeMatch,
      matches,
      friend: activeFriend,
    });
  };

  const scorePresets =
    sport === 'basketball'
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-[#171614]/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[980px] h-[94dvh] sm:h-[640px] sm:max-h-[90dvh] bg-[#171614] text-white rounded-t-3xl sm:rounded-2xl border border-white/12 shadow-2xl overflow-hidden flex flex-col animate-modal-in"
      >
        {/* Top Swipe-Down Drag Handle + Ultra-Clean Header */}
        <div
          {...handleProps}
          className="bg-[#11100E] border-b border-white/10 shrink-0 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="pt-2 pb-0.5 flex items-center justify-center gap-1.5">
            <span className="w-10 h-1 rounded-full bg-white/30" />
          </div>
          <div className="px-3.5 sm:px-5 pb-2.5 pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <YouTubeLogo size="sm" />
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-bold tracking-wider uppercase shrink-0">
              LIVE
            </span>
            <h3 className="text-[13.5px] sm:text-[14.5px] font-semibold text-white truncate">
              {pickLang(lang, {
                en: 'Invite Her to Watch the Match',
                zh: '邀请她一起看球赛',
                ko: '그녀와 함께 경기 보기 초대',
                ja: '彼女を誘って一緒に試合観戦',
                fr: 'Inviter à regarder le match ensemble',
              })}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-white/8 border border-white/10">
              <button
                type="button"
                onClick={() => setSport('football')}
                className={`h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-[11.5px] font-semibold transition-colors cursor-pointer ${
                  sport === 'football'
                    ? 'bg-[#8A7452] text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {t('sports.tabFootball')}
              </button>
              <button
                type="button"
                onClick={() => setSport('basketball')}
                className={`h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-[11.5px] font-semibold transition-colors cursor-pointer ${
                  sport === 'basketball'
                    ? 'bg-[#8A7452] text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {t('sports.tabBasketball')}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close live match popup"
              className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/18 text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
          </div>
        </div>

        {/* Spacious Split Stage: Uncovered Video Top/Left + Generous Interactive Comment & Invite Feed Below/Right */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* VIDEO STAGE — NEVER COVERED */}
          <div className="shrink-0 md:flex-1 flex flex-col bg-[#141311] md:border-r md:border-white/10">
            <div className="relative w-full aspect-video max-h-[210px] sm:max-h-[250px] md:max-h-none bg-black shrink-0">
              <iframe
                key={activeMatch.videoId}
                src={`https://www.youtube.com/embed/${activeMatch.videoId}?rel=0&modestbranding=1`}
                title={activeMatch.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
              {loadingLive && (
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] text-white inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5D4B3]" />
                  <span>{t('sports.loadingLive')}</span>
                </div>
              )}
            </div>

            {/* Single Clean Row for Match Switching + Watch in Full Cinema */}
            <div className="px-3.5 sm:px-4 py-2 bg-[#1B1917] flex items-center justify-between gap-2 border-b border-white/10 md:border-b-0">
              <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0">
                {matches.map((m) => (
                  <button
                    key={m.videoId}
                    type="button"
                    onClick={() => setActiveMatch(m)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeMatch.videoId === m.videoId
                        ? 'bg-[#8A7452] text-white'
                        : 'bg-white/8 text-white/70 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {m.homeTeam} vs {m.awayTeam}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleJumpToCinema}
                  className="h-7 px-2.5 rounded-md bg-white text-[#171614] hover:bg-[#EFECE6] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{isZh ? '去影院看' : 'Full Cinema'}</span>
                </button>
                <a
                  href={activeMatch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('sports.openOnYt')}
                  className="w-7 h-7 rounded-md bg-white/10 hover:bg-white/18 text-white/80 hover:text-white inline-flex items-center justify-center shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* GENEROUS COMMENT INTERACTION & INVITATION COLUMN (Wide Open Reading Space!) */}
          <div className="flex-1 min-h-0 md:w-[390px] md:flex-none flex flex-col bg-[#F8F7F4] text-[#171614] overflow-hidden">
            {/* Compact Interactive Header: Who's Inviting + Clean Tab Toggle */}
            <div className="px-3.5 py-2.5 bg-white border-b border-[#E6E1D8] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFriendPickerOpen((v) => !v)}
                  className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
                >
                  <div className="relative w-8 h-8 shrink-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden border border-[#E6E1D8]">
                      <EditorialPortrait profile={activeFriend} compact className="w-full h-full" />
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[13.5px] font-semibold text-[#171614] truncate">
                        {activeFriend.firstName}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#7C766D] transition-transform ${
                          friendPickerOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                    <p className="text-[11px] text-[#059669] font-medium truncate">
                      {pickLang(lang, {
                        en: 'Invite her to watch together · Live comments',
                        zh: '邀请她一起看球赛 · 评论互动中',
                        ko: '함께 경기 보기 초대 · 실시간 댓글',
                        ja: '一緒に試合観戦へ招待 · コメント中',
                        fr: 'Invitation à regarder ensemble · En direct',
                      })}
                    </p>
                  </div>
                </button>

                {/* Clean 2-Option Mode Toggle */}
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EFECE6] border border-[#E6E1D8] shrink-0">
                  <button
                    type="button"
                    onClick={() => setPanelTab('comments')}
                    className={`h-7 px-2.5 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      panelTab === 'comments'
                        ? 'bg-[#171614] text-white'
                        : 'text-[#4D4943] hover:text-[#171614]'
                    }`}
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>{isZh ? '评论互动' : 'Comments'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanelTab('guess')}
                    className={`h-7 px-2.5 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      panelTab === 'guess'
                        ? 'bg-[#171614] text-[#E5D4B3]'
                        : 'text-[#4D4943] hover:text-[#171614]'
                    }`}
                  >
                    <Trophy className="w-3 h-3" />
                    <span>{isZh ? '猜比分' : 'Guess'}</span>
                  </button>
                </div>
              </div>

              {/* Expandable Friend Switcher Drawer (Hidden by default so comments stay super tall!) */}
              {friendPickerOpen && (
                <div className="mt-2.5 pt-2.5 border-t border-[#EFECE6] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {featuredFriends.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSwitchFriend(f)}
                      className={`h-7 pl-1 pr-2.5 rounded-full border inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                        f.id === activeFriend.id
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

            {panelTab === 'comments' ? (
              <>
                {/* Large Uncrowded Comment Interaction Stream */}
                <div
                  ref={commentsScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5"
                >
                  {comments.map((m) => {
                    if (m.sender === 'system') {
                      return (
                        <div
                          key={m.id}
                          className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#8A7452] uppercase">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>{m.authorName}</span>
                            </span>
                            <span className="text-[10.5px] text-[#8C857B]">{m.timeLabel}</span>
                          </div>
                          <p className="text-[12.5px] leading-relaxed text-[#4D4943]">{m.text}</p>
                        </div>
                      );
                    }
                    const isUser = m.sender === 'user';
                    return (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl border transition-colors ${
                          m.guessBadge
                            ? 'bg-[#ECFDF5] border-[#10B981]/35'
                            : isUser
                              ? 'bg-[#171614] border-[#171614] text-white'
                              : 'bg-white border-[#E6E1D8] text-[#171614]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {m.authorProfile ? (
                            <div className="w-7.5 h-7.5 rounded-full overflow-hidden border border-[#E6E1D8] shrink-0 mt-0.5">
                              <EditorialPortrait
                                profile={m.authorProfile}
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
                                {m.authorName}
                              </span>
                              <span
                                className={`text-[10.5px] ${
                                  m.guessBadge
                                    ? 'text-[#047857]'
                                    : isUser
                                      ? 'text-white/55'
                                      : 'text-[#8C857B]'
                                }`}
                              >
                                {m.timeLabel}
                              </span>
                            </div>

                            {m.guessBadge && (
                              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 text-[11px] font-bold text-[#047857]">
                                <Trophy className="w-3 h-3" />
                                <span className="font-mono-tabular">{m.guessBadge}</span>
                              </div>
                            )}

                            <p
                              className={`mt-1 text-[13px] leading-relaxed ${
                                m.guessBadge
                                  ? 'text-[#065F46]'
                                  : isUser
                                    ? 'text-white'
                                    : 'text-[#2E2C28]'
                              }`}
                            >
                              {m.text}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {friendTyping && (
                    <div className="p-2.5 rounded-xl bg-white border border-[#E6E1D8] inline-flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full overflow-hidden border border-[#E6E1D8]">
                        <EditorialPortrait
                          profile={activeFriend}
                          compact
                          className="w-full h-full"
                        />
                      </div>
                      <span className="text-[12px] text-[#7C766D]">
                        {activeFriend.firstName} {isZh ? '正在回复…' : 'is replying…'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] typing-dot" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] typing-dot" />
                      </span>
                    </div>
                  )}
                </div>

                {/* Single Sleek Comment Input Row (Zero Bloated Extra Button Rows!) */}
                <div className="px-3.5 py-2.5 bg-white border-t border-[#E6E1D8] shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendComment(commentInput);
                    }}
                    className="flex items-center gap-2"
                  >
                    <button
                      type="button"
                      disabled={friendTyping}
                      onClick={() =>
                        handleSendComment(
                          isZh
                            ? `好呀 ${activeFriend.firstName}，一起看这场球赛！`
                            : `Yes ${activeFriend.firstName}, let's watch together!`
                        )
                      }
                      title={isZh ? '一键回应邀约' : 'Accept & comment'}
                      className="h-10 px-3 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/35 text-[#171614] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:bg-[#EAE2D3] cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#8A7452]" />
                      <span>{isZh ? '一起看' : 'Join'}</span>
                    </button>

                    <input
                      type="text"
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      placeholder={
                        isZh
                          ? `发表评论，和 ${activeFriend.firstName} 互动…`
                          : `Add a comment for ${activeFriend.firstName}…`
                      }
                      className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                    />
                    <button
                      type="submit"
                      disabled={friendTyping || !commentInput.trim()}
                      aria-label={t('sports.chatSend')}
                      className="h-10 px-3.5 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold inline-flex items-center justify-center disabled:opacity-45 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </>
            ) : (
              /* Friendly Non-Betting Score Guess View Inside Docked Panel */
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-[#171614]">
                    {t('sports.guessTitle')}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {t('sports.noBettingTag')}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] grid grid-cols-11 items-center gap-2">
                  <div className="col-span-5 text-center space-y-1.5">
                    <p className="text-[12px] font-semibold text-[#8A7452] truncate">
                      {activeMatch.homeTeam}
                    </p>
                    <div className="inline-flex items-center gap-1.5 bg-[#F8F7F4] border border-[#E6E1D8] rounded-xl px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => setHomeScore((s) => Math.max(0, s - 1))}
                        className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[26px] font-mono-tabular text-[18px] font-bold text-[#171614]">
                        {homeScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHomeScore((s) => Math.min(180, s + 1))}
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
                      {activeMatch.awayTeam}
                    </p>
                    <div className="inline-flex items-center gap-1.5 bg-[#F8F7F4] border border-[#E6E1D8] rounded-xl px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => setAwayScore((s) => Math.max(0, s - 1))}
                        className="w-7 h-7 rounded-lg bg-white border border-[#E6E1D8] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[26px] font-mono-tabular text-[18px] font-bold text-[#171614]">
                        {awayScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAwayScore((s) => Math.min(180, s + 1))}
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
                      className={`h-7.5 px-3 rounded-lg font-mono-tabular text-[12px] font-semibold border transition-colors cursor-pointer ${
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
                  onClick={handleLockGuess}
                  className="w-full h-10 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lockedGuess ? t('sports.updateGuess') : t('sports.lockGuess')}</span>
                </button>

                <div className="flex items-center justify-between text-[11.5px] text-[#7C766D] font-mono-tabular">
                  <span>
                    {activeFriend.firstName}:{' '}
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
        </div>
      </div>
    </div>
  );
}
