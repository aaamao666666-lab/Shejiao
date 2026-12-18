import { Film, Heart, MessageCircle, Mic, X } from 'lucide-react';
import { pickLang, translate, type Lang } from '../data/i18n';
import type { CompanionProfile } from '../data/profiles';
import { EditorialPortrait } from './EditorialPortrait';

export type NotificationKind = 'message' | 'like' | 'ktv' | 'cinema';

export interface FloatingMessageAlert {
  id: string;
  profile: CompanionProfile;
  text: string;
  source: 'chat' | 'sports';
  kind?: NotificationKind;
  unreadCount: number;
  ts: number;
}

interface MessageAlertToastProps {
  lang: Lang;
  alert: FloatingMessageAlert | null;
  onOpen: (alert: FloatingMessageAlert) => void;
  onDismiss: () => void;
}

export function MessageAlertToast({
  lang,
  alert,
  onOpen,
  onDismiss,
}: MessageAlertToastProps) {
  if (!alert) return null;

  const t = (k: string) => translate(lang, k);
  const kind: NotificationKind =
    alert.kind ?? (alert.source === 'sports' ? 'cinema' : 'message');

  const meta = (() => {
    switch (kind) {
      case 'like':
        return {
          icon: Heart,
          label: pickLang(lang, {
            en: 'New Like',
            zh: '收到点赞',
            ko: '좋아요',
            ja: 'いいね',
            fr: 'J’aime',
          }),
          cta: pickLang(lang, {
            en: 'View',
            zh: '去查看',
            ko: '보기',
            ja: '確認',
            fr: 'Voir',
          }),
        };
      case 'ktv':
        return {
          icon: Mic,
          label: pickLang(lang, {
            en: 'KTV Team',
            zh: '唱歌组队',
            ko: '노래방 초대',
            ja: 'カラオケ',
            fr: 'Équipe KTV',
          }),
          cta: pickLang(lang, {
            en: 'Join',
            zh: '去组队',
            ko: '참여',
            ja: '参加',
            fr: 'Rejoindre',
          }),
        };
      case 'cinema':
        return {
          icon: Film,
          label: pickLang(lang, {
            en: 'Movie Invite',
            zh: '看电影邀请',
            ko: '영화 초대',
            ja: '映画招待',
            fr: 'Cinéma',
          }),
          cta: pickLang(lang, {
            en: 'Watch',
            zh: '去观看',
            ko: '보기',
            ja: '観る',
            fr: 'Voir',
          }),
        };
      default:
        return {
          icon: MessageCircle,
          label: t('toast.newMsg'),
          cta: t('toast.replyNow'),
        };
    }
  })();

  const BadgeIcon = meta.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[72px] inset-x-3 sm:inset-x-auto sm:right-5 sm:w-[388px] z-[70] animate-toast-in pointer-events-auto"
    >
      <div
        onClick={() => onOpen(alert)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(alert);
          }
        }}
        className="w-full rounded-2xl bg-gradient-to-r from-[#065F46] via-[#047857] to-[#059669] text-white border border-[#34D399]/55 shadow-[0_18px_45px_rgba(4,120,87,0.38)] p-3.5 flex items-center gap-3 cursor-pointer hover:brightness-[1.04] transition-all"
      >
        {/* Sender Avatar + Emerald Online Ring + Unread Counter */}
        <div className="relative shrink-0">
          <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-[#6EE7B7] bg-[#064E3B] shadow-sm">
            <EditorialPortrait
              profile={alert.profile}
              compact
              className="w-full h-full"
            />
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#34D399] ring-2 ring-[#065F46]"
          >
            <span className="absolute inset-0 rounded-full bg-[#6EE7B7] animate-ping opacity-75" />
          </span>
          {alert.unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-[#10B981] text-white border-2 border-[#065F46] text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow-xs">
              {alert.unreadCount > 9 ? '9+' : alert.unreadCount}
            </span>
          )}
        </div>

        {/* Notification Body */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/18 text-[#ECFDF5] text-[10px] font-semibold tracking-wide shrink-0">
              <BadgeIcon className="w-3 h-3 text-[#6EE7B7]" />
              {meta.label}
            </span>
            <p className="text-[14px] font-semibold text-white truncate">
              {alert.profile.name}
            </p>
            <span className="ml-auto text-[10.5px] text-[#A7F3D0] whitespace-nowrap shrink-0">
              {t('toast.justNow')}
            </span>
          </div>
          <p className="mt-1 text-[12.5px] text-[#ECFDF5]/95 line-clamp-2 leading-snug">
            {alert.text}
          </p>
        </div>

        {/* View / Dismiss Actions */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            aria-label="Dismiss alert"
            className="w-6 h-6 rounded-full bg-white/12 hover:bg-white/25 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-white text-[#065F46] text-[11px] font-bold whitespace-nowrap shadow-xs">
            {meta.cta}
          </span>
        </div>
      </div>
    </div>
  );
}
