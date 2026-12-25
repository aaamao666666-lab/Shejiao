import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  Flower2,
  Gift,
  Loader2,
  MapPin,
  Plane,
  RefreshCw,
  Send,
  Store,
  Tag,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import {
  TRAVEL_FLIGHTS,
  TRAVEL_FLOWERS,
  TRAVEL_GIFTS,
  TRAVEL_HOTELS,
  TRAVEL_RESTAURANTS,
  getHotelsForCity,
  getRestaurantsForCity,
  type CompanionProfile,
} from '../catalog/profiles';
import type {
  SavedOrder,
  ShareOrderCategory,
  ShareOrderMode,
  SharedOrderCardData,
} from '../types';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { LuxuryChristmasTreeSvg, SantaClausEmblemSvg } from './ChristmasOrnaments';
import { getSiteSupportConfigSnapshot, getSupportHandleForEntry } from '../lib/siteSupport';

interface ChatOrderShareSheetProps {
  lang: Lang;
  open: boolean;
  initialCategory: ShareOrderCategory;
  initialMode?: ShareOrderMode;
  profile: CompanionProfile;
  lastOrder: SavedOrder | null;
  christmasMode?: boolean;
  onClose: () => void;
  onSendOrder: (card: SharedOrderCardData) => void;
}

interface ShareCandidate {
  id: string;
  category: ShareOrderCategory;
  titleEn: string;
  titleZh: string;
  subtitleEn: string;
  subtitleZh: string;
  provider?: string;
  originalPrice: number;
  discountedPrice: number;
  image?: string;
  source: 'my_order' | 'live' | 'curated';
  orderNo?: string;
}

interface LiveApiItem {
  id: string;
  titleEn: string;
  titleZh: string;
  provider?: string;
  descEn?: string;
  descZh?: string;
  officialPrice: number;
  locationDetail?: string;
  imageUrl?: string;
}

const DISCOUNT_RATE = 0.8;

const CATEGORY_IMAGE_POOL: Record<ShareOrderCategory, string[]> = {
  flight: TRAVEL_FLIGHTS.map((x) => x.image),
  hotel: TRAVEL_HOTELS.map((x) => x.image),
  restaurant: TRAVEL_RESTAURANTS.map((x) => x.image),
  flower: ['/assets/travel/gift_bouquet.jpg'],
  gift: TRAVEL_GIFTS.map((x) => x.image),
};

function pickCategoryImage(category: ShareOrderCategory, idx = 0): string {
  const pool = CATEGORY_IMAGE_POOL[category];
  return pool[idx % pool.length] ?? pool[0] ?? '';
}

const ORDER_PREFIX: Record<ShareOrderCategory, string> = {
  flight: 'UC-FL',
  hotel: 'UC-HT',
  restaurant: 'UC-FD',
  flower: 'UC-FW',
  gift: 'UC-GF',
};

const BOUQUET_STYLES = [
  { id: 'rose', zh: '香槟玫瑰礼束', en: 'Champagne Rose Bouquet', price: 138 },
  { id: 'ranunculus', zh: '法式白洋牡丹', en: 'White Ranunculus Bouquet', price: 118 },
  { id: 'peony', zh: '粉白芍药礼盒', en: 'Pink Peony Hatbox', price: 165 },
  { id: 'orchid', zh: '高雅白蝴蝶兰', en: 'White Orchid Planter', price: 148 },
];

