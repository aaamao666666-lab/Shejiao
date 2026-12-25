import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mail, X } from 'lucide-react';
import { pickLang, translate, type Lang } from '../catalog/i18n';
import { TelegramLogo, UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import { getOrCreateClientId } from '../lib/clientTelemetry';
import {
  isValidLoggableTelegramHandle,
  normalizeTelegramHandle,
  normalizeWhatsappContact,
} from '../lib/telegramAuth';
import {
  buildTelegramUrl,
  getActiveTelegramSupportLinks,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';

interface LoginModalProps {
  lang: Lang;
  open: boolean;
  requireTelegram?: boolean;
  currentTelegram?: string | null;
  onClose: () => void;
  onSignIn: (email: string) => void;
  onSignInTelegram: (
    handle: string,
    meta?: { supportMessage?: string; userId?: string; whatsapp?: string }
  ) => void;
  onSignInGoogle?: (payload: {
    email: string;
    name: string;
    avatarUrl?: string;
  }) => void;
}

type LoginTab = 'telegram' | 'email';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export function LoginModal({
  lang,
  open,
  requireTelegram = false,
  currentTelegram = null,
  onClose,
  onSignIn,
  onSignInTelegram,
  onSignInGoogle,
}: LoginModalProps) {
  const [tab, setTab] = useState<LoginTab>('telegram');
  const [tgInput, setTgInput] = useState(currentTelegram ?? '');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [supportMsgInput, setSupportMsgInput] = useState('');
  const [messagedSupport, setMessagedSupport] = useState(false);
  const [tgSubmitting, setTgSubmitting] = useState(false);
  const [tgError, setTgError] = useState('');
  const [email, setEmail] = useState('');

  // Google direct login state
  const [googleClientId, setGoogleClientId] = useState<string>('');
  const [googlePanelOpen, setGooglePanelOpen] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const { viewportStyle } = useMobileViewportLock(open);
  const supportConfig = useSiteSupportConfig();
  const supportTg = getSupportHandleForEntry(supportConfig, 'verify');
  const supportTgUrl = buildTelegramUrl(supportTg);
  const activeTgLinks = getActiveTelegramSupportLinks(supportConfig);
  const t = (k: string) => translate(lang, k);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (open) {
      setTab('telegram');
      setTgInput(currentTelegram ?? '');
      setWhatsappInput('');
      setSupportMsgInput('');
      setMessagedSupport(false);
      setTgError('');
      setGooglePanelOpen(false);
      setGoogleError('');
      fetch('/api/auth/google/config')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { enabled?: boolean; clientId?: string } | null) => {
          if (d?.enabled && d.clientId) {
            setGoogleClientId(d.clientId);
          }
        })
        .catch(() => {
          // fallback to direct Gmail account binding
        });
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

  const completeGoogleServerLogin = async (payload: {
    idToken?: string;
    email?: string;
    name?: string;
  }) => {
    setGoogleSubmitting(true);
    setGoogleError('');
    try {
      const res = await fetch('/api/auth/google/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: getOrCreateClientId(),
          lang,
          ...payload,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { email?: string; name?: string; avatarUrl?: string };
      };
      if (!res.ok || !data.user?.email) {
        setGoogleError(
          data.error ||
            (isZh ? '请输入有效的 Google 邮箱地址' : 'Please enter a valid Google email')
        );
        return;
      }
      onSignInGoogle?.({
        email: data.user.email,
        name: data.user.name || data.user.email.split('@')[0],
        avatarUrl: data.user.avatarUrl,
      });
      onClose();
    } catch {
      setGoogleError(isZh ? '网络同步失败，请稍后重试' : 'Network error, please retry');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleGoogleQuickClick = () => {
    setGoogleError('');
    if (googleClientId) {
      const startGsi = () => {
        const gsi = window.google?.accounts?.id;
        if (gsi) {
          gsi.initialize({
            client_id: googleClientId,
            callback: (resp) => {
              if (resp.credential) {
                void completeGoogleServerLogin({ idToken: resp.credential });
              } else {
                setGooglePanelOpen(true);
              }
            },
          });
          gsi.prompt();
          setGooglePanelOpen(true);
        } else {
          setGooglePanelOpen(true);
        }
      };

      if (window.google?.accounts?.id) {
        startGsi();
      } else {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = startGsi;
        script.onerror = () => setGooglePanelOpen(true);
        document.head.appendChild(script);
      }
      return;
    }

    setGooglePanelOpen((prev) => !prev);
  };

  const handleGoogleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawEmail = googleEmail.trim();
    if (!rawEmail || !rawEmail.includes('@')) {
      setGoogleError(
        pickLang(lang, {
          en: 'Enter your Google email (e.g. name@gmail.com)',
          zh: '请输入您的 Google 邮箱（例如 name@gmail.com）',
          ko: 'Google 이메일을 입력하세요',
          ja: 'Google メールアドレスを入力してください',
          fr: 'Saisissez votre adresse Google',
        })
      );
      return;
    }
    void completeGoogleServerLogin({
      email: rawEmail,
      name: googleName.trim() || undefined,
    });
  };

  const handleTelegramSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeTelegramHandle(tgInput);
    if (!isValidLoggableTelegramHandle(normalized)) {
      setTgError(
        isZh
          ? '请输入可正常登录 Telegram 的有效飞机号（5-32位字母开头的 @用户名 或带区号 +手机号）'
          : 'Enter a valid loggable Telegram @username (5–32 chars) or +phone'
      );
      return;
    }
    const cleanSupportMsg = supportMsgInput.trim();
    const cleanWhatsapp = normalizeWhatsappContact(whatsappInput);
    setTgError('');
    setTgSubmitting(true);
    try {
      const res = await fetch('/api/auth/telegram/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: getOrCreateClientId(),
          telegramHandle: normalized,
          whatsapp: cleanWhatsapp || undefined,
          supportMessage: cleanSupportMsg || undefined,
          hasMessagedSupport: messagedSupport,
          lang,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        userId?: string;
        user?: { telegramHandle?: string; whatsapp?: string };
      };
      if (!res.ok || !data.ok) {
        setTgError(data.error || t('login.tgErr'));
        return;
      }
      onSignInTelegram(data.user?.telegramHandle || normalized, {
        supportMessage: cleanSupportMsg,
        userId: data.userId,
        whatsapp: data.user?.whatsapp || cleanWhatsapp || undefined,
      });
      onClose();
    } catch {
      setTgError(isZh ? '服务器连接失败，请重试' : 'Server unreachable, please retry');
    } finally {
      setTgSubmitting(false);
    }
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
      style={viewportStyle}
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#171614]/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[382px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in max-h-[92dvh] flex flex-col"
      >
        {/* Fixed Compact Editorial Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white shrink-0"
        >
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UrbanCompanionLogo size="sm" />
              <div className="min-w-0">
                <h3 className="font-display text-[17px] font-medium leading-tight tracking-tight truncate">
                  {requireTelegram
                    ? isZh
                      ? '绑定可登录飞机账号'
                      : 'Bind Verified Telegram'
                    : isZh
                      ? '会员登录'
                      : 'Member Sign In'}
                </h3>
                <p className="text-[11px] text-[#C5AE87] truncate">
                  {isZh ? '1 对 1 专属约会 · 后台实时同步' : '1-on-1 Exclusive · Instant Sync'}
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
          {/* Direct Google Sign-In Button */}
          {!requireTelegram && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoogleQuickClick}
                disabled={googleSubmitting}
                className="w-full h-10.5 px-3.5 rounded-xl border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#171614] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2.5 shadow-xs transition-colors cursor-pointer disabled:opacity-55"
              >
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                <span>
                  {pickLang(lang, {
                    en: 'Continue with Google',
                    zh: '使用 Google 账号直接登录',
                    ko: 'Google 계정으로 계속하기',
                    ja: 'Google アカウントでログイン',
                    fr: 'Continuer avec Google',
                  })}
                </span>
              </button>

              {googlePanelOpen && (
                <form
                  onSubmit={handleGoogleFormSubmit}
                  className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E2E6EC] space-y-2.5 animate-modal-in"
                >
                  <p className="text-[11.5px] font-semibold text-[#171614]">
                    {pickLang(lang, {
                      en: 'Sign in with Google Account (Instant Backend Sync)',
                      zh: 'Google 账号直登（登录后立即同步显示在运营后台）',
                      ko: 'Google 계정 바로 로그인 (관리자 백엔드 즉시 동기화)',
                      ja: 'Google ログイン（管理画面へ即時反映）',
                      fr: 'Connexion Google (synchronisation immédiate)',
                    })}
                  </p>
                  <input
                    type="email"
                    value={googleEmail}
                    onChange={(e) => {
                      setGoogleEmail(e.target.value);
                      if (googleError) setGoogleError('');
                    }}
                    placeholder="yourname@gmail.com"
                    autoFocus
                    className="w-full h-9.5 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[13px] text-[#171614] focus:outline-none focus:border-[#4285F4]"
                  />
                  <input
                    type="text"
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    placeholder={isZh ? '昵称（选填）' : 'Display name (optional)'}
                    className="w-full h-9 px-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] focus:outline-none focus:border-[#4285F4]"
                  />
                  {googleError && (
                    <p className="text-[11.5px] font-medium text-[#B3402F]">{googleError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={googleSubmitting}
                    className="w-full h-9.5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
                  >
                    {googleSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {pickLang(lang, {
                        en: 'Confirm Google Sign In',
                        zh: '确认 Google 登录并进入',
                        ko: 'Google 로그인 확인',
                        ja: 'Google ログイン確定',
                        fr: 'Confirmer Google',
                      })}
                    </span>
                  </button>
                </form>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-[#EFECE6]" />
                <span className="px-2.5 text-[10.5px] uppercase tracking-wider text-[#8D867B]">
                  {isZh ? '或使用' : 'OR'}
                </span>
                <div className="flex-1 border-t border-[#EFECE6]" />
              </div>
            </div>
          )}

          {/* Clean Segmented Method Toggle */}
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
            <form onSubmit={(e) => void handleTelegramSubmit(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="loginTelegram"
                  className="block text-[12px] font-medium text-[#4D4943] mb-1.5"
                >
                  {isZh
                    ? '输入可登录的 Telegram 飞机号（@用户名 或 +手机号）'
                    : 'Loggable Telegram @username or +phone'}
                </label>
                <input
                  id="loginTelegram"
                  type="text"
                  value={tgInput}
                  onChange={(e) => {
                    setTgInput(e.target.value);
                    if (tgError) setTgError('');
                  }}
                  placeholder={isZh ? '例如 @alex_chen（5-32位字母开头）' : 'e.g. @alex_chen'}
                  autoFocus={requireTelegram}
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614] focus:bg-white transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="loginWhatsapp"
                  className="block text-[12px] font-medium text-[#4D4943] mb-1.5"
                >
                  {isZh
                    ? 'WhatsApp 联系方式（附加信息，选填可不填）'
                    : 'WhatsApp Contact (Optional)'}
                </label>
                <input
                  id="loginWhatsapp"
                  type="text"
                  value={whatsappInput}
                  onChange={(e) => setWhatsappInput(e.target.value)}
                  placeholder={isZh ? '例如 +1 555-0199（认证以飞机为主，可不填）' : 'e.g. +1 555-0199 (Optional)'}
                  className="w-full h-9.5 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614] focus:bg-white transition-colors"
                />
              </div>

              {/* Optional Step: Message Customer Service to request contact info & Certified Member status */}
              <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#A7F3D0] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#065F46]">
                    {isZh
                      ? `联系客服 ${supportTg} 要联系方式才算认证会员（选填）`
                      : `Contact ${supportTg} for details & Certified status (Optional)`}
                  </span>
                  <a
                    href={supportTgUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#047857] hover:underline inline-flex items-center gap-0.5 shrink-0"
                  >
                    <span>{isZh ? '找客服' : 'Message'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <input
                  type="text"
                  value={supportMsgInput}
                  onChange={(e) => {
                    setSupportMsgInput(e.target.value);
                    if (tgError) setTgError('');
                  }}
                  placeholder={
                    isZh
                      ? '备注消息内容（选填，不填也可直接提交解锁聊天）'
                      : 'Optional note for Support (leave blank to continue)'
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#A7F3D0] bg-white text-[12px] text-[#171614] focus:outline-none focus:border-[#059669]"
                />
                <label className="flex items-start gap-2 text-[11.5px] text-[#065F46] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={messagedSupport}
                    onChange={(e) => {
                      setMessagedSupport(e.target.checked);
                      if (tgError) setTgError('');
                    }}
                    className="mt-0.5 rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
                  />
                  <span>
                    {isZh
                      ? `我已联系客服 ${supportTg} 咨询联系方式（提交飞机号即可直接继续聊天）`
                      : `I have contacted Support ${supportTg} (optional for chat unlock)`}
                  </span>
                </label>
              </div>

              {tgError && (
                <p className="text-[11.5px] font-medium text-[#B3402F] leading-snug">{tgError}</p>
              )}

              <button
                type="submit"
                disabled={tgSubmitting}
                className="w-full h-10 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13.5px] font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
              >
                {tgSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : messagedSupport ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                ) : (
                  <TelegramLogo size="xs" />
                )}
                <span>{t('login.tgBtn')}</span>
              </button>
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
              ? `提交的飞机账号会立即同步至后台并解锁聊天；找客服 ${supportTg} 获取联系方式并通过审核后即成为认证会员。`
              : `Submitted Telegram handles sync immediately and unlock chat; contact ${supportTg} for contact details & Certified status.`}
          </p>
          {activeTgLinks.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {activeTgLinks.map((lnk) => (
                <a
                  key={lnk.id}
                  href={buildTelegramUrl(lnk.telegramHandle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-7 px-2 rounded-md border border-[#E6E1D8] bg-[#FAF8F4] hover:border-[#171614] text-[10.5px] font-medium text-[#171614] inline-flex items-center gap-1"
                >
                  <span>{lnk.label}</span>
                  <span className="font-mono-tabular text-[#0284C7]">{lnk.telegramHandle}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
