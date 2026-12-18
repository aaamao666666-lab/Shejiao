import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Headset,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  ShieldAlert,
  X,
} from 'lucide-react';
import { pickLang, type Lang } from '../data/i18n';
import type { CompanionProfile } from '../data/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import type { NotificationKind } from './MessageAlertToast';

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
  onClose: () => void;
}

export function MembershipGateModal({
  lang,
  context,
  onClose,
}: MembershipGateModalProps) {
  const [copied, setCopied] = useState(false);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const isZh = lang === 'zh';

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

  const kindInfo = (() => {
    switch (context.kind) {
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
            en: 'Movie Watch Invite',
            zh: '同城看电影邀约权限',
            ko: '영화 동시 시청 권한',
            ja: '映画同時視聴権限',
            fr: 'Invitation Cinéma',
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
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#171614]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in"
      >
        {/* Top Swipe-Down Handle + Editorial Dark Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white cursor-grab active:cursor-grabbing select-none"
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
                    en: 'Unverified Member',
                    zh: '暂未认证会员',
                    ko: '미인증 회원',
                    ja: '未認証メンバー',
                    fr: 'Membre non vérifié',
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
        <div className="p-5 bg-white space-y-4">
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
                      en: 'Partner chat & invite responses require verified membership.',
                      zh: '找另一半聊天与响应邀请需先完成会员认证。',
                      ko: '파트너 채팅 및 초대 응답은 회원 인증이 필요합니다.',
                      ja: 'パートナーチャットと招待への応答には会員認証が必要です。',
                      fr: 'La discussion et les invitations nécessitent un compte vérifié.',
                    })}
                </p>
              </div>
            </div>
          )}

          {/* Clear Concierge Verification Notice */}
          <div className="p-3.5 rounded-xl bg-[#FDF7ED] border border-[#E5C998] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#171614]">
              <ShieldAlert className="w-4 h-4 text-[#8A7452] shrink-0" />
              <span>
                {pickLang(lang, {
                  en: 'Membership Not Verified · Contact Support',
                  zh: '暂未认证会员 · 需要联系客服开通权限',
                  ko: '미인증 회원 · 고객센터 권한 활성화 필요',
                  ja: '未認証メンバー · サポートでの有効化が必要です',
                  fr: 'Compte non vérifié · Contacter le support',
                })}
              </span>
            </div>
            <p className="text-[12.5px] leading-relaxed text-[#4D4943]">
              {pickLang(lang, {
                en: 'Your account is not yet verified to reply to DMs, view likes, or join KTV singing & movie invites.',
                zh: '您当前尚未认证平台会员，暂时无法直接开启私聊、查看点赞详情或响应 KTV 唱歌组队、看电影邀约。',
                ko: '아직 회원 인증이 완료되지 않아 1:1 메시지, 좋아요 상세, KTV 노래방 및 영화 초대에 바로 참여할 수 없습니다.',
                ja: '現在アカウントが未認証のため、DM返信・いいね詳細・KTVや映画招待への参加が制限されています。',
                fr: 'Votre compte n’est pas encore vérifié pour répondre aux messages, voir les J’aime ou rejoindre le KTV et le cinéma.',
              })}
            </p>
            <p className="text-[12px] font-medium leading-relaxed text-[#8A7452]">
              {pickLang(lang, {
                en: 'Partner matching and 1-on-1 chat connections are also arranged exclusively through Concierge Support.',
                zh: '找另一半聊天与 1 对 1 专属社交对接，也统一通过官方客服人工审核并安排对接。',
                ko: '파트너 매칭과 1:1 대화 연결 역시 공식 고객센터를 통해 전담 지원됩니다.',
                ja: 'パートナー探しと1対1チャットのご手配もすべて公式コンシェルジュが窓口となります。',
                fr: 'La mise en relation et le chat privé 1-à-1 sont également coordonnés par notre support officiel.',
              })}
            </p>
          </div>

          {/* Customer Service CTA Block */}
          <div className="space-y-2">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10.5 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <TelegramLogo size="xs" />
              <span>
                {pickLang(lang, {
                  en: `Contact Support (${TELEGRAM_HANDLE})`,
                  zh: `联系官方客服开通 (${TELEGRAM_HANDLE})`,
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
                {pickLang(lang, { en: 'Later', zh: '稍后再说', ko: '나중에', ja: '後で', fr: 'Plus tard' })}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#8D867B] text-center flex items-center justify-center gap-1">
            <Headset className="w-3 h-3 text-[#8A7452]" />
            <span>
              {pickLang(lang, {
                en: '24/7 Concierge Desk · Verification & Partner Matching',
                zh: '7×24 专属人工礼宾 · 认证开通与寻伴一对一对接',
                ko: '24시간 전담 컨시어지 · 회원 인증 및 파트너 연결',
                ja: '24時間専属コンシェルジュ · 認証とパートナー手配',
                fr: 'Conciergerie 24/7 · Vérification & Mise en relation',
              })}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
