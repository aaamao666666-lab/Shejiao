import { useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Droplets,
  Hand,
  Package,
  ShoppingBag,
  Sparkles,
  Sprout,
  Users,
  Zap,
} from 'lucide-react';
import type { Lang } from '../data/i18n';
import { PROFILES, type CompanionProfile } from '../data/profiles';
import { EditorialPortrait } from './EditorialPortrait';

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
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
}

export function CityFarmModule({ lang, onFriendMessageAlert }: CityFarmModuleProps) {
  const isZh = lang === 'zh';
  const friends = useMemo(() => PROFILES.filter((p) => p.featured).slice(0, 5), []);

  const [state, setState] = useState<FarmState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FarmState;
        if (parsed && Array.isArray(parsed.myPlots) && parsed.friendPlots) {
          return parsed;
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

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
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
    }, 3200);
  };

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

  // Friend Farm Actions (偷菜 / 帮浇水 / 帮除草)
  const handleStealFriendCrop = (friend: CompanionProfile, plotIdx: number) => {
    const fPlots = state.friendPlots[friend.id] ?? [];
    const target = fPlots[plotIdx];
    const crop = cropById(target?.cropId ?? null);
    if (!target || !crop) return;
    if (target.stolenByMe) {
      showNotice(isZh ? '这块地已经偷摘过一口啦，留点给好友吧～' : 'Already picked from this plot!');
      return;
    }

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
          p.index === plotIdx ? { ...p, stolenByMe: true } : p
        ),
      },
      ...addXpAndLog(
        prev,
        18,
        `悄悄去 ${friend.firstName} 的庄园偷摘了 1 份${crop.emoji}${crop.nameZh} (+${coinBonus}💰)！`,
        `Snuck 1 ${crop.nameEn} from ${friend.firstName}'s garden (+${coinBonus} coins)!`
      ),
    }));

    showNotice(
      isZh
        ? `成功从 ${friend.firstName} 庄园偷摘 ${crop.emoji} ${crop.nameZh} ×1！`
        : `Picked ${crop.emoji} ${crop.nameEn} ×1 from ${friend.firstName}!`
    );

    if (Math.random() < 0.42) {
      const alertText = isZh
        ? `抓到你来我庄园偷摘${crop.nameZh}啦 ${crop.emoji}！分你一颗，下次记得请我喝下午茶哦～`
        : `Caught you sneaking ${crop.nameEn} from my garden ${crop.emoji}! Save one for our next coffee chat!`;
      onFriendMessageAlert?.(friend, alertText);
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
    setState((prev) => ({
      ...prev,
      friendPlots: {
        ...prev.friendPlots,
        [friend.id]: Array.from({ length: 9 }, (_, i) => {
          const crop = CROPS[(i + Math.floor(Math.random() * CROPS.length)) % CROPS.length];
          const isRipe = i < 5;
          return {
            index: i,
            cropId: crop.id,
            plantedAt: nowTs - (isRipe ? (crop.growSec + 10) * 1000 : 6000),
            watered: !isRipe,
            hasWeed: i % 3 === 0,
            stolenByMe: false,
          };
        }),
      },
    }));
    showNotice(isZh ? `${friend.firstName} 刚刚补种了一批新鲜作物！` : `${friend.firstName}'s garden has fresh ripe crops!`);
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
    <div className="space-y-5">
      {/* Top Botanical Garden Status HUD */}
      <div className="bg-[#1B332A] text-white rounded-2xl p-4 sm:p-5 border border-[#2C4E41] shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#10B981] text-white flex items-center justify-center font-display text-[20px] font-bold shadow-md">
              Lv.{state.level}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold text-white">
                  {isZh ? '同城星级庄园' : 'City Garden Estate'}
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
                {isZh ? `仓库 ${totalBasketItems}` : `Basket ${totalBasketItems}`}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#12241D] p-1 rounded-xl border border-white/10">
          {[
            { id: 'my' as const, icon: Sprout, zh: '我的庄园', en: 'My Farm' },
            { id: 'visit' as const, icon: Users, zh: '好友偷菜', en: 'Visit & Steal' },
            { id: 'shop' as const, icon: ShoppingBag, zh: '种子商店', en: 'Seed Shop' },
            { id: 'basket' as const, icon: Package, zh: '仓库动态', en: 'Basket' },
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
                    ? 'bg-[#10B981] text-white shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isZh ? tabItem.zh : tabItem.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Inline Feedback Banner */}
      {toastNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/35 text-[#065F46] text-[13px] font-semibold flex items-center gap-2 animate-modal-in">
          <Sparkles className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {/* TAB 1: MY 3x3 GARDEN */}
      {farmTab === 'my' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Farmland 3x3 Grid */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E6E1D8] p-4 sm:p-5 space-y-4 shadow-xs">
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
            <div className="bg-white rounded-2xl border border-[#E6E1D8] p-4 space-y-3 shadow-xs">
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

            {/* Quick Visit Friends Banner */}
            <div className="bg-[#171614] text-white rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[13.5px] font-semibold text-[#E5D4B3]">
                  {isZh ? '好友成熟庄园 · 去偷菜' : 'Friends’ Ripe Gardens'}
                </p>
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#10B981] text-white font-semibold">
                  {isZh ? '可偷摘' : 'Ready'}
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
        <div className="bg-white rounded-2xl border border-[#E6E1D8] p-4 sm:p-5 space-y-5 shadow-xs">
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
              const canSteal = mature && !plot.stolenByMe;

              return (
                <div
                  key={plot.index}
                  className={`min-h-[130px] sm:min-h-[146px] p-2.5 sm:p-3.5 rounded-2xl border flex flex-col justify-between transition-all ${
                    canSteal
                      ? 'bg-gradient-to-b from-[#FEF9C3]/70 to-[#ECFDF5] border-[#10B981]'
                      : 'bg-[#F8F7F4] border-[#E6E1D8]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        canSteal
                          ? 'bg-[#10B981] text-white'
                          : plot.stolenByMe
                            ? 'bg-[#E5E7EB] text-[#6B7280]'
                            : 'bg-white border border-[#E6E1D8] text-[#7C766D]'
                      }`}
                    >
                      {canSteal
                        ? isZh
                          ? '可偷摘'
                          : 'Pickable'
                        : plot.stolenByMe
                          ? isZh
                            ? '已偷过'
                            : 'Picked'
                          : `${remainingSec}s`}
                    </span>
                  </div>

                  <div className="text-center my-1">
                    <div className="text-[28px] sm:text-[34px] leading-none">
                      {mature ? crop.emoji : '🌱'}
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
                          {plot.stolenByMe ? (isZh ? '已摘走 1 份' : 'Picked') : isZh ? '生长中…' : 'Growing…'}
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
    </div>
  );
}
