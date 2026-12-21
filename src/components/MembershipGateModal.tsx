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
} from '../lib/telegramAuth';

const TELEGRAM_HANDLE = '@Wendy990031';
const TELEGRAM_URL = 'https://t.me/Wendy990031';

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
  onSubmitTelegramApplication?: (
    userTelegram: string,
    profile?: CompanionProfile | null,
    meta?: { supportMessage?: string; hasMessagedSupport?: boolean; source?: 'application' | 'chat' }
  ) => Promise<{
    ok: boolean;
    error?: string;
    normalizedHandle?: string;
    companionName?: string;
  }>;
  onClose: () => void;
}

export function MembershipGateModal({
  lang,
  context,
  telegramAccount = null,
  onSubmitTelegramApplication,
  onClose,
}: MembershipGateModalProps) {
  const [copied, setCopied] = useState(false);
  const [tgInput, setTgInput] = useState(telegramAccount ?? '');
  const [supportMessage, setSupportMessage] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(false);
  const [tgErr, setTgErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appliedInfo, setAppliedInfo] = useState<{
    handle: string;
    companionName: string;
  } | null>(null);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const { viewportStyle } = useMobileViewportLock(context.open);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (context.open) {
      setTgInput(telegramAccount ?? '');
      setSupportMessage(
        isZh
          ? `你好客服 @Wendy990031，我已登录飞机号申请添加 ${context.profile?.firstName || '对方'}`
          : `Hi @Wendy990031, I logged in on Telegram and apply to add ${context.profile?.firstName || 'companion'}`
      );
      setMessagedSupport(Boolean(telegramAccount));
      setTgErr('');
      setAppliedInfo(null);
    }
  }, [context.open, telegramAccount, context.profile?.id, context.profile?.firstName, isZh]);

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
      await navigator.clipboard.writeText(TELEGRAM_HANDLE);
    } catch {
      // ignore clipboard fallback
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeTelegramHandle(tgInput);
    if (!isValidLoggableTelegramHandle(normalized)) {
      setTgErr(
        pickLang(lang, {
          en: 'Enter a valid loggable Telegram @username (5–32 chars starting with a letter) or +phone.',
          zh: '请输入可正常登录的 Telegram 飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）',
          ko: '로그인 가능한 유효한 텔레그램 @아이디를 입력해 주세요.',
          ja: 'ログイン可能な有効な Telegram ID を入力してください。',
          fr: 'Saisissez un identifiant Telegram valide et actif.',
        })
      );
      return;
    }

    if (!messagedSupport || !supportMessage.trim()) {
      setTgErr(
        isZh
          ? '飞机号必须已登录并给客服 @Wendy990031 发过消息，请先发送消息、填写内容并勾选确认。'
          : 'Please log into Telegram, message @Wendy990031 first, enter your message and check the box.'
      );
      return;
    }

    if (!onSubmitTelegramApplication) return;
    setTgErr('');
    setSubmitting(true);
    try {
      const res = await onSubmitTelegramApplication(normalized, context.profile, {
        supportMessage: supportMessage.trim(),
        hasMessagedSupport: true,
        source: 'application',
      });
      if (res.ok) {
        setAppliedInfo({
          handle: res.normalizedHandle || normalized,
          companionName: res.companionName || context.profile?.firstName || (isZh ? '对方' : 'Companion'),
        });
      } else {
        setTgErr(
          res.error ||
            (isZh
              ? '提交失败：请确认该飞机号可登录且已给客服 @Wendy990031 发过消息。'
              : 'Failed: please verify your Telegram handle is loggable and messaged Support.')
        );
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
                    en: 'Concierge & Telegram Exchange',
                    zh: '申请联系添加飞机号 · 客服核验',
                    ko: '회원 인증 및 텔레그램 연결',
                    ja: '認証・Telegram交換申請',
                    fr: 'Vérification & Échange Telegram',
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
                      en: 'Partner chat & Telegram exchange require an active Telegram account that messaged Support.',
                      zh: '联系添加飞机号需使用可登录账号并给客服发过消息，后台核验后发送给对方。',
                      ko: '파트너 채팅 및 텔레그램 연결은 고객센터를 통해 전달됩니다.',
                      ja: 'Telegram連絡先の伝達はコンシェルジュを通じて手配されます。',
                      fr: 'L’échange Telegram est coordonné via notre support.',
                    })}
                </p>
              </div>
            </div>
          )}

          {/* Direct Application Form */}
          <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#86EFAC] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#065F46]">
              <span className="inline-flex items-center gap-1.5">
                <TelegramLogo size="xs" />
                <span>
                  {pickLang(lang, {
                    en: 'Send Loggable Telegram (Messaged Support)',
                    zh: '提交飞机号给客服并发送给对方（须已给客服发消息）',
                    ko: '고객센터로 내 텔레그램 전달 신청하기',
                    ja: 'サポート経由で相手に Telegram ID を送信',
                    fr: 'Envoyer votre Telegram via le support',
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
                      ? `已将可登录飞机号 ${appliedInfo.handle} 发送给 ${appliedInfo.companionName}，后台已记录！`
                      : `Sent ${appliedInfo.handle} to ${appliedInfo.companionName} and logged in backend!`}
                  </span>
                </p>
                <p className="text-[11.5px] text-[#4D4943] leading-relaxed">
                  {isZh
                    ? `后台「飞机账号」列表与客服 ${TELEGRAM_HANDLE} 均已收到您的申请与发信记录，可直接使用此飞机号登录平台。`
                    : `Logged in admin Telegram registry and Concierge ${TELEGRAM_HANDLE}. You can also sign in with this Telegram handle anytime.`}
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
                      ? '填写可登录的飞机号（例如 @alex_chen，5-32位）'
                      : 'Your loggable Telegram @username'
                  }
                  className="w-full h-9.5 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[13px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#059669]"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#065F46]">
                    {isZh ? '第 1 步：用该飞机号给客服发一条消息' : 'Step 1: Message @Wendy990031'}
                  </span>
                  <a
                    href={TELEGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#047857] hover:underline inline-flex items-center gap-0.5"
                  >
                    <span>{isZh ? `点此联系 ${TELEGRAM_HANDLE}` : `Open ${TELEGRAM_HANDLE}`}</span>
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
                      ? '填写您给客服发送的消息内容（后台将同步显示）'
                      : 'Message sent to Support (shown in backend)'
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
                      ? `第 2 步：我已使用此飞机号登录并给客服 ${TELEGRAM_HANDLE} 发过消息`
                      : `Step 2: Confirmed this Telegram logged in & messaged ${TELEGRAM_HANDLE}`}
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
                      en: `Verify & Send to ${context.profile?.firstName || 'Her'}`,
                      zh: `提交给后台与客服 · 发送飞机号给${context.profile?.firstName || '对方'}`,
                      ko: '고객센터 신청 · 내 텔레그램 보내기',
                      ja: 'サポートへ申請 · 相手にIDを送る',
                      fr: 'Valider & Envoyer mon Telegram',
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
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <TelegramLogo size="xs" />
              <span>
                {pickLang(lang, {
                  en: `Message Concierge (${TELEGRAM_HANDLE})`,
                  zh: `直接打开客服飞机 (${TELEGRAM_HANDLE})`,
                  ko: `공식 고객센터 연결 (${TELEGRAM_HANDLE})`,
                  ja: `公式サポートへ連絡 (${TELEGRAM_HANDLE})`,
                  fr: `Contacter le support (${TELEGRAM_HANDLE})`,
                })}
              </span>
            </a>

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
                    : TELEGRAM_HANDLE}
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
