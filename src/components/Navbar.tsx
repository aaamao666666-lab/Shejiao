import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, translate, type Lang } from '../catalog/i18n';
import type { AppPage, VerificationStatus } from '../types';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';
import { LuxuryChristmasTreeSvg } from './ChristmasOrnaments';
import { ShieldCheck } from 'lucide-react';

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
  userAvatarUrl?: string;
  loginProvider?: 'google' | 'telegram' | 'email' | null;
  verificationStatus?: VerificationStatus;
  onOpenVerify?: () => void;
  onOpenLogin: () => void;
  onSignOut: () => void;
  headerBg?: string;
  christmasMode?: boolean;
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
  userAvatarUrl,
  loginProvider,
  verificationStatus = 'unverified',
  onOpenVerify,
  onOpenLogin,
  onSignOut,
  headerBg,
  christmasMode = false,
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
    <header
      style={headerBg ? { backgroundColor: headerBg } : undefined}
      className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-md border-b border-[#E6E1D8] transition-colors duration-700"
    >
      {christmasMode && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#0F3D2E] via-[#D4B475] to-[#9E2A2B]"
        />
      )}
      {/* Primary Top Bar */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7 h-12 md:h-15 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2 text-[#171614] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A7452] rounded-sm cursor-pointer"
        >
          <UrbanCompanionLogo size="md" />
          <span className="font-display text-[20px] sm:text-[22px] font-semibold tracking-tight leading-none">
            {lang === 'zh' ? '知己' : 'Confidant'}
          </span>
          {christmasMode && (
            <LuxuryChristmasTreeSvg className="w-5 h-5.5 -ml-0.5 shrink-0 drop-shadow-[0_1px_2px_rgba(15,61,46,0.2)]" />
          )}
        </button>

        {/* Zone 2: Desktop Unified Minimal Editorial Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-4 lg:gap-5 h-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            onClick={onOpenSportsLive}
            className="h-7 px-2.5 rounded-md bg-[#EFE5D2] hover:bg-[#E5D6BC] text-[#4A3B24] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#C85A32] animate-pulse" />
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
                className={`relative h-full text-[13.5px] whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? item.page === 'cinema'
                      ? 'text-[#6E5632] font-semibold'
                      : 'text-[#171614] font-semibold'
                    : 'text-[#6B655D] font-medium hover:text-[#171614]'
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
                    <span className="font-mono-tabular text-[11px] text-[#8A7452]">
                      {item.badge}
                    </span>
                  )
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full ${
                      item.page === 'cinema' ? 'bg-[#C5AE87]' : 'bg-[#8A7452]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Minimal Text-Only Language & Login Links (No Clunky Boxes) */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div ref={langMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              aria-label="Select language"
              className="py-1 text-[12.5px] font-medium text-[#4D4943] hover:text-[#171614] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#8A7452] shrink-0" />
              <span>{currentLangMeta.short}</span>
              <ChevronDown
                className={`w-3 h-3 text-[#7C766D] transition-transform ${
                  langMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {langMenuOpen && (
              <div
                role="listbox"
                aria-label="Languages"
                className="absolute right-0 mt-2 w-36 rounded-xl border border-[#E6E1D8] bg-white shadow-xl py-1 z-50 animate-modal-in"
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

          <span aria-hidden="true" className="w-px h-3.5 bg-[#E0D9CE]" />

          {onOpenVerify && (
            <button
              type="button"
              onClick={onOpenVerify}
              title={
                lang === 'zh'
                  ? '上传个人头像与资料（选填）'
                  : 'Upload Avatar & Profile Info (Optional)'
              }
              className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                verificationStatus === 'approved'
                  ? 'bg-[#E7F8F0] text-[#065F46] border border-[#A7F3D0]'
                  : verificationStatus === 'pending_review'
                    ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]'
                    : verificationStatus === 'rejected'
                      ? 'bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]'
                      : 'bg-[#F4EFE6] text-[#4D4943] border border-[#E6E1D8] hover:border-[#8A7452] hover:text-[#171614]'
              }`}
            >
              {userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt="Avatar"
                  className="w-4.5 h-4.5 rounded-full object-cover border border-[#8A7452]/50 shrink-0"
                />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {verificationStatus === 'approved'
                  ? lang === 'zh'
                    ? '认证会员'
                    : 'Certified'
                  : userAvatarUrl
                    ? lang === 'zh'
                      ? '我的头像'
                      : 'My Avatar'
                    : verificationStatus === 'pending_review'
                      ? lang === 'zh'
                        ? '审核中'
                        : 'Pending'
                      : verificationStatus === 'rejected'
                        ? lang === 'zh'
                          ? '需重传'
                          : 'Retry'
                        : lang === 'zh'
                          ? '上传头像'
                          : 'Avatar'}
              </span>
            </button>
          )}

          {userEmail || telegramAccount ? (
            <button
              type="button"
              onClick={onSignOut}
              title={telegramAccount ?? userEmail ?? ''}
              className="py-1 text-[12.5px] font-medium text-[#171614] hover:text-[#8A7452] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loginProvider === 'google' && (
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
              )}
              {telegramAccount && <TelegramLogo size="xs" />}
              <span className="max-w-[110px] truncate hidden sm:inline">
                {telegramAccount ?? userEmail ?? t('nav.signOut')}
              </span>
              <span className="sm:hidden">{t('nav.signOut')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="py-1 text-[13px] font-semibold text-[#171614] hover:text-[#8A7452] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('nav.login')}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Unified Clean Editorial Navigation Strip */}
      <nav
        aria-label="Mobile page navigation"
        style={headerBg ? { backgroundColor: headerBg } : undefined}
        className="md:hidden border-t border-[#E6E1D8]/70 bg-[#F8F7F4] transition-colors duration-700"
      >
        <div className="px-4 h-10 flex items-center gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={onOpenSportsLive}
            className="h-6.5 px-2.5 rounded-md bg-[#EFE5D2] text-[#4A3B24] text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#C85A32] animate-pulse" />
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
                className={`relative h-full text-[13px] whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1 cursor-pointer ${
                  isActive
                    ? item.page === 'cinema'
                      ? 'text-[#6E5632] font-semibold'
                      : 'text-[#171614] font-semibold'
                    : 'text-[#6B655D] font-medium'
                }`}
              >
                <span>{item.label}</span>
                {hasGreenUnread ? (
                  <span className="min-w-[15px] h-[15px] px-1 rounded-full bg-[#10B981] text-white font-mono-tabular text-[9.5px] font-bold inline-flex items-center justify-center">
                    {item.greenBadge! > 9 ? '9+' : item.greenBadge}
                  </span>
                ) : (
                  item.badge !== undefined &&
                  item.badge > 0 && (
                    <span className="font-mono-tabular text-[10.5px] text-[#8A7452]">
                      {item.badge}
                    </span>
                  )
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full ${
                      item.page === 'cinema' ? 'bg-[#C5AE87]' : 'bg-[#8A7452]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
