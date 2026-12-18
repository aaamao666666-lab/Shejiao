import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, translate, type Lang } from '../data/i18n';
import type { AppPage } from '../types';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';

interface NavbarProps {
  lang: Lang;
  activePage: AppPage;
  activeThreadsCount: number;
  unreadCount: number;
  onNavigate: (page: AppPage) => void;
  onOpenSportsLive: () => void;
  onSelectLang: (lang: Lang) => void;
  userEmail: string | null;
  telegramAccount: string | null;
  onOpenLogin: () => void;
  onSignOut: () => void;
}

export function Navbar({
  lang,
  activePage,
  activeThreadsCount,
  unreadCount,
  onNavigate,
  onOpenSportsLive,
  onSelectLang,
  userEmail,
  telegramAccount,
  onOpenLogin,
  onSignOut,
}: NavbarProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const t = (k: string) => translate(lang, k);
  const currentLangMeta =
    SUPPORTED_LANGUAGES.find((item) => item.code === lang) ?? SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    if (!langMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [langMenuOpen]);

  const navItems: Array<{ page: AppPage; label: string; badge?: number; greenBadge?: number }> = [
    { page: 'home', label: t('nav.home') },
    { page: 'discover', label: t('nav.discover') },
    { page: 'travel', label: t('nav.travel') },
    { page: 'cinema', label: t('nav.cinema') },
    { page: 'lounge', label: t('nav.lounge') },
    {
      page: 'messages',
      label: t('nav.messages'),
      badge: activeThreadsCount,
      greenBadge: unreadCount,
    },
    { page: 'booking', label: t('nav.book') },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-md border-b border-[#E6E1D8]">
      {/* Desktop 3-Zone Top Bar & Mobile Brand/Action Row */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7 h-[50px] md:h-16 flex items-center justify-between gap-3 md:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-[#171614] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A7452] rounded-sm cursor-pointer"
        >
          <UrbanCompanionLogo size="md" />
          <span className="font-display text-[20px] sm:text-[22px] font-semibold tracking-tight leading-none">
            City Life
          </span>
        </button>

        {/* Zone 2: Desktop Top Button Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1.5 bg-[#EFECE6]/80 p-1 rounded-xl border border-[#E6E1D8]"
        >
          {navItems.map((item) => {
            const isActive = activePage === item.page;
            const hasGreenUnread = (item.greenBadge ?? 0) > 0;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={isActive ? 'page' : undefined}
                className={`h-8 px-3.5 rounded-lg text-[13px] whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-[#171614] text-white font-semibold shadow-xs'
                    : 'text-[#4D4943] font-medium hover:text-[#171614] hover:bg-white/60'
                }`}
              >
                <span>{item.label}</span>
                {hasGreenUnread ? (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#10B981] text-white font-mono-tabular text-[10.5px] font-bold inline-flex items-center justify-center">
                    {item.greenBadge! > 9 ? '9+' : item.greenBadge}
                  </span>
                ) : (
                  item.badge !== undefined &&
                  item.badge > 0 && (
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        isActive ? 'text-[#B5A17E]' : 'text-[#8A7452]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Live Match Trigger, Language & Member Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSportsLive}
            className="hidden sm:inline-flex h-8 md:h-9 px-3 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[12px] font-semibold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
            <span>{t('sports.reopenBtn')}</span>
          </button>

          <div ref={langMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              aria-label="Select language"
              className="h-8 md:h-9 px-2.5 sm:px-3 rounded-lg border border-[#E6E1D8] bg-white text-[12px] sm:text-[12.5px] font-medium text-[#171614] hover:border-[#171614] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#8A7452] shrink-0" />
              <span>{currentLangMeta.short}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#7C766D] transition-transform ${
                  langMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {langMenuOpen && (
              <div
                role="listbox"
                aria-label="Languages"
                className="absolute right-0 mt-1.5 w-36 rounded-xl border border-[#E6E1D8] bg-white shadow-xl py-1 z-50 animate-modal-in"
              >
                {SUPPORTED_LANGUAGES.map((item) => {
                  const selected = item.code === lang;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectLang(item.code);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-[12.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F4EFE6] text-[#171614] font-semibold'
                          : 'text-[#4D4943] hover:bg-[#F8F7F4] hover:text-[#171614]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#8A7452] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {userEmail || telegramAccount ? (
            <button
              type="button"
              onClick={onSignOut}
              title={telegramAccount ?? userEmail ?? ''}
              className="h-8 md:h-9 px-3 sm:px-3.5 rounded-lg border border-[#E6E1D8] bg-white text-[12.5px] font-medium text-[#171614] hover:border-[#171614] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {telegramAccount && <TelegramLogo size="xs" />}
              <span className="max-w-[90px] truncate hidden sm:inline">
                {telegramAccount ?? t('nav.signOut')}
              </span>
              <span className="sm:hidden">{t('nav.signOut')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="h-8 md:h-9 px-3.5 sm:px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.login')}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Top Button Navigation Bar (Always visible at top on mobile) */}
      <nav
        aria-label="Mobile page navigation"
        className="md:hidden border-t border-[#E6E1D8]/80 bg-[#F8F7F4]"
      >
        <div className="px-3 h-[44px] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={onOpenSportsLive}
            className="h-8 px-2.5 rounded-lg bg-[#171614] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />
            <span>{t('sports.reopenBtn')}</span>
          </button>
          {navItems.map((item) => {
            const isActive = activePage === item.page;
            const hasGreenUnread = (item.greenBadge ?? 0) > 0;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={isActive ? 'page' : undefined}
                className={`h-8 px-3 rounded-lg text-[12.5px] whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-[#171614] text-white font-semibold'
                    : 'bg-white border border-[#E6E1D8] text-[#4D4943] font-medium'
                }`}
              >
                <span>{item.label}</span>
                {hasGreenUnread ? (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#10B981] text-white font-mono-tabular text-[10px] font-bold inline-flex items-center justify-center">
                    {item.greenBadge! > 9 ? '9+' : item.greenBadge}
                  </span>
                ) : (
                  item.badge !== undefined &&
                  item.badge > 0 && (
                    <span
                      className={`font-mono-tabular text-[10.5px] ${
                        isActive ? 'text-[#B5A17E]' : 'text-[#8A7452]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
