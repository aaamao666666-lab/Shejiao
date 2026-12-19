import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headset,
  Send,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../data/i18n';
import {
  PROFILES,
  profileJob,
  profileTags,
  scoreProfiles,
  type CompanionProfile,
} from '../data/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { getWabotChatAttrs, useCompanionOverrides } from '../lib/companionOverrides';

interface MatchmakerModalProps {
  lang: Lang;
  onViewProfile: (profile: CompanionProfile) => void;
  onStartChat: (profile: CompanionProfile) => void;
}

interface AdvisorMessage {
  id: string;
  sender: 'user' | 'advisor';
  text: string;
  matches?: CompanionProfile[];
}

const TELEGRAM_HANDLE = '@Wendy990031';
const TELEGRAM_URL = 'https://t.me/Wendy990031';

const PURPOSES = [
  { key: 'travel', en: 'Travel together', zh: '一起旅游', tags: ['Travel', 'Resort Suites', 'Scenic'] },
  { key: 'assistant', en: 'Private assistant', zh: '私人助理', tags: ['Fine Dining', 'Shopping', 'Heels'] },
  { key: 'hiring', en: 'Event & salon', zh: '沙龙聚会', tags: ['Afternoon Tea', 'Art', 'Fine Dining'] },
  { key: 'friend', en: 'Relaxed company', zh: '轻松交友', tags: ['Pets', 'Cooking', 'Afternoon Tea'] },
];

