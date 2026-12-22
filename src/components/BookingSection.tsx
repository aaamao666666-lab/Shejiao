import { useEffect, useState } from 'react';
import { Check, Copy, Lock, Send, ShieldCheck, Users } from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { PROFILES, profileJob } from '../catalog/profiles';
import type { SavedOrder } from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { TelegramLogo } from './BrandLogos';
import { getOrCreateClientId } from '../lib/clientTelemetry';

interface BookingSectionProps {
  lang: Lang;
  lastOrder: SavedOrder | null;
  telegramAccount: string | null;
  exclusiveCompanionId: string | null;
  onRequireTelegramLogin: () => void;
  onLockExclusiveCompanion: (profileId: string, hardLock?: boolean) => void;
  onOrderConfirmed: (order: SavedOrder) => void;
}

const TELEGRAM_HANDLE = '@Wendy990031';
const TELEGRAM_URL = 'https://t.me/Wendy990031';

export function BookingSection({
  lang,
  lastOrder,
  telegramAccount,
  exclusiveCompanionId,
  onRequireTelegramLogin,
  onLockExclusiveCompanion,
  onOrderConfirmed,
}: BookingSectionProps) {
  const [selectedCompanionId, setSelectedCompanionId] = useState<string>(
    exclusiveCompanionId ?? PROFILES[0].id
  );
  const [fullname, setFullname] = useState('');
  const [city, setCity] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<SavedOrder | null>(null);
  const [copiedTg, setCopiedTg] = useState(false);

  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);

  // Sync companion selection if exclusive lock changes
  useEffect(() => {
    if (exclusiveCompanionId) {
      setSelectedCompanionId(exclusiveCompanionId);
    }
  }, [exclusiveCompanionId]);

  // Clear Telegram error as soon as user signs in with Telegram
  useEffect(() => {
    if (telegramAccount && formError === t('f.tgRequiredErr')) {
      setFormError('');
    }
  }, [telegramAccount]);

  const activeCompanionId = exclusiveCompanionId ?? selectedCompanionId;
  const activeCompanion =
    PROFILES.find((p) => p.id === activeCompanionId) ?? PROFILES[0];

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Strictly require Telegram login before submitting an appointment request
    if (!telegramAccount) {
      setFormError(t('f.tgRequiredErr'));
      onRequireTelegramLogin();
      return;
    }

    if (!fullname.trim() || !city.trim() || !meetingTime || !agreed || !activeCompanion) {
      setFormError(t('f.alert'));
      return;
    }

    setFormError('');
    setSubmitting(true);

    window.setTimeout(() => {
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const order: SavedOrder = {
        orderNo: `UC-${dateStr}-${randomSuffix}`,
        city: city.trim(),
        meetingTime: meetingTime.replace('T', ' '),
        method: 'telegram',
        amount: lang === 'zh' ? '仅计算预估花费（禁止资金交易）' : 'Expense Estimate Only (No Transactions)',
        discountLabel: lang === 'zh' ? '平台预订享 8 折' : '20% OFF Bookings',
        companionId: activeCompanion.id,
        companionName: activeCompanion.name,
        billMode: 'split',
        telegramHandle: TELEGRAM_HANDLE,
        userTelegram: telegramAccount,
      };
      setSubmitting(false);
      setConfirmedOrder(order);
      onLockExclusiveCompanion(activeCompanion.id, true);
      onOrderConfirmed(order);

      void fetch('/api/travel-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNo: order.orderNo,
          source: 'booking',
          userId: getOrCreateClientId(),
          userName: fullname.trim(),
          userTelegram: telegramAccount,
          profileId: activeCompanion.id,
          profileName: activeCompanion.name,
          category: 'restaurant',
          mode: 'split',
          status: 'pending',
          titleEn: `Private Itinerary · ${activeCompanion.firstName}`,
          titleZh: `私人行程安排 · ${activeCompanion.firstName}`,
          subtitleEn: `${fullname.trim()} · ${city.trim()}`,
          subtitleZh: `${fullname.trim()} · ${city.trim()}`,
          city: city.trim(),
          dateLabel: order.meetingTime,
          originalPrice: 280,
          discountedPrice: 224,
          splitBill: true,
          provider: 'City Life Concierge',
          itemCount: 1,
        }),
      }).catch(() => {
        // ignore offline sync error
      });
    }, 500);
  };

  const resetForNewBooking = () => {
    setConfirmedOrder(null);
    setFullname('');
    setCity('');
    setMeetingTime('');
    setAgreed(false);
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

  return (
    <section
      id="booking"
      className="py-10 sm:py-14 pb-24 sm:pb-14 bg-[#F1EFEA] border-t border-[#E6E1D8]"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left guidance column */}
          <div className="lg:col-span-5">
            <p className="text-[12.5px] font-medium tracking-[0.14em] text-[#8A7452]">
              {t('book.eyebrow')}
            </p>
            <h2 className="mt-2.5 font-display text-[32px] sm:text-[40px] font-medium leading-[1.12] text-[#171614] text-balance">
              {t('book.title')}
            </h2>
            <p className="mt-4 text-[15px] leading-[1.7] text-[#4D4943]">
              {t('book.desc')}
            </p>

            <ul className="mt-8 space-y-3.5 text-[14px] text-[#4D4943]">
              {[t('book.point1'), t('book.point2'), t('book.point3')].map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <Check className="w-4 h-4 text-[#8A7452] shrink-0 mt-1" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {/* 1-on-1 Exclusive Policy Callout */}
            <div className="mt-7 p-4 rounded-xl bg-white border border-[#8A7452]/35 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#171614]">
                <Lock className="w-3.5 h-3.5 text-[#8A7452]" />
                <span>{t('excl.badge')}</span>
              </p>
              <p className="text-[12.5px] leading-relaxed text-[#4D4943]">
                {t('excl.desc')}
              </p>
            </div>

            {lastOrder && !confirmedOrder && (
              <div className="mt-6 p-5 rounded-xl bg-white border border-[#E6E1D8]">
                <p className="text-[12px] font-semibold text-[#8A7452]">
                  {t('book.recentTitle')}
                </p>
                <p className="mt-1.5 font-mono-tabular text-[13.5px] font-medium text-[#171614]">
                  {lastOrder.orderNo}
                  {lastOrder.companionName ? ` · ${lastOrder.companionName}` : ''}
                </p>
                <p className="mt-1 text-[13px] text-[#7C766D]">
                  {lastOrder.city} · {lastOrder.meetingTime} · {lastOrder.amount}
                </p>
              </div>
            )}
          </div>

          {/* Right appointment coordination form */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6E1D8] p-5 sm:p-7 overflow-hidden">
            {confirmedOrder ? (
              <div className="space-y-5">
                <div className="p-6 rounded-2xl bg-[#F4EFE6] border border-[#8A7452]/40 text-center">
                  <div className="w-11 h-11 mx-auto rounded-full bg-[#171614] text-white flex items-center justify-center">
                    <Check className="w-5 h-5" />
                  </div>
                  <h3 className="mt-3.5 font-display text-[26px] font-medium text-[#171614]">
                    {t('book.confirmedTitle')}
                  </h3>
                  <p className="mt-1 text-[13.5px] text-[#4D4943]">
                    {t('pay.orderNo')}:{' '}
                    <span className="font-mono-tabular font-semibold text-[#171614]">
                      {confirmedOrder.orderNo}
                    </span>
                  </p>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#4D4943] max-w-md mx-auto">
                    {t('book.confirmedSub')}
                  </p>
                </div>

                {/* Coordination Details */}
                <div className="p-4 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] space-y-2.5 text-[13.5px]">
                  {confirmedOrder.companionName && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#7C766D]">{t('excl.currentLabel')}</span>
                      <span className="font-semibold text-[#171614]">
                        {confirmedOrder.companionName}
                      </span>
                    </div>
                  )}
                  {confirmedOrder.userTelegram && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#7C766D]">{t('f.tgSignedIn')}</span>
                      <span className="font-mono-tabular font-semibold text-[#26A5E4]">
                        {confirmedOrder.userTelegram}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <span className="text-[#7C766D]">{t('pay.city')}</span>
                    <span className="font-medium text-[#171614]">{confirmedOrder.city}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#7C766D]">{t('pay.time')}</span>
                    <span className="font-mono-tabular text-[12.5px] text-[#171614]">
                      {confirmedOrder.meetingTime}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#7C766D]">{t('pay.fee')}</span>
                    <span className="font-semibold text-[#8A7452]">{confirmedOrder.amount}</span>
                  </div>
                </div>

                {/* Reception Customer Service Telegram Card */}
                <div className="p-5 rounded-xl bg-[#171614] text-white space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11.5px] text-[#B5A17E] font-medium">
                        {t('travel.tgLabel')}
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[17px] font-semibold">
                        {TELEGRAM_HANDLE}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyTg()}
                      className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-[12.5px] font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedTg ? t('travel.copied') : t('travel.copyTg')}</span>
                    </button>
                  </div>

                  <p className="text-[12.5px] text-white/75 leading-relaxed">
                    {t('pay.note')}
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <a
                      href={TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 h-11 rounded-xl bg-white text-[#171614] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F1EFEA] transition-colors"
                    >
                      <TelegramLogo size="xs" />
                      <span>{t('travel.openTg')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={resetForNewBooking}
                      className="h-11 px-4 rounded-xl border border-white/25 text-[13px] font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {t('pay.newBooking')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} noValidate className="space-y-5">
                {/* Step 1: Mandatory Telegram Login Gate */}
                {telegramAccount ? (
                  <div className="p-4 rounded-xl bg-[#F4F9FC] border border-[#26A5E4]/35 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <TelegramLogo size="md" />
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-[#1E81B5] inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t('f.tgSignedIn')}</span>
                        </p>
                        <p className="font-mono-tabular text-[15px] font-semibold text-[#171614] truncate">
                          {telegramAccount}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onRequireTelegramLogin}
                      className="h-8 px-3 rounded-lg border border-[#C6DFEE] bg-white text-[12px] font-semibold text-[#171614] hover:border-[#26A5E4] transition-colors cursor-pointer shrink-0"
                    >
                      {t('f.tgSwitch')}
                    </button>
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F4F9FC] border border-[#26A5E4]/40 space-y-3">
                    <div className="flex items-start gap-3">
                      <TelegramLogo size="md" className="mt-0.5" />
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-semibold text-[#171614]">
                          {t('f.tgGateTitle')}
                        </h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-[#4D4943]">
                          {t('f.tgGateDesc')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onRequireTelegramLogin}
                      className="w-full h-10 rounded-xl bg-[#26A5E4] hover:bg-[#1E92CC] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <TelegramLogo size="xs" />
                      <span>{t('f.tgLoginBtn')}</span>
                    </button>
                  </div>
                )}

                {/* Step 2: Exclusive 1-on-1 Companion Selection */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[12.5px] font-semibold text-[#4D4943]">
                      {t('f.companion')} *
                    </span>
                    {exclusiveCompanionId && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#8A7452]">
                        <Lock className="w-3 h-3" />
                        <span>{t('f.companionLocked')}</span>
                      </span>
                    )}
                  </div>

                  {exclusiveCompanionId ? (
                    <div className="p-3.5 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 flex items-center gap-3">
                      <div className="w-12 h-14 rounded-lg overflow-hidden shrink-0 border border-[#E6E1D8]">
                        <EditorialPortrait
                          profile={activeCompanion}
                          compact
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#171614] truncate">
                          {activeCompanion.name}
                        </p>
                        <p className="text-[12.5px] text-[#4D4943] truncate">
                          {profileJob(activeCompanion, lang)} · {activeCompanion.city},{' '}
                          {activeCompanion.state}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {PROFILES.map((p) => {
                        const selected = activeCompanion.id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedCompanionId(p.id)}
                            className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-colors shrink-0 w-[82px] cursor-pointer ${
                              selected
                                ? 'border-[#171614] bg-[#F4EFE6]'
                                : 'border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#BDB6A9]'
                            }`}
                          >
                            <div className="w-12 h-12 rounded-lg overflow-hidden">
                              <EditorialPortrait profile={p} compact className="w-full h-full" />
                            </div>
                            <span className="text-[11.5px] font-medium text-[#171614] truncate w-full text-center">
                              {p.firstName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="bookName"
                      className="block text-[12px] font-semibold text-[#4D4943] mb-1.5"
                    >
                      {t('f.fullname')} *
                    </label>
                    <input
                      id="bookName"
                      type="text"
                      value={fullname}
                      onChange={(e) => setFullname(e.target.value)}
                      placeholder={t('ph.fullname')}
                      className="w-full min-w-0 max-w-full block box-border h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="bookCity"
                      className="block text-[12px] font-semibold text-[#4D4943] mb-1.5"
                    >
                      {t('f.city')} *
                    </label>
                    <input
                      id="bookCity"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder={t('ph.city')}
                      className="w-full min-w-0 max-w-full block box-border h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="bookTime"
                    className="block text-[12px] font-semibold text-[#4D4943] mb-1.5"
                  >
                    {t('f.time')} *
                  </label>
                  <input
                    id="bookTime"
                    type="datetime-local"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full min-w-0 max-w-full block box-border appearance-none h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] tabular-nums focus:outline-none focus:border-[#171614]"
                  />
                </div>

                {/* Mutual Shared Bill & Platform Coordination Notice */}
                <div className="p-4 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/35 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#171614]">
                      <Users className="w-4 h-4 text-[#8A7452]" />
                      <span>{t('book.billTitle')}</span>
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#8A7452]">
                      {t('book.billBadge')}
                    </span>
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[#4D4943]">
                    {t('book.billDesc')}
                  </p>
                </div>

                <label className="flex items-start gap-3 text-[12.5px] leading-relaxed text-[#7C766D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-1 accent-[#171614]"
                  />
                  <span>{t('f.consent')}</span>
                </label>

                {formError && (
                  <p className="text-[13px] font-medium text-[#B3402F]">{formError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full h-12 rounded-xl text-white text-[14px] font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer ${
                    telegramAccount
                      ? 'bg-[#171614] hover:bg-[#2E2C28]'
                      : 'bg-[#26A5E4] hover:bg-[#1E92CC]'
                  }`}
                >
                  {telegramAccount ? (
                    <Send className="w-4 h-4 text-[#B5A17E]" />
                  ) : (
                    <TelegramLogo size="xs" />
                  )}
                  <span>
                    {submitting
                      ? t('pay.processing')
                      : telegramAccount
                        ? t('f.submit')
                        : t('f.submitNeedTg')}
                  </span>
                </button>
                <p className="text-center text-[11.5px] text-[#7C766D]">{t('f.note')}</p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
