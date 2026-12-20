import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Coffee,
  Flower2,
  Heart,
  MessageSquare,
  Music,
  Palette,
  PawPrint,
  Wine,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { profileJob, profileTags, type CompanionProfile } from '../catalog/profiles';
import { EditorialPortrait } from './EditorialPortrait';
import { getWabotChatAttrs, useCompanionOverrides } from '../lib/companionOverrides';

interface InterestsDrawerProps {
  lang: Lang;
  open: boolean;
  profile: CompanionProfile;
  onClose: () => void;
  onAskInChat?: (prompt: string) => void;
}

interface LifestyleCard {
  id: string;
  zh: string;
  en: string;
  subZh: string;
  subEn: string;
  points: number;
  tone: string;
  accent: string;
  promptZh: string;
  promptEn: string;
  icon: 'flower' | 'cat' | 'dog' | 'coffee' | 'art' | 'wine' | 'music' | 'photo';
}

const LIFESTYLE_CARDS: LifestyleCard[] = [
  {
    id: 'flower',
    zh: '浇花养植',
    en: 'Botanical Care',
    subZh: '清晨给露台玫瑰与绿植喷水剪枝',
    subEn: 'Morning terrace watering & fresh floral stems',
    points: 6,
    tone: 'from-[#F1EFE7] to-[#E3DFD0]',
    accent: '#6F7D5C',
    promptZh: '看你也很喜欢花艺和绿植，平时家里会养哪些花或常去哪家花店？',
    promptEn: 'I love botanical care too — what flowers or plants do you keep around your home?',
    icon: 'flower',
  },
  {
    id: 'cat',
    zh: '喂猫撸猫',
    en: 'Cat Afternoon',
    subZh: '阳光窗台边的慵懒橘猫与午后茶',
    subEn: 'Sunlit window perches, purrs & quiet tea',
    points: 6,
    tone: 'from-[#F5ECE2] to-[#E7D8C7]',
    accent: '#A17148',
    promptZh: '你喜欢猫咪吗？周末如果有安静的猫咖或者阳光露台会想去坐坐吗？',
    promptEn: 'Are you a cat person? Would you enjoy a quiet sunlit café afternoon sometime?',
    icon: 'cat',
  },
  {
    id: 'dog',
    zh: '公园遛狗',
    en: 'Park Walks',
    subZh: '草坪微风与傍晚轻快的城市散步',
    subEn: 'Golden-hour park trails & easy conversation',
    points: 8,
    tone: 'from-[#EEF0E8] to-[#DCE1CF]',
    accent: '#7A7550',
    promptZh: '傍晚在公园散步或遛狗感觉很解压，你平时最常逛哪一片绿地？',
    promptEn: 'Evening park walks are the best reset — which park or trail is your favorite?',
    icon: 'dog',
  },
  {
    id: 'coffee',
    zh: '手冲咖啡',
    en: 'Pour-Over Coffee',
    subZh: '浅烘单品豆香与不赶时间的早午餐',
    subEn: 'Single-origin roasts & unhurried mornings',
    points: 5,
    tone: 'from-[#EFE9E1] to-[#DED3C4]',
    accent: '#8A7452',
    promptZh: '平时喝美式还是手冲单品比较多？有没有私藏的街角咖啡馆推荐？',
    promptEn: 'Do you prefer espresso or pour-over? Any favorite neighborhood coffee spots?',
    icon: 'coffee',
  },
  {
    id: 'art',
    zh: '画廊看展',
    en: 'Gallery Walks',
    subZh: '当代艺术展陈、建筑光影与策展灵感',
    subEn: 'Contemporary exhibitions & architectural light',
    points: 7,
    tone: 'from-[#ECEAE5] to-[#DAD5CC]',
    accent: '#5C5852',
    promptZh: '最近城里有什么值得一看的艺术展吗？想听听你最喜欢的作品风格。',
    promptEn: 'Seen any memorable exhibitions lately? I would love to hear what art draws you in.',
    icon: 'art',
  },
  {
    id: 'wine',
    zh: '餐酒小酌',
    en: 'Wine & Bistro',
    subZh: '露台晚风、勃艮第白葡萄酒与轻松长谈',
    subEn: 'Terrace breeze, crisp white wine & warm talk',
    points: 8,
    tone: 'from-[#F2EAE9] to-[#E3D3D1]',
    accent: '#8D5A58',
    promptZh: '如果晚上找一家安静的餐酒馆小酌，你更偏好干白、桃红还是特调鸡尾酒？',
    promptEn: 'For a relaxed evening bistro, do you gravitate toward crisp white, rosé, or cocktails?',
    icon: 'wine',
  },
];

