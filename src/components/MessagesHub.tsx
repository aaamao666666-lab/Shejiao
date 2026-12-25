import { ArrowRight, Bookmark, CalendarCheck, Lock, MessageSquare } from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { profileJob, type CompanionProfile } from '../catalog/profiles';
import type { AppPage, ChatThread, SavedOrder } from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { getWabotChatAttrs, useCompanionOverrides, useCompanions } from '../lib/companionOverrides';
import { getSupportHandleForEntry, useSiteSupportConfig } from '../lib/siteSupport';

interface MessagesHubProps {
  lang: Lang;
  savedIds: string[];
  chatThreads: Record<string, ChatThread>;
  exclusiveCompanionId: string | null;
  unlockedCompanionIds?: string[];
  maxChatCompanions?: number;
  vipUnlimited?: boolean;
  isAdminApproved?: boolean;
  lastOrder: SavedOrder | null;
  onSelectProfile: (profile: CompanionProfile) => void;
  onStartChat: (profile: CompanionProfile) => void;
  onToggleSave: (id: string) => void;
  onNavigate: (page: AppPage) => void;
}

const GATE_LIMIT = 5;

export function MessagesHub({
  lang,
  savedIds,
  chatThreads,
  exclusiveCompanionId,
  unlockedCompanionIds = [],
  maxChatCompanions = 1,
  vipUnlimited = false,
  isAdminApproved = false,
  lastOrder,
  onSelectProfile,
  onStartChat,
  onToggleSave,
  onNavigate,
}: MessagesHubProps) {
  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(lang, k, vars);
  const companions = useCompanions();
  const overrides = useCompanionOverrides();
  const supportConfig = useSiteSupportConfig();
  const chatSupportHandle = getSupportHandleForEntry(supportConfig, 'chat');

  const safeMax = Math.max(1, maxChatCompanions);
  const activeProfileIds =
    unlockedCompanionIds.length > 0
      ? unlockedCompanionIds
      : exclusiveCompanionId
        ? [exclusiveCompanionId]
        : Object.keys(chatThreads)
            .sort((a, b) => (chatThreads[b]?.updatedAt ?? 0) - (chatThreads[a]?.updatedAt ?? 0))
            .slice(0, 1);
  const featuredIds = companions.filter((p) => p.featured).map((p) => p.id);
  const inboxIds = Array.from(new Set([...activeProfileIds, ...featuredIds])).slice(0, 8);
  const inboxProfiles = inboxIds
    .map((id) => companions.find((p) => p.id === id))
    .filter((p): p is CompanionProfile => Boolean(p));

  const savedProfiles = companions.filter((p) => savedIds.includes(p.id));
  const lockedProfile = exclusiveCompanionId
    ? companions.find((p) => p.id === exclusiveCompanionId) ?? null
    : null;

  return (
    <section className="py-8 sm:py-12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        {/* Page header */}
        <div className="max-w-2xl mb-8">
          <p className="text-[12px] font-medium tracking-[0.14em] text-[#8A7452]">
            {t('msg.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-[32px] sm:text-[40px] font-medium leading-[1.1] text-[#171614] text-balance">
            {t('msg.title')}
          </h1>
          <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#4D4943]">
            {t('msg.sub')}
          </p>
        </div>

        {/* VIP Quota & 1-on-1 Exclusive Policy Notice */}
        {!vipUnlimited && (
          <div className="mb-6 p-4 rounded-2xl bg-[#F4EFE6] border border-[#8A7452]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13px] font-medium text-[#171614] leading-relaxed">
              <Lock className="w-3.5 h-3.5 text-[#8A7452] inline mr-1.5 -mt-0.5" />
              {lockedProfile
                ? safeMax === 1
                  ? lang === 'zh'
                    ? `当前仅限 1 对 1 与 ${lockedProfile.name} 对话（${activeProfileIds.length}/${safeMax}）。如需与其他人物继续聊天，请联系客服 ${chatSupportHandle} 申请 VIP 免费认证。`
                    : t('excl.banner', { name: lockedProfile.name })
                  : lang === 'zh'
                    ? `后台已为您开放最多 ${safeMax} 位聊天名额（当前已用 ${activeProfileIds.length}/${safeMax}）。如需增加上限请联系客服 ${chatSupportHandle}。`
                    : `VIP limit: ${activeProfileIds.length} / ${safeMax} companions unlocked.`
                : t('excl.desc')}
            </p>
            {lockedProfile && (
              <button
                type="button"
                {...getWabotChatAttrs(lockedProfile, overrides)}
                onClick={() => onStartChat(lockedProfile)}
                className="h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('excl.openChat')}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left 7 cols: Active Conversations Inbox */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6E1D8] overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E6E1D8] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#171614]">
                {t('msg.inboxTitle')}
              </h2>
              <span className="font-mono-tabular text-[12px] text-[#8A7452] font-semibold">
                {vipUnlimited
                  ? lang === 'zh'
                    ? 'VIP · 不限对象'
                    : 'VIP · Unlimited'
                  : `${activeProfileIds.length} / ${safeMax}`}
              </span>
            </div>

            <div className="divide-y divide-[#EFECE6]">
              {inboxProfiles.map((profile) => {
                const thread = chatThreads[profile.id];
                const lastMessage =
                  thread?.messages[thread.messages.length - 1]?.text ??
                  (lang === 'zh'
                    ? '系统双人对话窗已就绪 · 找另一半聊天需通过客服对接认证'
                    : 'System conversation ready · Concierge verification required for chat');
                const userCount = thread?.userCount ?? 0;
                const remaining = Math.max(0, GATE_LIMIT - userCount);

                return (
                  <div
                    key={profile.id}
                    className="p-4 sm:px-6 sm:py-4.5 flex items-center gap-4 hover:bg-[#F8F7F4]/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProfile(profile)}
                      className="w-14 h-16 rounded-xl overflow-hidden bg-[#EAE5DC] shrink-0 cursor-pointer"
                    >
                      <EditorialPortrait profile={profile} className="w-full h-full" />
                    </button>

                    <div
                      {...getWabotChatAttrs(profile, overrides)}
                      onClick={() => onStartChat(profile)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onStartChat(profile);
                        }
                      }}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-[21px] font-medium leading-tight text-[#171614] truncate">
                          {profile.name}
                        </h3>
                        <span className="text-[11.5px] text-[#7C766D] whitespace-nowrap shrink-0">
                          {profile.city}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-[#4D4943] truncate">
                        {lastMessage}
                      </p>
                      <p className="mt-1 text-[11.5px] font-medium text-[#8A7452] tabular-nums">
                        {thread
                          ? remaining === 0
                            ? t('msg.unlocked')
                            : t('msg.turnsLeft', { n: remaining })
                          : profileJob(profile, lang)}
                      </p>
                    </div>

                    {(() => {
                      const isUnlockedSlot = vipUnlimited || activeProfileIds.includes(profile.id);
                      const hasFreeSlot = vipUnlimited || activeProfileIds.length < safeMax;
                      const isBlocked = !isUnlockedSlot && !hasFreeSlot;
                      return (
                        <button
                          type="button"
                          {...getWabotChatAttrs(profile, overrides)}
                          onClick={() => onStartChat(profile)}
                          className={`h-9 px-3.5 rounded-lg text-[12.5px] font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                            isUnlockedSlot && !vipUnlimited
                              ? 'bg-[#8A7452] text-white hover:bg-[#766242]'
                              : isBlocked
                                ? 'bg-[#EFECE6] text-[#4D4943] hover:bg-[#E6E1D8]'
                                : 'bg-[#171614] text-white hover:bg-[#2E2C28]'
                          }`}
                        >
                          {isBlocked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <MessageSquare className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">
                            {isUnlockedSlot && !vipUnlimited
                              ? isAdminApproved
                                ? lang === 'zh'
                                  ? '已解锁继续聊'
                                  : 'Unlocked Chat'
                                : t('excl.cardActive')
                              : isBlocked
                                ? lang === 'zh'
                                  ? 'VIP 认证解锁'
                                  : 'VIP Unlock'
                                : thread
                                  ? t('msg.resume')
                                  : t('msg.startChat')}
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 cols: Saved Companions & Confirmed Booking Status */}
          <div className="lg:col-span-5 space-y-6">
            {/* Saved Companions */}
            <div className="bg-white rounded-2xl border border-[#E6E1D8] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-semibold text-[#171614]">
                  {t('msg.savedTitle')} ({savedProfiles.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="text-[12.5px] font-semibold text-[#8A7452] hover:text-[#171614] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{t('msg.browseBtn')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {savedProfiles.length === 0 ? (
                <div className="py-7 px-4 text-center rounded-xl bg-[#F8F7F4] border border-dashed border-[#D7D1C6]">
                  <p className="text-[13px] text-[#7C766D]">{t('msg.savedEmpty')}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('discover')}
                    className="mt-3.5 h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
                  >
                    {t('msg.browseBtn')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {savedProfiles.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] flex items-center gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProfile(p)}
                        className="w-12 h-14 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                      >
                        <EditorialPortrait profile={p} compact className="w-full h-full" />
                      </button>
                      <div
                        onClick={() => onSelectProfile(p)}
                        className="min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-[14px] font-semibold text-[#171614] truncate">
                          {p.name}
                        </p>
                        <p className="text-[12px] text-[#7C766D] truncate">
                          {p.city}, {p.state}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSave(p.id)}
                        aria-label={t('disc.saved')}
                        className="w-8 h-8 rounded-lg border border-[#E6E1D8] bg-white text-[#171614] flex items-center justify-center hover:border-[#171614] cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" fill="currentColor" />
                      </button>
                      <button
                        type="button"
                        {...getWabotChatAttrs(p, overrides)}
                        onClick={() => onStartChat(p)}
                        className="h-8 px-3 rounded-lg bg-[#171614] text-white text-[12px] font-semibold cursor-pointer"
                      >
                        {t('msg.startChat')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Confirmed Bookings Card */}
            <div className="bg-white rounded-2xl border border-[#E6E1D8] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-semibold text-[#171614]">
                  {t('msg.ordersTitle')}
                </h2>
                <CalendarCheck className="w-4 h-4 text-[#8A7452]" />
              </div>

              {lastOrder ? (
                <div className="p-4 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/35 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono-tabular text-[13.5px] font-semibold text-[#171614]">
                      {lastOrder.orderNo}
                    </p>
                    {lastOrder.discountLabel && (
                      <span className="text-[11px] font-semibold text-[#8A7452]">
                        {lastOrder.discountLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#4D4943]">
                    {lastOrder.city} · {lastOrder.meetingTime}
                  </p>
                  <p className="text-[12.5px] font-medium text-[#8A7452] tabular-nums">
                    {lastOrder.amount}
                    {lastOrder.items && lastOrder.items.length > 0
                      ? ` · ${lastOrder.items.reduce((s, i) => s + i.qty, 0)} ${lang === 'zh' ? '项行程/礼物' : 'items'}`
                      : ''}
                  </p>
                  {lastOrder.telegramHandle && (
                    <p className="pt-1 text-[11.5px] text-[#4D4943]">
                      {t('travel.tgLabel')}:{' '}
                      <span className="font-mono-tabular font-semibold text-[#171614]">
                        {lastOrder.telegramHandle}
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#F8F7F4] border border-[#EFECE6]">
                  <p className="text-[13px] text-[#7C766D]">{t('msg.noOrders')}</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('booking')}
                    className="mt-3 h-9 px-4 rounded-lg border border-[#171614] text-[12.5px] font-semibold text-[#171614] hover:bg-[#171614] hover:text-white transition-colors cursor-pointer"
                  >
                    {t('msg.bookBtn')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
