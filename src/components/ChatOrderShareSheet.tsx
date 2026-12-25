import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Flower2,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  Sparkles,
  Store,
  Utensils,
  X,
} from 'lucide-react';
import { type Lang } from '../catalog/i18n';
import {
  TRAVEL_FLOWERS,
  TRAVEL_GIFTS,
  TRAVEL_RESTAURANTS,
  getRestaurantsForCity,
  type CompanionProfile,
} from '../catalog/profiles';
import type { SavedOrder, ShareOrderCategory, SharedOrderCardData } from '../types';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  fetchVisitorGeo,
  getCachedVisitorGeo,
  sanitizePublicVisitorGeo,
} from '../lib/clientTelemetry';
import { getSiteSupportConfigSnapshot, getSupportHandleForEntry } from '../lib/siteSupport';

interface ChatOrderShareSheetProps {
  lang: Lang;
  open: boolean;
  initialCategory: ShareOrderCategory;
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
  highlightEn?: string;
  highlightZh?: string;
  provider?: string;
  image?: string;
  source: 'live' | 'curated';
}

interface LiveApiItem {
  id: string;
  titleEn: string;
  titleZh: string;
  provider?: string;
  descEn?: string;
  descZh?: string;
  priceNoteEn?: string;
  priceNoteZh?: string;
  locationDetail?: string;
  imageUrl?: string;
}

const CATEGORY_IMAGE_POOL: Record<ShareOrderCategory, string[]> = {
  restaurant: TRAVEL_RESTAURANTS.map((x) => x.image),
  beauty: ['/assets/travel/gift_bouquet.jpg', ...TRAVEL_GIFTS.map((x) => x.image)],
  sight: [TRAVEL_RESTAURANTS[0]?.image || '', TRAVEL_GIFTS[0]?.image || ''].filter(Boolean),
  flower: ['/assets/travel/gift_bouquet.jpg'],
  gift: TRAVEL_GIFTS.map((x) => x.image),
  hotel: TRAVEL_RESTAURANTS.map((x) => x.image),
  flight: TRAVEL_RESTAURANTS.map((x) => x.image),
};

function pickCategoryImage(category: ShareOrderCategory, idx = 0): string {
  const pool = CATEGORY_IMAGE_POOL[category] ?? CATEGORY_IMAGE_POOL.restaurant;
  return pool[idx % pool.length] ?? pool[0] ?? '';
}

