import { useEffect, useState } from 'react';
import { ExternalLink, Mail, X } from 'lucide-react';
import { translate, type Lang } from '../data/i18n';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';

interface LoginModalProps {
  lang: Lang;
  open: boolean;
  requireTelegram?: boolean;
  currentTelegram?: string | null;
  onClose: () => void;
  onSignIn: (email: string) => void;
  onSignInTelegram: (handle: string) => void;
}

type LoginTab = 'telegram' | 'email';

const TELEGRAM_OFFICIAL_URL = 'https://t.me/Wendy990031';

function normalizeTelegramHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/\/.*$/, '');
  if (!cleaned) return '';
  if (/^\+?\d[\d\s-]{5,}$/.test(cleaned)) return cleaned;
  return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function LoginModal({
  lang,
  open,
  requireTelegram = false,
  currentTelegram = null,
  onClose,
  onSignIn,
  onSignInTelegram,
}: LoginModalProps) {
  const [tab, setTab] = useState<LoginTab>('telegram');
  const [tgInput, setTgInput] = useState(currentTelegram ?? '');
  const [tgError, setTgError] = useState('');
  const [email, setEmail] = useState('');
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const t = (k: string) => translate(lang, k);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (open) {
      setTab('telegram');
      setTgInput(currentTelegram ?? '');
      setTgError('');
    }
  }, [open, currentTelegram]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleTelegramSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeTelegramHandle(tgInput);
    if (!normalized || normalized.length < 3) {
      setTgError(t('login.tgErr'));
      return;
    }
    setTgError('');
    onSignInTelegram(normalized);
    onClose();
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim() || 'member@urbancompanion.app';
    onSignIn(cleaned);
    setEmail('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#171614]/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[356px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in"
      >
        {/* Top Swipe-Down Drag Handle + Compact Editorial Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white cursor-grab active:cursor-grabbing select-none"
        >
          <div className="pt-2 flex justify-center">
            <span className="w-9 h-1 rounded-full bg-white/30" />
          </div>
          <div className="px-5 pt-2 pb-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UrbanCompanionLogo size="sm" />
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-medium leading-tight tracking-tight truncate">
                {requireTelegram
                  ? isZh
                    ? '绑定飞机账号'
                    : 'Bind Telegram'
                  : isZh
                    ? '会员登录'
                    : 'Member Sign In'}
              </h3>
              <p className="text-[11px] text-[#C5AE87] truncate">
                {isZh ? '1 对 1 专属约会 · 安全实名验证' : '1-on-1 Exclusive · Verified Access'}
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

        {/* Compact Body */}
        <div className="p-5 bg-white space-y-4">
          {/* Clean Segmented Method Toggle (keeps modal compact — only 1 form visible at a time) */}
          {!requireTelegram && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4EFE6] border border-[#E6E1D8]">
              <button
                type="button"
                onClick={() => setTab('telegram')}
                className={`h-8 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'telegram'
                    ? 'bg-[#171614] text-white shadow-xs'
                    : 'text-[#5C564E] hover:text-[#171614]'
                }`}
              >
                <TelegramLogo size="xs" />
                <span>{isZh ? '飞机账号' : 'Telegram'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('email')}
                className={`h-8 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'email'
                    ? 'bg-[#171614] text-white shadow-xs'
                    : 'text-[#5C564E] hover:text-[#171614]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{isZh ? '邮箱登录' : 'Email'}</span>
              </button>
            </div>
          )}

          {tab === 'telegram' || requireTelegram ? (
            <form onSubmit={handleTelegramSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="loginTelegram"
                  className="block text-[12px] font-medium text-[#4D4943] mb-1.5"
                >
                  {isZh ? '输入您的 Telegram 飞机号或手机号' : 'Telegram @username or phone'}
                </label>
                <input
                  id="loginTelegram"
                  type="text"
                  value={tgInput}
                  onChange={(e) => {
                    setTgInput(e.target.value);
                    if (tgError) setTgError('');
                  }}
                  placeholder={isZh ? '例如 @username' : 'e.g. @username'}
                  autoFocus
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614] focus:bg-white transition-colors"
                />
                {tgError && (
                  <p className="mt-1 text-[11.5px] font-medium text-[#B3402F]">{tgError}</p>
                )}
              </div>

              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13.5px] font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <TelegramLogo size="xs" />
                <span>{t('login.tgBtn')}</span>
              </button>

              <div className="pt-0.5 flex items-center justify-between text-[11.5px]">
                <span className="text-[#7C766D]">
                  {isZh ? '需要官方人工协助？' : 'Need verification help?'}
                </span>
                <a
                  href={TELEGRAM_OFFICIAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#8A7452] hover:text-[#171614] inline-flex items-center gap-1 transition-colors"
                >
                  <span>@Wendy990031</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </form>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="loginEmail"
                  className="block text-[12px] font-medium text-[#4D4943] mb-1.5"
                >
                  {t('login.email')}
                </label>
                <input
                  id="loginEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoFocus
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614] focus:bg-white transition-colors"
                />
              </div>

              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                {t('login.register')}
              </button>
            </form>
          )}

          <p className="pt-2 border-t border-[#EFECE6] text-[11px] leading-relaxed text-[#8D867B] text-center">
            {isZh
              ? '继续即表示年满 18 岁，并同意 1 对 1 专属约会礼仪与隐私条款。'
              : 'By continuing you confirm 18+ and agree to our 1-on-1 etiquette & privacy policy.'}
          </p>
        </div>
      </div>
    </div>
  );
}
