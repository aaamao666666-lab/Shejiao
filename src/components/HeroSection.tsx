import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  MessageSquare,
  Mic,
  Sprout,
  Tv,
  Users,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { profileJob, type CompanionProfile } from '../catalog/profiles';
import type { AppPage, EntertainmentTab } from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { YouTubeLogo } from './BrandLogos';
import { LuxuryChristmasTreeSvg } from './ChristmasOrnaments';
import { getWabotChatAttrs, useCompanionOverrides, useCompanions } from '../lib/companionOverrides';

interface HeroSectionProps {
  lang: Lang;
  savedCount: number;
  threadCount: number;
  christmasMode?: boolean;
  onSelectProfile: (profile: CompanionProfile) => void;
  onStartChat: (profile: CompanionProfile) => void;
  onNavigate: (page: AppPage) => void;
  onNavigateLounge?: (tab: EntertainmentTab) => void;
}

const CAROUSEL_INTERVAL_MS = 4200;

export function HeroSection({
  lang,
  savedCount,
  threadCount,
  christmasMode = false,
  onSelectProfile,
  onStartChat,
  onNavigate,
  onNavigateLounge,
}: HeroSectionProps) {
  const companions = useCompanions();
  const featuredList = companions.filter((p) => p.featured);
  const featured = (featuredList.length > 0 ? featuredList : companions).slice(0, 8);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const overrides = useCompanionOverrides();
  const current = featured[activeIndex] ?? featured[0];

  useEffect(() => {
    if (paused || featured.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % featured.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused, featured.length]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + featured.length) % featured.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % featured.length);
  };

  const t = (k: string) => translate(lang, k);

  const portalCards: Array<{
    key: string;
    page: AppPage;
    loungeTab?: EntertainmentTab;
    title: string;
    sub: string;
    icon: typeof Users;
    badge?: string;
  }> = [
    {
      key: 'discover',
      page: 'discover',
      title: t('hero.portal.discTitle'),
      sub: t('hero.portal.discSub'),
      icon: Users,
    },
    {
      key: 'travel',
      page: 'travel',
      title: t('hero.portal.travelTitle'),
      sub: t('hero.portal.travelSub'),
      icon: Compass,
    },
    {
      key: 'ktv',
      page: 'lounge',
      loungeTab: 'ktv',
      title: t('hero.portal.ktvTitle'),
      sub: t('hero.portal.ktvSub'),
      icon: Mic,
    },
    {
      key: 'farm',
      page: 'lounge',
      loungeTab: 'farm',
      title: t('hero.portal.farmTitle'),
      sub: t('hero.portal.farmSub'),
      icon: Sprout,
    },
    {
      key: 'messages',
      page: 'messages',
      title: t('hero.portal.msgTitle'),
      sub: t('hero.portal.msgSub'),
      icon: MessageSquare,
      badge:
        threadCount > 0 || savedCount > 0
          ? `${threadCount + savedCount}`
          : undefined,
    },
    {
      key: 'booking',
      page: 'booking',
      title: t('hero.portal.bookTitle'),
      sub: t('hero.portal.bookSub'),
      icon: CalendarCheck,
    },
    {
      key: 'cinema',
      page: 'cinema',
      title: t('hero.portal.cinemaTitle'),
      sub: t('hero.portal.cinemaSub'),
      icon: Tv,
    },
  ];

  return (
    <section className="pt-4 pb-10 sm:pt-8 sm:pb-12 lg:pt-10 lg:pb-14">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        {/* Main Asymmetric Split: Mobile shows Portrait Card FIRST above the fold */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          {/* Portrait Showcase Carousel (First on Mobile, Right on Desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-5 flex flex-col">
            <div
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onTouchStart={(e) => {
                setPaused(true);
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartX.current;
                const endX = e.changedTouches[0]?.clientX ?? null;
                if (startX !== null && endX !== null) {
                  const diff = endX - startX;
                  if (diff > 45) goPrev();
                  else if (diff < -45) goNext();
                }
                touchStartX.current = null;
                setPaused(false);
              }}
              className="relative w-full h-[350px] sm:h-[430px] lg:h-full lg:min-h-[480px] rounded-2xl overflow-hidden bg-[#EAE5DC] border border-[#E6E1D8]"
            >
              <div
                key={current.id}
                onClick={() => onSelectProfile(current)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectProfile(current);
                  }
                }}
                className="w-full h-full cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A7452] animate-portrait-fade"
              >
                <EditorialPortrait
                  profile={current}
                  className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15"
                />
              </div>

              {/* Top-left subtle portrait index & carousel switcher */}
              <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-md bg-black/45 backdrop-blur-md text-[11px] font-mono-tabular text-white/95 whitespace-nowrap">
                  0{activeIndex + 1} / 0{featured.length} · {current.city}
                </span>

                <div
                  className="flex items-center gap-1 bg-black/45 backdrop-blur-md p-1 rounded-lg"
                  role="tablist"
                  aria-label={t('hero.featuredLabel')}
                >
                  {featured.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === activeIndex}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-6 px-2 rounded font-mono-tabular text-[11px] transition-colors cursor-pointer ${
                        idx === activeIndex
                          ? 'bg-white text-[#171614] font-semibold'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              {/* Left / Right quick carousel controls */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 backdrop-blur-md text-white/90 hover:bg-black/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 backdrop-blur-md text-white/90 hover:bg-black/60 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Carousel indicator bars above caption */}
              <div className="absolute inset-x-4 bottom-[74px] sm:bottom-[84px] flex items-center gap-1.5 pointer-events-none">
                {featured.map((item, idx) => (
                  <span
                    key={item.id}
                    className={`h-0.5 flex-1 rounded-full transition-colors duration-300 ${
                      idx === activeIndex ? 'bg-white' : 'bg-white/30'
                    }`}
                  />
                ))}
              </div>

              {/* Bottom caption + direct actions */}
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-3 text-white">
                <div
                  onClick={() => onSelectProfile(current)}
                  className="cursor-pointer min-w-0 flex-1"
                >
                  <h2 className="font-display text-[26px] sm:text-[30px] font-medium leading-tight truncate">
                    {current.name}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-white/85 truncate">
                    {profileJob(current, lang)} · {current.state}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectProfile(current)}
                    className="h-9 px-3 rounded-lg bg-white/15 backdrop-blur-md border border-white/25 text-[12.5px] font-medium text-white hover:bg-white hover:text-[#171614] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {t('hero.viewProfile')}
                  </button>
                  <button
                    type="button"
                    {...getWabotChatAttrs(current, overrides)}
                    onClick={() => onStartChat(current)}
                    className="h-9 px-3.5 rounded-lg bg-white text-[#171614] text-[12.5px] font-semibold hover:bg-[#F1EFEA] transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                  >
                    <span>{t('disc.chat')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Editorial Proposition + Direct Page Entry Portals (Second on Mobile, Left on Desktop) */}
          <div className="order-2 lg:order-1 lg:col-span-7 flex flex-col justify-between">
            <div>
              {christmasMode && (
                <div className="mb-3.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F3D2E] via-[#154D3B] to-[#1A3B34] border border-[#D4B475]/45 text-white flex items-center justify-between gap-3 shadow-[0_10px_28px_rgba(15,61,46,0.18)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <LuxuryChristmasTreeSvg className="w-7 h-8 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold tracking-wide text-[#FDE68A] truncate">
                        {lang === 'zh'
                          ? 'Merry Christmas · 圣诞雪季限定礼遇'
                          : 'Merry Christmas · Winter Snow Edition'}
                      </p>
                      <p className="text-[11px] text-white/80 truncate">
                        {lang === 'zh'
                          ? '全站切换圣诞松绿金辉主题 · 聊天赠送解锁圣诞老人限定礼盒'
                          : 'Holiday pine & gold atmosphere · Santa Claus gift box edition unlocked in chat'}
                      </p>
                    </div>
                  </div>
                  <LuxuryChristmasTreeSvg className="w-6 h-7 shrink-0 opacity-85 hidden sm:block" />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-medium tracking-[0.14em] text-[#8A7452]">
                  {t('hero.eyebrow')}
                </p>
                <div className="hidden sm:flex items-center gap-2 text-[12px] text-[#7C766D]">
                  <span>{t('hero.trust1')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t('hero.trust2')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t('hero.trust3')}</span>
                </div>
              </div>

              <h1 className="mt-2.5 sm:mt-4 font-display text-[clamp(2rem,4.4vw,3.5rem)] font-medium leading-[1.06] tracking-[-0.02em] text-[#171614] text-balance">
                {t('hero.titleA')}{' '}
                <span className="italic font-normal text-[#8A7452]">
                  {t('hero.titleB')}
                </span>
              </h1>

              <p className="mt-3 text-[14.5px] sm:text-[15.5px] leading-[1.6] text-[#4D4943] max-w-[48ch]">
                {t('hero.lede')}
              </p>
            </div>

            {/* Direct 2x2 Page Navigation Portals — No Scrolling Needed */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12px] font-semibold tracking-wider text-[#7C766D]">
                  {t('hero.portalsTitle')}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="text-[12.5px] font-semibold text-[#171614] hover:text-[#8A7452] inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>{t('hero.browse')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {portalCards.map((card, idx) => {
                  const Icon = card.icon;
                  const isWide = idx === portalCards.length - 1;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => {
                        if (card.loungeTab && onNavigateLounge) {
                          onNavigateLounge(card.loungeTab);
                        } else {
                          onNavigate(card.page);
                        }
                      }}
                      className={`group text-left p-4 rounded-xl border transition-all duration-200 flex items-start justify-between gap-3 cursor-pointer ${
                        isWide
                          ? 'sm:col-span-2 bg-[#171614] border-[#171614] text-white hover:bg-[#2E2C28]'
                          : 'bg-white border-[#E6E1D8] hover:border-[#171614]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {card.page === 'cinema' ? (
                            <YouTubeLogo size="sm" />
                          ) : (
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isWide ? 'text-[#B5A17E]' : 'text-[#8A7452]'
                              }`}
                            />
                          )}
                          <span
                            className={`text-[14.5px] font-semibold truncate ${
                              isWide ? 'text-white' : 'text-[#171614]'
                            }`}
                          >
                            {card.title}
                          </span>
                          {card.page === 'cinema' && (
                            <span className="text-[11px] font-semibold tracking-wide text-white/75">
                              YouTube Official
                            </span>
                          )}
                          {card.badge && (
                            <span className="font-mono-tabular text-[11px] font-semibold text-[#8A7452]">
                              ({card.badge})
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-1 text-[12.5px] leading-snug line-clamp-2 ${
                            isWide ? 'text-white/75' : 'text-[#7C766D]'
                          }`}
                        >
                          {card.sub}
                        </p>
                      </div>
                      <ArrowUpRight
                        className={`w-4 h-4 transition-transform shrink-0 mt-0.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                          isWide ? 'text-white/70 group-hover:text-white' : 'text-[#7C766D] group-hover:text-[#171614]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Instant Horizontal Companion Strip Directly Below Split */}
        <div className="mt-7 pt-6 border-t border-[#E6E1D8]">
          <div className="flex items-center justify-between gap-4 mb-3.5">
            <span className="text-[12.5px] font-semibold text-[#4D4943]">
              {t('hero.stripTitle')}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="text-[12.5px] font-semibold text-[#8A7452] hover:text-[#171614] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{t('hero.seeAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3.5">
            {featured.map((member, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    onSelectProfile(member);
                  }}
                  className={`group text-left p-2 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#8A7452]'
                      : 'bg-white/75 border-[#E6E1D8] hover:border-[#171614]'
                  }`}
                >
                  <div className="aspect-[4/4.4] rounded-lg overflow-hidden bg-[#EAE5DC]">
                    <EditorialPortrait
                      profile={member}
                      className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="mt-2 px-0.5">
                    <p className="text-[13px] font-semibold text-[#171614] truncate">
                      {member.firstName}
                    </p>
                    <p className="text-[11px] text-[#7C766D] truncate">
                      {member.city}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