function makeShareRef(category: ShareOrderCategory): string {
  const prefix =
    category === 'beauty'
      ? 'SP-BT'
      : category === 'sight'
        ? 'SP-FN'
        : category === 'restaurant'
          ? 'SP-FD'
          : 'SP-PK';
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function buildBeautySpotsForLocation(
  cityName: string,
  countryZh: string
): Array<{ id: string; en: string; zh: string; descEn: string; descZh: string; tagEn: string; tagZh: string; image: string }> {
  const cleanCountry = countryZh || '本地';
  const cleanCity = cityName || 'Local';
  return [
    {
      id: `beauty-facial-${cleanCity}`,
      en: `${cleanCity} Botanical Glow & Facial Spa`,
      zh: `${cleanCity} · 轻奢水光护肤与皮肤管理馆`,
      descEn: `Tailored for ${cleanCountry} climate — soothing deep hydration, lymphatic facial massage & quiet private rooms.`,
      descZh: `贴合${cleanCountry}气候与肤质的热门护肤馆，补水提亮和肩颈舒缓手法都很稳，环境安静好放松。`,
      tagEn: 'Skincare & Facial',
      tagZh: '补水护肤 · 面部SPA',
      image: TRAVEL_GIFTS[0]?.image || '/assets/travel/gift_bouquet.jpg',
    },
    {
      id: `beauty-headspa-${cleanCity}`,
      en: `${cleanCity} Herbal Mist & Head Spa`,
      zh: `${cleanCity} · 日式草本蒸汽头疗与护发馆`,
      descEn: `Warm waterfall scalp detox, rosemary essential oil care & blow-dry styling near downtown.`,
      descZh: `周末很解压的瀑布水疗洗护店，用草本精油做完头部 SPA 整个人都轻松了。`,
      tagEn: 'Head Spa & Hair',
      tagZh: '精油头疗 · 养发护发',
      image: TRAVEL_GIFTS[1]?.image || '/assets/travel/gift_bouquet.jpg',
    },
    {
      id: `beauty-nail-${cleanCity}`,
      en: `${cleanCity} Velvet Nail & Lash Salon`,
      zh: `${cleanCity} · 极简纯欲风美甲美睫沙龙`,
      descEn: `Soft sheer gel nails, hand paraffin mask & natural feather lashes in ${cleanCity}.`,
      descZh: `${cleanCity} 口碑不错的温柔系美甲美睫店，裸色猫眼和手部磨砂护理做得很细致。`,
      tagEn: 'Nails & Lashes',
      tagZh: '质感美甲 · 自然美睫',
      image: '/assets/travel/gift_bouquet.jpg',
    },
  ];
}

function buildFunSpotsForLocation(
  cityName: string,
  countryZh: string
): Array<{ id: string; en: string; zh: string; descEn: string; descZh: string; tagEn: string; tagZh: string; image: string }> {
  const cleanCountry = countryZh || '本地';
  const cleanCity = cityName || 'Local';
  return [
    {
      id: `fun-walk-${cleanCity}`,
      en: `${cleanCity} Sunset Riverside & Café Mile`,
      zh: `${cleanCity} · 日落滨水漫步与咖啡买手街`,
      descEn: `One of the best evening strolls in ${cleanCity} (${cleanCountry}) with street gelato, gallery corners & skyline light.`,
      descZh: `${cleanCountry}${cleanCity} 傍晚超舒服的一条散步街，沿路有独立咖啡、甜品车和很好看的日落机位。`,
      tagEn: 'Sunset Stroll',
      tagZh: '日落漫步 · 咖啡街区',
      image: TRAVEL_RESTAURANTS[0]?.image || '',
    },
    {
      id: `fun-market-${cleanCity}`,
      en: `${cleanCity} Night Food Market & Vintage Corner`,
      zh: `${cleanCity} · 人气夜市与周末灵感市集`,
      descEn: `Lively local snacks, vinyl records, handmade scents & late-evening chill vibe in ${cleanCity}.`,
      descZh: `很适合晚上去逛的小吃集市和复古摊位，烟火气足、拍照也不错。`,
      tagEn: 'Market & Hangout',
      tagZh: '热门市集 · 夜间好逛',
      image: TRAVEL_RESTAURANTS[1]?.image || '',
    },
    {
      id: `fun-view-${cleanCity}`,
      en: `${cleanCity} Rooftop Terrace & Live Acoustic Lounge`,
      zh: `${cleanCity} · 高空露台音乐小酒馆`,
      descEn: `Breezy terrace views with soft live music and sparkling mocktails — great to unwind & chat.`,
      descZh: `风景很棒的露天小酒馆，有轻音乐现场和无酒精特调，吹风聊天很惬意。`,
      tagEn: 'Live Music & View',
      tagZh: '露台夜景 · 轻音乐',
      image: TRAVEL_RESTAURANTS[2]?.image || '',
    },
  ];
}

export function ChatOrderShareSheet({
  lang,
  open,
  initialCategory,
  profile,
  onClose,
  onSendOrder,
}: ChatOrderShareSheetProps) {
  const initialCat: ShareOrderCategory =
    initialCategory === 'hotel' || initialCategory === 'flight'
      ? 'restaurant'
      : initialCategory;
  const [category, setCategory] = useState<ShareOrderCategory>(initialCat);
  const [selectedId, setSelectedId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [locationScope, setLocationScope] = useState<'visitor' | 'companion'>('companion');
  const [visitorGeo, setVisitorGeo] = useState(() =>
    sanitizePublicVisitorGeo(getCachedVisitorGeo(), profile.city)
  );
  const [liveMap, setLiveMap] = useState<Record<string, ShareCandidate[]>>({});
  const [loadingLive, setLoadingLive] = useState(false);

  const reqSeqRef = useRef(0);
  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onClose });
  const companionCityLabel = `${profile.city}, ${profile.state}`;

  const safeVisitorGeo = sanitizePublicVisitorGeo(visitorGeo, profile.city);
  const visitorCityShort = safeVisitorGeo?.geoCity || profile.city || 'Los Angeles';
  const visitorCountryLabel = safeVisitorGeo?.geoCountry || '美国';
  const visitorLocDisplay =
    safeVisitorGeo?.geoLocation ||
    [visitorCountryLabel, visitorCityShort].filter(Boolean).join(' · ') ||
    companionCityLabel;

  const activeSearchLocation =
    locationScope === 'visitor'
      ? [visitorCityShort, visitorCountryLabel].filter(Boolean).join(', ')
      : companionCityLabel;
  const activeCityOnly =
    locationScope === 'visitor' ? visitorCityShort : profile.city;
  const activeCountryOnly =
    locationScope === 'visitor' ? visitorCountryLabel : profile.state;

  useEffect(() => {
    if (!open) return;
    setCategory(
      initialCategory === 'hotel' || initialCategory === 'flight'
        ? 'restaurant'
        : initialCategory
    );
    setLocationScope('companion');
    setNote('');
    void fetchVisitorGeo().then((geo) => {
      setVisitorGeo(sanitizePublicVisitorGeo(geo, profile.city));
    });
  }, [open, initialCategory, profile.city]);

  const fetchLiveOptions = async (
    targetCategory: ShareOrderCategory,
    destLabel: string
  ) => {
    const cacheKey = `${destLabel}::${targetCategory}`;
    const seq = ++reqSeqRef.current;
    setLoadingLive(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    try {
      const apiCategory =
        targetCategory === 'flower' ? 'gift' : targetCategory;
      const res = await fetch('/api/travel-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          category: apiCategory,
          query:
            targetCategory === 'beauty'
              ? 'beauty salon facial head spa'
              : targetCategory === 'sight'
                ? 'fun market cafe scenic walk'
                : targetCategory === 'flower'
                  ? 'bakery dessert tea florist'
                  : 'popular delicious local food restaurant',
          destCity: destLabel,
          originCity: visitorCityShort,
          lang,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: LiveApiItem[] };
      if (seq !== reqSeqRef.current) return;
      if (Array.isArray(data.items) && data.items.length > 0) {
        const mapped: ShareCandidate[] = data.items.slice(0, 5).map((item, idx) => ({
          id: `live-${targetCategory}-${destLabel}-${item.id}`,
          category: targetCategory,
          titleEn: item.titleEn,
          titleZh: item.titleZh || item.titleEn,
          subtitleEn: item.locationDetail || item.descEn || destLabel,
          subtitleZh: item.locationDetail || item.descZh || destLabel,
          highlightEn: item.priceNoteEn || 'Local Spot Share',
          highlightZh:
            item.priceNoteZh ||
            (targetCategory === 'beauty'
              ? '附近美容护肤推荐'
              : targetCategory === 'sight'
                ? '附近好玩打卡'
                : '附近口碑美食'),
          provider: item.provider || destLabel,
          image: item.imageUrl || pickCategoryImage(targetCategory, idx),
          source: 'live',
        }));
        setLiveMap((prev) => ({ ...prev, [cacheKey]: mapped }));
      }
    } catch {
      // Fall back cleanly to curated regional spots
    } finally {
      window.clearTimeout(timer);
      if (seq === reqSeqRef.current) {
        setLoadingLive(false);
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    const cacheKey = `${activeSearchLocation}::${category}`;
    if (!liveMap[cacheKey]) {
      void fetchLiveOptions(category, activeSearchLocation);
    }
  }, [open, category, activeSearchLocation]);

  const candidates = useMemo<ShareCandidate[]>(() => {
    const list: ShareCandidate[] = [];
    const cacheKey = `${activeSearchLocation}::${category}`;
    const liveItems = liveMap[cacheKey] ?? [];
    list.push(...liveItems);

    if (category === 'beauty') {
      buildBeautySpotsForLocation(activeCityOnly, activeCountryOnly).forEach((b) => {
        list.push({
          id: b.id,
          category: 'beauty',
          titleEn: b.en,
          titleZh: b.zh,
          subtitleEn: b.descEn,
          subtitleZh: b.descZh,
          highlightEn: b.tagEn,
          highlightZh: b.tagZh,
          provider: activeSearchLocation,
          image: b.image,
          source: 'curated',
        });
      });
      return list;
    }

    if (category === 'sight') {
      buildFunSpotsForLocation(activeCityOnly, activeCountryOnly).forEach((f) => {
        list.push({
          id: f.id,
          category: 'sight',
          titleEn: f.en,
          titleZh: f.zh,
          subtitleEn: f.descEn,
          subtitleZh: f.descZh,
          highlightEn: f.tagEn,
          highlightZh: f.tagZh,
          provider: activeSearchLocation,
          image: f.image,
          source: 'curated',
        });
      });
      return list;
    }

    if (category === 'flower') {
      TRAVEL_FLOWERS.forEach((item) => {
        list.push({
          id: `curated-${item.id}`,
          category: 'flower',
          titleEn: item.en,
          titleZh: item.zh,
          subtitleEn: item.descEn,
          subtitleZh: item.descZh,
          highlightEn: 'Bakery & Florist',
          highlightZh: '花坊与下午茶分享',
          provider: lang === 'zh' ? item.shopZh : item.shopEn,
          image: item.image,
          source: 'curated',
        });
      });
      return list;
    }

    const foodList = getRestaurantsForCity(activeCityOnly);
    const localBistroPicks: ShareCandidate[] = [
      {
        id: `local-food-1-${activeCityOnly}`,
        category: 'restaurant',
        titleEn: `${activeCityOnly} Authentic Signature Kitchen`,
        titleZh: `${activeCityOnly} · 当地人私藏招牌风味餐厅`,
        subtitleEn: `Loved in ${activeCountryOnly || activeCityOnly} for fresh seasonal dishes, cozy booths & house desserts.`,
        subtitleZh: `${activeCountryOnly ? activeCountryOnly + ' ' : ''}${activeCityOnly} 附近回头率很高的馆子，招牌菜不踩雷。`,
        highlightEn: 'Nearby Delicious Pick',
        highlightZh: '附近美食口碑店',
        provider: activeSearchLocation,
        image: foodList[0]?.image || TRAVEL_RESTAURANTS[0]?.image,
        source: 'curated',
      },
      {
        id: `local-food-2-${activeCityOnly}`,
        category: 'restaurant',
        titleEn: `${activeCityOnly} Late-Night Charcoal Grill & Noodles`,
        titleZh: `${activeCityOnly} · 深夜炭火小串与热汤面铺`,
        subtitleEn: `Warm broth, smoky skewers & relaxed midnight vibe around ${activeCityOnly}.`,
        subtitleZh: `晚上想吃点热乎的时候很适合去这家，环境轻松好聊。`,
        highlightEn: 'Cozy Night Bite',
        highlightZh: '夜宵氛围感好去处',
        provider: activeSearchLocation,
        image: foodList[1]?.image || TRAVEL_RESTAURANTS[1]?.image,
        source: 'curated',
      },
    ];

    list.push(...localBistroPicks);
    foodList.forEach((item) => {
      list.push({
        id: `curated-${item.id}`,
        category: 'restaurant',
        titleEn: item.en,
        titleZh: item.zh,
        subtitleEn: item.descEn,
        subtitleZh: item.descZh,
        highlightEn: 'Restaurant Recommendation',
        highlightZh: '风味餐厅分享',
        provider: activeSearchLocation,
        image: item.image,
        source: 'curated',
      });
    });

    return list;
  }, [category, liveMap, activeSearchLocation, activeCityOnly, activeCountryOnly, lang]);

  useEffect(() => {
    if (!open) return;
    if (!candidates.some((c) => c.id === selectedId)) {
      setSelectedId(candidates[0]?.id ?? '');
    }
  }, [open, candidates, selectedId]);

  if (!open) return null;

  const selected = candidates.find((c) => c.id === selectedId) ?? candidates[0];

  const handleConfirmSend = () => {
    if (!selected) return;
    const now = Date.now();
    const card: SharedOrderCardData = {
      orderId: `spot-${now}-${Math.floor(100 + Math.random() * 900)}`,
      orderNo: makeShareRef(selected.category),
      category: selected.category,
      mode: 'share',
      initiatedBy: 'user',
      status: 'pending',
      titleEn: selected.titleEn,
      titleZh: selected.titleZh,
      subtitleEn: selected.subtitleEn,
      subtitleZh: selected.subtitleZh,
      city: activeSearchLocation,
      dateLabel:
        lang === 'zh'
          ? selected.highlightZh || '好去处分享'
          : selected.highlightEn || 'Local Spot Share',
      originalPrice: 0,
      discountedPrice: 0,
      splitBill: false,
      perPersonPrice: 0,
      provider: selected.provider,
      image: selected.image,
      note: note.trim() || undefined,
      telegramHandle: getSupportHandleForEntry(getSiteSupportConfigSnapshot(), 'chat'),
    };
    onSendOrder(card);
    onClose();
  };

  const tabs: Array<{ id: ShareOrderCategory; label: string; icon: typeof Utensils }> = [
    { id: 'restaurant', label: lang === 'zh' ? '附近美食' : 'Nearby Food', icon: Utensils },
    { id: 'beauty', label: lang === 'zh' ? '附近美容' : 'Nearby Beauty', icon: Sparkles },
    { id: 'sight', label: lang === 'zh' ? '哪里好玩' : 'Fun Spots', icon: Compass },
    { id: 'flower', label: lang === 'zh' ? '甜品花坊' : 'Tea & Florals', icon: Flower2 },
  ];

  return (
    <div
      className="absolute inset-0 z-30 bg-[#171614]/55 backdrop-blur-[2px] flex flex-col justify-end"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetStyle}
        className="w-full h-[90%] bg-[#F8F7F4] rounded-t-3xl border-t border-[#E6E1D8] shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white px-4 pt-2 pb-3 shrink-0 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex justify-center mb-2">
            <span className="w-11 h-1.5 rounded-full bg-white/30" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#E5D4B3] tracking-wide truncate">
                {locationScope === 'companion'
                  ? lang === 'zh'
                    ? `美国 · ${profile.city}, ${profile.state} · 纯好店探店分享 · 无需买单`
                    : `US · ${profile.city}, ${profile.state} · Casual Spot Sharing · No Payment`
                  : lang === 'zh'
                    ? `IP 自动定位：${visitorLocDisplay} · 纯好店探店分享 · 无需买单`
                    : `IP Location: ${visitorLocDisplay} · Casual Spot Sharing · No Payment`}
              </p>
              <h4 className="mt-0.5 text-[15px] font-semibold tracking-tight truncate">
                {lang === 'zh'
                  ? `分享附近餐厅、美容好去处或哪里好玩 · 给 ${profile.firstName}`
                  : `Share Food, Beauty & Fun Spots with ${profile.firstName}`}
              </h4>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share sheet"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Category Tabs + Visitor IP vs Companion City Toggle */}
        <div className="px-3.5 py-2.5 bg-white border-b border-[#E6E1D8] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`h-8 px-2.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#171614] text-white'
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
              onClick={() => void fetchLiveOptions(category, activeSearchLocation)}
              title={lang === 'zh' ? '刷新当前城市实时门店' : 'Refresh local spots'}
              className="h-8 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#8A7452] text-[11.5px] font-medium text-[#4D4943] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-55 cursor-pointer"
            >
              {loadingLive ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8A7452]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#8A7452]" />
              )}
              <span>{lang === 'zh' ? '换一批' : 'Refresh'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setLocationScope('visitor')}
                className={`h-7 px-2.5 rounded-lg font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  locationScope === 'visitor'
                    ? 'bg-[#8A7452] text-white'
                    : 'bg-[#F8F7F4] border border-[#E6E1D8] text-[#4D4943]'
                }`}
              >
                <MapPin className="w-3 h-3" />
                <span>
                  {lang === 'zh'
                    ? `我的国家/附近 (${visitorLocDisplay})`
                    : `Near Me (${visitorLocDisplay})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setLocationScope('companion')}
                className={`h-7 px-2.5 rounded-lg font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  locationScope === 'companion'
                    ? 'bg-[#8A7452] text-white'
                    : 'bg-[#F8F7F4] border border-[#E6E1D8] text-[#4D4943]'
                }`}
              >
                <Store className="w-3 h-3" />
                <span>
                  {lang === 'zh'
                    ? `Ta的城市 (${profile.city})`
                    : `${profile.firstName}'s City (${profile.city})`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Recommendations List (Zero Prices / Zero Payment Terms) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2">
          {candidates.map((item, idx) => {
            const isSelected = selected?.id === item.id;
            const title = lang === 'zh' ? item.titleZh : item.titleEn;
            const sub = lang === 'zh' ? item.subtitleZh : item.subtitleEn;
            const tag = lang === 'zh' ? item.highlightZh : item.highlightEn;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                  isSelected
                    ? 'bg-white border-[#8A7452] ring-1 ring-[#8A7452]/40 shadow-xs'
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
                      {category === 'beauty' ? (
                        <Sparkles className="w-5 h-5" />
                      ) : category === 'sight' ? (
                        <Compass className="w-5 h-5" />
                      ) : (
                        <Utensils className="w-5 h-5" />
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#8A7452] truncate">
                    {item.source === 'live'
                      ? lang === 'zh'
                        ? '附近实时门店'
                        : 'Nearby Spot'
                      : tag || (lang === 'zh' ? '当地好评推荐' : 'Local Pick')}
                    {item.provider ? ` · ${item.provider}` : ''}
                  </p>
                  <p className="mt-0.5 text-[13.5px] font-semibold text-[#171614] truncate">
                    {title}
                  </p>
                  <p className="text-[11.5px] text-[#6B655D] line-clamp-1">{sub}</p>
                </div>

                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                    isSelected
                      ? 'bg-[#171614] border-[#171614] text-white'
                      : 'border-[#D7D1C6] bg-white'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-3 bg-white border-t border-[#E6E1D8] space-y-2.5 shrink-0">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              category === 'beauty'
                ? lang === 'zh'
                  ? '说说这家美容/头疗哪里舒服，或问问她常去哪家…（选填）'
                  : 'Ask what beauty or spa spot she recommends nearby…'
                : category === 'sight'
                  ? lang === 'zh'
                    ? '聊一聊这边哪里好玩、晚上去逛哪里比较好…（选填）'
                    : 'Share why this place is fun to visit…'
                  : lang === 'zh'
                    ? '聊聊哪道菜好吃、或者问问她喜欢什么口味…（选填）'
                    : 'Mention what dish sounds good or ask her favorite spot…'
            }
            className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12.5px] text-[#171614] placeholder:text-[#8D867B] focus:outline-none focus:border-[#171614]"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] text-[#7C766D]">
                <MapPin className="w-3 h-3 text-[#8A7452] shrink-0" />
                <span className="truncate">{activeSearchLocation}</span>
              </div>
              <p className="text-[11.5px] font-medium text-[#171614] truncate">
                {lang === 'zh'
                  ? '纯本地好吃好玩与美容分享 · 无需买单'
                  : 'Pure local spot sharing · No payment or bill'}
              </p>
            </div>

            <button
              type="button"
              disabled={!selected}
              onClick={handleConfirmSend}
              className="h-10 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-[#E5D4B3]" />
              <span>{lang === 'zh' ? '分享到聊天里' : 'Share in Chat'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