function renderCardIcon(icon: LifestyleCard['icon'], color: string) {
  const cls = 'w-7 h-7';
  switch (icon) {
    case 'flower':
      return <Flower2 className={cls} style={{ color }} />;
    case 'cat':
      return <PawPrint className={cls} style={{ color }} />;
    case 'dog':
      return <PawPrint className={cls} style={{ color }} />;
    case 'coffee':
      return <Coffee className={cls} style={{ color }} />;
    case 'art':
      return <Palette className={cls} style={{ color }} />;
    case 'wine':
      return <Wine className={cls} style={{ color }} />;
    case 'music':
      return <Music className={cls} style={{ color }} />;
    case 'photo':
      return <Camera className={cls} style={{ color }} />;
  }
}

export function InterestsDrawer({
  lang,
  open,
  profile,
  onClose,
  onAskInChat,
}: InterestsDrawerProps) {
  const [likedCards, setLikedCards] = useState<Record<string, number>>({});
  const [baseScore, setBaseScore] = useState(88);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const startYRef = useRef<number | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const t = (k: string) => translate(lang, k);
  const overrides = useCompanionOverrides();
  const tags = profileTags(profile, lang);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      startYRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = e.clientY;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || startYRef.current === null) return;
    const delta = Math.max(0, e.clientY - startYRef.current);
    setDragY(delta);
  };

  const handlePointerEnd = () => {
    if (!dragging) return;
    if (dragY > 110) {
      onClose();
    } else {
      setDragY(0);
    }
    setDragging(false);
    startYRef.current = null;
  };

  const handleBoostCard = (card: LifestyleCard) => {
    setLikedCards((prev) => ({
      ...prev,
      [card.id]: (prev[card.id] ?? 0) + 1,
    }));
    setBaseScore((s) => s + card.points);
  };

  const handleAskTag = (tag: string) => {
    if (!onAskInChat) return;
    const prompt =
      lang === 'zh'
        ? `看到你的兴趣里有「${tag}」，我也很喜欢！平时一般会怎么体验或安排？`
        : `I noticed "${tag}" in your interests — how do you usually enjoy spending time on that?`;
    onClose();
    onAskInChat(prompt);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-end bg-[#171614]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('interests.title')}
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="w-full h-[96dvh] sm:h-[94dvh] bg-[#F8F7F4] rounded-t-3xl shadow-2xl border-t border-[#E6E1D8] flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Top Pull/Drag Handle Zone */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="bg-white border-b border-[#E6E1D8] pt-2.5 pb-3 px-4 sm:px-7 select-none touch-none cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-12 h-1.5 rounded-full bg-[#D7D1C6] mx-auto mb-3" />

          <div className="max-w-[960px] mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] font-medium text-[#171614] inline-flex items-center gap-1.5 hover:border-[#171614] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('interests.close')}</span>
            </button>

            <div className="text-center min-w-0">
              <h3 className="font-display text-[22px] sm:text-[26px] font-medium leading-none text-[#171614] truncate">
                {t('interests.title')}
              </h3>
              <p className="mt-1 text-[11px] text-[#7C766D] truncate">
                {t('interests.dragHint')}
              </p>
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
        </div>

        {/* Full-screen Vertically Scrollable Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-7 py-6"
        >
          <div className="max-w-[960px] mx-auto space-y-7 pb-10">
            {/* Companion Summary & Shared Affinity Banner */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-[#E6E1D8]">
                  <EditorialPortrait profile={profile} className="w-full h-full" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-medium text-[#8A7452]">
                    {profile.city}, {profile.state}
                  </p>
                  <h4 className="font-display text-[22px] font-medium text-[#171614] leading-tight truncate">
                    {profile.name}
                  </h4>
                  <p className="text-[12.5px] text-[#4D4943] truncate">
                    {profileJob(profile, lang)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#EFECE6] shrink-0">
                <div className="sm:text-right">
                  <p className="text-[11.5px] text-[#7C766D]">{t('interests.score')}</p>
                  <p className="font-mono-tabular text-[18px] font-semibold text-[#171614] inline-flex items-center gap-1.5">
                    <span>{baseScore}</span>
                    <Heart className="w-4 h-4 text-[#8A7452]" fill="#8A7452" />
                  </p>
                </div>
              </div>
            </div>

            {/* Section 1: Her Personal Interests */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <h5 className="font-display text-[24px] font-medium text-[#171614]">
                  {t('interests.herTitle')}
                </h5>
                <span className="text-[12px] font-mono-tabular text-[#8A7452]">
                  {tags.length} {lang === 'zh' ? '项' : 'topics'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {tags.map((tag, i) => (
                  <div
                    key={tag}
                    className="p-4 rounded-xl bg-white border border-[#E6E1D8] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-tabular text-[11px] text-[#8A7452]">
                        0{i + 1}
                      </span>
                      <p className="mt-0.5 text-[15px] font-semibold text-[#171614] truncate">
                        {tag}
                      </p>
                    </div>
                    {onAskInChat && (
                      <button
                        type="button"
                        {...getWabotChatAttrs(profile, overrides)}
                        onClick={() => handleAskTag(tag)}
                        className="h-8 px-3 rounded-lg bg-[#F8F7F4] border border-[#E6E1D8] text-[12px] font-semibold text-[#171614] hover:bg-[#171614] hover:text-white hover:border-[#171614] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{t('interests.askBtn')}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Interactive Lifestyle Interests */}
            <div>
              <div className="mb-3.5">
                <h5 className="font-display text-[24px] font-medium text-[#171614]">
                  {t('interests.lifeTitle')}
                </h5>
                <p className="mt-0.5 text-[13px] text-[#7C766D]">{t('interests.sub')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {LIFESTYLE_CARDS.map((card) => {
                  const tapCount = likedCards[card.id] ?? 0;
                  return (
                    <div
                      key={card.id}
                      className="rounded-2xl bg-white border border-[#E6E1D8] overflow-hidden flex flex-col"
                    >
                      <div
                        className={`h-28 bg-gradient-to-br ${card.tone} p-4 flex items-center justify-between`}
                      >
                        <div className="w-12 h-12 rounded-xl bg-white/85 border border-white flex items-center justify-center shadow-xs">
                          {renderCardIcon(card.icon, card.accent)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBoostCard(card)}
                          className="h-8 px-3 rounded-full bg-white/90 hover:bg-white text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1 shadow-xs transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
                        >
                          <Heart
                            className="w-3.5 h-3.5 text-[#8A7452]"
                            fill={tapCount > 0 ? '#8A7452' : 'none'}
                          />
                          <span className="tabular-nums">+{card.points}</span>
                          {tapCount > 0 && (
                            <span className="text-[11px] text-[#8A7452] font-mono-tabular">
                              ×{tapCount}
                            </span>
                          )}
                        </button>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <h6 className="text-[15.5px] font-semibold text-[#171614]">
                            {lang === 'zh' ? card.zh : card.en}
                          </h6>
                          <p className="mt-1 text-[12.5px] leading-relaxed text-[#7C766D]">
                            {lang === 'zh' ? card.subZh : card.subEn}
                          </p>
                        </div>

                        {onAskInChat && (
                          <button
                            type="button"
                            {...getWabotChatAttrs(profile, overrides)}
                            onClick={() => {
                              onClose();
                              onAskInChat(lang === 'zh' ? card.promptZh : card.promptEn);
                            }}
                            className="w-full h-9 rounded-xl bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#B5A17E]" />
                            <span>{t('interests.askBtn')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
