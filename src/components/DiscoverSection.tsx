import { useMemo, useState } from 'react';
import { Bookmark, Lock, MessageSquare, SlidersHorizontal, X } from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import {
  FILTER_INTERESTS,
  profileJob,
  profileTags,
  type CompanionProfile,
} from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { getWabotChatAttrs, useCompanionOverrides, useCompanions } from '../lib/companionOverrides';
import { getSupportHandleForEntry, useSiteSupportConfig } from '../lib/siteSupport';

interface DiscoverSectionProps {
  lang: Lang;
  savedIds: string[];
  exclusiveCompanionId: string | null;
  unlockedCompanionIds?: string[];
  maxChatCompanions?: number;
  vipUnlimited?: boolean;
  isAdminApproved?: boolean;
  onToggleSave: (id: string) => void;
  onViewProfile: (profile: CompanionProfile) => void;
  onStartChat: (profile: CompanionProfile) => void;
}

interface FilterState {
  state: string;
  interests: string[];
}

export function DiscoverSection({
  lang,
  savedIds,
  exclusiveCompanionId,
  unlockedCompanionIds = [],
  maxChatCompanions = 1,
  vipUnlimited = false,
  isAdminApproved = false,
  onToggleSave,
  onViewProfile,
  onStartChat,
}: DiscoverSectionProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [applied, setApplied] = useState<FilterState>({
    state: '',
    interests: [],
  });
  const [draft, setDraft] = useState<FilterState>(applied);
  const companions = useCompanions();
  const overrides = useCompanionOverrides();
  const supportConfig = useSiteSupportConfig();
  const chatSupportHandle = getSupportHandleForEntry(supportConfig, 'chat');

  const availableStates = useMemo(
    () => Array.from(new Set(companions.map((p) => p.state).filter(Boolean))),
    [companions]
  );

  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);

  const activeFilterCount =
    (applied.state ? 1 : 0) + applied.interests.length + (savedOnly ? 1 : 0);

  const filteredProfiles = useMemo(() => {
    const hasCustomFilters =
      Boolean(applied.state) || applied.interests.length > 0 || savedOnly;

    const pool = hasCustomFilters || showAll ? companions : companions.filter((p) => p.featured);

    return pool.filter((p) => {
      if (savedOnly && !savedIds.includes(p.id)) return false;
      if (applied.state && p.state !== applied.state) return false;
      if (applied.interests.length > 0) {
        const tagText = [...p.tags, ...p.tagsZh].join(' ').toLowerCase();
        const matchesAny = applied.interests.some((interest) =>
          tagText.includes(interest.toLowerCase())
        );
        if (!matchesAny) return false;
      }
      return true;
    });
  }, [applied, companions, savedIds, savedOnly, showAll]);

  const openDrawer = () => {
    setDraft(applied);
    setDrawerOpen(true);
  };

  const resetAll = () => {
    const empty: FilterState = { state: '', interests: [] };
    setApplied(empty);
    setDraft(empty);
    setSavedOnly(false);
  };

  const toggleDraftInterest = (key: string) => {
    setDraft((prev) => ({
      ...prev,
      interests: prev.interests.includes(key)
        ? prev.interests.filter((x) => x !== key)
        : [...prev.interests, key],
    }));
  };

  return (
    <section id="discover" className="py-8 sm:py-12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        {/* Section header & clean filter bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
          <div className="max-w-xl">
            <p className="text-[12.5px] font-medium tracking-[0.14em] text-[#8A7452]">
              {t('disc.eyebrow')}
            </p>
            <h2 className="mt-2.5 font-display text-[32px] sm:text-[40px] font-medium leading-[1.12] text-[#171614] text-balance">
              {t('disc.title')}
            </h2>
            <p className="mt-3 text-[15px] leading-[1.65] text-[#4D4943]">
              {t('disc.sub')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label={t('filter.state')}
              value={applied.state}
              onChange={(e) =>
                setApplied((prev) => ({ ...prev, state: e.target.value }))
              }
              className="h-10 px-3.5 rounded-lg border border-[#E6E1D8] bg-white text-[13.5px] font-medium text-[#171614] focus:outline-none focus:border-[#171614] cursor-pointer"
            >
              <option value="">{t('disc.allCities')}</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                savedOnly
                  ? 'bg-[#171614] border-[#171614] text-white'
                  : 'bg-white border-[#E6E1D8] text-[#4D4943] hover:border-[#171614] hover:text-[#171614]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>
                {t('disc.savedOnly')}
                {savedIds.length > 0 ? ` (${savedIds.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={openDrawer}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-[#E6E1D8] bg-white text-[13.5px] font-medium text-[#171614] hover:border-[#171614] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {t('disc.filter')}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Active Companion Quota / 1-on-1 Policy Banner */}
        {!vipUnlimited && (exclusiveCompanionId || unlockedCompanionIds.length > 0) && (() => {
          const activeIds =
            unlockedCompanionIds.length > 0
              ? unlockedCompanionIds
              : exclusiveCompanionId
                ? [exclusiveCompanionId]
                : [];
          const primaryId = activeIds[0] ?? exclusiveCompanionId;
          const lockedProfile = primaryId ? companions.find((p) => p.id === primaryId) : null;
          if (!lockedProfile) return null;
          const safeMax = Math.max(1, maxChatCompanions);
          return (
            <div className="mb-7 p-4 rounded-2xl bg-[#F4EFE6] border border-[#8A7452]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-11 rounded-lg overflow-hidden shrink-0 border border-[#E6E1D8]">
                  <EditorialPortrait profile={lockedProfile} compact className="w-full h-full" />
                </div>
                <p className="text-[13px] font-medium text-[#171614] leading-snug">
                  <Lock className="w-3.5 h-3.5 text-[#8A7452] inline mr-1.5 -mt-0.5" />
                  {safeMax === 1
                    ? lang === 'zh'
                      ? `${isAdminApproved ? '1 对 1 认证已解锁' : '当前 1 对 1 对话'}（${lockedProfile.name} · 1/1）。如需与其他人物聊天，请联系客服 ${chatSupportHandle} 申请 VIP 免费认证。`
                      : t('excl.banner', { name: lockedProfile.name })
                    : lang === 'zh'
                      ? `VIP 聊天名额：当前已解锁 ${activeIds.length} / ${safeMax} 位人物（${activeIds.map((id) => companions.find((p) => p.id === id)?.firstName || id).join('、')}）。如需增加人数，请联系客服 ${chatSupportHandle}。`
                      : `VIP Quota: ${activeIds.length} / ${safeMax} companions unlocked. Contact ${chatSupportHandle} to expand.`}
                </p>
              </div>
              <button
                type="button"
                {...getWabotChatAttrs(lockedProfile, overrides)}
                onClick={() => onStartChat(lockedProfile)}
                className="h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#B5A17E]" />
                <span>{t('excl.openChat')}</span>
              </button>
            </div>
          );
        })()}

        {/* Companion grid */}
        {filteredProfiles.length === 0 ? (
          <div className="py-16 px-6 text-center rounded-2xl border border-dashed border-[#D7D1C6] bg-white/60">
            <p className="text-[15px] text-[#4D4943]">{t('disc.empty')}</p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 h-10 px-5 rounded-lg bg-[#171614] text-white text-[13.5px] font-medium hover:bg-[#2E2C28] transition-colors cursor-pointer"
            >
              {t('disc.clearFilters')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProfiles.map((profile) => {
              const isSaved = savedIds.includes(profile.id);
              const tags = profileTags(profile, lang).slice(0, 3);

              return (
                <article
                  key={profile.id}
                  className="group flex flex-col bg-white rounded-2xl border border-[#E6E1D8] overflow-hidden transition-transform duration-300 hover:-translate-y-1"
                >
                  {/* Editorial 3:4 portrait frame */}
                  <div
                    onClick={() => onViewProfile(profile)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onViewProfile(profile);
                      }
                    }}
                    className="relative aspect-[4/4.8] overflow-hidden bg-[#ECE7DE] cursor-pointer"
                  >
                    <EditorialPortrait
                      profile={profile}
                      className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />

                    {/* Subtle save bookmark affordance */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSave(profile.id);
                      }}
                      aria-label={isSaved ? t('disc.saved') : t('disc.save')}
                      className={`absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[#171614] text-white'
                          : 'bg-white/85 text-[#171614] hover:bg-white'
                      }`}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={isSaved ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  {/* Clean unboxed editorial metadata */}
                  <div className="p-5 sm:p-6 flex flex-col flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3
                        onClick={() => onViewProfile(profile)}
                        className="font-display text-[24px] font-medium leading-tight text-[#171614] cursor-pointer hover:text-[#8A7452] transition-colors"
                      >
                        {profile.name}
                      </h3>
                      <span className="text-[12.5px] text-[#7C766D] whitespace-nowrap">
                        {profile.city}, {profile.state}
                      </span>
                    </div>

                    <p className="mt-1 text-[13.5px] font-medium text-[#4D4943]">
                      {profileJob(profile, lang)}
                    </p>

                    <p className="mt-2.5 text-[12.5px] text-[#7C766D] leading-relaxed">
                      {tags.join(' · ')}
                    </p>

                    <div className="mt-5 pt-4 border-t border-[#EFECE6] grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => onViewProfile(profile)}
                        className="h-10 px-3 rounded-lg border border-[#E6E1D8] text-[13px] font-semibold text-[#171614] hover:border-[#171614] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {t('disc.view')}
                      </button>
                      {(() => {
                        const activeIds =
                          unlockedCompanionIds.length > 0
                            ? unlockedCompanionIds
                            : exclusiveCompanionId
                              ? [exclusiveCompanionId]
                              : [];
                        const safeMax = Math.max(1, maxChatCompanions);
                        const isUnlockedSlot = vipUnlimited || activeIds.includes(profile.id);
                        const hasFreeSlot = vipUnlimited || activeIds.length < safeMax;
                        const isBlockedByOther = !isUnlockedSlot && !hasFreeSlot;
                        const isActiveInSingleMode =
                          !vipUnlimited && activeIds.includes(profile.id);
                        return (
                          <button
                            type="button"
                            {...getWabotChatAttrs(profile, overrides)}
                            onClick={() => onStartChat(profile)}
                            className={`h-10 px-3 rounded-lg text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              isActiveInSingleMode
                                ? 'bg-[#8A7452] text-white hover:bg-[#766242]'
                                : isBlockedByOther
                                  ? 'bg-[#EFECE6] text-[#4D4943] hover:bg-[#E6E1D8]'
                                  : 'bg-[#171614] text-white hover:bg-[#2E2C28]'
                            }`}
                          >
                            {isBlockedByOther && <Lock className="w-3.5 h-3.5 shrink-0" />}
                            <span>
                              {isActiveInSingleMode
                                ? isAdminApproved
                                  ? lang === 'zh'
                                    ? '已解锁继续聊'
                                    : 'Unlocked Chat'
                                  : t('excl.cardActive')
                                : isBlockedByOther
                                  ? lang === 'zh'
                                    ? 'VIP 认证解锁'
                                    : 'VIP Unlock'
                                  : t('disc.chat')}
                            </span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Directory footer row: expand all 11 or collapse back to 6 */}
        {activeFilterCount === 0 && (
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-[#E6E1D8]">
            <p className="text-[13px] text-[#7C766D] tabular-nums">
              {t('disc.showing', {
                count: filteredProfiles.length,
                total: companions.length,
              })}
            </p>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="h-10 px-5 rounded-lg border border-[#D7D1C6] bg-white text-[13.5px] font-semibold text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
            >
              {showAll ? t('disc.showFeatured') : t('disc.showAll')}
            </button>
          </div>
        )}
      </div>

      {/* Slide-over Filter Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-[#171614]/45 backdrop-blur-xs"
            aria-hidden="true"
          />
          <aside
            aria-label={t('filter.title')}
            className="relative z-10 w-full max-w-[400px] h-full bg-white flex flex-col animate-drawer-in border-l border-[#E6E1D8]"
          >
            <div className="px-6 py-5 border-b border-[#E6E1D8] flex items-center justify-between">
              <h3 className="font-display text-[24px] font-medium text-[#171614]">
                {t('filter.title')}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#7C766D] hover:text-[#171614] hover:bg-[#F8F7F4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
              {/* Unified Member Circle (35-45, age omitted on cards) */}
              <div>
                <p className="text-[12px] font-semibold tracking-wider text-[#7C766D] mb-2">
                  {t('filter.age')}
                </p>
                <div className="p-3.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] font-medium text-[#4D4943]">
                  {t('filter.cohortVal')}
                </div>
              </div>

              {/* State */}
              <div>
                <label
                  htmlFor="drawerState"
                  className="block text-[12px] font-semibold tracking-wider text-[#7C766D] mb-3"
                >
                  {t('filter.state')}
                </label>
                <select
                  id="drawerState"
                  value={draft.state}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, state: e.target.value }))
                  }
                  className="w-full h-11 px-3.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[14px] text-[#171614] focus:outline-none focus:border-[#171614]"
                >
                  <option value="">{t('filter.any')}</option>
                  {availableStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Shared Interests */}
              <div>
                <p className="text-[12px] font-semibold tracking-wider text-[#7C766D] mb-3">
                  {t('filter.purpose')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {FILTER_INTERESTS.map((item) => {
                    const active = draft.interests.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleDraftInterest(item.key)}
                        className={`h-9 px-3.5 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#171614] border-[#171614] text-white'
                            : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                        }`}
                      >
                        {lang === 'zh' ? item.zh : item.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E6E1D8] grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  const empty: FilterState = { state: '', interests: [] };
                  setDraft(empty);
                  setApplied(empty);
                  setSavedOnly(false);
                }}
                className="h-11 rounded-lg border border-[#E6E1D8] text-[14px] font-semibold text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
              >
                {t('filter.reset')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setApplied(draft);
                  setDrawerOpen(false);
                }}
                className="h-11 rounded-lg bg-[#171614] text-white text-[14px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
              >
                {t('filter.apply')}
              </button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
