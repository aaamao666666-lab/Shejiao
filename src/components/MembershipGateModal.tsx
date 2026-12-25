import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Headset,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { pickLang, type Lang } from '../catalog/i18n';
import type { CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import type { NotificationKind } from './MessageAlertToast';
import {
  isValidLoggableTelegramHandle,
  normalizeTelegramHandle,
  normalizeWhatsappContact,
} from '../lib/telegramAuth';
import { getAllCompanionsSnapshot } from '../lib/companionOverrides';
import {
  buildTelegramUrl,
  buildWhatsappUrl,
  getActiveTelegramSupportLinks,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';

export interface MembershipGateContext {
  open: boolean;
  kind?: NotificationKind | 'partner_chat';
  profile?: CompanionProfile | null;
  previewText?: string;
}

interface MembershipGateModalProps {
  lang: Lang;
  context: MembershipGateContext;
  telegramAccount?: string | null;
  whatsappAccount?: string;
  onSubmitTelegramApplication?: (
    userTelegram: string,
    profile?: CompanionProfile | null,
    meta?: { supportMessage?: string; hasMessagedSupport?: boolean; whatsapp?: string; source?: 'application' | 'chat' }
  ) => Promise<{
    ok: boolean;
    error?: string;
    normalizedHandle?: string;
    companionName?: string;
  }>;
  onUnlockChatContact?: (payload: {
    profile: CompanionProfile;
    telegramHandle?: string;
    whatsapp?: string;
    supportMessage?: string;
    hasMessagedSupport?: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    telegramHandle?: string;
    whatsapp?: string;
  }>;
  onClose: () => void;
}

export function MembershipGateModal({
  lang,
  context,
  telegramAccount = null,
  whatsappAccount = '',
  onSubmitTelegramApplication,
  onUnlockChatContact,
  onClose,
}: MembershipGateModalProps) {
  const [copied, setCopied] = useState(false);
  const [tgInput, setTgInput] = useState(telegramAccount ?? '');
  const [waInput, setWaInput] = useState(whatsappAccount ?? '');
  const [supportMessage, setSupportMessage] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(false);
  const [tgErr, setTgErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appliedInfo, setAppliedInfo] = useState<{
    contactSummary: string;
    companionName: string;
  } | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const { viewportStyle } = useMobileViewportLock(context.open);
  const supportConfig = useSiteSupportConfig();
  const supportHandle = getSupportHandleForEntry(supportConfig, 'chat');
  const supportUrl = buildTelegramUrl(supportHandle);
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  const supportWa = (supportConfig.whatsapp || '').trim();
  const supportWaUrl = buildWhatsappUrl(supportWa);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (context.open) {
      setTgInput(telegramAccount ?? '');
      setWaInput(whatsappAccount ?? '');
      setSupportMessage('');
      setMessagedSupport(Boolean(telegramAccount));
      setTgErr('');
      setAppliedInfo(null);
    }
  }, [context.open, telegramAccount, whatsappAccount, context.profile?.id, context.profile?.firstName, isZh]);

  useEffect(() => {
    if (!context.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [context.open, onClose]);

  if (!context.open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(supportHandle);
    } catch {
      // ignore clipboard fallback
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTg = tgInput.trim();
    const normalized = rawTg ? normalizeTelegramHandle(rawTg) : '';
    const cleanWa = normalizeWhatsappContact(waInput);

    if (!rawTg && !cleanWa) {
      setTgErr(
        isZh
          ? '请至少填写一项联系方式：Telegram 飞机号 或 WhatsApp 账号（不用注册可直接提交）。'
          : 'Enter at least one contact: Telegram handle or WhatsApp (no registration required).'
      );
      return;
    }

    if (rawTg && !isValidLoggableTelegramHandle(normalized)) {
      setTgErr(
        pickLang(lang, {
          en: 'Enter a valid Telegram @username (5–32 chars starting with a letter) or +phone, or leave Telegram blank and use WhatsApp.',
          zh: 'Telegram 飞机号格式不正确（5-32位字母开头的 @用户名 或 +手机号），也可以只填写 WhatsApp',
          ko: '유효한 텔레그램 @아이디를 입력하거나 WhatsApp만 입력해 주세요.',
          ja: '有効な Telegram ID または WhatsApp を入力してください。',
          fr: 'Saisissez un identifiant Telegram valide ou votre WhatsApp.',
        })
      );
      return;
    }

    if (!rawTg && cleanWa.length < 5) {
      setTgErr(
        isZh
          ? '请输入有效的 WhatsApp 号码或账号（至少 5 位字符）。'
          : 'Please enter a valid WhatsApp contact (at least 5 characters).'
      );
      return;
    }

    setTgErr('');
    setSubmitting(true);
    const targetProfile = context.profile ?? getAllCompanionsSnapshot()[0];
    try {
      if (onUnlockChatContact) {
        const res = await onUnlockChatContact({
          profile: targetProfile,
          telegramHandle: normalized || undefined,
          whatsapp: cleanWa || undefined,
          supportMessage: supportMessage.trim() || undefined,
          hasMessagedSupport: messagedSupport,
        });
        if (res.ok) {
          const summary = [res.telegramHandle || normalized, res.whatsapp || cleanWa]
            .filter(Boolean)
            .join(' · ');
          setAppliedInfo({
            contactSummary: summary,
            companionName: targetProfile.firstName,
          });
        } else {
          setTgErr(
            res.error ||
              (isZh ? '提交失败，请检查填写格式后重试。' : 'Failed to submit contact.')
          );
        }
        return;
      }

      if (normalized && onSubmitTelegramApplication) {
        const res = await onSubmitTelegramApplication(normalized, targetProfile, {
          supportMessage: supportMessage.trim() || undefined,
          hasMessagedSupport: messagedSupport,
          whatsapp: cleanWa || undefined,
          source: 'application',
        });
        if (res.ok) {
          setAppliedInfo({
            contactSummary: [res.normalizedHandle || normalized, cleanWa].filter(Boolean).join(' · '),
            companionName: res.companionName || targetProfile.firstName,
          });
        } else {
          setTgErr(
            res.error ||
              (isZh
                ? '提交失败，请检查输入的联系方式后重试。'
                : 'Failed: please verify your contact format.')
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const kindInfo = (() => {
    switch (context.kind) {
      case 'match':
        return {
          icon: Sparkles,
          badge: pickLang(lang, {
            en: 'Nearby Local Match',
            zh: '同城在线好友匹配',
            ko: '근처 친구 매칭',
            ja: 'ローカルマッチ',
            fr: 'Match Local en Ligne',
          }),
        };
      case 'like':
        return {
          icon: Heart,
          badge: pickLang(lang, {
            en: 'Like Interaction',
            zh: '点赞互动权限',
            ko: '좋아요 소통 권한',
            ja: 'いいね交流権限',
            fr: 'Interaction J’aime',
          }),
        };
      case 'ktv':
        return {
          icon: Mic,
          badge: pickLang(lang, {
            en: 'KTV Duet Invite',
            zh: 'KTV 唱歌组队权限',
            ko: 'KTV 노래방 초대 권한',
            ja: 'KTVデュエット権限',
            fr: 'Invitation Duo KTV',
          }),
        };
      case 'cinema':
        return {
          icon: Film,
          badge: pickLang(lang, {
            en: 'Live Match Watch Invite',
            zh: '邀请一起看球赛权限',
            ko: '경기 라이브 초대 권한',
            ja: 'ライブ観戦招待権限',
            fr: 'Invitation Match Live',
          }),
        };
      case 'message':
        return {
          icon: MessageCircle,
          badge: pickLang(lang, {
            en: 'Message Access',
            zh: '查看 / 回复消息权限',
            ko: '메시지 확인·답장 권한',
            ja: 'メッセージ権限',
            fr: 'Accès Messagerie',
          }),
        };
      default:
        return {
          icon: Lock,
          badge: pickLang(lang, {
            en: 'Verified Partner Chat',
            zh: '1 对 1 找另一半私聊对接',
            ko: '1:1 파트너 매칭 연결',
            ja: '1対1パートナー相談',
            fr: 'Chat Partenaire Vérifié',
          }),
        };
    }
  })();

  const KindIcon = kindInfo.icon;

  return (
    <div
      style={viewportStyle}
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#171614]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[416px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in max-h-[92dvh] flex flex-col"
      >
        {/* Top Swipe-Down Handle + Editorial Dark Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <div className="pt-2 flex justify-center">
            <span className="w-10 h-1 rounded-full bg-white/30" />
          </div>
          <div className="px-5 pt-2 pb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UrbanCompanionLogo size="sm" />
              <div className="min-w-0">
                <h3 className="font-display text-[17.5px] font-medium leading-tight truncate">
                  {pickLang(lang, {
                    en: 'Add Friend · Submit Your Contact',
                    zh: '添加好友 · 直接提交联系方式',
                    ko: '친구 추가 · 연락처 제출',
                    ja: '友達追加・連絡先を送信',
                    fr: 'Ajouter en ami · Envoyer votre contact',
                  })}
                </h3>
                <p className="text-[11px] text-[#C5AE87] inline-flex items-center gap-1 truncate">
                  <KindIcon className="w-3 h-3 shrink-0" />
                  <span>{kindInfo.badge}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 bg-white space-y-4 overflow-y-auto overscroll-y-contain">
          {/* Context Companion / Notification Preview if available */}
          {context.profile && (
            <div className="p-3 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex items-center gap-3">
              <div className="w-11 h-11 rounded-full overflow-hidden border border-[#8A7452]/40 shrink-0">
                <EditorialPortrait profile={context.profile} compact className="w-full h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#171614] truncate">
                  {context.profile.name} · {context.profile.city}
                </p>
                <p className="mt-0.5 text-[12px] text-[#6B655D] line-clamp-2">
                  {context.previewText ||
                    pickLang(lang, {
                      en: 'No registration needed — submit your Telegram or WhatsApp so we can sync it to her and Concierge.',
                      zh: '无需注册账号，填写您的 Telegram 飞机号或 WhatsApp（二选一或都填）即可发送添加好友并同步后台；照片与资料可后面再填。',
                      ko: '회원가입 없이 텔레그램 또는 WhatsApp을 바로 제출해 친구 추가를 신청할 수 있습니다.',
                      ja: '登録不要で Telegram または WhatsApp を送信できます。',
                      fr: 'Aucune inscription requise : envoyez simplement votre Telegram ou WhatsApp.',
                    })}
                </p>
              </div>
            </div>
          )}

          {/* Direct Contact Submission Form (No registration required) */}
          <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#86EFAC] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#065F46]">
              <span className="inline-flex items-center gap-1.5">
                <TelegramLogo size="xs" />
                <span>
                  {pickLang(lang, {
                    en: 'Send Telegram or WhatsApp (No Sign-Up)',
                    zh: '留下您的联系方式（飞机号或 WhatsApp，免注册直接提交）',
                    ko: '내 연락처 제출 (텔레그램 / WhatsApp)',
                    ja: '連絡先を送信（Telegram / WhatsApp）',
                    fr: 'Envoyer Telegram ou WhatsApp (sans inscription)',
                  })}
                </span>
              </span>
            </div>

            {appliedInfo ? (
              <div className="p-3 rounded-lg bg-white border border-[#6EE7B7] space-y-1.5 animate-modal-in">
                <p className="text-[12.5px] font-semibold text-[#065F46] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span>
                    {isZh
                      ? `已将您的联系方式（${appliedInfo.contactSummary}）提交给 ${appliedInfo.companionName} 与后台！`
                      : `Sent your contact (${appliedInfo.contactSummary}) to ${appliedInfo.companionName} & desk!`}
                  </span>
                </p>
                <p className="text-[11.5px] text-[#4D4943] leading-relaxed">
                  {isZh
                    ? `后台与客服 ${supportHandle} 均已同步保存，您可继续直接聊天；照片、摄像头认证或个人资料也可随时在顶部补充。`
                    : `Saved cleanly to backend and Concierge ${supportHandle}. You can keep chatting immediately and fill in photo/profile details later.`}
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleApplyTelegram(e)} className="space-y-2.5">
                <input
                  type="text"
                  value={tgInput}
                  onChange={(e) => {
                    setTgInput(e.target.value);
                    if (tgErr) setTgErr('');
                  }}
                  placeholder={
                    isZh
                      ? 'Telegram 飞机号（例如 @alex_chen，若填 WhatsApp 则此项可留空）'
                      : 'Telegram @username (optional if WhatsApp filled)'
                  }
                  className="w-full h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[13px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#059669]"
                />

                <input
                  type="text"
                  value={waInput}
                  onChange={(e) => {
                    setWaInput(e.target.value);
                    if (tgErr) setTgErr('');
                  }}
                  placeholder={
                    isZh
                      ? 'WhatsApp 号码或账号（例如 +1 555-0199，若已填飞机号可留空）'
                      : 'WhatsApp number or account (optional if Telegram filled)'
                  }
                  className="w-full h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[13px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#059669]"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#065F46]">
                    {isZh
                      ? `找客服 ${supportHandle} 可要联系方式并认证会员（选填）`
                      : `Message ${supportHandle} for details & Certified status`}
                  </span>
                  <a
                    href={supportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#047857] hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>{isZh ? `找客服 ${supportHandle}` : `Open ${supportHandle}`}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <input
                  type="text"
                  value={supportMessage}
                  onChange={(e) => {
                    setSupportMessage(e.target.value);
                    if (tgErr) setTgErr('');
                  }}
                  placeholder={
                    isZh
                      ? '附加留言备注（选填，不填也可立即发送）'
                      : 'Optional note (can leave blank)'
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                />

                <label className="flex items-start gap-2 text-[11.5px] text-[#065F46] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={messagedSupport}
                    onChange={(e) => {
                      setMessagedSupport(e.target.checked);
                      if (tgErr) setTgErr('');
                    }}
                    className="mt-0.5 rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
                  />
                  <span>
                    {isZh
                      ? `我已联系过客服 ${supportHandle}（未联系也可直接提交）`
                      : `I have messaged ${supportHandle} (optional)`}
                  </span>
                </label>

                {tgErr && <p className="text-[11.5px] font-medium text-[#B3402F]">{tgErr}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9.5 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-55"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {pickLang(lang, {
                      en: `Submit Contact & Add ${context.profile?.firstName || 'Friend'}`,
                      zh: `直接提交联系方式 · 添加 ${context.profile?.firstName || '对方'} 为好友`,
                      ko: '연락처 제출 · 친구 추가 신청',
                      ja: '連絡先を送信して友達追加',
                      fr: 'Envoyer mon contact & ajouter',
                    })}
                  </span>
                </button>
              </form>
            )}
          </div>

          {/* Concierge Verification Notice */}
          <div className="p-3 rounded-xl bg-[#FDF7ED] border border-[#E5C998] space-y-1">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#171614]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#8A7452] shrink-0" />
              <span>
                {pickLang(lang, {
                  en: 'Concierge Support & VIP Activation',
                  zh: '官方客服人工核验 · 开通完整会员权限',
                  ko: '공식 고객센터 VIP 인증 안내',
                  ja: '公式サポート認証のご案内',
                  fr: 'Support officiel & activation VIP',
                })}
              </span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#4D4943]">
              {pickLang(lang, {
                en: 'Submitted Telegram accounts appear immediately in our backend review desk along with your message to Concierge Support.',
                zh: '提交后的飞机账号与客服消息会同步记录到平台后台，确保双方均为可真实登录联系的活跃账号。',
                ko: '제출된 텔레그램은 고객센터 메시지와 함께 백엔드에 실시간 표시됩니다.',
                ja: '提出された Telegram はサポートへのメッセージと共に管理画面へ反映されます。',
                fr: 'Le compte Telegram soumis est immédiatement visible dans le panneau d’administration.',
              })}
            </p>
          </div>

          {/* Customer Service CTA Block */}
          <div className="space-y-2">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <TelegramLogo size="xs" />
              <span>
                {pickLang(lang, {
                  en: `Message Concierge (${supportHandle})`,
                  zh: `直接打开客服飞机 (${supportHandle})`,
                  ko: `공식 고객센터 연결 (${supportHandle})`,
                  ja: `公式サポートへ連絡 (${supportHandle})`,
                  fr: `Contacter le support (${supportHandle})`,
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
                    className="h-8 px-2.5 rounded-lg border border-[#D7D1C6] bg-[#FAF8F4] hover:border-[#171614] text-[11px] font-medium text-[#171614] inline-flex items-center gap-1"
                  >
                    <TelegramLogo size="xs" />
                    <span>{lnk.label}</span>
                    <span className="font-mono-tabular text-[#0284C7]">{lnk.telegramHandle}</span>
                  </a>
                ))}
              </div>
            )}

            {supportWa && (
              <a
                href={supportWaUrl || undefined}
                target={supportWaUrl ? '_blank' : undefined}
                rel={supportWaUrl ? 'noopener noreferrer' : undefined}
                className="w-full h-9.5 px-4 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>
                  {isZh
                    ? `官方客服 WhatsApp：${supportWa}`
                    : `Concierge WhatsApp: ${supportWa}`}
                </span>
                {supportWaUrl && <ExternalLink className="w-3 h-3" />}
              </a>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="h-9 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#171614] text-[12px] font-semibold text-[#171614] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5 text-[#8A7452]" />}
                <span>
                  {copied
                    ? pickLang(lang, { en: 'Copied', zh: '已复制客服号', ko: '복사됨', ja: 'コピー済み', fr: 'Copié' })
                    : supportHandle}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 rounded-xl border border-[#E6E1D8] bg-white hover:bg-[#F8F7F4] text-[12px] font-medium text-[#4D4943] cursor-pointer"
              >
                {pickLang(lang, { en: 'Close', zh: '完成返回', ko: '닫기', ja: '閉じる', fr: 'Fermer' })}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#8D867B] text-center flex items-center justify-center gap-1">
            <Headset className="w-3 h-3 text-[#8A7452]" />
            <span>
              {pickLang(lang, {
                en: '24/7 Concierge Desk · Verification & Telegram Exchange',
                zh: '7×24 专属人工礼宾 · 认证开通与飞机号互换对接',
                ko: '24시간 전담 컨시어지 · 회원 인증 및 텔레그램 연결',
                ja: '24時間専属コンシェルジュ · 認証と連絡先交換',
                fr: 'Conciergerie 24/7 · Vérification & Mise en relation',
              })}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
