import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  CloudRain,
  Coins,
  Droplets,
  Hand,
  MessageCircle,
  Package,
  ShoppingBag,
  Sparkles,
  Sprout,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { pickLang, type Lang } from '../catalog/i18n';
import { type CompanionProfile } from '../catalog/profiles';
import { getWabotChatAttrs, useCompanions } from '../lib/companionOverrides';
import type { HolographicWeatherState, WeatherCondition } from '../lib/weatherSystem';
import { EditorialPortrait } from './EditorialPortrait';

const FARM_RAIN_DROPS = Array.from({ length: 36 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 2.85 + (idx % 5) * 0.7) % 98}%`,
  delay: `${(idx % 9) * 0.16}s`,
  duration: `${0.68 + (idx % 4) * 0.14}s`,
  height: `${24 + (idx % 3) * 11}px`,
}));

const FARM_RAIN_RIPPLES = [
  { id: 0, left: '14%', top: '42%', delay: '0.1s' },
  { id: 1, left: '32%', top: '66%', delay: '0.55s' },
  { id: 2, left: '51%', top: '48%', delay: '0.95s' },
  { id: 3, left: '68%', top: '72%', delay: '0.35s' },
  { id: 4, left: '24%', top: '82%', delay: '1.15s' },
  { id: 5, left: '46%', top: '78%', delay: '0.75s' },
  { id: 6, left: '78%', top: '52%', delay: '1.35s' },
  { id: 7, left: '88%', top: '76%', delay: '0.2s' },
];

interface CropDef {
  id: string;
  emoji: string;
  nameZh: string;
  nameEn: string;
  growSec: number;
  seedPrice: number;
  sellPrice: number;
  xp: number;
  accentBg: string;
  accentText: string;
}

const CROPS: CropDef[] = [
  {
    id: 'strawberry',
    emoji: '🍓',
    nameZh: '奶油草莓',
    nameEn: 'Cream Strawberry',
    growSec: 18,
    seedPrice: 20,
    sellPrice: 52,
    xp: 28,
    accentBg: 'bg-[#FFF1F2]',
    accentText: 'text-[#BE123C]',
  },
  {
    id: 'rose',
    emoji: '🌹',
    nameZh: '香槟玫瑰',
    nameEn: 'Champagne Rose',
    growSec: 25,
    seedPrice: 35,
    sellPrice: 88,
    xp: 42,
    accentBg: 'bg-[#FDF4EC]',
    accentText: 'text-[#9A3412]',
  },
  {
    id: 'peach',
    emoji: '🍑',
    nameZh: '蜜露水蜜桃',
    nameEn: 'Honey Peach',
    growSec: 32,
    seedPrice: 48,
    sellPrice: 120,
    xp: 56,
    accentBg: 'bg-[#FFF7ED]',
    accentText: 'text-[#C2410C]',
  },
  {
    id: 'blueberry',
    emoji: '🫐',
    nameZh: '高山蓝莓',
    nameEn: 'Alpine Blueberry',
    growSec: 40,
    seedPrice: 60,
    sellPrice: 155,
    xp: 72,
    accentBg: 'bg-[#EFF6FF]',
    accentText: 'text-[#1D4ED8]',
  },
  {
    id: 'grape',
    emoji: '🍇',
    nameZh: '阳光玫瑰葡萄',
    nameEn: 'Shine Muscat',
    growSec: 48,
    seedPrice: 78,
    sellPrice: 205,
    xp: 95,
    accentBg: 'bg-[#ECFDF5]',
    accentText: 'text-[#047857]',
  },
  {
    id: 'herb',
    emoji: '🌿',
    nameZh: '迷迭香芳草',
    nameEn: 'Sweet Rosemary',
    growSec: 22,
    seedPrice: 28,
    sellPrice: 72,
    xp: 34,
    accentBg: 'bg-[#F0FDF4]',
    accentText: 'text-[#15803D]',
  },
];

interface FarmPlot {
  index: number;
  cropId: string | null;
  plantedAt: number | null;
  watered: boolean;
  hasWeed: boolean;
  stolenByMe: boolean;
  stolenAt?: number | null;
}

interface FarmLogEntry {
  id: string;
  textZh: string;
  textEn: string;
  ts: number;
}

interface FarmState {
  coins: number;
  xp: number;
  level: number;
  seeds: Record<string, number>;
  basket: Record<string, number>;
  myPlots: FarmPlot[];
  friendPlots: Record<string, FarmPlot[]>;
  logs: FarmLogEntry[];
}

const STORAGE_KEY = 'uc_city_farm_v1';
const STEAL_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour before stolen crop recovers

function getStealCooldownLeftSec(plot: FarmPlot, nowTs: number): number {
  if (!plot.stolenByMe) return 0;
  if (!plot.stolenAt) return Math.floor(STEAL_COOLDOWN_MS / 1000);
  const diffMs = plot.stolenAt + STEAL_COOLDOWN_MS - nowTs;
  return diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
}

function formatStealCountdown(sec: number): string {
  const mins = Math.floor(sec / 60);
  const secs = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function cropById(id: string | null): CropDef | null {
  return id ? CROPS.find((c) => c.id === id) ?? null : null;
}

function createInitialFriendPlots(friends: CompanionProfile[]): Record<string, FarmPlot[]> {
  const now = Date.now();
  const result: Record<string, FarmPlot[]> = {};
  friends.forEach((f, fIdx) => {
    result[f.id] = Array.from({ length: 9 }, (_, i) => {
      const crop = CROPS[(fIdx * 2 + i) % CROPS.length];
      const isRipe = i < 4 || (fIdx + i) % 3 === 0;
      const offsetMs = isRipe
        ? (crop.growSec + 10) * 1000
        : Math.max(4, Math.floor(crop.growSec * 0.45)) * 1000;
      return {
        index: i,
        cropId: crop.id,
        plantedAt: now - offsetMs,
        watered: !isRipe && i % 2 === 0,
        hasWeed: i % 4 === 1,
        stolenByMe: false,
      };
    });
  });
  return result;
}

function createDefaultState(friends: CompanionProfile[]): FarmState {
  const now = Date.now();
  const initialPlots: FarmPlot[] = Array.from({ length: 9 }, (_, i) => {
    if (i === 0) {
      return {
        index: 0,
        cropId: 'strawberry',
        plantedAt: now - 30000, // already ripe on entry for immediate joy
        watered: true,
        hasWeed: false,
        stolenByMe: false,
      };
    }
    if (i === 1) {
      return {
        index: 1,
        cropId: 'rose',
        plantedAt: now - 10000,
        watered: false,
        hasWeed: true,
        stolenByMe: false,
      };
    }
    return {
      index: i,
      cropId: null,
      plantedAt: null,
      watered: false,
      hasWeed: false,
      stolenByMe: false,
    };
  });

  return {
    coins: 360,
    xp: 45,
    level: 2,
    seeds: {
      strawberry: 4,
      rose: 3,
      peach: 2,
      blueberry: 1,
      grape: 1,
      herb: 2,
    },
    basket: {
      strawberry: 1,
    },
    myPlots: initialPlots,
    friendPlots: createInitialFriendPlots(friends),
    logs: [
      {
        id: 'log-welcome',
        textZh: '欢迎来到同城庄园！1号地草莓已成熟，快点收菜或去好友家偷摘吧～',
        textEn: 'Welcome to City Garden! Plot #1 strawberries are ripe — harvest or visit friends!',
        ts: now,
      },
    ],
  };
}

function computeProgress(plot: FarmPlot, now: number): {
  mature: boolean;
  progressPct: number;
  remainingSec: number;
} {
  const crop = cropById(plot.cropId);
  if (!crop || !plot.plantedAt) {
    return { mature: false, progressPct: 0, remainingSec: 0 };
  }
  const effectiveSec = plot.watered ? Math.max(8, crop.growSec - 6) : crop.growSec;
  const elapsedSec = Math.max(0, (now - plot.plantedAt) / 1000);
  const progressPct = Math.min(100, Math.round((elapsedSec / effectiveSec) * 100));
  const remainingSec = Math.max(0, Math.ceil(effectiveSec - elapsedSec));
  return {
    mature: remainingSec === 0,
    progressPct,
    remainingSec,
  };
}

interface CityFarmModuleProps {
  lang: Lang;
  weather?: HolographicWeatherState;
  onChangeWeatherCondition?: (condition: WeatherCondition) => void;
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
  onCaughtByDogChat?: (profile: CompanionProfile, caughtText: string) => void;
}

interface GuardDogCatchModalData {
  friend: CompanionProfile;
  crop: CropDef;
  caughtText: string;
}

export function CityFarmModule({
  lang,
  weather,
  onChangeWeatherCondition,
  onFriendMessageAlert,
  onCaughtByDogChat,
}: CityFarmModuleProps) {
  const isZh = lang === 'zh';
  const isRaining = weather?.condition === 'rain';
  const prevRainRef = useRef<boolean>(false);
  const allCompanions = useCompanions();
  const friends = useMemo(() => {
    const feat = allCompanions.filter((p) => p.featured);
    return (feat.length > 0 ? feat : allCompanions).slice(0, 6);
  }, [allCompanions]);

  const [state, setState] = useState<FarmState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FarmState;
        if (parsed && Array.isArray(parsed.myPlots) && parsed.friendPlots) {
          const bootNow = Date.now();
          // Ensure any previously stolen plots without stolenAt keep cooldown instead of instantly regrowing
          const sanitizedFriends: Record<string, FarmPlot[]> = {};
          for (const [fid, plots] of Object.entries(parsed.friendPlots)) {
            sanitizedFriends[fid] = (plots ?? []).map((p) =>
              p.stolenByMe
                ? p.stolenAt && bootNow - p.stolenAt >= STEAL_COOLDOWN_MS
                  ? {
                      ...p,
                      stolenByMe: false,
                      stolenAt: null,
                      plantedAt: bootNow - 120000,
                    }
                  : { ...p, stolenAt: p.stolenAt ?? bootNow }
                : p
            );
          }
          return {
            ...parsed,
            friendPlots: sanitizedFriends,
          };
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return createDefaultState(friends);
  });

  const [farmTab, setFarmTab] = useState<'my' | 'visit' | 'shop' | 'basket'>('my');
  const [selectedSeedId, setSelectedSeedId] = useState<string>('strawberry');
  const [visitFriendId, setVisitFriendId] = useState<string>(friends[0].id);
  const [now, setNow] = useState<number>(() => Date.now());
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [dogCatchModal, setDogCatchModal] = useState<GuardDogCatchModalData | null>(null);
  const stealCountRef = useRef(0);
  const dogRedirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      // Automatically recover friend plots once 1 full hour (3600s) has elapsed
      setState((prev) => {
        let changed = false;
        const nextFriendPlots: Record<string, FarmPlot[]> = {};
        for (const [fid, plots] of Object.entries(prev.friendPlots)) {
          nextFriendPlots[fid] = plots.map((p) => {
            if (p.stolenByMe && p.stolenAt && current - p.stolenAt >= STEAL_COOLDOWN_MS) {
              changed = true;
              const crop = cropById(p.cropId) ?? CROPS[0];
              return {
                ...p,
                stolenByMe: false,
                stolenAt: null,
                plantedAt: current - (crop.growSec + 10) * 1000,
              };
            }
            return p;
          });
        }
        return changed ? { ...prev, friendPlots: nextFriendPlots } : prev;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (dogRedirectTimerRef.current) {
        window.clearTimeout(dogRedirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  const showNotice = (msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  // When rain starts in the holographic weather system, automatically nourish planted crops
  useEffect(() => {
    if (isRaining && !prevRainRef.current) {
      setState((prev) => {
        let wateredCount = 0;
        const nextPlots = prev.myPlots.map((p) => {
          if (p.cropId && !p.watered) {
            wateredCount += 1;
            return { ...p, watered: true };
          }
          return p;
        });
        if (wateredCount === 0) return prev;
        return {
          ...prev,
          myPlots: nextPlots,
          logs: [
            {
              id: `lg-rain-${Date.now()}`,
              textZh: `🌧️ 庄园细雨润泽：已自动为 ${wateredCount} 块作物完成降雨浇水！`,
              textEn: `🌧️ Rain shower auto-watered ${wateredCount} planted plot(s)!`,
              ts: Date.now(),
            },
            ...prev.logs,
          ].slice(0, 25),
        };
      });
      showNotice(
        isZh
          ? '🌧️ 庄园下起细雨啦！雨滴特效已开启，全地块作物自动滋润加速生长～'
          : '🌧️ Rain shower active! Animated rain drops are nourishing all planted crops!'
      );
    }
    prevRainRef.current = Boolean(isRaining);
  }, [isRaining, isZh]);

  const levelTargetXp = state.level * 120;
  const xpPct = Math.min(100, Math.round((state.xp / levelTargetXp) * 100));
  const totalBasketItems = Object.values(state.basket).reduce((sum, n) => sum + n, 0);
  const visitedFriend = friends.find((f) => f.id === visitFriendId) ?? friends[0];

  const addXpAndLog = (prev: FarmState, gainXp: number, textZh: string, textEn: string): Partial<FarmState> => {
    let xp = prev.xp + gainXp;
    let level = prev.level;
    while (xp >= level * 120) {
      xp -= level * 120;
      level += 1;
    }
    return {
      xp,
      level,
      logs: [{ id: `lg-${Date.now()}-${Math.random()}`, textZh, textEn, ts: Date.now() }, ...prev.logs].slice(0, 25),
    };
  };

  // Plant selected seed on an empty plot
  const handlePlant = (plotIdx: number) => {
    const crop = cropById(selectedSeedId) ?? CROPS[0];
    const ownedSeeds = state.seeds[crop.id] ?? 0;

    if (ownedSeeds <= 0 && state.coins < crop.seedPrice) {
      showNotice(isZh ? '金币或种子不足，先去收获或出售仓库作物吧～' : 'Not enough seeds or coins!');
      return;
    }

    setState((prev) => {
      const hasSeed = (prev.seeds[crop.id] ?? 0) > 0;
      const nextSeeds = {
        ...prev.seeds,
        [crop.id]: hasSeed ? prev.seeds[crop.id] - 1 : prev.seeds[crop.id] ?? 0,
      };
      const nextCoins = hasSeed ? prev.coins : prev.coins - crop.seedPrice;
      const nextPlots = prev.myPlots.map((p) =>
        p.index === plotIdx
          ? {
              index: plotIdx,
              cropId: crop.id,
              plantedAt: Date.now(),
              watered: false,
              hasWeed: Math.random() < 0.35,
              stolenByMe: false,
            }
          : p
      );
      return {
        ...prev,
        coins: nextCoins,
        seeds: nextSeeds,
        myPlots: nextPlots,
        ...addXpAndLog(
          prev,
          8,
          `在 ${plotIdx + 1} 号地块种下了「${crop.nameZh}」🌱`,
          `Planted ${crop.nameEn} on plot #${plotIdx + 1}.`
        ),
      };
    });
    showNotice(isZh ? `已种下 ${crop.emoji} ${crop.nameZh}！` : `Planted ${crop.emoji} ${crop.nameEn}!`);
  };

  const handleWaterPlot = (plotIdx: number) => {
    setState((prev) => ({
      ...prev,
      myPlots: prev.myPlots.map((p) => (p.index === plotIdx ? { ...p, watered: true } : p)),
      ...addXpAndLog(prev, 10, `为 ${plotIdx + 1} 号地块浇水，生长加速！💧`, `Watered plot #${plotIdx + 1}.`),
    }));
  };

  const handleWeedPlot = (plotIdx: number) => {
    setState((prev) => ({
      ...prev,
      coins: prev.coins + 8,
      myPlots: prev.myPlots.map((p) => (p.index === plotIdx ? { ...p, hasWeed: false } : p)),
      ...addXpAndLog(prev, 14, `清理 ${plotIdx + 1} 号地块杂草，奖励 +8 金币！🌿`, `Weeded plot #${plotIdx + 1} (+8 coins).`),
    }));
  };

  const handleFertilizePlot = (plotIdx: number) => {
    if (state.coins < 25) {
      showNotice(isZh ? '金币不足 25，先收获或拜访好友吧～' : 'Need 25 coins for instant fertilizer.');
      return;
    }
    setState((prev) => ({
      ...prev,
      coins: prev.coins - 25,
      myPlots: prev.myPlots.map((p) =>
        p.index === plotIdx ? { ...p, plantedAt: Date.now() - 120000, watered: true, hasWeed: false } : p
      ),
      ...addXpAndLog(prev, 15, `对 ${plotIdx + 1} 号地块使用黄金加速肥！⚡`, `Applied instant fertilizer on #${plotIdx + 1}.`),
    }));
  };

  const handleHarvestPlot = (plotIdx: number) => {
    const plot = state.myPlots[plotIdx];
    const crop = cropById(plot?.cropId ?? null);
    if (!crop) return;

    setState((prev) => ({
      ...prev,
      basket: {
        ...prev.basket,
        [crop.id]: (prev.basket[crop.id] ?? 0) + 2,
      },
      myPlots: prev.myPlots.map((p) =>
        p.index === plotIdx
          ? { index: plotIdx, cropId: null, plantedAt: null, watered: false, hasWeed: false, stolenByMe: false }
          : p
      ),
      ...addXpAndLog(
        prev,
        crop.xp,
        `收获 ${crop.emoji} ${crop.nameZh} ×2（已存入仓库，+${crop.xp} EXP）`,
        `Harvested ${crop.nameEn} ×2 (+${crop.xp} XP).`
      ),
    }));
    showNotice(isZh ? `收获 ${crop.emoji} ${crop.nameZh} ×2！` : `Harvested ${crop.emoji} ${crop.nameEn} ×2!`);
  };

  const handleHarvestAll = () => {
    let harvestedCount = 0;
    const addedBasket: Record<string, number> = { ...state.basket };
    let totalXp = 0;

    const nextPlots = state.myPlots.map((p) => {
      const crop = cropById(p.cropId);
      const { mature } = computeProgress(p, now);
      if (crop && mature) {
        harvestedCount += 2;
        totalXp += crop.xp;
        addedBasket[crop.id] = (addedBasket[crop.id] ?? 0) + 2;
        return { index: p.index, cropId: null, plantedAt: null, watered: false, hasWeed: false, stolenByMe: false };
      }
      return p;
    });

    if (harvestedCount === 0) {
      showNotice(isZh ? '暂时还没有完全成熟的作物哦～' : 'No ripe crops ready to harvest yet!');
      return;
    }

    setState((prev) => ({
      ...prev,
      basket: addedBasket,
      myPlots: nextPlots,
      ...addXpAndLog(
        prev,
        totalXp,
        `一键收获 ${harvestedCount} 份成熟作物（+${totalXp} EXP）🧺`,
        `One-tap harvested ${harvestedCount} items (+${totalXp} XP).`
      ),
    }));
    showNotice(isZh ? `一键全收成功！共收获 ${harvestedCount} 份～` : `Harvested ${harvestedCount} items!`);
  };

  const handleWaterAll = () => {
    let count = 0;
    setState((prev) => {
      const nextPlots = prev.myPlots.map((p) => {
        if (p.cropId && !p.watered) {
          count += 1;
          return { ...p, watered: true, hasWeed: false };
        }
        return p;
      });
      if (count === 0) return prev;
      return {
        ...prev,
        myPlots: nextPlots,
        ...addXpAndLog(prev, count * 8, `一键浇水除草 ${count} 块地！💧`, `Watered & tended ${count} plots.`),
      };
    });
    if (count > 0) {
      showNotice(isZh ? `已为 ${count} 块作物浇水除草！` : `Watered ${count} plots!`);
    }
  };

  // Friend Farm Actions (偷菜: 1小时后恢复 + 小柴犬抓现行提醒 -> 弹窗聊天对话)
  const handleStealFriendCrop = (friend: CompanionProfile, plotIdx: number) => {
    const fPlots = state.friendPlots[friend.id] ?? [];
    const target = fPlots[plotIdx];
    const crop = cropById(target?.cropId ?? null);
    if (!target || !crop) return;

    const cooldownLeft = getStealCooldownLeftSec(target, now);
    if (target.stolenByMe || cooldownLeft > 0) {
      showNotice(
        isZh
          ? `这块地已被偷光，需 1 小时后才会重新长回来（剩余 ${formatStealCountdown(cooldownLeft)}）`
          : `Plot recovering — regrows in ${formatStealCountdown(cooldownLeft)} (1-hour cooldown)`
      );
      return;
    }

    const stolenAtTs = Date.now();
    stealCountRef.current += 1;
    const coinBonus = Math.round(crop.sellPrice * 0.25);

    setState((prev) => ({
      ...prev,
      coins: prev.coins + coinBonus,
      basket: {
        ...prev.basket,
        [crop.id]: (prev.basket[crop.id] ?? 0) + 1,
      },
      friendPlots: {
        ...prev.friendPlots,
        [friend.id]: (prev.friendPlots[friend.id] ?? []).map((p) =>
          p.index === plotIdx ? { ...p, stolenByMe: true, stolenAt: stolenAtTs } : p
        ),
      },
      ...addXpAndLog(
        prev,
        18,
        `悄悄去 ${friend.firstName} 庄园偷摘了 ${crop.emoji}${crop.nameZh} (+${coinBonus}💰)，该地块 1 小时后恢复。`,
        `Picked ${crop.nameEn} from ${friend.firstName}'s garden (+${coinBonus} coins). Plot recovers in 1 hour.`
      ),
    }));

    // Guard dog catch mechanic: catches user reliably (every 2nd attempt or ~65% chance)
    const caughtByDog = stealCountRef.current === 1 || stealCountRef.current % 2 === 0 || Math.random() < 0.65;
    if (caughtByDog) {
      const caughtText = pickLang(lang, {
        en: `🐕 Woof! My Guard Shiba caught you sneaking ${crop.nameEn} ${crop.emoji} from my garden! Since I caught you red-handed, come chat and owe me a coffee~`,
        zh: `🐕 汪！我家看门小柴犬把你偷摘「${crop.nameZh}」${crop.emoji}抓了个正着！被我逮到了吧，快过来聊天赔罪请我喝杯咖啡～`,
        ko: `🐕 멍! 우리 시바견이 ${crop.nameEn} ${crop.emoji} 몰래 따가는 걸 딱 잡았어요! 채팅으로 와서 이야기해요~`,
        ja: `🐕 ワン！番犬の柴犬が ${crop.nameEn} ${crop.emoji} をこっそり収穫しているところをキャッチしました！チャットでお話ししましょう～`,
        fr: `🐕 Ouaf ! Mon Shiba de garde vous a surpris en train de cueillir ${crop.nameEn} ${crop.emoji} ! Venez me parler en privé~`,
      });

      showNotice(
        isZh
          ? `🐕 哎呀！偷摘 ${crop.nameZh} 时被 ${friend.firstName} 的小柴犬抓住了！`
          : `🐕 Caught by ${friend.firstName}'s guard Shiba while sneaking ${crop.nameEn}!`
      );
      onFriendMessageAlert?.(friend, caughtText);

      setDogCatchModal({
        friend,
        crop,
        caughtText,
      });

      if (dogRedirectTimerRef.current) {
        window.clearTimeout(dogRedirectTimerRef.current);
      }
      if (onCaughtByDogChat) {
        dogRedirectTimerRef.current = window.setTimeout(() => {
          setDogCatchModal(null);
          onCaughtByDogChat(friend, caughtText);
        }, 1450);
      }
    } else {
      showNotice(
        isZh
          ? `成功偷摘 ${crop.emoji} ${crop.nameZh} ×1！该地块将在 1 小时后恢复～`
          : `Picked ${crop.emoji} ${crop.nameEn} ×1! Plot recovers in 1 hour.`
      );
    }
  };

  const handleHelpFriend = (friend: CompanionProfile, plotIdx: number, action: 'water' | 'weed') => {
    setState((prev) => ({
      ...prev,
      coins: prev.coins + 12,
      friendPlots: {
        ...prev.friendPlots,
        [friend.id]: (prev.friendPlots[friend.id] ?? []).map((p) =>
          p.index === plotIdx
            ? action === 'water'
              ? { ...p, watered: true }
              : { ...p, hasWeed: false }
            : p
        ),
      },
      ...addXpAndLog(
        prev,
        12,
        `帮 ${friend.firstName} ${action === 'water' ? '浇水' : '除草'}，收获感谢赏金 +12💰`,
        `Helped ${friend.firstName} (${action}) for +12 coins.`
      ),
    }));
    showNotice(isZh ? `好邻居赏金 +12 金币！` : `Neighbor reward +12 coins!`);
  };

  const handleRefreshFriendGarden = (friend: CompanionProfile) => {
    const nowTs = Date.now();
    let cooldownKept = 0;
    setState((prev) => ({
      ...prev,
      friendPlots: {
        ...prev.friendPlots,
        [friend.id]: (prev.friendPlots[friend.id] ?? Array.from({ length: 9 }, (_, i) => ({
          index: i,
          cropId: CROPS[i % CROPS.length].id,
          plantedAt: nowTs,
          watered: false,
          hasWeed: false,
          stolenByMe: false,
          stolenAt: null,
        }))).map((existing, i) => {
          // Do NOT reset stolen plots inside the 1-hour recovery cooldown!
          if (existing.stolenByMe && getStealCooldownLeftSec(existing, nowTs) > 0) {
            cooldownKept += 1;
            return existing;
          }
          const crop = CROPS[(i + Math.floor(Math.random() * CROPS.length)) % CROPS.length];
          const isRipe = i < 5;
          return {
            index: i,
            cropId: crop.id,
            plantedAt: nowTs - (isRipe ? (crop.growSec + 10) * 1000 : 6000),
            watered: !isRipe,
            hasWeed: i % 3 === 0,
            stolenByMe: false,
            stolenAt: null,
          };
        }),
      },
    }));
    showNotice(
      cooldownKept > 0
        ? isZh
          ? `已刷新可种地块（其余 ${cooldownKept} 块被偷地块需满 1 小时才会恢复）`
          : `Refreshed available plots (${cooldownKept} stolen plot(s) still on 1h cooldown)`
        : isZh
          ? `${friend.firstName} 的未偷地块已刷新！`
          : `${friend.firstName}'s available plots refreshed!`
    );
  };

  const handleBuySeed = (crop: CropDef, qty: number) => {
    const total = crop.seedPrice * qty;
    if (state.coins < total) {
      showNotice(isZh ? '金币不够啦，去收菜或卖掉仓库作物吧～' : 'Not enough coins.');
      return;
    }
    setState((prev) => ({
      ...prev,
      coins: prev.coins - total,
      seeds: {
        ...prev.seeds,
        [crop.id]: (prev.seeds[crop.id] ?? 0) + qty,
      },
      ...addXpAndLog(
        prev,
        4,
        `购买了 ${crop.emoji} ${crop.nameZh} 种子 ×${qty}`,
        `Bought ${crop.nameEn} seeds ×${qty}.`
      ),
    }));
    setSelectedSeedId(crop.id);
    showNotice(isZh ? `已购入 ${crop.nameZh} 种子 ×${qty}` : `Purchased ${crop.nameEn} ×${qty}`);
  };

  const handleSellBasket = (cropId?: string) => {
    let earned = 0;
    const nextBasket = { ...state.basket };
    if (cropId) {
      const qty = nextBasket[cropId] ?? 0;
      const crop = cropById(cropId);
      if (qty > 0 && crop) {
        earned = qty * crop.sellPrice;
        nextBasket[cropId] = 0;
      }
    } else {
      for (const [id, qty] of Object.entries(nextBasket)) {
        const crop = cropById(id);
        if (qty > 0 && crop) {
          earned += qty * crop.sellPrice;
          nextBasket[id] = 0;
        }
      }
    }
    if (earned === 0) return;

    setState((prev) => ({
      ...prev,
      coins: prev.coins + earned,
      basket: nextBasket,
      ...addXpAndLog(prev, 12, `出售庄园鲜果收益 +${earned} 金币 💰`, `Sold harvest for +${earned} coins.`),
    }));
    showNotice(isZh ? `卖出成功！入账 +${earned} 金币` : `Sold! +${earned} coins`);
  };

  const selectedSeedCrop = cropById(selectedSeedId) ?? CROPS[0];

  return (
    <div
      className={`relative overflow-hidden space-y-5 rounded-3xl p-3.5 sm:p-5 transition-all duration-700 ${
        isRaining
          ? 'bg-gradient-to-br from-[#0284C7]/18 via-[#E0F2FE]/55 to-[#059669]/20 border border-[#38BDF8]/40 shadow-[0_20px_50px_rgba(3,105,161,0.16)]'
          : 'bg-gradient-to-br from-[#10B981]/14 via-[#ECFDF5]/65 to-[#059669]/16 border border-[#10B981]/25 shadow-[0_20px_50px_rgba(6,95,70,0.08)]'
      }`}
    >
      {/* Dedicated Farm Rain Curtain & Soil Splash Ripple Effects */}
      {isRaining && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-3xl"
        >
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0C4A6E]/26 via-[#38BDF8]/10 to-transparent" />
          {FARM_RAIN_DROPS.map((drop) => (
            <span
              key={drop.id}
              className="farm-rain-drop absolute -top-10 w-[1.5px] rounded-full bg-gradient-to-b from-transparent via-[#7DD3FC]/85 to-white/95"
              style={{
                left: drop.left,
                height: drop.height,
                animationDelay: drop.delay,
                animationDuration: drop.duration,
              }}
            />
          ))}
          {FARM_RAIN_RIPPLES.map((rip) => (
            <span
              key={rip.id}
              className="rain-ripple-ring absolute w-7 h-3 rounded-full border border-[#BAE6FD]/85"
              style={{
                left: rip.left,
                top: rip.top,
                animationDelay: rip.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Top Botanical Garden Status HUD (Glassmorphic Translucent Green) */}
      <div
        className={`relative z-10 text-white rounded-2xl p-4 sm:p-5 border shadow-[0_14px_38px_rgba(6,78,59,0.22)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors duration-700 ${
          isRaining
            ? 'bg-gradient-to-r from-[#0F3D56]/92 via-[#0C5266]/88 to-[#065F46]/90 border-[#7DD3FC]/40'
            : 'bg-gradient-to-r from-[#064E3B]/92 via-[#065F46]/88 to-[#047857]/90 border-[#6EE7B7]/35'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#10B981]/90 border border-[#6EE7B7]/40 text-white flex items-center justify-center font-display text-[20px] font-bold shadow-md">
              Lv.{state.level}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold text-white">
                  {pickLang(lang, {
                    en: 'City Garden Estate',
                    zh: '同城星级庄园',
                    ko: '로컬 스타 가든 농장',
                    ja: 'ローカル・スター農園',
                    fr: 'Domaine Jardin Local',
                  })}
                </h3>
                <span className="text-[11px] font-mono-tabular text-[#6EE7B7]">
                  {state.xp}/{levelTargetXp} XP
                </span>
              </div>
              <div className="mt-1.5 w-36 sm:w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#10B981] rounded-full transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="h-8 w-px bg-white/15 hidden sm:block" />

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/10 inline-flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#FBBF24]" />
              <span className="font-mono-tabular text-[14px] font-bold text-[#FDE68A]">
                {state.coins}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFarmTab('basket')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Package className="w-4 h-4 text-[#6EE7B7]" />
              <span className="font-mono-tabular text-[13px] font-semibold">
                {pickLang(lang, {
                  en: `Basket ${totalBasketItems}`,
                  zh: `仓库 ${totalBasketItems}`,
                  ko: `바구니 ${totalBasketItems}`,
                  ja: `収穫カゴ ${totalBasketItems}`,
                  fr: `Panier ${totalBasketItems}`,
                })}
              </span>
            </button>

            {onChangeWeatherCondition && (
              <button
                type="button"
                onClick={() => onChangeWeatherCondition(isRaining ? 'clear' : 'rain')}
                className={`px-3 py-2 rounded-xl border inline-flex items-center gap-1.5 text-[12.5px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                  isRaining
                    ? 'bg-[#0284C7]/75 hover:bg-[#0284C7]/90 border-[#7DD3FC]/60 text-white shadow-sm'
                    : 'bg-white/12 hover:bg-white/22 border-white/15 text-white/95'
                }`}
              >
                {isRaining ? (
                  <>
                    <CloudRain className="w-4 h-4 text-[#BAE6FD]" />
                    <span>{isZh ? '细雨特效中' : 'Raining'}</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-[#FDE68A]" />
                    <span>{isZh ? '开启下雨' : 'Rain FX'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#063B2B]/45 backdrop-blur-md p-1 rounded-xl border border-white/20">
          {[
            {
              id: 'my' as const,
              icon: Sprout,
              label: pickLang(lang, {
                en: 'My Farm',
                zh: '我的庄园',
                ko: '내 농장',
                ja: 'マイ農園',
                fr: 'Mon Jardin',
              }),
            },
            {
              id: 'visit' as const,
              icon: Users,
              label: pickLang(lang, {
                en: 'Visit & Steal',
                zh: '好友偷菜',
                ko: '친구 농장',
                ja: 'フレンド収穫',
                fr: 'Visiter & Cueillir',
              }),
            },
            {
              id: 'shop' as const,
              icon: ShoppingBag,
              label: pickLang(lang, {
                en: 'Seed Shop',
                zh: '种子商店',
                ko: '씨앗 상점',
                ja: '種ショップ',
                fr: 'Boutique Graines',
              }),
            },
            {
              id: 'basket' as const,
              icon: Package,
              label: pickLang(lang, {
                en: 'Basket',
                zh: '仓库动态',
                ko: '보관함',
                ja: '倉庫・履歴',
                fr: 'Panier',
              }),
            },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = farmTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setFarmTab(tabItem.id)}
                className={`h-8.5 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#10B981]/90 text-white shadow-xs border border-[#6EE7B7]/35'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Inline Feedback Banner */}
      {toastNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[#10B981]/18 backdrop-blur-md border border-[#10B981]/35 text-[#065F46] text-[13px] font-semibold flex items-center gap-2 animate-modal-in">
          <Sparkles className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {/* TAB 1: MY 3x3 GARDEN */}
      {farmTab === 'my' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Farmland 3x3 Grid */}
          <div className="lg:col-span-8 bg-white/92 rounded-2xl border border-[#10B981]/20 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-[16px] font-semibold text-[#171614]">
                  {isZh ? '九宫格私家果园 · 点击空地即可播种' : '3×3 Private Garden · Tap Empty Soil to Plant'}
                </h4>
                <p className="text-[12.5px] text-[#7C766D]">
                  {isZh
                    ? `当前手持种子：${selectedSeedCrop.emoji} ${selectedSeedCrop.nameZh}（余 ${state.seeds[selectedSeedCrop.id] ?? 0} 颗）`
                    : `Selected seed: ${selectedSeedCrop.emoji} ${selectedSeedCrop.nameEn} (${state.seeds[selectedSeedCrop.id] ?? 0} left)`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleWaterAll}
                  className="h-9 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#10B981] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Droplets className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{isZh ? '一键浇水' : 'Water All'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleHarvestAll}
                  className="h-9 px-3.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isZh ? '一键全收' : 'Harvest All'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
              {state.myPlots.map((plot) => {
                const crop = cropById(plot.cropId);
                const { mature, progressPct, remainingSec } = computeProgress(plot, now);

                if (!crop) {
                  return (
                    <button
                      key={plot.index}
                      type="button"
                      onClick={() => handlePlant(plot.index)}
                      className="group min-h-[126px] sm:min-h-[146px] p-3 rounded-2xl border-2 border-dashed border-[#D7D1C6] bg-[#FAF6EE] hover:border-[#10B981] hover:bg-[#ECFDF5]/60 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-full bg-[#EFE7D6] group-hover:bg-[#10B981] group-hover:text-white text-[#8A7452] flex items-center justify-center transition-colors">
                        <Sprout className="w-4.5 h-4.5" />
                      </span>
                      <span className="text-[12px] font-semibold text-[#4D4943]">
                        {isZh ? '点击播种' : 'Plant Seed'}
                      </span>
                      <span className="text-[11px] text-[#8A7452]">
                        {selectedSeedCrop.emoji} {isZh ? selectedSeedCrop.nameZh : selectedSeedCrop.nameEn}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={plot.index}
                    className={`min-h-[126px] sm:min-h-[146px] p-2.5 sm:p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                      mature
                        ? 'bg-gradient-to-b from-[#FEF9C3]/60 to-[#ECFDF5] border-[#10B981] ring-2 ring-[#10B981]/25 shadow-sm'
                        : 'bg-[#F8F7F4] border-[#E6E1D8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span
                        className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md ${
                          mature
                            ? 'bg-[#10B981] text-white'
                            : 'bg-white border border-[#E6E1D8] text-[#7C766D] font-mono-tabular'
                        }`}
                      >
                        {mature ? (isZh ? '已成熟' : 'Ready') : `${remainingSec}s`}
                      </span>
                      {plot.hasWeed && !mature && (
                        <button
                          type="button"
                          onClick={() => handleWeedPlot(plot.index)}
                          title={isZh ? '除草 +8金币' : 'Remove weed +8 coins'}
                          className="text-[11px] px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold cursor-pointer"
                        >
                          🌿
                        </button>
                      )}
                    </div>

                    <div
                      onClick={() => (mature ? handleHarvestPlot(plot.index) : undefined)}
                      className={`my-1 text-center ${mature ? 'cursor-pointer' : ''}`}
                    >
                      <div className={`text-[28px] sm:text-[34px] leading-none transition-transform ${mature ? 'scale-110' : ''}`}>
                        {mature ? crop.emoji : progressPct >= 50 ? '🪴' : '🌱'}
                      </div>
                      <p className="mt-1 text-[11.5px] font-semibold text-[#171614] truncate">
                        {isZh ? crop.nameZh : crop.nameEn}
                      </p>
                    </div>

                    {mature ? (
                      <button
                        type="button"
                        onClick={() => handleHarvestPlot(plot.index)}
                        className="w-full h-7.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-[11.5px] font-semibold cursor-pointer"
                      >
                        {isZh ? '收获 ×2' : 'Harvest ×2'}
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="w-full h-1.5 rounded-full bg-[#E6E1D8] overflow-hidden">
                          <div
                            className="h-full bg-[#10B981] transition-all duration-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-center gap-1">
                          {!plot.watered && (
                            <button
                              type="button"
                              onClick={() => handleWaterPlot(plot.index)}
                              className="flex-1 h-6.5 rounded-md bg-white border border-[#E6E1D8] hover:border-[#0284C7] text-[10.5px] font-semibold text-[#0284C7] inline-flex items-center justify-center gap-0.5 cursor-pointer"
                            >
                              <Droplets className="w-3 h-3" />
                              <span>{isZh ? '浇水' : 'Water'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleFertilizePlot(plot.index)}
                            title={isZh ? '花费25金币立即成熟' : '25 coins instant ripen'}
                            className="flex-1 h-6.5 rounded-md bg-white border border-[#E6E1D8] hover:border-[#8A7452] text-[10.5px] font-semibold text-[#8A7452] inline-flex items-center justify-center gap-0.5 cursor-pointer"
                          >
                            <Zap className="w-3 h-3" />
                            <span>{isZh ? '催熟' : 'Boost'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Seed Pouch & Friend Quick Steal Invite */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white/92 rounded-2xl border border-[#10B981]/20 p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h5 className="text-[14px] font-semibold text-[#171614]">
                  {isZh ? '选择播种种子袋' : 'Select Seed Pouch'}
                </h5>
                <button
                  type="button"
                  onClick={() => setFarmTab('shop')}
                  className="text-[12px] font-semibold text-[#8A7452] hover:text-[#171614] cursor-pointer"
                >
                  {isZh ? '去商店补货 →' : 'Shop →'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CROPS.map((crop) => {
                  const qty = state.seeds[crop.id] ?? 0;
                  const active = selectedSeedId === crop.id;
                  return (
                    <button
                      key={crop.id}
                      type="button"
                      onClick={() => setSelectedSeedId(crop.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#171614] border-[#171614] text-white'
                          : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#171614] hover:border-[#8A7452]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[18px]">{crop.emoji}</span>
                        <span
                          className={`text-[11px] font-mono-tabular font-semibold ${
                            active ? 'text-[#6EE7B7]' : 'text-[#7C766D]'
                          }`}
                        >
                          {qty > 0 ? `×${qty}` : `${crop.seedPrice}💰`}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] font-semibold truncate">
                        {isZh ? crop.nameZh : crop.nameEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Visit Friends Banner (Glassmorphic Green) */}
            <div className="bg-gradient-to-br from-[#064E3B]/92 via-[#065F46]/88 to-[#047857]/92 text-white rounded-2xl p-4 space-y-3 border border-[#6EE7B7]/35 shadow-md">
              <div className="flex items-center justify-between">
                <p className="text-[13.5px] font-semibold text-[#A7F3D0]">
                  {pickLang(lang, {
                    en: 'Friends’ Ripe Gardens',
                    zh: '好友成熟庄园 · 去偷菜',
                    ko: '친구들의 익은 농장',
                    ja: 'フレンドの成熟農園',
                    fr: 'Jardins mûrs des amis',
                  })}
                </p>
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#10B981]/90 border border-[#6EE7B7]/40 text-white font-semibold">
                  {pickLang(lang, {
                    en: 'Ready',
                    zh: '可偷摘',
                    ko: '수확 가능',
                    ja: '収穫OK',
                    fr: 'Prêt',
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {friends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setVisitFriendId(f.id);
                      setFarmTab('visit');
                    }}
                    className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 shrink-0 w-16 cursor-pointer transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden border border-[#10B981]">
                      <EditorialPortrait profile={f} compact className="w-full h-full" />
                    </div>
                    <span className="text-[11px] font-medium truncate w-full text-center">
                      {f.firstName}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VISIT FRIENDS & STEAL CROPS (偷菜) */}
      {farmTab === 'visit' && (
        <div className="bg-white/92 rounded-2xl border border-[#10B981]/20 p-4 sm:p-5 space-y-5 shadow-xs">
          {/* Friend Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE6]">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {friends.map((f) => {
                const active = f.id === visitedFriend.id;
                const fPlots = state.friendPlots[f.id] ?? [];
                const stealableCount = fPlots.filter(
                  (p) => p.cropId && !p.stolenByMe && computeProgress(p, now).mature
                ).length;

                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVisitFriendId(f.id)}
                    className={`h-10 pl-1.5 pr-3 rounded-full border inline-flex items-center gap-2 text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#171614] border-[#171614] text-white'
                        : 'bg-[#F8F7F4] border-[#E6E1D8] text-[#171614] hover:border-[#8A7452]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full overflow-hidden shrink-0">
                      <EditorialPortrait profile={f} compact className="w-full h-full" />
                    </span>
                    <span>{f.firstName}</span>
                    {stealableCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#10B981] text-white text-[10px] font-mono-tabular">
                        {stealableCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#7C766D] px-2.5 py-1 rounded-lg bg-[#F8F7F4] border border-[#E6E1D8]">
                🐕 {isZh ? '小柴犬看门中 · 偷菜小心被发现' : 'Guard Shiba Watching'}
              </span>
              <button
                type="button"
                onClick={() => handleRefreshFriendGarden(visitedFriend)}
                className="h-8.5 px-3 rounded-xl bg-[#F4EFE6] hover:bg-[#EAE2D3] text-[12px] font-semibold text-[#171614] cursor-pointer"
              >
                {isZh ? '刷新熟果' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Visited Friend's 3x3 Plots */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {(state.friendPlots[visitedFriend.id] ?? []).map((plot) => {
              const crop = cropById(plot.cropId);
              if (!crop) return null;
              const { mature, remainingSec } = computeProgress(plot, now);
              const cooldownSec = getStealCooldownLeftSec(plot, now);
              const inCooldown = plot.stolenByMe || cooldownSec > 0;
              const canSteal = mature && !inCooldown;

              return (
                <div
                  key={plot.index}
                  className={`min-h-[130px] sm:min-h-[146px] p-2.5 sm:p-3.5 rounded-2xl border flex flex-col justify-between transition-all ${
                    canSteal
                      ? 'bg-gradient-to-b from-[#FEF9C3]/70 to-[#ECFDF5] border-[#10B981]'
                      : inCooldown
                        ? 'bg-[#F3F4F6]/85 border-[#D1D5DB]'
                        : 'bg-[#F8F7F4] border-[#E6E1D8]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-1 ${
                        canSteal
                          ? 'bg-[#10B981] text-white'
                          : inCooldown
                            ? 'bg-[#E5E7EB] text-[#4B5563] font-mono-tabular'
                            : 'bg-white border border-[#E6E1D8] text-[#7C766D]'
                      }`}
                    >
                      {canSteal ? (
                        isZh ? '可偷摘' : 'Pickable'
                      ) : inCooldown ? (
                        <>
                          <Clock className="w-2.5 h-2.5" />
                          <span>{formatStealCountdown(cooldownSec)}</span>
                        </>
                      ) : (
                        `${remainingSec}s`
                      )}
                    </span>
                  </div>

                  <div className="text-center my-1">
                    <div className="text-[28px] sm:text-[34px] leading-none">
                      {inCooldown ? '🕳️' : mature ? crop.emoji : '🌱'}
                    </div>
                    <p className="mt-1 text-[11.5px] font-semibold text-[#171614] truncate">
                      {isZh ? crop.nameZh : crop.nameEn}
                    </p>
                  </div>

                  {canSteal ? (
                    <button
                      type="button"
                      onClick={() => handleStealFriendCrop(visitedFriend, plot.index)}
                      className="w-full h-7.5 rounded-lg bg-[#171614] hover:bg-[#10B981] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <Hand className="w-3 h-3" />
                      <span>{isZh ? '偷摘一口' : 'Sneak 1'}</span>
                    </button>
                  ) : inCooldown ? (
                    <div className="w-full text-center text-[10.5px] font-medium text-[#6B7280] leading-tight">
                      {isZh
                        ? `1小时恢复中 (${formatStealCountdown(cooldownSec)})`
                        : `Regrows ${formatStealCountdown(cooldownSec)}`}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      {!plot.watered && (
                        <button
                          type="button"
                          onClick={() => handleHelpFriend(visitedFriend, plot.index, 'water')}
                          className="flex-1 h-7 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#0284C7] text-[10.5px] font-semibold text-[#0284C7] cursor-pointer"
                        >
                          💧 {isZh ? '帮浇水' : 'Water'}
                        </button>
                      )}
                      {plot.hasWeed && (
                        <button
                          type="button"
                          onClick={() => handleHelpFriend(visitedFriend, plot.index, 'weed')}
                          className="flex-1 h-7 rounded-lg bg-white border border-[#E6E1D8] hover:border-[#15803D] text-[10.5px] font-semibold text-[#15803D] cursor-pointer"
                        >
                          🌿 {isZh ? '帮除草' : 'Weed'}
                        </button>
                      )}
                      {plot.watered && !plot.hasWeed && (
                        <span className="w-full text-center text-[11px] text-[#7C766D]">
                          {isZh ? '生长中…' : 'Growing…'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: SEED SHOP */}
      {farmTab === 'shop' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CROPS.map((crop) => (
            <div
              key={crop.id}
              className="bg-white rounded-2xl border border-[#E6E1D8] p-4 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-xl ${crop.accentBg} flex items-center justify-center text-[26px]`}>
                    {crop.emoji}
                  </div>
                  <div>
                    <h5 className="text-[15px] font-semibold text-[#171614]">
                      {isZh ? crop.nameZh : crop.nameEn}
                    </h5>
                    <p className="text-[12px] text-[#7C766D]">
                      {isZh
                        ? `成熟 ${crop.growSec}s · 仓库库存种子 ${state.seeds[crop.id] ?? 0}`
                        : `Grows ${crop.growSec}s · Owned ${state.seeds[crop.id] ?? 0}`}
                    </p>
                  </div>
                </div>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${crop.accentBg} ${crop.accentText}`}>
                  +{crop.xp} XP
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F8F7F4] flex items-center justify-between text-[12px]">
                <span className="text-[#4D4943]">
                  {isZh ? '单颗种子：' : 'Seed: '}
                  <strong className="font-mono-tabular text-[#171614]">{crop.seedPrice} 💰</strong>
                </span>
                <span className="text-[#059669] font-semibold">
                  {isZh ? '产出 2 份可售 ' : 'Sells for '}
                  <strong className="font-mono-tabular">{crop.sellPrice * 2} 💰</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleBuySeed(crop, 1)}
                  className="h-9 rounded-xl border border-[#D7D1C6] bg-white hover:border-[#171614] text-[12.5px] font-semibold text-[#171614] cursor-pointer"
                >
                  {isZh ? `买 1 颗 (${crop.seedPrice})` : `Buy 1 (${crop.seedPrice})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleBuySeed(crop, 5)}
                  className="h-9 rounded-xl bg-[#171614] hover:bg-[#2E2C28] text-white text-[12.5px] font-semibold cursor-pointer"
                >
                  {isZh ? `买 5 颗 (${crop.seedPrice * 5})` : `Buy 5 (${crop.seedPrice * 5})`}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: BASKET & ACTIVITY LOG */}
      {farmTab === 'basket' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6E1D8] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[15.5px] font-semibold text-[#171614]">
                {isZh ? '庄园收获仓库（含偷菜战利品）' : 'Harvest & Steal Basket'}
              </h4>
              <button
                type="button"
                disabled={totalBasketItems === 0}
                onClick={() => handleSellBasket()}
                className="h-9 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-white text-[12.5px] font-semibold cursor-pointer"
              >
                {isZh ? '一键全部卖出' : 'Sell All'}
              </button>
            </div>

            {totalBasketItems === 0 ? (
              <div className="py-12 text-center text-[13.5px] text-[#7C766D]">
                {isZh ? '仓库空空的，快去收菜或去好友庄园偷菜吧～' : 'Basket is empty — harvest or visit a friend!'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CROPS.map((crop) => {
                  const qty = state.basket[crop.id] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div
                      key={crop.id}
                      className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-[26px]">{crop.emoji}</span>
                        <div>
                          <p className="text-[13.5px] font-semibold text-[#171614]">
                            {isZh ? crop.nameZh : crop.nameEn} ×{qty}
                          </p>
                          <p className="text-[11.5px] text-[#059669] font-mono-tabular">
                            {isZh ? `可售 ${qty * crop.sellPrice} 金币` : `Value ${qty * crop.sellPrice} coins`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSellBasket(crop.id)}
                        className="h-8 px-3 rounded-lg bg-[#171614] text-white text-[12px] font-semibold hover:bg-[#2E2C28] cursor-pointer"
                      >
                        {isZh ? '卖出' : 'Sell'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6E1D8] p-4 sm:p-5 space-y-3">
            <h4 className="text-[15.5px] font-semibold text-[#171614]">
              {isZh ? '庄园日志与偷菜记录' : 'Garden Activity Log'}
            </h4>
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {state.logs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-[#F8F7F4] border border-[#EFECE6] text-[12.5px] text-[#4D4943]"
                >
                  {isZh ? entry.textZh : entry.textEn}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Guard Dog Catch Modal -> Automatically Opens Companion Chat Dialog */}
      {dogCatchModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#171614]/65 backdrop-blur-xs"
          onClick={() => {
            if (dogRedirectTimerRef.current) window.clearTimeout(dogRedirectTimerRef.current);
            const pending = dogCatchModal;
            setDogCatchModal(null);
            onCaughtByDogChat?.(pending.friend, pending.caughtText);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-2xl bg-gradient-to-b from-[#064E3B] to-[#065F46] text-white border border-[#6EE7B7]/45 shadow-2xl p-5 space-y-4 animate-modal-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[28px] flex items-center justify-center shrink-0 shadow-sm">
                  🐕
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#A7F3D0] uppercase tracking-wider">
                    {isZh ? '庄园守卫警报' : 'Garden Guard Alert'}
                  </p>
                  <h4 className="text-[16px] font-bold text-white leading-tight">
                    {isZh
                      ? `被 ${dogCatchModal.friend.firstName} 的小柴犬抓个正着！`
                      : `Caught by ${dogCatchModal.friend.firstName}'s Shiba!`}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (dogRedirectTimerRef.current) window.clearTimeout(dogRedirectTimerRef.current);
                  setDogCatchModal(null);
                }}
                aria-label="Close"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-white/12 border border-white/15 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full overflow-hidden ring-2 ring-[#6EE7B7] shrink-0">
                <EditorialPortrait profile={dogCatchModal.friend} compact className="w-full h-full" />
              </div>
              <p className="text-[12.5px] text-[#ECFDF5] leading-relaxed">
                {dogCatchModal.caughtText}
              </p>
            </div>

            <button
              type="button"
              {...getWabotChatAttrs(dogCatchModal.friend)}
              onClick={() => {
                if (dogRedirectTimerRef.current) window.clearTimeout(dogRedirectTimerRef.current);
                const pending = dogCatchModal;
                setDogCatchModal(null);
                onCaughtByDogChat?.(pending.friend, pending.caughtText);
              }}
              className="w-full h-10 rounded-xl bg-white hover:bg-[#ECFDF5] text-[#065F46] text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {isZh
                  ? `立即进入与 ${dogCatchModal.friend.firstName} 聊天对话…`
                  : `Opening chat with ${dogCatchModal.friend.firstName}…`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