const SANTA_HOLIDAY_GIFTS = [
  {
    id: 'santa-velvet-parfum',
    en: "Santa's Velvet Holiday Parfum Coffret",
    zh: '圣诞老人限定 · 绒面奢宠香氛礼盒',
    descEn: 'Hand-wrapped crimson velvet gift box with gold foil Christmas seal',
    descZh: '圣诞红丝绒手工包装 · 附圣诞老人金箔火漆与手写祝福卡',
    price: 260,
    image: TRAVEL_GIFTS[0]?.image || '/assets/travel/gift_bouquet.jpg',
  },
  {
    id: 'santa-champagne-hamper',
    en: 'Christmas Eve Vintage Champagne & Truffle Hamper',
    zh: '圣诞雪夜 · 巴黎年份香槟与松露礼篮',
    descEn: 'Chilled vintage brut, Belgian truffles & pine ribbon sleigh delivery',
    descZh: '年份香槟配手工松露巧克力 · 圣诞雪橇专送同城速达',
    price: 340,
    image: TRAVEL_GIFTS[1]?.image || TRAVEL_GIFTS[0]?.image || '/assets/travel/gift_bouquet.jpg',
  },
  {
    id: 'santa-cashmere-scarf',
    en: "Santa's Winter Cashmere & Gold-Foil Silk Set",
    zh: '圣诞星愿 · 暖冬羊绒围巾与金箔丝绸礼盒',
    descEn: 'Ultra-soft Scottish cashmere wrapped in pine & champagne-gold ribbon',
    descZh: '甄选苏格兰暖冬羊绒 · 圣诞树松枝与香槟金丝带礼装',
    price: 420,
    image: TRAVEL_GIFTS[2]?.image || TRAVEL_GIFTS[0]?.image || '/assets/travel/gift_bouquet.jpg',
  },
];

