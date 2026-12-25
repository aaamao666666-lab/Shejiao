import { Lock, MessageSquare, ShieldAlert, Sparkles, X } from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import { profileJob, type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { TelegramLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  buildTelegramUrl,
  getActiveTelegramSupportLinks,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';

interface ExclusiveLockModalProps {
  lang: Lang;
  lockedProfile: CompanionProfile | null;
  unlockedProfiles?: CompanionProfile[];
  maxChatCompanions?: number;
  attemptedProfile: CompanionProfile | null;
  hardLocked: boolean;
  pendingAdminApproval?: boolean;
  onClose: () => void;
  onContinueLocked: (profile: CompanionProfile) => void;
  onSwitchExclusive: (nextProfile: CompanionProfile) => void;
}

export function ExclusiveLockModal({
  lang,
  lockedProfile,
  unlockedProfiles = [],
  maxChatCompanions = 1,
  attemptedProfile,
  onClose,
  onContinueLocked,
}: ExclusiveLockModalProps) {
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const supportConfig = useSiteSupportConfig();
  const supportTg = getSupportHandleForEntry(supportConfig, 'chat');
  const supportTgUrl = buildTelegramUrl(supportTg);
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  const activeUnlocked =
    unlockedProfiles.length > 0
      ? unlockedProfiles
      : lockedProfile
        ? [lockedProfile]
        : [];
  const primaryLocked = activeUnlocked[0] ?? lockedProfile;
  if (!primaryLocked || !attemptedProfile) return null;

  const t = (k: string, vars?: Record<string, string | number>) =>
    translate(lang, k, vars);

  const safeMax = Math.max(1, maxChatCompanions);
  const activeNames = activeUnlocked.map((p) => p.firstName).join('、');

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
        className="w-full max-w-[470px] bg-white rounded-2xl border border-[#E6E1D8] p-6 sm:p-7 pt-3 sm:pt-4 shadow-2xl animate-modal-in space-y-4.5"
      >
        <div
          {...handleProps}
          className="pt-1 pb-2 -mx-2 flex justify-center cursor-grab active:cursor-grabbing select-none"
        >
          <span className="w-10 h-1 rounded-full bg-[#D7D1C6]" />
        </div>

        {/* Header */}
        <div
          {...handleProps}
          className="flex items-start justify-between gap-3 cursor-grab active:cursor-grabbing select-none"
        >
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-wider text-[#8A7452]">
              <Lock className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  zh: `VIP 聊天名额限制（已用 ${activeUnlocked.length} / ${safeMax} 位）`,
                  en: `VIP COMPANION LIMIT (${activeUnlocked.length} / ${safeMax})`,
                  ko: `VIP 대화 인원 제한 (${activeUnlocked.length} / ${safeMax})`,
                  ja: `VIP チャット上限 (${activeUnlocked.length} / ${safeMax})`,
                  fr: `LIMITE VIP (${activeUnlocked.length} / ${safeMax})`,
                })}
              </span>
            </p>
            <h3 className="mt-1.5 font-display text-[24px] sm:text-[26px] font-medium leading-tight text-[#171614]">
              {pickLang(lang, {
                zh:
                  safeMax === 1
                    ? '当前仅限 1 对 1 聊天 · 找客服申请 VIP 免费认证'
                    : `已达到 ${safeMax} 位聊天上限 · 申请 VIP 免费扩容`,
                en:
                  safeMax === 1
                    ? '1-on-1 Exclusive Active · Apply for Free VIP'
                    : `Limit of ${safeMax} Companions Reached`,
                ko: `최대 ${safeMax}명 대화 한도 도달 · VIP 무료 인증 신청`,
                ja: `チャット上限（${safeMax}名）に達しました`,
                fr: `Limite de ${safeMax} conversations atteinte`,
              })}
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
          {pickLang(lang, {
            zh:
              safeMax === 1
                ? `您当前已开启与 ${activeNames} 的 1 对 1 专属聊天，无法直接开启与 ${attemptedProfile.firstName} 的新对话。想要与其他人物聊天，请联系官方客服 ${supportTg} 申请 VIP 免费认证，由后台为您开通更多可聊人数后即可解锁。`
                : `后台当前为您开放了最多与 ${safeMax} 位人物聊天（当前已聊：${activeNames}）。如需继续与 ${attemptedProfile.firstName} 等更多人物聊天，请联系官方客服 ${supportTg} 申请 VIP 免费认证提升人数上限。`,
            en:
              safeMax === 1
                ? `Your account is currently limited to 1-on-1 chat with ${activeNames}. To chat with ${attemptedProfile.firstName} or other companions, please contact concierge ${supportTg} to apply for free VIP verification and admin unlock.`
                : `Your account currently allows chatting with up to ${safeMax} companions (${activeNames}). To unlock ${attemptedProfile.firstName}, contact concierge ${supportTg} to apply for free VIP expansion.`,
            ko: `현재 계정은 ${safeMax}명(${activeNames})까지 대화 가능하도록 설정되어 있습니다. ${attemptedProfile.firstName}님과 대화하려면 고객센터 ${supportTg}에 VIP 무료 인증을 신청해 주세요.`,
            ja: `現在の設定では最大${safeMax}名（${activeNames}）までチャット可能です。${attemptedProfile.firstName}と話すには ${supportTg} へVIP無料認証をご申請ください。`,
            fr: `Votre compte est limité à ${safeMax} personne(s) (${activeNames}). Contactez ${supportTg} pour demander la vérification VIP gratuite.`,
          })}
        </p>

        {/* Currently Unlocked Companion Cards */}
        <div className="space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
          {activeUnlocked.map((comp) => (
            <div
              key={comp.id}
              className="p-3.5 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-14 rounded-xl overflow-hidden shrink-0 border border-[#E6E1D8]">
                  <EditorialPortrait profile={comp} compact className="w-full h-full" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#8A7452]">
                    {t('excl.currentLabel')}
                  </p>
                  <h4 className="font-display text-[19px] font-medium text-[#171614] leading-tight truncate">
                    {comp.name}
                  </h4>
                  <p className="text-[11.5px] text-[#4D4943] truncate">
                    {profileJob(comp, lang)} · {comp.city}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onContinueLocked(comp)}
                className="h-9 px-3.5 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#B5A17E]" />
                <span>{pickLang(lang, { zh: '继续聊', en: 'Continue', ko: '계속', ja: '続ける', fr: 'Continuer' })}</span>
              </button>
            </div>
          ))}
        </div>

        {/* Apply for VIP Free Verification via Concierge */}
        <div className="space-y-2.5 pt-1">
          <a
            href={supportTgUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 px-4 rounded-xl bg-[#008069] hover:bg-[#075E54] text-white text-[13.5px] font-semibold transition-colors inline-flex items-center justify-center gap-2 shadow-xs"
          >
            <TelegramLogo size="xs" />
            <Sparkles className="w-4 h-4 text-[#A7F3D0]" />
            <span>
              {pickLang(lang, {
                zh: `联系客服 ${supportTg} 申请 VIP 免费认证`,
                en: `Contact ${supportTg} for Free VIP Verification`,
                ko: `고객센터 ${supportTg} VIP 무료 인증 신청`,
                ja: `サポート ${supportTg} にVIP無料認証を申請`,
                fr: `Contacter ${supportTg} pour le VIP gratuit`,
              })}
            </span>
          </a>

          {activeTgLinks.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTgLinks.map((lnk) => (
                <a
                  key={lnk.id}
                  href={buildTelegramUrl(lnk.telegramHandle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] hover:border-[#171614] text-[11.5px] font-medium text-[#171614] inline-flex items-center gap-1.5"
                >
                  <TelegramLogo size="xs" />
                  <span>{lnk.label}</span>
                  <span className="font-mono-tabular text-[#0284C7]">{lnk.telegramHandle}</span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Admin-controlled lock notice */}
        <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex items-start gap-2 text-[12px] leading-relaxed text-[#4D4943]">
          <ShieldAlert className="w-4 h-4 text-[#8A7452] shrink-0 mt-0.5" />
          <span>
            {pickLang(lang, {
              zh: '仅当后台系统为您开启多人聊天权限并设置可聊人数后，页面才会自动解锁更多人物对话窗。',
              en: 'Additional companion chats unlock automatically only after an administrator updates your VIP companion limit in the backend.',
              ko: '관리자가 백엔드에서 회원님의 대화 가능 인원수를 상향 설정하면 자동으로 잠금이 해제됩니다.',
              ja: '管理者がバックエンドでチャット可能人数を設定した場合のみ、他の相手とのチャットが自動解放されます。',
              fr: 'Les conversations supplémentaires ne se débloquent qu’après validation de votre quota VIP par l’administrateur.',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
