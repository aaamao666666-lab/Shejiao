import { Lock, MessageSquare, ShieldAlert, X } from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import { profileJob, type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { TelegramLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';

interface ExclusiveLockModalProps {
  lang: Lang;
  lockedProfile: CompanionProfile | null;
  attemptedProfile: CompanionProfile | null;
  hardLocked: boolean;
  pendingAdminApproval?: boolean;
  onClose: () => void;
  onContinueLocked: (profile: CompanionProfile) => void;
  onSwitchExclusive: (nextProfile: CompanionProfile) => void;
}

const TELEGRAM_URL = 'https://t.me/Wendy990031';

export function ExclusiveLockModal({
  lang,
  lockedProfile,
  attemptedProfile,
  hardLocked,
  pendingAdminApproval = false,
  onClose,
  onContinueLocked,
  onSwitchExclusive,
}: ExclusiveLockModalProps) {
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  if (!lockedProfile || !attemptedProfile) return null;

  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(lang, k, vars);

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#171614]/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] bg-white rounded-2xl border border-[#E6E1D8] p-6 sm:p-7 pt-3 sm:pt-4 shadow-2xl animate-modal-in space-y-5"
      >
        <div
          {...handleProps}
          className="pt-1 pb-2 -mx-2 flex justify-center cursor-grab active:cursor-grabbing select-none"
        >
          <span className="w-10 h-1 rounded-full bg-[#D7D1C6]" />
        </div>
        {/* Header */}
        <div {...handleProps} className="flex items-start justify-between gap-3 cursor-grab active:cursor-grabbing select-none">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wider text-[#8A7452]">
              <Lock className="w-3.5 h-3.5" />
              <span>{t('excl.badge')}</span>
            </p>
            <h3 className="mt-1.5 font-display text-[25px] sm:text-[27px] font-medium leading-tight text-[#171614]">
              {t('excl.title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#7C766D] hover:text-[#171614] hover:bg-[#F8F7F4] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[13.5px] leading-relaxed text-[#4D4943]">
          {t('excl.desc')}
        </p>

        {/* Currently Locked Exclusive Companion Card */}
        <div className="p-4 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 flex items-center gap-3.5">
          <div className="w-14 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E6E1D8]">
            <EditorialPortrait profile={lockedProfile} compact className="w-full h-full" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[#8A7452]">
              {t('excl.currentLabel')}
            </p>
            <h4 className="font-display text-[21px] font-medium text-[#171614] leading-tight truncate">
              {lockedProfile.name}
            </h4>
            <p className="text-[12px] text-[#4D4943] truncate">
              {profileJob(lockedProfile, lang)} · {lockedProfile.city}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onContinueLocked(lockedProfile)}
            className="w-full h-11 px-4 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-[#B5A17E]" />
            <span>{t('excl.continueBtn', { name: lockedProfile.firstName })}</span>
          </button>

          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-10 px-4 rounded-xl border border-[#D7D1C6] bg-white text-[13px] font-semibold text-[#171614] hover:border-[#171614] transition-colors inline-flex items-center justify-center gap-2"
          >
            <TelegramLogo size="xs" />
            <span>{t('excl.csBtn')}</span>
          </a>
        </div>

        {/* Either Hard-Locked Notice (pending admin approval or post-booking) or Explicit Clear-and-Switch */}
        {hardLocked || pendingAdminApproval ? (
          <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex items-start gap-2 text-[12px] leading-relaxed text-[#4D4943]">
            <ShieldAlert className="w-4 h-4 text-[#8A7452] shrink-0 mt-0.5" />
            <span>
              {pendingAdminApproval
                ? pickLang(lang, {
                    zh: `您的首次认证尚未通过后台审核，后台同意前仅限与当前 1 位对象（${lockedProfile.firstName}）聊天，无法切换其他对象。`,
                    en: `Your first-time verification has not been approved by admin yet. Until approved, you can only chat with 1 companion (${lockedProfile.firstName}).`,
                    ko: `최초 인증이 아직 관리자 승인을 받지 않았습니다. 승인 전까지는 현재 1명(${lockedProfile.firstName})과만 대화할 수 있습니다.`,
                    ja: `初回認証がまだ管理者により承認されていません。承認されるまでは現在の1名（${lockedProfile.firstName}）とのみチャット可能です。`,
                    fr: `Votre première vérification n’a pas encore été approuvée par l’administrateur. Avant approbation, vous ne pouvez discuter qu’avec 1 seule personne (${lockedProfile.firstName}).`,
                  })
                : t('excl.lockedHardNote', { name: lockedProfile.firstName })}
            </span>
          </div>
        ) : (
          <div className="pt-2 border-t border-[#EFECE6] space-y-1.5 text-center">
            <button
              type="button"
              onClick={() => onSwitchExclusive(attemptedProfile)}
              className="text-[12.5px] font-medium text-[#7C766D] hover:text-[#171614] underline underline-offset-2 cursor-pointer"
            >
              {t('excl.switchBtn', {
                current: lockedProfile.firstName,
                next: attemptedProfile.firstName,
              })}
            </button>
            <p className="text-[11px] text-[#7C766D] leading-relaxed">
              {t('excl.switchNote')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