export function MatchmakerModal({
  lang,
  onViewProfile,
  onStartChat,
}: MatchmakerModalProps) {
  const [open, setOpen] = useState(false);
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>([]);
  const [duration, setDuration] = useState('');
  const [salary, setSalary] = useState('');
  const [city, setCity] = useState('');
  const [showMobilePrefs, setShowMobilePrefs] = useState(false);
  const [inputText, setInputText] = useState('');
  const [copiedTg, setCopiedTg] = useState(false);
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const latestPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origLeft: 16, origTop: 0 });
  const [fabPos, setFabPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const raw = localStorage.getItem('uc_advisor_fab_pos_v2');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return { x: parsed.x, y: parsed.y };
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [isScrolling, setIsScrolling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDraggingFab, setIsDraggingFab] = useState(false);
  const scrollIdleTimerRef = useRef<number | null>(null);

  const { sheetStyle, handleProps } = useBottomSheetDrag({
    onDismiss: () => setOpen(false),
  });
  const t = (k: string) => translate(lang, k);
  const overrides = useCompanionOverrides();
  const allCities = Array.from(new Set(PROFILES.map((p) => p.city)));
  const isFabExpanded = isScrolling || isHovered || isDraggingFab;

  // Expand smoothly while scrolling/swiping; collapse back into compact icon when stopped
  useEffect(() => {
    const handleScrollActivity = () => {
      setIsScrolling(true);
      if (scrollIdleTimerRef.current) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
      scrollIdleTimerRef.current = window.setTimeout(() => {
        setIsScrolling(false);
      }, 1100);
    };

    window.addEventListener('scroll', handleScrollActivity, { passive: true });
    window.addEventListener('wheel', handleScrollActivity, { passive: true });
    window.addEventListener('touchmove', handleScrollActivity, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollActivity);
      window.removeEventListener('wheel', handleScrollActivity);
      window.removeEventListener('touchmove', handleScrollActivity);
      if (scrollIdleTimerRef.current) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const clampPos = () => {
      setFabPos((prev) => {
        if (!prev || typeof window === 'undefined') return prev;
        const w = fabRef.current?.offsetWidth ?? 44;
        const h = fabRef.current?.offsetHeight ?? 44;
        const maxX = Math.max(8, window.innerWidth - w - 8);
        const maxY = Math.max(8, window.innerHeight - h - 8);
        const nx = Math.min(Math.max(8, prev.x), maxX);
        const ny = Math.min(Math.max(8, prev.y), maxY);
        return nx === prev.x && ny === prev.y ? prev : { x: nx, y: ny };
      });
    };
    clampPos();
    window.addEventListener('resize', clampPos);
    return () => window.removeEventListener('resize', clampPos);
  }, []);

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          sender: 'advisor',
          text: t('agent.welcome'),
        },
      ]);
    }
  }, [open, lang]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, open]);

  const togglePurpose = (key: string) => {
    setSelectedPurposes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleFindMatches = () => {
    const interests = selectedPurposes.flatMap(
      (key) => PURPOSES.find((p) => p.key === key)?.tags ?? []
    );
    const ranked = scoreProfiles({ city: city || undefined, interests }).slice(0, 4);
    const purposeNames = selectedPurposes
      .map((key) => {
        const found = PURPOSES.find((p) => p.key === key);
        return found ? (lang === 'zh' ? found.zh : found.en) : '';
      })
      .filter(Boolean);

    const requestSummary =
      lang === 'zh'
        ? `筛选需求：${city || '全美城市'}${purposeNames.length ? ` · ${purposeNames.join(' / ')}` : ''}`
        : `Match request: ${city || 'Any U.S. city'}${purposeNames.length ? ` · ${purposeNames.join(' / ')}` : ''}`;

    setMessages((prev) => [
      ...prev,
      {
        id: `req-${Date.now()}`,
        sender: 'user',
        text: requestSummary,
      },
      {
        id: `res-${Date.now() + 1}`,
        sender: 'advisor',
        text: ranked.length > 0 ? t('agent.matched') : t('agent.none'),
        matches: ranked,
      },
    ]);
    setShowMobilePrefs(false);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned) return;

    const lower = cleaned.toLowerCase();
    const matchedCity = allCities.find((c) => lower.includes(c.toLowerCase()));
    const ranked = scoreProfiles({
      city: matchedCity || city || undefined,
    }).slice(0, 3);

    const replyText =
      lang === 'zh'
        ? `已收到您的留言：「${cleaned}」。我们已为您记录需求，并优先列出当前最契合的本地人选；如需直接人工协调行程、安排 8 折机票酒店或付款结算，请随时联系专属接待客服 ${TELEGRAM_HANDLE}。`
        : `Noted your request: "${cleaned}". Here are compatible members matching your inquiry. For live itinerary setup, 20% OFF bookings, or payment help, contact reception customer service ${TELEGRAM_HANDLE} directly.`;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: cleaned },
      {
        id: `a-${Date.now() + 1}`,
        sender: 'advisor',
        text: replyText,
        matches: ranked,
      },
    ]);
    setInputText('');
    setShowMobilePrefs(false);
  };

  const handleCopyTg = async () => {
    try {
      await navigator.clipboard.writeText(TELEGRAM_HANDLE);
    } catch {
      // ignore
    }
    setCopiedTg(true);
    window.setTimeout(() => setCopiedTg(false), 2000);
  };

  const handleFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setIsDraggingFab(true);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 5) {
      st.moved = true;
    }
    if (!st.moved) return;
    const w = e.currentTarget.offsetWidth || 44;
    const h = e.currentTarget.offsetHeight || 44;
    const maxX = Math.max(8, window.innerWidth - w - 8);
    const maxY = Math.max(8, window.innerHeight - h - 8);
    const nextPos = {
      x: Math.min(Math.max(8, st.origLeft + dx), maxX),
      y: Math.min(Math.max(8, st.origTop + dy), maxY),
    };
    latestPosRef.current = nextPos;
    setFabPos(nextPos);
  };

  const handleFabPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    st.active = false;
    setIsDraggingFab(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (st.moved && latestPosRef.current) {
      try {
        localStorage.setItem('uc_advisor_fab_pos_v2', JSON.stringify(latestPosRef.current));
      } catch {
        // ignore
      }
    }
  };

  const computedFabStyle = (() => {
    if (!fabPos) {
      return { right: '16px', bottom: '20px' };
    }
    const maxLeft =
      typeof window !== 'undefined'
        ? Math.max(8, window.innerWidth - (isFabExpanded ? 144 : 52))
        : fabPos.x;
    return {
      left: `${Math.min(fabPos.x, maxLeft)}px`,
      top: `${fabPos.y}px`,
    };
  })();

  return (
    <>
      {/* Movable Private Advisor widget: compact circle at rest, expands smoothly while scrolling */}
      <button
        ref={fabRef}
        type="button"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={handleFabPointerEnd}
        onPointerCancel={handleFabPointerEnd}
        onClick={() => {
          if (dragStateRef.current.moved) {
            dragStateRef.current.moved = false;
            return;
          }
          setOpen(true);
        }}
        style={computedFabStyle}
        aria-label={t('fab.tip')}
        title={t('fab.tip')}
        className={`fixed z-40 h-11 rounded-full bg-[#171614]/92 backdrop-blur-md text-white border border-[#C5AE87]/40 shadow-lg hover:bg-[#2E2C28] inline-flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing transition-all duration-300 ease-out overflow-hidden ${
          isFabExpanded ? 'px-3.5 gap-2' : 'w-11 px-0 gap-0 opacity-85 hover:opacity-100'
        }`}
      >
        <UserCheck className="w-4 h-4 text-[#C5AE87] shrink-0" />
        <span
          className={`text-[12.5px] font-semibold whitespace-nowrap overflow-hidden transition-all duration-300 ease-out ${
            isFabExpanded ? 'max-w-[140px] opacity-100' : 'max-w-0 opacity-0'
          }`}
        >
          {t('fab.tip')}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:p-4 bg-[#171614]/60 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={sheetStyle}
            className="w-full sm:max-w-[960px] h-[94dvh] sm:h-[90dvh] max-h-[880px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-[#E6E1D8] animate-sheet-up"
          >
            {/* Swipe-Down Drag Handle + Top Header */}
            <div
              {...handleProps}
              className="bg-[#171614] text-white px-4 sm:px-6 pt-2 pb-3.5 shrink-0 cursor-grab active:cursor-grabbing select-none"
            >
              <div className="flex flex-col items-center mb-2">
                <span className="w-12 h-1.5 rounded-full bg-white/30" />
                <span className="mt-1 text-[10px] text-white/45">
                  {lang === 'zh' ? '向下滑动可隐藏' : 'Swipe down to hide'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h3 className="font-display text-[20px] sm:text-[24px] font-medium leading-tight truncate">
                    {t('agent.title')}
                  </h3>
                  <p className="text-[11.5px] sm:text-[12.5px] text-white/70 truncate">
                    {lang === 'zh'
                      ? '找另一半聊天与 1 对 1 专属配对统一由官方客服 (@Wendy990031) 对接'
                      : 'Partner chat & 1-on-1 matching coordinated via Support (@Wendy990031)'}
                  </p>
                </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-lg bg-white text-[#171614] text-[12px] font-semibold hover:bg-[#F1EFEA] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Headset className="w-3.5 h-3.5 text-[#8A7452]" />
                  <span className="hidden sm:inline">{t('agent.csBtn')}</span>
                  <span className="sm:hidden">{lang === 'zh' ? '联系客服' : 'Support'}</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowMobilePrefs((v) => !v)}
                  className="md:hidden h-9 px-2.5 rounded-lg border border-white/20 text-[12px] font-medium text-white hover:bg-white/10 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showMobilePrefs ? t('agent.togglePrefsHide') : t('agent.togglePrefsShow')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              </div>
            </div>

            {/* Spacious 2-Pane Body on Desktop, Full-Height Scroll + Collapsible Filter on Mobile */}
            <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 overflow-hidden">
              {/* Left Sidebar (Desktop) / Collapsible Panel (Mobile): Preferences & Reception Customer Service */}
              <div
                className={`${
                  showMobilePrefs ? 'block' : 'hidden'
                } md:block md:col-span-5 border-b md:border-b-0 md:border-r border-[#E6E1D8] bg-[#F8F7F4] overflow-y-auto p-4 sm:p-5 space-y-4 shrink-0 max-h-[46dvh] md:max-h-none`}
              >
                <div className="space-y-3.5 bg-white p-4 rounded-xl border border-[#E6E1D8]">
                  <div>
                    <span className="block text-[12px] font-semibold text-[#7C766D] mb-2">
                      {t('agent.purpose')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PURPOSES.map((p) => {
                        const active = selectedPurposes.includes(p.key);
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => togglePurpose(p.key)}
                            className={`h-8 px-3 rounded-lg border text-[12.5px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#171614] border-[#171614] text-white'
                                : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                            }`}
                          >
                            {lang === 'zh' ? p.zh : p.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="agDur"
                        className="block text-[11.5px] font-semibold text-[#7C766D] mb-1"
                      >
                        {t('agent.duration')}
                      </label>
                      <select
                        id="agDur"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614]"
                      >
                        <option value="">{t('agent.durAny')}</option>
                        <option value="outing">{t('agent.durOuting')}</option>
                        <option value="half">{t('agent.durHalf')}</option>
                        <option value="day">{t('agent.durDay')}</option>
                        <option value="week">{t('agent.durWeek')}</option>
                        <option value="long">{t('agent.durLong')}</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="agSal"
                        className="block text-[11.5px] font-semibold text-[#7C766D] mb-1"
                      >
                        {t('agent.salary')}
                      </label>
                      <select
                        id="agSal"
                        value={salary}
                        onChange={(e) => setSalary(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614]"
                      >
                        <option value="">{t('agent.salAny')}</option>
                        <option value="lt2k">{t('agent.sal1')}</option>
                        <option value="2k4k">{t('agent.sal2')}</option>
                        <option value="4k6k">{t('agent.sal3')}</option>
                        <option value="gt6k">{t('agent.sal4')}</option>
                        <option value="none">{t('agent.salNone')}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="agCity"
                      className="block text-[11.5px] font-semibold text-[#7C766D] mb-1"
                    >
                      {t('agent.city')}
                    </label>
                    <select
                      id="agCity"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614]"
                    >
                      <option value="">—</option>
                      {allCities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleFindMatches}
                    className="w-full h-10 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
                  >
                    {t('agent.submit')}
                  </button>
                </div>

                {/* Reception Customer Service Card inside Private Advisor */}
                <div className="p-4 rounded-xl bg-[#171614] text-white space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#B5A17E]">
                      <Headset className="w-4 h-4" />
                      <span>{t('agent.csTitle')}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyTg()}
                      className="h-7 px-2.5 rounded-md bg-white/15 hover:bg-white/25 text-[11.5px] font-medium text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedTg ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedTg ? t('travel.copied') : TELEGRAM_HANDLE}</span>
                    </button>
                  </div>
                  <p className="text-[12px] text-white/75 leading-relaxed">
                    {t('agent.csDesc')}
                  </p>
                  <a
                    href={TELEGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-9 rounded-lg bg-white text-[#171614] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F1EFEA] transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t('agent.csBtn')}</span>
                  </a>
                </div>
              </div>

              {/* Right Column: Spacious Advisor Chat & Recommendations */}
              <div className="md:col-span-7 flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
                <div
                  ref={scrollRef}
                  className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 bg-[#F8F7F4]/60 space-y-4"
                >
                  {messages.map((msg) => (
                    <div key={msg.id} className="space-y-3">
                      <div
                        className={`max-w-[90%] px-4 py-3.5 rounded-2xl text-[14px] leading-relaxed ${
                          msg.sender === 'user'
                            ? 'ml-auto bg-[#171614] text-white rounded-br-sm'
                            : 'mr-auto bg-white border border-[#E6E1D8] text-[#4D4943] rounded-tl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {msg.matches && msg.matches.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {msg.matches.map((p) => (
                            <div
                              key={`${msg.id}-${p.id}`}
                              className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] flex flex-col justify-between gap-3"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-14 h-16 rounded-lg overflow-hidden shrink-0">
                                  <EditorialPortrait profile={p} compact className="w-full h-full" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h4 className="font-display text-[20px] font-medium leading-tight text-[#171614] truncate">
                                    {p.name}
                                  </h4>
                                  <p className="text-[12.5px] text-[#4D4943] truncate">
                                    {profileJob(p, lang)} · {p.city}
                                  </p>
                                  <p className="mt-1 text-[11.5px] text-[#7C766D] truncate">
                                    {profileTags(p, lang).slice(0, 2).join(' · ')}
                                  </p>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpen(false);
                                    onViewProfile(p);
                                  }}
                                  className="h-9 rounded-lg border border-[#E6E1D8] text-[12px] font-semibold text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
                                >
                                  {t('disc.view')}
                                </button>
                                <button
                                  type="button"
                                  {...getWabotChatAttrs(p, overrides)}
                                  onClick={() => {
                                    setOpen(false);
                                    onStartChat(p);
                                  }}
                                  className="h-9 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
                                >
                                  {t('disc.chat')}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Clear Advisor Message Composer */}
                <div className="px-4 sm:px-6 py-3.5 border-t border-[#E6E1D8] bg-white shrink-0">
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder={t('agent.inputPh')}
                      className="flex-1 h-11 px-4 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] text-[14px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                    />
                    <button
                      type="submit"
                      disabled={!inputText.trim()}
                      className="h-11 px-5 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#2E2C28] transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{t('agent.send')}</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