function makeOrderNo(category: ShareOrderCategory): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${ORDER_PREFIX[category]}-${num}`;
}

export function ChatOrderShareSheet({
  lang,
  open,
  initialCategory,
  initialMode,
  profile,
  lastOrder,
  christmasMode = true,
  onClose,
  onSendOrder,
}: ChatOrderShareSheetProps) {
  const [category, setCategory] = useState<ShareOrderCategory>(initialCategory);
  const [selectedId, setSelectedId] = useState<string>('');
  const [mode, setMode] = useState<ShareOrderMode>(initialMode ?? 'gift');
  const [bouquetStyleId, setBouquetStyleId] = useState<string>(BOUQUET_STYLES[0].id);
  const [dateLabel, setDateLabel] = useState<string>(
    lastOrder?.meetingTime || '2026-12-24 19:30'
  );
  const [note, setNote] = useState<string>('');
  const [liveMap, setLiveMap] = useState<Record<string, ShareCandidate[]>>({});
  const [loadingLive, setLoadingLive] = useState(false);

  const reqSeqRef = useRef(0);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const t = (k: string, vars?: Record<string, string | number>) => translate(lang, k, vars);
  const cityLabel = `${profile.city}, ${profile.state}`;

  const activeBouquet =
    BOUQUET_STYLES.find((b) => b.id === bouquetStyleId) ?? BOUQUET_STYLES[0];

  useEffect(() => {
    if (open) {
      setCategory(initialCategory);
      setMode(
        initialMode ??
          (initialCategory === 'gift' ||
          initialCategory === 'flower' ||
          initialCategory === 'restaurant'
            ? 'gift'
            : 'split')
      );
      setNote('');
      if (lastOrder?.meetingTime) {
        setDateLabel(lastOrder.meetingTime);
      }
    }
  }, [open, initialCategory, initialMode, lastOrder?.meetingTime]);

  const fetchLiveOptions = async (targetCategory: ShareOrderCategory) => {
    const cacheKey = `${profile.id}::${targetCategory}`;
    const seq = ++reqSeqRef.current;
    setLoadingLive(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    try {
      const apiCategory = targetCategory === 'flower' ? 'gift' : targetCategory;
      const res = await fetch('/api/travel-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          category: apiCategory,
          query: targetCategory === 'flower' ? 'florist' : undefined,
          destCity: cityLabel,
          originCity: 'New York',
          departDate: '2026-12-24',
          returnDate: '2026-12-27',
          lang,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: LiveApiItem[] };
      if (seq !== reqSeqRef.current) return;
      if (Array.isArray(data.items) && data.items.length > 0) {
        const mapped: ShareCandidate[] = data.items.slice(0, 5).map((item, idx) => {
          const orig = Math.max(
            targetCategory === 'flower' ? 98 : 45,
            Math.round(Number(item.officialPrice) || (targetCategory === 'flower' ? 138 : 220))
          );
          if (targetCategory === 'flower') {
            const shopName = item.titleEn || item.provider || `${profile.city} Florist`;
            return {
              id: `live-flower-${item.id}`,
              category: 'flower',
              titleEn: shopName,
              titleZh: item.titleZh || shopName,
              subtitleEn: item.locationDetail || item.descEn || `${cityLabel} · Same-day Florist Delivery`,
              subtitleZh: item.locationDetail || item.descZh || `${cityLabel} · 同城鲜花专送`,
              provider: shopName,
              originalPrice: orig,
              discountedPrice: Math.round(orig * DISCOUNT_RATE),
              image: item.imageUrl || pickCategoryImage('flower', idx),
              source: 'live',
            };
          }
          return {
            id: `live-${targetCategory}-${item.id}`,
            category: targetCategory,
            titleEn: item.titleEn,
            titleZh: item.titleZh || item.titleEn,
            subtitleEn: item.locationDetail || item.descEn || cityLabel,
            subtitleZh: item.locationDetail || item.descZh || cityLabel,
            provider: item.provider,
            originalPrice: orig,
            discountedPrice: Math.round(orig * DISCOUNT_RATE),
            image: item.imageUrl || pickCategoryImage(targetCategory, idx),
            source: 'live',
          };
        });
        setLiveMap((prev) => ({ ...prev, [cacheKey]: mapped }));
      }
    } catch {
      // Keep curated options immediately available
    } finally {
      window.clearTimeout(timer);
      if (seq === reqSeqRef.current) {
        setLoadingLive(false);
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    const cacheKey = `${profile.id}::${category}`;
    if (!liveMap[cacheKey]) {
      void fetchLiveOptions(category);
    }
  }, [open, category, profile.id]);

  const candidates = useMemo<ShareCandidate[]>(() => {
    const list: ShareCandidate[] = [];

    if (lastOrder?.items && lastOrder.items.length > 0 && category !== 'flower') {
      lastOrder.items
        .filter((it) => it.category === category)
        .forEach((it, idx) => {
          list.push({
            id: `my-${lastOrder.orderNo}-${it.id}-${idx}`,
            category,
            titleEn: it.titleEn,
            titleZh: it.titleZh,
            subtitleEn: `${lastOrder.city} · Qty ${it.qty}`,
            subtitleZh: `${lastOrder.city} · 数量 ${it.qty}`,
            provider: lastOrder.orderNo,
            originalPrice: it.originalPrice * it.qty,
            discountedPrice: it.discountedPrice * it.qty,
            image: pickCategoryImage(category, idx),
            source: 'my_order',
            orderNo: lastOrder.orderNo,
          });
        });
    }

    const cacheKey = `${profile.id}::${category}`;
    const liveItems = liveMap[cacheKey] ?? [];
    if (category === 'flower') {
      // Apply the user's chosen bouquet style price & label cleanly to real local florist shops
      liveItems.forEach((shop) => {
        const orig = activeBouquet.price;
        list.push({
          ...shop,
          titleEn: `${shop.provider || shop.titleEn} · ${activeBouquet.en}`,
          titleZh: `${shop.provider || shop.titleZh} · ${activeBouquet.zh}`,
          originalPrice: orig,
          discountedPrice: Math.round(orig * DISCOUNT_RATE),
        });
      });

      TRAVEL_FLOWERS.forEach((item) => {
        list.push({
          id: `curated-${item.id}`,
          category: 'flower',
          titleEn: item.en,
          titleZh: item.zh,
          subtitleEn: item.descEn,
          subtitleZh: item.descZh,
          provider: lang === 'zh' ? item.shopZh : item.shopEn,
          originalPrice: item.price,
          discountedPrice: Math.round(item.price * DISCOUNT_RATE),
          image: item.image,
          source: 'curated',
        });
      });

      return list;
    }

    if (category === 'gift' && christmasMode) {
      SANTA_HOLIDAY_GIFTS.forEach((item) => {
        list.push({
          id: `santa-${item.id}`,
          category: 'gift',
          titleEn: item.en,
          titleZh: item.zh,
          subtitleEn: item.descEn,
          subtitleZh: item.descZh,
          provider: lang === 'zh' ? '圣诞老人限定礼坊' : "Santa's Atelier",
          originalPrice: item.price,
          discountedPrice: Math.round(item.price * DISCOUNT_RATE),
          image: item.image,
          source: 'curated',
        });
      });
    }

    list.push(...liveItems);

    const curatedSource =
      category === 'flight'
        ? TRAVEL_FLIGHTS
        : category === 'hotel'
          ? getHotelsForCity(profile.city)
          : category === 'gift'
            ? TRAVEL_GIFTS
            : getRestaurantsForCity(profile.city);

    curatedSource.forEach((item) => {
      list.push({
        id: `curated-${item.id}`,
        category,
        titleEn: item.en,
        titleZh: item.zh,
        subtitleEn: item.descEn,
        subtitleZh: item.descZh,
        provider: cityLabel,
        originalPrice: item.price,
        discountedPrice: Math.round(item.price * DISCOUNT_RATE),
        image: item.image,
        source: 'curated',
      });
    });

    return list;
  }, [category, lastOrder, liveMap, profile.id, cityLabel, activeBouquet, lang]);

  useEffect(() => {
    if (!open) return;
    if (!candidates.some((c) => c.id === selectedId)) {
      setSelectedId(candidates[0]?.id ?? '');
    }
  }, [open, candidates, selectedId]);

  if (!open) return null;

  const selected = candidates.find((c) => c.id === selectedId) ?? candidates[0];
  const isFlower = category === 'flower';
  const isSantaGift = category === 'gift' && christmasMode;
  const isSplit = mode === 'split';
  const perPerson = selected ? Math.round(selected.discountedPrice / 2) : 0;

  const handleSelectCategory = (nextCat: ShareOrderCategory) => {
    setCategory(nextCat);
    if (nextCat === 'flower' || nextCat === 'gift') {
      setMode('gift');
    }
  };

  const handleConfirmSend = () => {
    if (!selected) return;
    const now = Date.now();
    const card: SharedOrderCardData = {
      orderId: `ord-${now}-${Math.floor(100 + Math.random() * 900)}`,
      orderNo: selected.orderNo || makeOrderNo(selected.category),
      category: selected.category,
      mode,
      initiatedBy: 'user',
      status: 'pending',
      titleEn: selected.titleEn,
      titleZh: selected.titleZh,
      subtitleEn: selected.subtitleEn,
      subtitleZh: selected.subtitleZh,
      city: cityLabel,
      dateLabel: dateLabel.trim() || '2026-12-24 19:30',
      originalPrice: selected.originalPrice,
      discountedPrice: selected.discountedPrice,
      splitBill: isSplit,
      perPersonPrice: isSplit ? perPerson : selected.discountedPrice,
      provider: selected.provider,
      image: selected.image,
      note: note.trim() || undefined,
      telegramHandle: getSupportHandleForEntry(getSiteSupportConfigSnapshot(), 'travel'),
    };
    onSendOrder(card);
    onClose();
  };

  const tabs: Array<{ id: ShareOrderCategory; label: string; icon: typeof Plane }> = [
    { id: 'restaurant', label: lang === 'zh' ? '美食' : 'Dining', icon: Utensils },
    { id: 'flower', label: lang === 'zh' ? '送花 · 花店' : 'Florists', icon: Flower2 },
    { id: 'gift', label: lang === 'zh' ? '礼物' : 'Gift', icon: Gift },
    { id: 'hotel', label: lang === 'zh' ? '酒店' : 'Hotel', icon: Building2 },
    { id: 'flight', label: lang === 'zh' ? '机票' : 'Flight', icon: Plane },
  ];

  return (
    <div
      className="absolute inset-0 z-30 bg-[#171614]/55 backdrop-blur-[2px] flex flex-col justify-end"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetStyle}
        className="w-full h-[92%] bg-[#F8F7F4] rounded-t-3xl border-t border-[#E6E1D8] shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Drag Handle + Compact Header */}
        <div
          {...handleProps}
          className={`text-white px-4 pt-2 pb-3 shrink-0 cursor-grab active:cursor-grabbing select-none transition-colors ${
            isSantaGift
              ? 'bg-gradient-to-r from-[#7F1D22] via-[#5E161C] to-[#0F3D2E]'
              : isFlower
                ? 'bg-gradient-to-r from-[#2D1A1F] via-[#3A2026] to-[#23181B]'
                : 'bg-[#171614]'
          }`}
        >
          <div className="flex justify-center mb-2">
            <span className="w-11 h-1.5 rounded-full bg-white/30" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {isSantaGift ? (
                <SantaClausEmblemSvg className="w-9 h-9 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)]" />
              ) : (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold shrink-0 ${
                    isFlower
                      ? 'bg-[#B06773]/30 border-[#E5B3BC]/40 text-[#F7DCE1]'
                      : 'bg-[#8A7452]/30 border-[#C5AE87]/40 text-[#E5D4B3]'
                  }`}
                >
                  <Tag className="w-3 h-3" />
                  {t('chat.shareDiscountBadge')}
                </span>
              )}
              <div className="min-w-0">
                <h4 className="text-[14.5px] font-semibold tracking-tight truncate">
                  {isSantaGift
                    ? lang === 'zh'
                      ? `圣诞老人限定礼坊 · 送给 ${profile.firstName}`
                      : `Santa's Gift Atelier · For ${profile.firstName}`
                    : isFlower
                      ? lang === 'zh'
                        ? `挑选附近花店 · 送花给 ${profile.firstName}`
                        : `Pick a Florist · Send Flowers to ${profile.firstName}`
                      : category === 'restaurant'
                        ? lang === 'zh'
                          ? `先选餐厅 · 约 ${profile.firstName} 一起吃饭`
                          : `Pick a Restaurant · Dine with ${profile.firstName}`
                        : lang === 'zh'
                          ? `给 ${profile.firstName} 发送赠送或行程订单`
                          : `Send Gift or Travel Order to ${profile.firstName}`}
                </h4>
                {isSantaGift && (
                  <p className="text-[11px] text-[#FDE68A]/90 truncate">
                    {lang === 'zh'
                      ? '圣诞老人雪橇专送 · 平台 8 折礼遇 · 含金箔圣诞贺卡'
                      : "Santa's Express Delivery · 20% OFF · Gold-Foil Holiday Card"}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share sheet"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Category Tabs + Live Refresh */}
        <div className="px-3.5 py-2 bg-white border-b border-[#E6E1D8] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectCategory(tab.id)}
                  className={`h-8 px-2.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? tab.id === 'flower'
                        ? 'bg-[#8F4A56] text-white'
                        : 'bg-[#171614] text-white'
                      : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={loadingLive}
            onClick={() => void fetchLiveOptions(category)}
            title={t('chat.shareLiveBtn', { city: profile.city })}
            className="h-8 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#8A7452] text-[11.5px] font-medium text-[#4D4943] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-55 cursor-pointer"
          >
            {loadingLive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8A7452]" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[#8A7452]" />
            )}
            <span className="hidden sm:inline">{profile.city}</span>
          </button>
        </div>

        {/* Bouquet Style Bar when in Flower Shops tab */}
        {isFlower && (
          <div className="px-3.5 py-2 bg-[#FDF9F9] border-b border-[#EFE3E5] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
            <span className="text-[11px] font-semibold text-[#8F4A56] whitespace-nowrap shrink-0 inline-flex items-center gap-1 mr-0.5">
              <Store className="w-3.5 h-3.5" />
              {lang === 'zh' ? '花束搭配:' : 'Bouquet:'}
            </span>
            {BOUQUET_STYLES.map((style) => {
              const active = bouquetStyleId === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => setBouquetStyleId(style.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#8F4A56] text-white shadow-xs'
                      : 'bg-white border border-[#EBDCE0] text-[#5C4449] hover:border-[#8F4A56]'
                  }`}
                >
                  {lang === 'zh' ? style.zh : style.en}
                </button>
              );
            })}
          </div>
        )}

        {/* Generous Scrollable Order / Florist List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2">
          {candidates.map((item, idx) => {
            const isSelected = selected?.id === item.id;
            const title = lang === 'zh' ? item.titleZh : item.titleEn;
            const sub = lang === 'zh' ? item.subtitleZh : item.subtitleEn;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                  isSelected
                    ? isFlower
                      ? 'bg-white border-[#8F4A56] ring-1 ring-[#8F4A56]/35 shadow-xs'
                      : 'bg-white border-[#8A7452] ring-1 ring-[#8A7452]/40 shadow-xs'
                    : 'bg-white/90 border-[#E6E1D8] hover:border-[#C5AE87]'
                }`}
              >
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#EFECE6] border border-[#E6E1D8] shrink-0">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = pickCategoryImage(item.category, idx);
                        if (fallback && e.currentTarget.src !== window.location.origin + fallback) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#8A7452]">
                      {isFlower ? (
                        <Flower2 className="w-5 h-5 text-[#8F4A56]" />
                      ) : (
                        <Utensils className="w-5 h-5" />
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        item.source === 'my_order'
                          ? 'bg-[#171614] text-[#E5D4B3]'
                          : item.source === 'live'
                            ? isFlower
                              ? 'bg-[#F9EBEE] text-[#8F4A56]'
                              : 'bg-[#F4EFE6] text-[#8A7452]'
                            : isFlower
                              ? 'bg-[#F6F0F1] text-[#6E444C]'
                              : 'bg-[#EFECE6] text-[#5C564E]'
                      }`}
                    >
                      {item.source === 'my_order'
                        ? t('chat.shareMyOrders')
                        : item.source === 'live'
                          ? isFlower
                            ? lang === 'zh'
                              ? '附近花店'
                              : 'Local Florist'
                            : t('chat.shareLiveTag')
                          : isFlower
                            ? lang === 'zh'
                              ? '严选花店'
                              : 'Boutique Florist'
                            : t('chat.shareCuratedTag')}
                    </span>
                    {item.provider && (
                      <span className="text-[10.5px] font-medium text-[#6B5A5D] truncate">
                        {item.provider}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13.5px] font-semibold text-[#171614] truncate">
                    {title}
                  </p>
                  <p className="text-[11px] text-[#6B655D] line-clamp-1">{sub}</p>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end justify-between self-stretch">
                  <div
                    className={`w-4.5 h-4.5 rounded-full flex items-center justify-center border ${
                      isSelected
                        ? isFlower
                          ? 'bg-[#8F4A56] border-[#8F4A56] text-white'
                          : 'bg-[#171614] border-[#171614] text-white'
                        : 'border-[#D7D1C6] bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#8D867B] line-through font-mono-tabular">
                      ${item.originalPrice}
                    </span>
                    <span
                      className={`block text-[13.5px] font-bold font-mono-tabular leading-tight ${
                        isFlower ? 'text-[#8F4A56]' : 'text-[#8A7452]'
                      }`}
                    >
                      ${item.discountedPrice}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Footer: Mode + Delivery Time / Greeting Card + Send */}
        <div className="px-3.5 py-3 bg-white border-t border-[#E6E1D8] space-y-2 shrink-0">
          {/* Mode Toggle (Santa Holiday Banner for Gift / Flower-focused for flowers) */}
          {isSantaGift ? (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#FDF2F2] via-[#FAF6EE] to-[#EEF7F3] border border-[#E5C5C7] text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#7F1D22] min-w-0">
                <LuxuryChristmasTreeSvg className="w-4 h-4.5 shrink-0" />
                <span className="truncate">
                  {lang === 'zh'
                    ? `圣诞老人代送 · 全额赠送给 ${profile.firstName}`
                    : `Santa Delivery · Holiday Gift for ${profile.firstName}`}
                </span>
              </span>
              <span className="text-[11px] font-medium text-[#0F3D2E] whitespace-nowrap shrink-0">
                {lang === 'zh' ? '含金箔圣诞贺卡' : 'Gold Card Included'}
              </span>
            </div>
          ) : isFlower ? (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#FDF5F6] border border-[#EEDADF] text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#8F4A56]">
                <Flower2 className="w-3.5 h-3.5" />
                <span>
                  {lang === 'zh'
                    ? `鲜花花店同城专送 · 全额赠送给 ${profile.firstName}`
                    : `Same-day Florist Courier · Gift to ${profile.firstName}`}
                </span>
              </span>
              <span className="text-[11px] font-medium text-[#7C5B62] whitespace-nowrap">
                {lang === 'zh' ? '含手写贺卡' : 'Card Included'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 p-0.5 rounded-xl bg-[#F4EFE6] border border-[#E6E1D8]">
              <button
                type="button"
                onClick={() => setMode('split')}
                className={`h-8.5 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'split'
                    ? 'bg-[#171614] text-white shadow-xs'
                    : 'text-[#5C564E] hover:text-[#171614]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {category === 'restaurant'
                    ? lang === 'zh'
                      ? '一起吃饭 (AA 算花费)'
                      : 'Dine Together (Split Est.)'
                    : lang === 'zh'
                      ? 'AA 预算估算'
                      : 'Split Cost Est. (50/50)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMode('gift')}
                className={`h-8.5 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'gift'
                    ? 'bg-[#8A7452] text-white shadow-xs'
                    : 'text-[#5C564E] hover:text-[#171614]'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>
                  {category === 'restaurant'
                    ? lang === 'zh'
                      ? '全额花费估算'
                      : 'Full Cost Estimate'
                    : lang === 'zh'
                      ? '礼物预算估算'
                      : 'Gift Cost Estimate'}
                </span>
              </button>
            </div>
          )}

          {/* Inline Date & Optional Note / Greeting Card */}
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5 relative">
              <Calendar
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isFlower ? 'text-[#8F4A56]' : 'text-[#8A7452]'
                }`}
              />
              <input
                type="text"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                aria-label={t('chat.shareDateLabel')}
                className="w-full h-8.5 pl-8 pr-2 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[11.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
              />
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isFlower
                  ? lang === 'zh'
                    ? '贺卡祝福语（例如：愿今天心情如花般明媚）'
                    : 'Card message (e.g. Wishing you a radiant day)'
                  : category === 'restaurant'
                    ? lang === 'zh'
                      ? '留言（例如：这家氛围不错，一起吃晚饭？）'
                      : 'Note (e.g. Want to try this spot together?)'
                    : lang === 'zh'
                      ? '留言（选填）…'
                      : 'Optional note…'
              }
              className="col-span-7 h-8.5 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614]"
            />
          </div>

          <div className="px-2.5 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#F59E0B]/40 text-[11px] font-medium text-[#92400E] leading-snug">
            {lang === 'zh'
              ? '禁止资金交易 · 此处仅用于计算礼物/聚餐预估花费，站内无任何充值、扣款或资金交易。'
              : 'No financial transactions · Calculates estimated gift/outing expenses only — no payments processed.'}
          </div>

          {/* Summary + CTA */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10.5px] text-[#7C766D]">
                <MapPin
                  className={`w-3 h-3 shrink-0 ${
                    isFlower ? 'text-[#8F4A56]' : 'text-[#8A7452]'
                  }`}
                />
                <span className="truncate">
                  {isFlower && selected?.provider ? selected.provider : cityLabel}
                </span>
              </div>
              {selected && (
                <p className="text-[12.5px] font-bold text-[#171614] font-mono-tabular truncate">
                  {lang === 'zh' ? '预估 ' : 'Est. '}${selected.discountedPrice}{' '}
                  <span
                    className={`text-[11px] font-medium ${
                      isFlower ? 'text-[#8F4A56]' : 'text-[#8A7452]'
                    }`}
                  >
                    {isFlower
                      ? lang === 'zh'
                        ? '· 鲜花预算 8折（仅计算花费）'
                        : '· Flower Estimate 20% OFF'
                      : mode === 'gift'
                        ? lang === 'zh'
                          ? '· 全额预估花费'
                          : '· Full Est.'
                        : lang === 'zh'
                          ? `· AA 预估 $${perPerson}/人`
                          : `· ~$${perPerson}/ea`}
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={!selected}
              onClick={handleConfirmSend}
              className={`h-10 px-4 rounded-xl text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0 ${
                isSantaGift
                  ? 'bg-gradient-to-r from-[#8B1E24] to-[#0F3D2E] hover:from-[#74181D] hover:to-[#0A2E22] border border-[#D4B475]/45 shadow-sm'
                  : isFlower
                    ? 'bg-[#8F4A56] hover:bg-[#7A3D48]'
                    : 'bg-[#171614] hover:bg-[#2E2C28]'
              }`}
            >
              {isSantaGift ? (
                <Gift className="w-3.5 h-3.5 text-[#FDE68A]" />
              ) : isFlower ? (
                <Flower2 className="w-3.5 h-3.5" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>
                {isSantaGift
                  ? lang === 'zh'
                    ? '发送圣诞礼物预算卡'
                    : 'Send Holiday Estimate'
                  : isFlower
                    ? lang === 'zh'
                      ? '发送鲜花预算卡'
                      : 'Send Flower Estimate'
                    : category === 'restaurant' && mode === 'split'
                      ? lang === 'zh'
                        ? '发出吃饭预算邀请'
                        : 'Send Dinner Estimate'
                      : mode === 'gift'
                        ? lang === 'zh'
                          ? '发送礼物预算卡'
                          : 'Send Gift Estimate'
                        : t('chat.shareSendBtn')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
