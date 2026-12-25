import { useEffect, useRef, useState } from 'react';
import {
  applyDynamicSupportHandle,
  buildTelegramUrl,
  getSupportHandleForEntry,
  useSiteSupportConfig,
} from '../lib/siteSupport';
import { useCompanions } from '../lib/companionOverrides';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Gift,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Plane,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shirt,
  ShoppingBag,
  Tag,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import {
  CITY_OFFICIAL_HOTELS,
  CITY_OFFICIAL_RESTAURANTS,
  PROFILES,
  TRAVEL_FLIGHTS,
  TRAVEL_GIFTS,
  TRAVEL_HOTELS,
  TRAVEL_ORIGINS,
  TRAVEL_OUTFITS,
  TRAVEL_RESTAURANTS,
  TRAVEL_SIGHTS,
  getHotelsForCity,
  getRestaurantsForCity,
  type TravelCatalogItem,
} from '../catalog/profiles';
import type { CartOrderItem, SavedOrder } from '../types';
import { EditorialPortrait } from './EditorialPortrait';
import { PARTNER_BRAND_NAMES, TravelPartnerLogo } from './BrandLogos';
import { getOrCreateClientId } from '../lib/clientTelemetry';

interface TravelPlanSectionProps {
  lang: Lang;
  telegramAccount?: string | null;
  isCertifiedMember?: boolean;
  onOrderConfirmed?: (order: SavedOrder) => void;
}

type TravelTab = 'flight' | 'hotel' | 'restaurant' | 'sight' | 'gift' | 'outfit';
type TripPurpose = 'p1' | 'p2' | 'p3' | 'p4';

interface LiveSearchResultItem {
  id: string;
  titleEn: string;
  titleZh: string;
  provider: string;
  officialUrlHint: string;
  descEn: string;
  descZh: string;
  officialPrice: number;
  priceNoteEn: string;
  priceNoteZh: string;
  locationDetail: string;
  imageUrl?: string;
}

interface LiveSearchCacheEntry {
  resolvedLocation: string;
  items: LiveSearchResultItem[];
  sources: Array<{ title?: string; url: string }>;
  mode?: 'live_web_pricing' | 'osm_places';
  aiNotice?: string;
}

const DISCOUNT_RATE = 0.8; // 8折 = 20% OFF

function discountPrice(price: number): number {
  return Math.round(price * DISCOUNT_RATE);
}

