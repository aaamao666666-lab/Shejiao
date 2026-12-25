import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headset,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import {
  profileJob,
  profileTags,
  scoreProfiles,
  type CompanionProfile,
} from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  getWabotChatAttrs,
  useCompanionOverrides,
  useCompanions,
} from '../lib/companionOverrides';
import {
  applyDynamicSupportHandle,
  buildTelegramUrl,
  getActiveTelegramSupportLinks,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';

interface MatchmakerModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  onViewProfile: (profile: CompanionProfile) => void;
  onStartChat: (profile: CompanionProfile) => void;
}

interface AdvisorMessage {
  id: string;
  sender: 'user' | 'advisor';
  text: string;
  matches?: CompanionProfile[];
}

const PURPOSES = [
  { key: 'travel', en: 'Travel together', zh: '一起旅游', tags: ['Travel', 'Resort Suites', 'Scenic'] },
  { key: 'assistant', en: 'Private assistant', zh: '私人助理', tags: ['Fine Dining', 'Shopping', 'Heels'] },
  { key: 'hiring', en: 'Event & salon', zh: '沙龙聚会', tags: ['Afternoon Tea', 'Art', 'Fine Dining'] },
  { key: 'friend', en: 'Find a confidant', zh: '轻松找知己', tags: ['Pets', 'Cooking', 'Afternoon Tea'] },
];

export function MatchmakerModal({
  lang,
  open,
  onClose,
  onViewProfile,
  onStartChat,
}: MatchmakerModalProps) {
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>([]);
  const [duration, setDuration] = useState('');
  const [salary, setSalary] = useState('');
  const [city, setCity] = useState('');
  const [showMobilePrefs, setShowMobilePrefs] = useState(false);
  const [inputText, setInputText] = useState('');
  const [copiedTg, setCopiedTg] = useState(false);
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const { sheetStyle, handleProps } = useBottomSheetDrag({
    onDismiss: onClose,
  });
  const supportConfig = useSiteSupportConfig();
  const supportTg = getSupportHandleForEntry(supportConfig, 'matchmaker');
  const supportTgUrl = buildTelegramUrl(supportTg);
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  const t = (k: string) =>
    applyDynamicSupportHandle(translate(lang, k), supportConfig, 'matchmaker');
  const companions = useCompanions();
  const overrides = useCompanionOverrides();
  const allCities = Array.from(new Set(companions.map((p) => p.city)));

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
    const ranked = scoreProfiles({ city: city || undefined, interests }, 4, companions).slice(0, 4);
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
    const ranked = scoreProfiles(
      {
        city: matchedCity || city || undefined,
      },
      3,
      companions
    ).slice(0, 3);

    const replyText =
      lang === 'zh'
        ? `已收到您的留言：「${cleaned}」。我们已为您记录需求，并优先列出当前最契合的本地人选；如需人工协调行程或预算花费参考（平台禁止资金交易），请随时联系专属接待客服 ${supportTg}。`
        : `Noted your request: "${cleaned}". Here are compatible members matching your inquiry. For live itinerary setup or cost estimates (no financial transactions on platform), contact reception customer service ${supportTg} directly.`;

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
      await navigator.clipboard.writeText(supportTg);
    } catch {
      // ignore
    }
    setCopiedTg(true);
    window.setTimeout(() => setCopiedTg(false), 2000);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:p-4 bg-[#171614]/60 backdrop-blur-xs"
      onClick={onClose}
    >
          <div
            onClick={(e) => e.stopPropagation()}
            style={sheetStyle}
            className="w-full sm:max-w-[960px] h-[94dvh] sm:h-[90dvh] max-h-[880px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-[#E6E1D8] animate-sheet-up"
          >
            {/* Fixed Top Header */}
            <div
              {...handleProps}
              className="bg-[#171614] text-white px-4 sm:px-6 py-3.5 shrink-0"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h3 className="font-display text-[20px] sm:text-[24px] font-medium leading-tight truncate">
                    {t('agent.title')}
                  </h3>
                  <p className="text-[11.5px] sm:text-[12.5px] text-white/70 truncate">
                    {lang === 'zh'
                      ? `找另一半聊天与 1 对 1 专属配对统一由官方客服 (${supportTg}) 对接`
                      : `Partner chat & 1-on-1 matching coordinated via Support (${supportTg})`}
                  </p>
                </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={supportTgUrl}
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
                  onClick={onClose}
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
                      <span>{copiedTg ? t('travel.copied') : supportTg}</span>
                    </button>
                  </div>
                  <p className="text-[12px] text-white/75 leading-relaxed">
                    {t('agent.csDesc')}
                  </p>
                  <a
                    href={supportTgUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-9 rounded-lg bg-white text-[#171614] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F1EFEA] transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t('agent.csBtn')}</span>
                  </a>
                  {activeTgLinks.length > 1 && (
                    <div className="pt-1 border-t border-white/15 space-y-1.5">
                      <p className="text-[10.5px] text-[#C5AE87] font-semibold">
                        {lang === 'zh' ? '其他在线飞机接待线：' : 'Other Telegram Lines:'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeTgLinks.map((lnk) => (
                          <a
                            key={lnk.id}
                            href={buildTelegramUrl(lnk.telegramHandle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-7 px-2 rounded-md bg-white/10 hover:bg-white/20 text-[11px] text-white inline-flex items-center gap-1"
                          >
                            <span>{lnk.label}</span>
                            <span className="font-mono-tabular text-[#E5D4B3]">
                              {lnk.telegramHandle}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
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
                                    onClose();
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
                                    onClose();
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
  );
}
