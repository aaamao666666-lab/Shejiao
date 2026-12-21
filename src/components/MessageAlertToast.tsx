import { Film, Heart, MessageCircle, Mic, Sparkles, X } from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import type { CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';

export type NotificationKind = 'message' | 'like' | 'ktv' | 'cinema' | 'match';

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
      case 'match':
        return {
          icon: Sparkles,
          label: pickLang(lang, {
            en: 'City Match',
            zh: '系统匹配',
            ko: '시스템 매칭',
            ja: 'システムマッチ',
            fr: 'Match Local',
          }),
          cta: pickLang(lang, {
            en: 'Say Hi',
            zh: '打招呼',
            ko: '인사하기',
            ja: '挨拶する',
            fr: 'Saluer',
          }),
        };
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
            zh: '唱歌邀请',
            ko: '노래방 초대',
            ja: 'カラオケ',
            fr: 'Équipe KTV',
          }),
          cta: pickLang(lang, {
            en: 'Join',
            zh: '去唱歌',
            ko: '참여',
            ja: '参加',
            fr: 'Rejoindre',
          }),
        };
      case 'cinema':
        return {
          icon: Film,
          label: pickLang(lang, {
            en: 'Match Live',
            zh: '直播看球赛',
            ko: '경기 라이브',
            ja: 'ライブ観戦',
            fr: 'Match Live',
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
  const matchHeadline = pickLang(lang, {
    en: 'System matched you with a nearby online local friend!',
    zh: '系统为您匹配到附近在线的同城好友！',
    ko: '시스템이 근처 온라인 로컬 친구를 매칭해 드렸습니다!',
    ja: '近くのオンライン地元フレンドとマッチングしました！',
    fr: 'Le système vous a trouvé une amie locale en ligne à proximité !',
  });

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
        className="relative overflow-hidden w-full rounded-2xl bg-gradient-to-r from-[#064E3B]/52 via-[#047857]/46 to-[#059669]/52 backdrop-blur-2xl text-white border border-[#A7F3D0]/45 shadow-[0_20px_50px_rgba(4,120,87,0.32),inset_0_1px_0_rgba(255,255,255,0.28)] p-3.5 flex items-center gap-3 cursor-pointer hover:brightness-[1.06] transition-all"
      >
        {/* Translucent Glass Sheen + Red Heartbeat ECG Line Flashing Across */}
        <svg
          aria-hidden="true"
          viewBox="0 0 380 84"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="ecgRedSweep" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.2" />
              <stop offset="45%" stopColor="#FF2E54" stopOpacity="0.95" />
              <stop offset="75%" stopColor="#FF6B81" stopOpacity="1" />
              <stop offset="100%" stopColor="#FFE4E6" stopOpacity="0.9" />
            </linearGradient>
            <filter id="ecgRedGlow" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="1.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle Faint Red ECG Trace Baseline */}
          <path
            d="M0 54 L66 54 L74 49 L81 54 L87 59 L95 20 L103 69 L111 46 L118 54 L185 54 L194 49 L201 54 L207 60 L216 14 L225 71 L234 45 L242 54 L380 54"
            fill="none"
            stroke="#FF3B5C"
            strokeOpacity="0.18"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Flashing / Sweeping Red Heartbeat ECG Pulse Line */}
          <path
            pathLength={100}
            d="M0 54 L66 54 L74 49 L81 54 L87 59 L95 20 L103 69 L111 46 L118 54 L185 54 L194 49 L201 54 L207 60 L216 14 L225 71 L234 45 L242 54 L380 54"
            fill="none"
            stroke="url(#ecgRedSweep)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#ecgRedGlow)"
            className="animate-ecg-sweep"
          />
        </svg>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-11 top-2 text-[#FF4D6D]/85 text-[11px] animate-heart-soft select-none drop-shadow-[0_0_6px_rgba(255,59,92,0.7)]"
        >
          ❤️
        </span>

        {/* Sender Avatar + Emerald Online Ring + Unread Counter */}
        <div className="relative z-10 shrink-0">
          <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-[#A7F3D0]/85 bg-[#064E3B]/70 shadow-sm">
            <EditorialPortrait
              profile={alert.profile}
              compact
              className="w-full h-full"
            />
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#34D399] ring-2 ring-[#065F46]/90"
          >
            <span className="absolute inset-0 rounded-full bg-[#6EE7B7] animate-ping opacity-75" />
          </span>
          {alert.unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-[#10B981]/95 text-white border-2 border-[#065F46] text-[10px] font-bold font-mono-tabular flex items-center justify-center shadow-xs">
              {alert.unreadCount > 9 ? '9+' : alert.unreadCount}
            </span>
          )}
        </div>

        {/* Notification Body */}
        <div className="relative z-10 min-w-0 flex-1">
          {kind === 'match' && (
            <p className="text-[11px] font-semibold text-[#D1FAE5] tracking-wide truncate mb-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]">
              {matchHeadline}
            </p>
          )}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/20 backdrop-blur-sm text-[#ECFDF5] text-[10px] font-semibold tracking-wide shrink-0">
              <BadgeIcon className="w-3 h-3 text-[#A7F3D0]" />
              {meta.label}
            </span>
            <p className="text-[14px] font-semibold text-white truncate">
              {alert.profile.name}
            </p>
            <span className="ml-auto text-[10.5px] text-[#D1FAE5] whitespace-nowrap shrink-0">
              {t('toast.justNow')}
            </span>
          </div>
          <p className="mt-1 text-[12.5px] text-[#ECFDF5]/95 line-clamp-2 leading-snug">
            {alert.text}
          </p>
        </div>

        {/* View / Dismiss Actions */}
        <div className="relative z-10 flex flex-col items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            aria-label="Dismiss alert"
            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/28 text-white/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-white/92 text-[#065F46] text-[11px] font-bold whitespace-nowrap shadow-xs">
            {meta.cta}
          </span>
        </div>
      </div>
    </div>
  );
}