function StudioItemArtwork({
  image,
  fallbackImage,
  badgeLabel,
  icon,
  alt,
  heightClass = 'h-44 sm:h-48',
}: {
  image?: string;
  fallbackImage?: string;
  badgeLabel?: string;
  icon: TravelCatalogItem['icon'];
  alt: string;
  heightClass?: string;
}) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setStage(0);
  }, [image, fallbackImage]);

  const activeSrc =
    stage === 0 ? image || fallbackImage : stage === 1 && fallbackImage && fallbackImage !== image ? fallbackImage : undefined;

  if (activeSrc && stage < 2) {
    return (
      <div
        className={`w-full ${heightClass} rounded-xl bg-[#EFECE6] border border-[#E6E1D8] overflow-hidden relative`}
      >
        <img
          src={activeSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setStage((prev) => (prev === 0 && fallbackImage && fallbackImage !== image ? 1 : 2))}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {badgeLabel && (
          <span className="absolute left-2.5 bottom-2.5 max-w-[85%] truncate px-2.5 py-1 rounded-lg bg-[#171614]/78 backdrop-blur-xs text-[11px] font-medium tracking-wide text-white shadow-xs">
            {badgeLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`w-full ${heightClass} rounded-xl bg-gradient-to-br from-[#F4EFE6] to-[#EAE3D7] border border-[#E6E1D8] flex items-center justify-center relative overflow-hidden`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-2.5 border border-[#8A7452]/18 rounded-lg pointer-events-none"
      />
      <svg
        viewBox="0 0 64 64"
        fill="none"
        stroke="#8A7452"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-11 h-11"
        aria-hidden="true"
      >
        {icon === 'flight' && (
          <>
            <path d="M12 36l40-14-14 28-6-11-11-6 31-11" />
            <path d="M22 39l-4 9" />
          </>
        )}
        {icon === 'hotel' && (
          <>
            <rect x="16" y="16" width="32" height="34" rx="2" />
            <path d="M24 24h4m8 0h4M24 32h4m8 0h4M28 50v-9h8v9" />
          </>
        )}
        {icon === 'restaurant' && (
          <>
            <path d="M22 16v14a4 4 0 0 0 4 4v14M22 16v9m4-9v9" />
            <path d="M40 16v32M40 16c4 3 5 9 0 14" />
          </>
        )}
        {icon === 'sight' && (
          <>
            <circle cx="32" cy="28" r="10" />
            <path d="M32 14v4m0 20v12M18 50h28" />
          </>
        )}
        {icon === 'candle' && (
          <>
            <path d="M32 13c2.5 3.2 2.5 6.4 0 8.5-2.5-2.1-2.5-5.3 0-8.5Z" />
            <rect x="21" y="25" width="22" height="25" rx="3" />
            <path d="M21 31h22" />
          </>
        )}
        {icon === 'bouquet' && (
          <>
            <circle cx="32" cy="22" r="5" />
            <circle cx="24" cy="26" r="4" />
            <circle cx="40" cy="26" r="4" />
            <path d="M23 31l9 20 9-20" />
            <path d="M28 42h8" />
          </>
        )}
        {icon === 'tea' && (
          <>
            <rect x="20" y="22" width="24" height="28" rx="3" />
            <path d="M24 22v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
            <path d="M26 35h12" />
            <path d="M29 39h6" />
          </>
        )}
        {icon === 'scarf' && (
          <>
            <path d="M18 22c6-5 22-5 28 0v10c-6 5-22 5-28 0V22Z" />
            <path d="M22 33v16m20-16v14" />
            <path d="M26 35v12m12-12v10" />
          </>
        )}
        {icon === 'shirt' && (
          <>
            <path d="M24 16l8 5 8-5 9 6-4 9-5-3v22H24V28l-5 3-4-9 9-6Z" />
            <path d="M32 21v29" />
          </>
        )}
        {icon === 'knit' && (
          <>
            <path d="M24 16c2 4 14 4 16 0l9 7-4 10-5-3v20H24V30l-5 3-4-10 9-7Z" />
            <path d="M24 44h16" />
          </>
        )}
        {icon === 'dress' && (
          <>
            <path d="M26 15l6 5 6-5 4 7-4 7 6 21H20l6-21-4-7 4-7Z" />
            <path d="M26 29h12" />
          </>
        )}
        {icon === 'shoes' && (
          <>
            <path d="M14 42h36v4H14v-4Z" />
            <path d="M18 42V29c4 3 10 4 16 1l12 6c2 1 3 3 3 6H18Z" />
          </>
        )}
      </svg>
    </div>
  );
}

export function TravelPlanSection({
  lang,
  telegramAccount,
  isCertifiedMember = false,
  onOrderConfirmed,
}: TravelPlanSectionProps) {
  const [destCity, setDestCity] = useState(PROFILES[0].city);
  const [originCity, setOriginCity] = useState(TRAVEL_ORIGINS[0]);
  const [departDate, setDepartDate] = useState('2026-12-24');
  const [returnDate, setReturnDate] = useState('2026-12-27');
  const [purpose, setPurpose] = useState<TripPurpose>('p1');
  const [invitedId, setInvitedId] = useState<string | null>(PROFILES[0].id);
  const [activeTab, setActiveTab] = useState<TravelTab>('flight');

  // Unified Platform Cart (itemId -> qty)
  const [cartQty, setCartQty] = useState<Record<string, number>>({});
  const [splitBill, setSplitBill] = useState(true);
  const [submittedOrder, setSubmittedOrder] = useState<SavedOrder | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'tg' | 'order' | null>(null);

  // Official Partner Storefront Overlay (enlarged view with Live Location Official Search + Return & Auto-Jump to Platform Cart)
  const [partnerModalTab, setPartnerModalTab] = useState<TravelTab | null>(null);
  const [inspectedItem, setInspectedItem] = useState<TravelCatalogItem | null>(null);
  const [inspectQty, setInspectQty] = useState(1);
  const [autoImportedToast, setAutoImportedToast] = useState(false);

  // Live location-aware official price search state
  const [searchLocation, setSearchLocation] = useState(`${PROFILES[0].city}, ${PROFILES[0].state}`);
  const [searchQuery, setSearchQuery] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveCache, setLiveCache] = useState<Record<string, LiveSearchCacheEntry>>({});
  const [activeCacheKey, setActiveCacheKey] = useState<string>('');
  const [dynamicCatalog, setDynamicCatalog] = useState<Record<string, TravelCatalogItem>>({});
  const [officialPhotoMap, setOfficialPhotoMap] = useState<Record<string, string>>({});
  const hydratedPhotoIdsRef = useRef<Set<string>>(new Set());

  // Gift delivery progress tracker state (only initialized after order submit, requires manual confirmation)
  const [trackedGift, setTrackedGift] = useState<TravelCatalogItem | null>(null);
  const [deliveryStage, setDeliveryStage] = useState(0);

  const cartPanelRef = useRef<HTMLElement | null>(null);
  const searchSeqRef = useRef(0);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const companions = useCompanions();
  const supportConfig = useSiteSupportConfig();
  const TELEGRAM_HANDLE = getSupportHandleForEntry(supportConfig, 'travel');
  const TELEGRAM_URL = buildTelegramUrl(TELEGRAM_HANDLE);

  const t = (k: string, vars?: Record<string, string | number>) =>
    applyDynamicSupportHandle(translate(lang, k, vars), supportConfig, 'travel');

  const destProfile = companions.find((p) => p.city === destCity) ?? companions[0] ?? PROFILES[0];
  const destLabel = `${destProfile.city}, ${destProfile.state}`;
  const invitedProfile = companions.find((p) => p.id === invitedId) ?? null;

  const partnerHosts: Record<TravelTab, string> = {
    flight: `flights.google.com/travel/flights?to=${encodeURIComponent(searchLocation || destProfile.city)}`,
    hotel: `booking.com/searchresults?city=${encodeURIComponent(searchLocation || destProfile.city)}`,
    restaurant: `yelp.com/search?find_loc=${encodeURIComponent(searchLocation || destLabel)}`,
    sight: `maps.google.com/explore/${encodeURIComponent(searchLocation || destProfile.city)}`,
    gift: `boutique-partner.com/gifts?city=${encodeURIComponent(searchLocation || destProfile.city)}`,
    outfit: `atelier-wardrobe.com/resort-edit?loc=${encodeURIComponent(searchLocation || destProfile.city)}`,
  };

  const tabs: Array<{ id: TravelTab; label: string; icon: typeof Plane }> = [
    { id: 'flight', label: t('travel.tabs.flight'), icon: Plane },
    { id: 'hotel', label: t('travel.tabs.hotel'), icon: Building2 },
    { id: 'restaurant', label: t('travel.tabs.restaurant'), icon: Utensils },
    { id: 'sight', label: t('travel.tabs.sight'), icon: Compass },
    { id: 'gift', label: t('travel.tabs.gift'), icon: Gift },
    { id: 'outfit', label: t('travel.tabs.outfit'), icon: Shirt },
  ];

  const purposes: Array<{ id: TripPurpose; label: string }> = [
    { id: 'p1', label: t('travel.p1') },
    { id: 'p2', label: t('travel.p2') },
    { id: 'p3', label: t('travel.p3') },
    { id: 'p4', label: t('travel.p4') },
  ];

  const cityHotels = getHotelsForCity(destProfile.city);
  const cityRestaurants = getRestaurantsForCity(destProfile.city);

  const catalogByTab: Record<TravelTab, TravelCatalogItem[]> = {
    flight: TRAVEL_FLIGHTS,
    hotel: cityHotels,
    restaurant: cityRestaurants,
    sight: TRAVEL_SIGHTS,
    gift: TRAVEL_GIFTS,
    outfit: TRAVEL_OUTFITS,
  };

  useEffect(() => {
    const queryCandidates = [...cityHotels, ...cityRestaurants].filter(
      (item) => item.photoQuery && !hydratedPhotoIdsRef.current.has(item.id)
    );
    if (queryCandidates.length === 0) return;
    queryCandidates.forEach((item) => hydratedPhotoIdsRef.current.add(item.id));

    let cancelled = false;
    void fetch('/api/venue-photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: queryCandidates.map((item) => ({ id: item.id, query: item.photoQuery })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { photos?: Record<string, string> } | null) => {
        if (cancelled || !data?.photos) return;
        setOfficialPhotoMap((prev) => ({ ...prev, ...data.photos }));
      })
      .catch(() => {
        // Keep local studio photography on network failure
      });

    return () => {
      cancelled = true;
    };
  }, [destProfile.city]);

  const allCatalog: TravelCatalogItem[] = [
    ...TRAVEL_FLIGHTS,
    ...TRAVEL_HOTELS,
    ...Object.values(CITY_OFFICIAL_HOTELS).flat(),
    ...TRAVEL_RESTAURANTS,
    ...Object.values(CITY_OFFICIAL_RESTAURANTS).flat(),
    ...cityRestaurants,
    ...TRAVEL_SIGHTS,
    ...TRAVEL_GIFTS,
    ...TRAVEL_OUTFITS,
  ];

  // Combine static catalog + any live-queried items added or inspected
  const mergedCatalogMap: Record<string, TravelCatalogItem> = {};
  for (const item of allCatalog) mergedCatalogMap[item.id] = item;
  for (const [id, item] of Object.entries(dynamicCatalog)) mergedCatalogMap[id] = item;

  const cartItems: Array<TravelCatalogItem & { qty: number; discounted: number }> = Object.entries(
    cartQty
  )
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const item = mergedCatalogMap[id];
      if (!item) return null;
      return {
        ...item,
        qty,
        discounted: discountPrice(item.price),
      };
    })
    .filter((x): x is TravelCatalogItem & { qty: number; discounted: number } => Boolean(x));

  const originalSubtotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountedTotal = cartItems.reduce(
    (sum, item) => sum + item.discounted * item.qty,
    0
  );
  const savingsTotal = Math.max(0, originalSubtotal - discountedTotal);
  const totalCount = cartItems.reduce((sum, item) => sum + item.qty, 0);

  const convertLiveToCatalogItem = (
    live: LiveSearchResultItem,
    tab: TravelTab,
    idx = 0
  ): TravelCatalogItem => {
    const tabItems = catalogByTab[tab];
    const template = tabItems[idx % tabItems.length] ?? tabItems[0];
    return {
      id: live.id,
      category: tab,
      officialBrand: live.provider,
      en: `${live.titleEn} · ${live.provider}`,
      zh: `${live.titleZh} · ${live.provider}`,
      descEn: `${live.locationDetail ? `${live.locationDetail} — ` : ''}${live.descEn} (${live.priceNoteEn} · ${live.officialUrlHint})`,
      descZh: `${live.locationDetail ? `${live.locationDetail} — ` : ''}${live.descZh}（${live.priceNoteZh} · ${live.officialUrlHint}）`,
      price: live.officialPrice,
      priceHint: `$${live.officialPrice}`,
      kw: live.titleEn,
      image: live.imageUrl || template.image,
      icon: template.icon,
    };
  };

  const makeCacheKey = (
    tab: TravelTab,
    loc: string,
    queryStr: string,
    coords: { lat: number; lng: number } | null
  ) =>
    `${tab}|${loc.trim().toLowerCase()}|${queryStr.trim().toLowerCase()}|${departDate}|${returnDate}|${
      coords ? `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}` : 'nogps'
    }`;

  const runLiveSearch = async (
    tab: TravelTab,
    locValue: string,
    queryValue: string,
    coordsValue: { lat: number; lng: number } | null,
    forceRefresh = false,
    keepCurrentSpotlight = false
  ) => {
    const reqSeq = ++searchSeqRef.current;
    const key = makeCacheKey(tab, locValue, queryValue, coordsValue);
    setActiveCacheKey(key);
    setLiveError(null);

    if (!forceRefresh && liveCache[key]) {
      const cached = liveCache[key];
      setLiveLoading(false);
      if (!keepCurrentSpotlight && cached.items.length > 0) {
        setInspectedItem(convertLiveToCatalogItem(cached.items[0], tab));
      }
      return;
    }

    setLiveLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);

    try {
      const res = await fetch('/api/travel-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          category: tab,
          originCity,
          destCity: locValue.trim() || destLabel,
          departDate,
          returnDate,
          query: queryValue.trim(),
          latitude: coordsValue?.lat,
          longitude: coordsValue?.lng,
          lang,
        }),
      });
      const data = (await res.json()) as LiveSearchCacheEntry & { error?: string };
      if (reqSeq !== searchSeqRef.current) return;

      if (!res.ok) {
        throw new Error(data.error || 'Unable to fetch live official prices.');
      }

      const entry: LiveSearchCacheEntry = {
        resolvedLocation: data.resolvedLocation || locValue || destLabel,
        items: Array.isArray(data.items) ? data.items : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        mode: data.mode,
      };

      if (coordsValue && entry.resolvedLocation && !locValue.trim()) {
        setSearchLocation(entry.resolvedLocation);
      }

      setLiveCache((prev) => ({ ...prev, [key]: entry }));
      if (entry.items.length > 0) {
        const mapped = entry.items.map((item, idx) => convertLiveToCatalogItem(item, tab, idx));
        setDynamicCatalog((prev) => {
          const next = { ...prev };
          for (const item of mapped) next[item.id] = item;
          return next;
        });
        if (!keepCurrentSpotlight) {
          setInspectedItem(mapped[0]);
          setInspectQty(1);
        }
      }
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (reqSeq !== searchSeqRef.current) return;
      setLiveError(
        err instanceof Error && err.name !== 'AbortError'
          ? err.message
          : lang === 'zh'
            ? '官方报价请求超时，请点击刷新重试。'
            : 'Official pricing request timed out. Please tap refresh.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (reqSeq === searchSeqRef.current) {
        setLiveLoading(false);
      }
    }
  };

  const handleUseGpsLocation = () => {
    if (!partnerModalTab) return;
    if (!('geolocation' in navigator)) {
      setLiveError(
        lang === 'zh'
          ? '当前浏览器不支持定位，请直接输入城市名称查询。'
          : 'Browser geolocation is unavailable. Please type a city name.'
      );
      return;
    }
    setGpsLoading(true);
    setLiveError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setGpsCoords(coords);
        setGpsLoading(false);
        const gpsLabel =
          lang === 'zh'
            ? `当前 GPS 位置 (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})`
            : `Near GPS (${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})`;
        setSearchLocation(gpsLabel);
        void runLiveSearch(partnerModalTab, '', searchQuery, coords, true);
      },
      () => {
        setGpsLoading(false);
        setLiveError(
          lang === 'zh'
            ? '未获得位置权限，您可以直接输入任意城市或商圈查询官网价格。'
            : 'Location permission declined. Type any city or neighborhood to query live prices.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const updateCartQty = (item: TravelCatalogItem, delta: number) => {
    setSubmittedOrder(null);
    setDynamicCatalog((prev) => ({ ...prev, [item.id]: item }));
    setCartQty((prev) => {
      const nextVal = Math.max(0, (prev[item.id] ?? 0) + delta);
      if (nextVal === 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return { ...prev, [item.id]: nextVal };
    });
  };

  const openPartnerStorefront = (tab: TravelTab, focusItem?: TravelCatalogItem) => {
    setPartnerModalTab(tab);
    const nextLoc = searchLocation.trim() ? searchLocation : destLabel;
    if (!searchLocation.trim()) setSearchLocation(destLabel);
    setInspectedItem(focusItem ?? catalogByTab[tab][0]);
    setInspectQty(1);
    void runLiveSearch(tab, nextLoc, searchQuery, gpsCoords, false, Boolean(focusItem));
  };

  const jumpToPlatformCart = () => {
    setPartnerModalTab(null);
    setAutoImportedToast(true);
    window.setTimeout(() => {
      cartPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => {
      setAutoImportedToast(false);
    }, 3800);
  };

  const handleSelectAndPayInPlatform = (item: TravelCatalogItem, qtyToAdd = 1) => {
    setSubmittedOrder(null);
    setDynamicCatalog((prev) => ({ ...prev, [item.id]: item }));
    setCartQty((prev) => ({
      ...prev,
      [item.id]: Math.max(qtyToAdd, (prev[item.id] ?? 0) + qtyToAdd),
    }));
    jumpToPlatformCart();
  };

  const handleSubmitCartOrder = () => {
    if (cartItems.length === 0) return;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const itemsPayload: CartOrderItem[] = cartItems.map((c) => ({
      id: c.id,
      category: c.category,
      titleEn: c.en,
      titleZh: c.zh,
      originalPrice: c.price,
      discountedPrice: c.discounted,
      qty: c.qty,
    }));

    const order: SavedOrder = {
      orderNo: `UC-ORD-${dateStr}-${randomSuffix}`,
      city: destLabel,
      meetingTime: `${departDate} → ${returnDate}`,
      method: 'telegram',
      amount: `$${discountedTotal.toFixed(0)}`,
      originalAmount: `$${originalSubtotal.toFixed(0)}`,
      discountLabel: lang === 'zh' ? '平台 8 折优惠' : '20% OFF',
      companionId: invitedProfile?.id,
      companionName: invitedProfile?.name,
      billMode: splitBill ? 'split' : 'full',
      items: itemsPayload,
      telegramHandle: TELEGRAM_HANDLE,
      userTelegram: telegramAccount ?? undefined,
    };

    const primaryItem = cartItems[0];
    const mappedCategory =
      primaryItem?.category === 'flight' ||
      primaryItem?.category === 'hotel' ||
      primaryItem?.category === 'restaurant' ||
      primaryItem?.category === 'gift'
        ? primaryItem.category
        : 'gift';

    void fetch('/api/travel-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderNo: order.orderNo,
        source: 'travel_cart',
        userId: getOrCreateClientId(),
        userTelegram: telegramAccount ?? undefined,
        profileId: invitedProfile?.id ?? destProfile.id,
        profileName: invitedProfile?.name ?? destProfile.name,
        category: mappedCategory,
        mode: splitBill ? 'split' : 'full',
        status: isCertifiedMember ? 'pending' : 'verification_required',
        titleEn:
          cartItems.length === 1
            ? primaryItem.en
            : `${primaryItem.en} (+${cartItems.length - 1} more)`,
        titleZh:
          cartItems.length === 1
            ? primaryItem.zh
            : `${primaryItem.zh} 等 ${cartItems.length} 件`,
        subtitleEn: itemsPayload.map((i) => `${i.titleEn} ×${i.qty}`).join(', '),
        subtitleZh: itemsPayload.map((i) => `${i.titleZh} ×${i.qty}`).join('，'),
        city: destLabel,
        dateLabel: order.meetingTime,
        originalPrice: originalSubtotal,
        discountedPrice: discountedTotal,
        splitBill,
        provider: primaryItem?.officialBrand || destProfile.city,
        image: officialPhotoMap[primaryItem?.id ?? ''] ?? primaryItem?.image,
        itemCount: totalCount,
        itemsSummary: itemsPayload.map((i) => `${i.titleZh} ×${i.qty}`).join('，'),
      }),
    }).catch(() => {
      // ignore offline sync error
    });

    const firstGift = cartItems.find((c) => c.category === 'gift') ?? null;
    if (firstGift) {
      setTrackedGift(firstGift);
      setDeliveryStage(0);
    }

    setSubmittedOrder(order);
    onOrderConfirmed?.(order);
  };

  const copyText = async (value: string, kind: 'tg' | 'order') => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedFlag(kind);
    window.setTimeout(() => setCopiedFlag(null), 2000);
  };

  const buildOrderSummaryText = (order: SavedOrder) => {
    const lines = [
      `Order: ${order.orderNo}`,
      `City: ${order.city}`,
      `Dates: ${order.meetingTime}`,
      order.companionName ? `Companion: ${order.companionName}` : null,
      order.items
        ? `Items: ${order.items
            .map((i) => `${lang === 'zh' ? i.titleZh : i.titleEn} x${i.qty}`)
            .join(', ')}`
        : null,
      `Original: ${order.originalAmount ?? ''} -> 20% OFF Total: ${order.amount}`,
      order.billMode === 'split' ? 'Bill: Shared mutual split bill' : null,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const stages = [t('travel.st1'), t('travel.st2'), t('travel.st3'), t('travel.st4')];
  const stageLocations = [
    t('travel.loc1'),
    t('travel.loc2'),
    t('travel.loc3', { city: destProfile.city }),
    t('travel.loc4'),
  ];

  const activeItems = catalogByTab[activeTab];
  const partnerInfo: Record<TravelTab, { title: string; desc: string; btn: string }> = {
    flight: {
      title: t('travel.flight.title'),
      desc: t('travel.flight.desc'),
      btn: t('travel.openFlight'),
    },
    hotel: {
      title: t('travel.hotel.title'),
      desc: t('travel.hotel.desc'),
      btn: t('travel.openHotel'),
    },
    restaurant: {
      title: t('travel.food.title'),
      desc: t('travel.food.desc'),
      btn: t('travel.openFood'),
    },
    sight: {
      title: t('travel.sight.title'),
      desc: t('travel.sight.desc'),
      btn: t('travel.openSight'),
    },
    gift: {
      title: t('travel.tabs.gift'),
      desc: t('travel.realNote'),
      btn: t('travel.openShop'),
    },
    outfit: {
      title: t('travel.tabs.outfit'),
      desc: t('travel.realNote'),
      btn: t('travel.openWear'),
    },
  };

  return (
    <section id="travel" className="py-8 sm:py-12 pb-24 sm:pb-14">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <p className="text-[12.5px] font-medium tracking-[0.14em] text-[#8A7452]">
              {t('travel.eyebrow')}
            </p>
            <h2 className="mt-2.5 font-display text-[32px] sm:text-[40px] font-medium leading-[1.12] text-[#171614] text-balance">
              {t('travel.title')}
            </h2>
            <p className="mt-3 text-[15px] leading-[1.65] text-[#4D4943]">
              {t('travel.sub')}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/35 text-[12.5px] font-semibold text-[#171614] whitespace-nowrap shrink-0 self-start sm:self-end">
            <Tag className="w-4 h-4 text-[#8A7452]" />
            <span>{t('travel.discountBadge')}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Main Planner Studio (Left 8 cols) */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E6E1D8] p-4 sm:p-6 space-y-4 overflow-hidden">
            {/* Compact Destination & Dates (2-col side-by-side dates on mobile, never overflows card) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="col-span-2 min-w-0">
                <label
                  htmlFor="travelDest"
                  className="block text-[11.5px] font-semibold text-[#7C766D] mb-1"
                >
                  {t('travel.dest')}
                </label>
                <select
                  id="travelDest"
                  value={destCity}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setDestCity(nextCity);
                    const matched = companions.find((p) => p.city === nextCity);
                    setSearchLocation(matched ? `${matched.city}, ${matched.state}` : nextCity);
                    setGpsCoords(null);
                  }}
                  className="w-full min-w-0 max-w-full block box-border h-9.5 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13px] text-[#171614] focus:outline-none focus:border-[#171614]"
                >
                  {companions.map((p) => (
                    <option key={p.id} value={p.city}>
                      {p.city}, {p.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 min-w-0">
                <label
                  htmlFor="travelFrom"
                  className="block text-[11.5px] font-semibold text-[#7C766D] mb-1 truncate"
                >
                  {t('travel.from')}
                </label>
                <input
                  id="travelFrom"
                  type="date"
                  value={departDate}
                  onChange={(e) => setDepartDate(e.target.value)}
                  className="w-full min-w-0 max-w-full block box-border appearance-none h-9.5 px-2.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[12px] sm:text-[13px] text-[#171614] tabular-nums focus:outline-none focus:border-[#171614]"
                />
              </div>

              <div className="col-span-1 min-w-0">
                <label
                  htmlFor="travelTo"
                  className="block text-[11.5px] font-semibold text-[#7C766D] mb-1 truncate"
                >
                  {t('travel.to')}
                </label>
                <input
                  id="travelTo"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full min-w-0 max-w-full block box-border appearance-none h-9.5 px-2.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[12px] sm:text-[13px] text-[#171614] tabular-nums focus:outline-none focus:border-[#171614]"
                />
              </div>
            </div>

            {/* Compact Trip style selector */}
            <div>
              <span className="block text-[11.5px] font-semibold text-[#7C766D] mb-1.5">
                {t('travel.purpose')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {purposes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPurpose(item.id)}
                    className={`h-8 px-3 rounded-lg border text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      purpose === item.id
                        ? 'bg-[#171614] border-[#171614] text-white'
                        : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Invite companion row */}
            <div className="pt-2 border-t border-[#EFECE6]">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <span className="text-[12px] font-semibold text-[#7C766D]">
                  {t('travel.invite')}
                </span>
                <span className="text-[12.5px] font-medium text-[#8A7452]">
                  {invitedProfile
                    ? `${t('travel.invited')}: ${invitedProfile.name}`
                    : t('travel.noneInvited')}
                </span>
              </div>

              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {companions.map((p) => {
                  const selected = invitedId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setInvitedId(selected ? null : p.id)}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-colors shrink-0 w-[82px] cursor-pointer ${
                        selected
                          ? 'border-[#8A7452] bg-[#F4EFE6]'
                          : 'border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#BDB6A9]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden">
                        <EditorialPortrait profile={p} compact className="w-full h-full" />
                      </div>
                      <span className="text-[11.5px] font-medium text-[#171614] truncate w-full text-center">
                        {p.firstName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Tabs */}
            <div className="pt-2 border-t border-[#EFECE6] space-y-5">
              <div className="flex flex-wrap gap-2">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-lg border text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#171614] border-[#171614] text-white'
                          : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Official Partner Channel Trigger Banner */}
              <div className="p-4 sm:p-5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <TravelPartnerLogo kind={activeTab} size="sm" />
                    <span className="text-[12px] font-semibold text-[#171614]">
                      {PARTNER_BRAND_NAMES[activeTab][lang]}
                    </span>
                    <span aria-hidden="true" className="text-[#D7D1C6]">
                      ·
                    </span>
                    <p className="text-[11.5px] font-mono-tabular text-[#8A7452]">
                      {activeTab === 'flight'
                        ? `${originCity} → ${destProfile.city} · ${departDate}`
                        : `${destLabel} · ${departDate} – ${returnDate}`}
                    </p>
                  </div>
                  <h3 className="mt-1.5 font-display text-[22px] font-medium text-[#171614]">
                    {partnerInfo[activeTab].title}
                  </h3>
                  <p className="mt-0.5 text-[13px] text-[#4D4943]">
                    {partnerInfo[activeTab].desc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openPartnerStorefront(activeTab)}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-[#171614] bg-white text-[13px] font-semibold text-[#171614] hover:bg-[#171614] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <TravelPartnerLogo kind={activeTab} size="xs" />
                  <span>{partnerInfo[activeTab].btn}</span>
                </button>
              </div>

              {/* In-Platform Selectable Items (All Categories Have Photos + 20% OFF + Add to Cart) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeItems.map((item) => {
                  const qty = cartQty[item.id] ?? 0;
                  const salePrice = discountPrice(item.price);

                  return (
                    <div
                      key={item.id}
                      className={`group p-4 rounded-xl border flex flex-col gap-3 transition-colors ${
                        qty > 0
                          ? 'bg-[#FBF9F5] border-[#8A7452]'
                          : 'bg-[#F8F7F4] border-[#E6E1D8]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openPartnerStorefront(activeTab, item)}
                        className="text-left cursor-pointer focus:outline-none"
                      >
                        <StudioItemArtwork
                          image={officialPhotoMap[item.id] ?? item.image}
                          fallbackImage={item.image}
                          badgeLabel={item.officialBrand}
                          icon={item.icon}
                          alt={lang === 'zh' ? item.zh : item.en}
                        />
                      </button>
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-[15px] font-semibold text-[#171614] leading-snug">
                            {lang === 'zh' ? item.zh : item.en}
                          </h4>
                          <div className="text-right shrink-0">
                            <span className="block font-mono-tabular text-[11.5px] text-[#7C766D] line-through">
                              ${item.price}
                            </span>
                            <span className="font-mono-tabular text-[15px] font-semibold text-[#8A7452]">
                              ${salePrice}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-[12.5px] text-[#4D4943] leading-relaxed">
                          {lang === 'zh' ? item.descZh : item.descEn}
                        </p>
                      </div>

                      <div className="mt-auto pt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPartnerStorefront(activeTab, item)}
                          className="h-9 px-3 rounded-lg border border-[#E6E1D8] bg-white text-[12px] font-semibold text-[#171614] hover:border-[#171614] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <TravelPartnerLogo kind={activeTab} size="xs" />
                          <span>{t('travel.via')}</span>
                        </button>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateCartQty(item, 1)}
                            className="flex-1 h-9 px-3 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2C28] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <ShoppingBag className="w-3.5 h-3.5 text-[#B5A17E]" />
                            <span>{t('travel.addCart')}</span>
                          </button>
                        ) : (
                          <div className="flex-1 h-9 rounded-lg bg-[#171614] text-white px-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item, -1)}
                              aria-label="Decrease"
                              className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono-tabular text-[12.5px] font-semibold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item, 1)}
                              aria-label="Increase"
                              className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Gift Delivery Progress Tracker (Explicit Manual Confirmation Required) */}
            {trackedGift && (
              <div className="p-5 rounded-xl bg-[#F8F7F4] border border-[#8A7452]/40">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#171614]">
                      <Truck className="w-4 h-4 text-[#8A7452]" />
                      <span>{t('travel.gift.delivery')}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#7C766D]">
                      {lang === 'zh' ? trackedGift.zh : trackedGift.en} · {destProfile.city}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTrackedGift(null)}
                    aria-label="Close tracker"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C766D] hover:text-[#171614] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-5">
                  <div className="h-1.5 w-full rounded-full bg-[#E6E1D8] overflow-hidden">
                    <div
                      className="h-full bg-[#8A7452] rounded-full transition-all duration-300"
                      style={{ width: `${(deliveryStage / 3) * 100}%` }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-[11.5px]">
                    {stages.map((label, idx) => (
                      <span
                        key={label}
                        className={`${
                          idx <= deliveryStage
                            ? 'text-[#171614] font-semibold'
                            : 'text-[#7C766D]'
                        } ${idx === 3 ? 'text-right' : idx > 0 ? 'text-center' : ''}`}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-[13px] text-[#4D4943]">
                    {stageLocations[deliveryStage]}
                  </p>

                  <div className="mt-4 pt-3 border-t border-[#E6E1D8] flex flex-wrap items-center justify-between gap-2">
                    {deliveryStage === 0 && (
                      <button
                        type="button"
                        onClick={() => setDeliveryStage(1)}
                        className="h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-[#B5A17E]" />
                        <span>{t('travel.confirmDispatch')}</span>
                      </button>
                    )}
                    {deliveryStage === 1 && (
                      <button
                        type="button"
                        onClick={() => setDeliveryStage(2)}
                        className="h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5 text-[#B5A17E]" />
                        <span>{t('travel.confirmPickup')}</span>
                      </button>
                    )}
                    {deliveryStage === 2 && (
                      <button
                        type="button"
                        onClick={() => setDeliveryStage(3)}
                        className="h-9 px-4 rounded-lg bg-[#171614] text-white text-[12.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#B5A17E]" />
                        <span>{t('travel.confirmReceived')}</span>
                      </button>
                    )}
                    {deliveryStage >= 3 && (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2E5E4E]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('travel.confirmedReceiptBadge')}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Platform Cart & Itinerary Sidebar (Right 4 cols) */}
          <aside
            id="platform-cart-panel"
            ref={cartPanelRef}
            className={`lg:col-span-4 bg-white rounded-2xl border p-5 sm:p-6 lg:sticky lg:top-24 space-y-5 transition-all duration-300 ${
              autoImportedToast
                ? 'border-[#8A7452] ring-2 ring-[#8A7452]/25'
                : 'border-[#E6E1D8]'
            }`}
          >
            {autoImportedToast && (
              <div className="p-3 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 flex items-start gap-2 text-[12px] font-medium text-[#171614]">
                <CheckCircle2 className="w-4 h-4 text-[#8A7452] shrink-0 mt-0.5" />
                <span>{t('travel.autoImportedBanner')}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[23px] font-medium text-[#171614]">
                {t('travel.summary')}
              </h3>
              <span className="font-mono-tabular text-[12px] font-semibold text-[#8A7452]">
                {totalCount > 0 ? `${totalCount}` : '0'}
              </span>
            </div>

            <dl className="divide-y divide-[#EFECE6] text-[13px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#7C766D]">{t('travel.dest')}</dt>
                <dd className="font-semibold text-[#171614] text-right">{destLabel}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#7C766D]">{t('travel.dates')}</dt>
                <dd className="font-mono-tabular text-[12px] font-medium text-[#171614] text-right">
                  {departDate} → {returnDate}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#7C766D]">{t('travel.style')}</dt>
                <dd className="font-medium text-[#171614] text-right">
                  {t(`travel.${purpose}`)}
                </dd>
              </div>
              {invitedProfile && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#7C766D]">{t('travel.invited')}</dt>
                  <dd className="font-semibold text-[#8A7452] text-right">
                    {invitedProfile.name}
                  </dd>
                </div>
              )}
            </dl>

            {/* Platform Cart Section */}
            <div className="pt-4 border-t border-[#E6E1D8]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[13px] font-semibold text-[#171614] inline-flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-[#8A7452]" />
                  <span>{t('travel.cartTitle')}</span>
                </span>
              </div>

              {submittedOrder ? (
                <div className="p-4 rounded-xl bg-[#F4EFE6] border border-[#8A7452]/40 space-y-3.5">
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[#171614] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[14px] font-semibold text-[#171614]">
                        {t('travel.orderSentTitle')}
                      </h4>
                      <p className="mt-0.5 font-mono-tabular text-[12px] font-semibold text-[#8A7452]">
                        {submittedOrder.orderNo} · {submittedOrder.amount}
                      </p>
                    </div>
                  </div>

                  <p className="text-[12.5px] leading-relaxed text-[#4D4943]">
                    {t('travel.orderSentDesc')}
                  </p>

                  {/* Reception Customer Service Telegram Card */}
                  <div className="p-3.5 rounded-xl bg-white border border-[#E6E1D8] space-y-2.5">
                    <p className="text-[11.5px] font-semibold text-[#7C766D]">
                      {t('travel.tgLabel')}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-[14px] font-semibold text-[#171614]">
                        {TELEGRAM_HANDLE}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(TELEGRAM_HANDLE, 'tg')}
                        className="h-8 px-2.5 rounded-lg border border-[#E6E1D8] text-[11.5px] font-semibold text-[#171614] hover:border-[#171614] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedFlag === 'tg' ? t('travel.copied') : t('travel.copyTg')}</span>
                      </button>
                    </div>
                    <p className="text-[11.5px] text-[#7C766D] leading-relaxed">
                      {t('travel.tgPayHint')}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <a
                      href={TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-10 rounded-xl bg-[#171614] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2E2C28] transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('travel.openTg')}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        void copyText(buildOrderSummaryText(submittedOrder), 'order')
                      }
                      className="w-full h-9 rounded-xl border border-[#D7D1C6] bg-white text-[12.5px] font-semibold text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
                    >
                      {copiedFlag === 'order' ? t('travel.copied') : t('travel.copyOrder')}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmittedOrder(null)}
                      className="w-full h-8 text-[12px] font-medium text-[#7C766D] hover:text-[#171614] cursor-pointer"
                    >
                      {t('travel.newOrder')}
                    </button>
                  </div>
                </div>
              ) : cartItems.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#F8F7F4] border border-dashed border-[#D7D1C6] text-[12.5px] leading-relaxed text-[#7C766D]">
                  {t('travel.cartEmpty')}
                </div>
              ) : (
                <div className="space-y-4">
                  <ul className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                    {cartItems.map((item) => (
                      <li
                        key={item.id}
                        className="p-3 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-[#171614] truncate">
                            {lang === 'zh' ? item.zh : item.en}
                          </p>
                          <p className="text-[11.5px] font-mono-tabular text-[#8A7452]">
                            <span className="line-through text-[#7C766D] mr-1.5">
                              ${item.price * item.qty}
                            </span>
                            ${item.discounted * item.qty} · ×{item.qty}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item, -item.qty)}
                          aria-label="Remove item"
                          className="w-7 h-7 rounded-lg text-[#7C766D] hover:text-[#171614] hover:bg-white flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>

                  {/* Pricing Breakdown with 20% OFF */}
                  <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] space-y-2 text-[12.5px]">
                    <div className="flex justify-between text-[#7C766D]">
                      <span>{t('travel.origTotal')}</span>
                      <span className="font-mono-tabular line-through">
                        ${originalSubtotal.toFixed(0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#8A7452] font-medium">
                      <span>{t('travel.discountLine')}</span>
                      <span className="font-mono-tabular">-${savingsTotal.toFixed(0)}</span>
                    </div>
                    <div className="pt-2 border-t border-dashed border-[#D7D1C6] flex justify-between items-baseline">
                      <span className="font-semibold text-[#171614]">{t('travel.finalTotal')}</span>
                      <span className="font-mono-tabular text-[18px] font-semibold text-[#171614]">
                        ${discountedTotal.toFixed(0)}
                      </span>
                    </div>

                    <label className="pt-2 border-t border-[#EFECE6] flex items-center gap-2 text-[12px] text-[#4D4943] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={splitBill}
                        onChange={(e) => setSplitBill(e.target.checked)}
                        className="accent-[#171614]"
                      />
                      <span>{t('travel.splitBillToggle')}</span>
                    </label>
                    {splitBill && (
                      <p className="text-[11.5px] font-mono-tabular text-[#8A7452]">
                        {t('travel.splitShare')}: ${Math.round(discountedTotal / 2)}
                      </p>
                    )}
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 text-[11.5px] font-medium text-[#92400E] leading-relaxed">
                    {lang === 'zh'
                      ? '禁止资金交易 · 以上清单仅用于计算预估花费与 AA 分摊，站内不进行任何扣款、收款或转账交易。'
                      : 'No financial transactions · This calculator only estimates expenses — no payments or transfers occur.'}
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitCartOrder}
                    className="w-full h-11 rounded-xl bg-[#171614] text-white text-[13.5px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4 text-[#B5A17E]" />
                    <span>{t('travel.submitOrder')}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#EFECE6]">
              <label
                htmlFor="travelOrigin"
                className="block text-[12px] font-semibold text-[#7C766D] mb-2"
              >
                {t('travel.origin')}
              </label>
              <select
                id="travelOrigin"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] text-[13.5px] text-[#171614] focus:outline-none focus:border-[#171614]"
              >
                {TRAVEL_ORIGINS.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[12px] leading-relaxed text-[#7C766D]">
              {t('travel.realNote')}
            </p>
          </aside>
        </div>
      </div>

      {/* Enlarged Official Partner Storefront Overlay (Live Location Official Price Search + Zero External Site Trap) */}
      {partnerModalTab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#171614]/70 backdrop-blur-xs"
          onClick={() => setPartnerModalTab(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[96vw] max-w-[1160px] h-[94dvh] bg-white rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden flex flex-col animate-modal-in"
          >
            {/* Prominent Return-to-Platform Top Bar (Mobile-safe — never clips Close button) */}
            <div className="bg-[#171614] text-white px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPartnerModalTab(null)}
                className="h-9 px-3 sm:px-4 rounded-lg bg-white text-[#171614] text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#F1EFEA] transition-colors whitespace-nowrap min-w-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="sm:hidden truncate">{t('travel.returnBtnShort')}</span>
                <span className="hidden sm:inline">{t('travel.returnBtn')}</span>
              </button>

              {/* Official Channel Address Bar with Partner Logo */}
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-[12px] font-mono-tabular text-white/85 max-w-[400px] truncate">
                <TravelPartnerLogo kind={partnerModalTab} size="xs" />
                <Lock className="w-3 h-3 text-[#B5A17E] shrink-0" />
                <span className="truncate">{partnerHosts[partnerModalTab]}</span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={jumpToPlatformCart}
                  className="h-9 px-2.5 sm:px-3 rounded-lg border border-white/25 bg-white/10 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#B5A17E]" />
                  <span>{totalCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPartnerModalTab(null)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official Partner Brand Strip (Visible on Mobile & Desktop) + Category Switcher */}
            <div className="px-3.5 sm:px-6 py-2 bg-white border-b border-[#EFECE6] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <TravelPartnerLogo kind={partnerModalTab} size="sm" />
                <span className="text-[12.5px] font-semibold text-[#171614] truncate">
                  {PARTNER_BRAND_NAMES[partnerModalTab][lang]}
                </span>
                <span className="text-[11px] font-mono-tabular text-[#8A7452] truncate hidden sm:inline">
                  · {partnerHosts[partnerModalTab]}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void runLiveSearch(partnerModalTab, searchLocation, searchQuery, gpsCoords, true)
                }
                disabled={liveLoading}
                className="h-7 px-2.5 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[11.5px] font-semibold text-[#171614] hover:border-[#171614] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 text-[#8A7452] ${liveLoading ? 'animate-spin' : ''}`} />
                <span>{lang === 'zh' ? '刷新官方' : 'Refresh'}</span>
              </button>
            </div>

            <div className="px-3.5 sm:px-6 py-2 bg-white border-b border-[#EFECE6] flex items-center gap-2 overflow-x-auto shrink-0">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = partnerModalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => openPartnerStorefront(tab.id)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#171614] border-[#171614] text-white'
                        : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#4D4943] hover:border-[#171614]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Location & Keyword Live Official Search Toolbar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runLiveSearch(partnerModalTab, searchLocation, searchQuery, gpsCoords, true);
              }}
              className="px-3.5 sm:px-6 py-2.5 bg-[#F8F7F4] border-b border-[#E6E1D8] grid grid-cols-1 md:grid-cols-12 gap-2 shrink-0"
            >
              <div className="md:col-span-5 flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#8A7452] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchLocation}
                    onChange={(e) => {
                      setSearchLocation(e.target.value);
                      setGpsCoords(null);
                    }}
                    placeholder={t('travel.locationPlaceholder')}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUseGpsLocation}
                  disabled={gpsLoading}
                  className="h-9 px-2.5 rounded-lg border border-[#D7D1C6] bg-white text-[12px] font-medium text-[#171614] hover:border-[#171614] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8A7452]" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5 text-[#8A7452]" />
                  )}
                  <span>{gpsLoading ? t('travel.gpsLoading') : t('travel.gpsBtn')}</span>
                </button>
              </div>

              <div className="md:col-span-7 flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#7C766D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('travel.queryPlaceholder')}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#D7D1C6] bg-white text-[12.5px] text-[#171614] placeholder:text-[#7C766D] focus:outline-none focus:border-[#171614]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={liveLoading}
                  className="h-9 px-3.5 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {liveLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B5A17E]" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-[#B5A17E]" />
                  )}
                  <span>{t('travel.searchBtn')}</span>
                </button>
              </div>
            </form>

            {/* Official Channel Body */}
            <div
              ref={modalBodyRef}
              className="flex-1 overflow-y-auto p-3.5 sm:p-6 bg-[#F8F7F4] space-y-5"
            >
              {/* Live Search Status Banner */}
              {liveLoading && (
                <div className="p-4 rounded-xl bg-white border border-[#8A7452]/40 flex items-center gap-3 text-[13px] text-[#171614]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#8A7452] shrink-0" />
                  <span>
                    {t('travel.searching', { city: searchLocation || destLabel })}
                  </span>
                </div>
              )}

              {liveError && !liveLoading && (
                <div className="p-4 rounded-xl bg-white border border-[#B3402F]/35 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <span className="text-[#B3402F]">{liveError}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void runLiveSearch(partnerModalTab, searchLocation, searchQuery, gpsCoords, true)
                    }
                    className="h-8 px-3 rounded-lg border border-[#171614] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 hover:bg-[#171614] hover:text-white transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('travel.retrySearch')}</span>
                  </button>
                </div>
              )}

              {/* Live Official Listings for Current Location */}
              {(() => {
                const liveEntry = liveCache[activeCacheKey];
                if (!liveEntry || liveEntry.items.length === 0) return null;

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-[13px] font-semibold text-[#171614] inline-flex items-center gap-1.5">
                        <TravelPartnerLogo kind={partnerModalTab} size="xs" />
                        <span>
                          {t('travel.liveResultsTitle', {
                            location: liveEntry.resolvedLocation || searchLocation || destLabel,
                          })}
                        </span>
                      </h4>
                      <span className="text-[11.5px] font-medium text-[#8A7452]">
                        {t('travel.liveBadge')} · {t('travel.discountBadge')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {liveEntry.items.map((live, idx) => {
                        const mapped = convertLiveToCatalogItem(live, partnerModalTab, idx);
                        const fallbackImg =
                          catalogByTab[partnerModalTab][idx % catalogByTab[partnerModalTab].length]?.image;
                        const qty = cartQty[mapped.id] ?? 0;
                        const salePrice = discountPrice(live.officialPrice);
                        const isFocused = inspectedItem?.id === mapped.id;

                        return (
                          <div
                            key={live.id}
                            className={`group p-4 rounded-xl bg-white border flex flex-col gap-2.5 transition-colors ${
                              isFocused
                                ? 'border-[#171614] ring-1 ring-[#171614]/15'
                                : 'border-[#E6E1D8] hover:border-[#BDB6A9]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setDynamicCatalog((prev) => ({ ...prev, [mapped.id]: mapped }));
                                setInspectedItem(mapped);
                                setInspectQty(1);
                              }}
                              className="text-left cursor-pointer focus:outline-none"
                            >
                              <StudioItemArtwork
                                image={mapped.image}
                                fallbackImage={fallbackImg}
                                badgeLabel={live.provider}
                                icon={mapped.icon}
                                alt={lang === 'zh' ? live.titleZh : live.titleEn}
                                heightClass="h-36 sm:h-40"
                              />
                            </button>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[11.5px] text-[#7C766D] truncate">
                                  {live.provider} · {live.officialUrlHint}
                                </p>
                                <h5 className="mt-0.5 text-[15px] font-semibold text-[#171614] leading-snug">
                                  {lang === 'zh' ? live.titleZh : live.titleEn}
                                </h5>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="block font-mono-tabular text-[11.5px] text-[#7C766D] line-through">
                                  ${live.officialPrice}
                                </span>
                                <span className="font-mono-tabular text-[17px] font-semibold text-[#8A7452]">
                                  ${salePrice}
                                </span>
                              </div>
                            </div>

                            <p className="text-[12.5px] text-[#4D4943] leading-relaxed">
                              {lang === 'zh' ? live.descZh : live.descEn}
                            </p>

                            <p className="text-[11.5px] text-[#7C766D]">
                              {live.locationDetail} · {lang === 'zh' ? live.priceNoteZh : live.priceNoteEn}
                            </p>

                            <div className="mt-auto pt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setDynamicCatalog((prev) => ({ ...prev, [mapped.id]: mapped }));
                                  setInspectedItem(mapped);
                                  setInspectQty(1);
                                }}
                                className="h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12px] font-medium text-[#171614] hover:border-[#171614] whitespace-nowrap cursor-pointer"
                              >
                                {t('travel.viewDetail')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSelectAndPayInPlatform(mapped, 1)}
                                className="flex-1 h-9 px-3 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] transition-colors whitespace-nowrap cursor-pointer"
                              >
                                {qty > 0
                                  ? lang === 'zh'
                                    ? `已入预算 (${qty}) · 查看计算`
                                    : `In Calc (${qty}) · View`
                                  : lang === 'zh'
                                    ? '加入花费计算 (8折)'
                                    : 'Add to Estimate (20% OFF)'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {liveEntry.sources.length > 0 && (
                      <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7C766D]">
                        <span>{t('travel.sourcesLabel')}:</span>
                        {liveEntry.sources.map((src) => (
                          <span key={src.url} className="truncate max-w-[220px]">
                            {src.title || src.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Spotlight Inspected Product / Itinerary Panel */}
              {inspectedItem && (
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E1D8] grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-center">
                  <div className="md:col-span-5">
                    <StudioItemArtwork
                      image={officialPhotoMap[inspectedItem.id] ?? inspectedItem.image}
                      fallbackImage={inspectedItem.image}
                      badgeLabel={inspectedItem.officialBrand}
                      icon={inspectedItem.icon}
                      alt={lang === 'zh' ? inspectedItem.zh : inspectedItem.en}
                      heightClass="h-36 sm:h-52"
                    />
                  </div>

                  <div className="md:col-span-7 space-y-2.5 sm:space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <TravelPartnerLogo kind={partnerModalTab} size="xs" />
                      <span className="text-[12px] font-semibold text-[#171614]">
                        {PARTNER_BRAND_NAMES[partnerModalTab][lang]}
                      </span>
                      <span aria-hidden="true" className="text-[#D7D1C6]">
                        ·
                      </span>
                      <p className="text-[11.5px] font-semibold text-[#8A7452]">
                        {t('travel.portalTitle')} · {searchLocation || destLabel}
                      </p>
                    </div>
                    <h4 className="font-display text-[22px] sm:text-[26px] font-medium leading-tight text-[#171614]">
                      {lang === 'zh' ? inspectedItem.zh : inspectedItem.en}
                    </h4>
                    <p className="text-[13.5px] leading-relaxed text-[#4D4943]">
                      {lang === 'zh' ? inspectedItem.descZh : inspectedItem.descEn}
                    </p>
                    <p className="text-[12px] text-[#7C766D]">{t('travel.portalSub')}</p>

                    <div className="pt-0.5 flex flex-wrap items-baseline gap-3">
                      <span className="font-mono-tabular text-[14px] text-[#7C766D] line-through">
                        ${inspectedItem.price}
                      </span>
                      <span className="font-mono-tabular text-[24px] sm:text-[26px] font-semibold text-[#171614]">
                        ${discountPrice(inspectedItem.price)}
                      </span>
                      <span className="text-[12px] font-semibold text-[#8A7452]">
                        {t('travel.discountBadge')}
                      </span>
                    </div>

                    <div className="pt-1.5 flex flex-wrap items-center gap-2.5">
                      <div className="inline-flex items-center h-10 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] px-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectQty((q) => Math.max(1, q - 1))}
                          aria-label="Decrease"
                          className="w-7 h-7 rounded-lg hover:bg-white flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-tabular text-[13.5px] font-semibold w-5 text-center">
                          {inspectQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInspectQty((q) => q + 1)}
                          aria-label="Increase"
                          className="w-7 h-7 rounded-lg hover:bg-white flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectAndPayInPlatform(inspectedItem, inspectQty)}
                        className="flex-1 min-w-[190px] h-10 px-4 rounded-xl bg-[#171614] text-white text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#2E2C28] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 text-[#B5A17E]" />
                        <span>{t('travel.selectPayBtn')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateCartQty(inspectedItem, inspectQty)}
                        className="h-10 px-4 rounded-xl border border-[#D7D1C6] bg-white text-[12.5px] font-semibold text-[#171614] hover:border-[#171614] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {t('travel.addBrowseBtn')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Featured Platform Catalog Fallback / Complementary Selections */}
              <div>
                <p className="text-[12px] font-semibold text-[#7C766D] mb-3">
                  {t('travel.allTabItems')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {catalogByTab[partnerModalTab].map((item) => {
                    const qty = cartQty[item.id] ?? 0;
                    const salePrice = discountPrice(item.price);
                    const isFocused = inspectedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`group p-4 rounded-xl bg-white border flex flex-col gap-3 transition-colors ${
                          isFocused
                            ? 'border-[#171614] ring-1 ring-[#171614]/15'
                            : 'border-[#E6E1D8] hover:border-[#BDB6A9]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedItem(item);
                            setInspectQty(1);
                          }}
                          className="text-left cursor-pointer"
                        >
                          <StudioItemArtwork
                            image={officialPhotoMap[item.id] ?? item.image}
                            fallbackImage={item.image}
                            badgeLabel={item.officialBrand}
                            icon={item.icon}
                            alt={lang === 'zh' ? item.zh : item.en}
                            heightClass="h-32 sm:h-36"
                          />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h5 className="text-[14.5px] font-semibold text-[#171614] leading-snug">
                              {lang === 'zh' ? item.zh : item.en}
                            </h5>
                            <div className="text-right shrink-0">
                              <span className="block text-[11px] font-mono-tabular text-[#7C766D] line-through">
                                ${item.price}
                              </span>
                              <span className="text-[14.5px] font-mono-tabular font-semibold text-[#8A7452]">
                                ${salePrice}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 text-[12px] text-[#4D4943] leading-relaxed">
                            {lang === 'zh' ? item.descZh : item.descEn}
                          </p>
                        </div>

                        <div className="mt-auto pt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedItem(item);
                              setInspectQty(1);
                            }}
                            className="h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12px] font-medium text-[#171614] hover:border-[#171614] whitespace-nowrap cursor-pointer"
                          >
                            {t('travel.viewDetail')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectAndPayInPlatform(item, 1)}
                            className="flex-1 h-9 px-3 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {qty > 0
                              ? lang === 'zh'
                                ? `已入预算 (${qty}) · 查看计算`
                                : `In Calc (${qty}) · View`
                              : lang === 'zh'
                                ? '加入花费计算 (8折)'
                                : 'Add to Estimate (20% OFF)'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E6E1D8] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <span className="text-[11.5px] sm:text-[12px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#F59E0B]/40 px-2.5 py-1 rounded-lg">
                {lang === 'zh'
                  ? '禁止资金交易 · 仅用于计算花费'
                  : 'No financial transactions · Cost estimate only'}
              </span>
              <span className="text-[12px] sm:text-[12.5px] text-[#7C766D]">
                {t('travel.tgLabel')}:{' '}
                <a
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#171614] underline hover:text-[#8A7452]"
                >
                  {TELEGRAM_HANDLE}
                </a>
              </span>
              <button
                type="button"
                onClick={jumpToPlatformCart}
                className="h-9 sm:h-10 px-4 sm:px-5 rounded-xl bg-[#171614] text-white text-[12.5px] sm:text-[13px] font-semibold hover:bg-[#2E2C28] transition-colors whitespace-nowrap cursor-pointer"
              >
                {t('travel.openExternal')} ({totalCount})
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
