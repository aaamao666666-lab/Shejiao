import { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, Heart, MapPin, MessageSquare, X } from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import {
  containsInappropriateLanguage,
  profileAbout,
  profileJob,
  profileTags,
  type CompanionProfile,
  type ProfileComment,
} from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { InterestsDrawer } from './InterestsDrawer';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { getWabotChatAttrs, useCompanionOverrides } from '../lib/companionOverrides';

interface ProfileDetailModalProps {
  lang: Lang;
  profile: CompanionProfile | null;
  isSaved: boolean;
  customComments: ProfileComment[];
  onClose: () => void;
  onToggleSave: (id: string) => void;
  onAddComment: (profileId: string, text: string) => void;
  onStartChat: (profile: CompanionProfile) => void;
}

type DetailTab = 'profile' | 'hobbies' | 'feed' | 'comments';

export function ProfileDetailModal({
  lang,
  profile,
  isSaved,
  customComments,
  onClose,
  onToggleSave,
  onAddComment,
  onStartChat,
}: ProfileDetailModalProps) {
  const [tab, setTab] = useState<DetailTab>('profile');
  const [commentInput, setCommentInput] = useState('');
  const [warnBlocked, setWarnBlocked] = useState(false);
  const [interestsDrawerOpen, setInterestsDrawerOpen] = useState(false);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const overrides = useCompanionOverrides();

  useEffect(() => {
    setTab('profile');
    setCommentInput('');
    setWarnBlocked(false);
    setInterestsDrawerOpen(false);
  }, [profile?.id]);

  useEffect(() => {
    if (!profile) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [profile, onClose]);

  if (!profile) return null;

  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);

  const allComments = [...customComments, ...profile.comments];
  const tags = profileTags(profile, lang);

  const formatMomentAge = (days: number) => {
    if (days <= 0) return t('detail.justNow');
    if (days === 1) return t('detail.dayAgo');
    return t('detail.daysAgo', { days });
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commentInput.trim();
    if (!cleaned) return;
    if (containsInappropriateLanguage(cleaned)) {
      setWarnBlocked(true);
      return;
    }
    setWarnBlocked(false);
    onAddComment(profile.id, cleaned);
    setCommentInput('');
  };

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'profile', label: t('detail.tab.profile') },
    { id: 'hobbies', label: t('detail.tab.hobbies') },
    { id: 'feed', label: `${t('detail.tab.feed')} (${profile.moments.length})` },
    { id: 'comments', label: `${t('detail.tab.comments')} (${allComments.length})` },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-[#171614]/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] sm:w-[96vw] sm:max-w-[980px] sm:h-[94dvh] bg-white sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-modal-in border border-[#E6E1D8] relative"
      >
        {/* Top Swipe-Down Drag Handle Bar */}
        <div
          {...handleProps}
          className="absolute top-0 inset-x-0 z-30 h-7 flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
        >
          <span className="w-11 h-1.5 rounded-full bg-white/70 shadow-sm backdrop-blur-xs" />
        </div>

        {/* Floating Back & Close Controls (always accessible while scrolling) */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-3.5 z-30 h-9 px-3 rounded-full bg-black/50 backdrop-blur-md text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 hover:bg-black/70 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('chat.back')}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-3.5 z-30 w-9 h-9 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Unified Scrollable Hero + Sticky Tabs + Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Generous Portrait Hero framing the full person clearly */}
          <div className="relative h-[360px] sm:h-[420px] bg-[#1D1B18]">
            <EditorialPortrait
              profile={profile}
              focalClass="object-[50%_35%]"
              className="w-full h-full"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/20"
            />

            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-3 text-white">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-[28px] sm:text-[34px] font-medium leading-none truncate">
                  {profile.name}
                </h3>
                <p className="mt-1.5 text-[13px] sm:text-[14.5px] text-white/90 truncate">
                  {profileJob(profile, lang)} · {profile.city}, {profile.state}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleSave(profile.id)}
                className={`h-9 px-3.5 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5 backdrop-blur-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSaved
                    ? 'bg-white text-[#171614] border-white'
                    : 'bg-white/18 text-white border-white/35 hover:bg-white/28'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5 shrink-0" fill={isSaved ? 'currentColor' : 'none'} />
                <span>{isSaved ? t('disc.saved') : t('disc.save')}</span>
              </button>
            </div>
          </div>

          {/* Sticky Tab strip */}
          <div className="sticky top-0 z-10 bg-white px-4 sm:px-7 border-b border-[#E6E1D8] flex items-center gap-4 sm:gap-6 overflow-x-auto">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-3.5 text-[13px] sm:text-[14px] font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'border-[#171614] text-[#171614]'
                    : 'border-transparent text-[#7C766D] hover:text-[#171614]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Content Body */}
          <div className="px-5 sm:px-8 py-6 sm:py-7">
          {tab === 'profile' && (
            <div className="max-w-4xl mx-auto space-y-7">
              {/* Bio */}
              <div>
                <h4 className="text-[12px] font-semibold tracking-wider text-[#8A7452] mb-2">
                  {t('detail.about')}
                </h4>
                <p className="text-[15.5px] sm:text-[16.5px] leading-[1.75] text-[#4D4943]">
                  {profileAbout(profile, lang)}
                </p>
              </div>

              {/* Structured Non-Age Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#EFECE6]">
                <div className="p-4 rounded-xl bg-[#F8F7F4]">
                  <span className="block text-[11.5px] text-[#7C766D]">{t('detail.info.age')}</span>
                  <span className="mt-1 block text-[14.5px] font-semibold text-[#171614]">
                    {t('detail.info.cohortVal')}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-[#F8F7F4]">
                  <span className="block text-[11.5px] text-[#7C766D]">{t('detail.info.job')}</span>
                  <span className="mt-1 block text-[14.5px] font-semibold text-[#171614]">
                    {profileJob(profile, lang)}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-[#F8F7F4]">
                  <span className="block text-[11.5px] text-[#7C766D]">{t('detail.info.city')}</span>
                  <span className="mt-1 block text-[14.5px] font-semibold text-[#171614]">
                    {profile.city}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-[#F8F7F4]">
                  <span className="block text-[11.5px] text-[#7C766D]">{t('detail.info.state')}</span>
                  <span className="mt-1 block text-[14.5px] font-semibold text-[#171614]">
                    {profile.state}
                  </span>
                </div>
              </div>

              {(overrides[profile.id]?.galleryUrls?.length ?? 0) > 0 && (
                <div className="pt-4 border-t border-[#EFECE6] space-y-3">
                  <h4 className="text-[12px] font-semibold tracking-wider text-[#8A7452]">
                    {lang === 'zh' ? '最新认证生活照' : 'Verified Gallery'}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {overrides[profile.id]?.galleryUrls?.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="aspect-[4/5] rounded-xl overflow-hidden border border-[#E6E1D8] bg-[#F4EFE6]"
                      >
                        <img
                          src={url}
                          alt={`${profile.firstName} ${idx + 1}`}
                          className="w-full h-full object-cover object-[50%_28%]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Full-Screen Interests Grid */}
              <div className="pt-4 border-t border-[#EFECE6] space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-[12px] font-semibold tracking-wider text-[#8A7452]">
                    {t('detail.tab.hobbies')}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setInterestsDrawerOpen(true)}
                    className="text-[12.5px] font-semibold text-[#171614] hover:text-[#8A7452] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 text-[#8A7452]" />
                    <span>{t('interests.openDrawer')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {tags.map((tag, i) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setInterestsDrawerOpen(true)}
                      className="text-left p-4 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] hover:border-[#8A7452] transition-colors cursor-pointer"
                    >
                      <span className="font-mono-tabular text-[11px] text-[#8A7452]">
                        0{i + 1}
                      </span>
                      <p className="mt-1 text-[14.5px] font-medium text-[#171614]">{tag}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'hobbies' && (
            <div className="max-w-4xl mx-auto space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {tags.map((tag, i) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setInterestsDrawerOpen(true)}
                    className="text-left p-4 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] hover:border-[#8A7452] transition-colors cursor-pointer"
                  >
                    <span className="font-mono-tabular text-[11px] text-[#8A7452]">
                      0{i + 1}
                    </span>
                    <p className="mt-1 text-[15px] font-medium text-[#171614]">{tag}</p>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setInterestsDrawerOpen(true)}
                className="w-full h-11 rounded-xl border border-[#D7D1C6] bg-[#F8F7F4] hover:border-[#171614] text-[13.5px] font-semibold text-[#171614] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Heart className="w-4 h-4 text-[#8A7452]" />
                <span>{t('interests.openDrawer')}</span>
              </button>
            </div>
          )}

          {tab === 'feed' && (
            <div className="max-w-3xl mx-auto space-y-3.5">
              {profile.moments.map((moment) => (
                <div
                  key={moment.id}
                  className="p-4 sm:p-5 rounded-xl bg-[#F8F7F4] border border-[#EFECE6]"
                >
                  <div className="flex items-center justify-between gap-3 text-[12.5px] text-[#7C766D]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#171614]">
                      <MapPin className="w-3.5 h-3.5 text-[#8A7452]" />
                      {moment.location}
                    </span>
                    <span className="tabular-nums">{formatMomentAge(moment.days)}</span>
                  </div>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#4D4943]">
                    {lang === 'zh' ? moment.zh : moment.en}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'comments' && (
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="space-y-3">
                {allComments.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl bg-[#F8F7F4] border border-[#EFECE6]"
                  >
                    <p className="text-[12.5px] font-semibold text-[#171614]">{c.who}</p>
                    <p className="mt-1 text-[14px] leading-relaxed text-[#4D4943]">
                      {c.text ?? (lang === 'zh' ? c.zh : c.en)}
                    </p>
                  </div>
                ))}
              </div>

              <form onSubmit={handlePostComment} className="pt-2">
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => {
                      setCommentInput(e.target.value);
                      if (warnBlocked) setWarnBlocked(false);
                    }}
                    placeholder={t('detail.commentPh')}
                    className="flex-1 h-11 px-4 rounded-xl border border-[#E6E1D8] bg-white text-[14px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold hover:bg-[#2E2C28] transition-colors shrink-0 cursor-pointer"
                  >
                    {t('detail.post')}
                  </button>
                </div>
                {warnBlocked && (
                  <p className="mt-2 text-[12.5px] text-[#B3402F] font-medium">
                    {t('detail.blocked')}
                  </p>
                )}
              </form>
            </div>
          )}
          </div>
        </div>

        {/* Sticky modal action footer */}
        <div className="px-5 sm:px-8 py-4 border-t border-[#E6E1D8] bg-[#F8F7F4] flex items-center justify-between gap-4 shrink-0">
          <p className="text-[12.5px] text-[#7C766D] hidden sm:block">
            {profile.city}, {profile.state} · {profileJob(profile, lang)}
          </p>
          <button
            type="button"
            {...getWabotChatAttrs(profile, overrides)}
            onClick={() => {
              onClose();
              onStartChat(profile);
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#171614] text-white text-[14px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{t('disc.chat')}</span>
          </button>
        </div>
      </div>

      {/* Full-Screen Vertically Draggable Interests Drawer */}
      <InterestsDrawer
        lang={lang}
        open={interestsDrawerOpen}
        profile={profile}
        onClose={() => setInterestsDrawerOpen(false)}
        onAskInChat={() => {
          setInterestsDrawerOpen(false);
          onClose();
          onStartChat(profile);
        }}
      />
    </div>
  );
}
