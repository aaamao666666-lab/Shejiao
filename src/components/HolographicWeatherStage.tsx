import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudRain,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { pickLang, type Lang } from '../data/i18n';
import {
  formatHourFloat,
  type HolographicWeatherState,
  type WeatherCondition,
} from '../lib/weatherSystem';

interface HolographicWeatherStageProps {
  lang: Lang;
  weather: HolographicWeatherState;
  onChangeHour: (hourFloat: number) => void;
  onChangeCondition: (condition: WeatherCondition) => void;
  onResetAuto: () => void;
}

const STAR_POINTS = [
  { x: 14, y: 18, r: 1.1, d: '0s' },
  { x: 26, y: 30, r: 0.9, d: '0.6s' },
  { x: 39, y: 14, r: 1.2, d: '1.2s' },
  { x: 54, y: 24, r: 0.9, d: '0.4s' },
  { x: 67, y: 15, r: 1.3, d: '1.5s' },
  { x: 78, y: 28, r: 1.0, d: '0.9s' },
  { x: 88, y: 19, r: 1.1, d: '1.8s' },
];

const AMBIENT_RAIN_STREAKS = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 4.3 + (idx % 3) * 1.1) % 98}%`,
  delay: `${(idx % 7) * 0.28}s`,
  duration: `${0.95 + (idx % 4) * 0.18}s`,
  height: `${28 + (idx % 4) * 12}px`,
}));

export function HolographicWeatherStage({
  lang,
  weather,
  onChangeHour,
  onChangeCondition,
  onResetAuto,
}: HolographicWeatherStageProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const isZh = lang === 'zh';

  useEffect(() => {
    if (!panelOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanelOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [panelOpen]);

  const phaseLabel = (() => {
    switch (weather.phase) {
      case 'dawn':
        return pickLang(lang, {
          en: 'Sunrise · Warm',
          zh: '日出晨曦 · 暖调',
          ko: '일출 · 웜톤',
          ja: '日の出・暖色',
          fr: 'Aube · Chaud',
        });
      case 'day':
        return pickLang(lang, {
          en: 'Sunlit Day · Warm',
          zh: '晴日暖阳 · 暖调',
          ko: '맑은 낮 · 웜톤',
          ja: '晴天・暖色',
          fr: 'Journée · Chaud',
        });
      case 'golden':
        return pickLang(lang, {
          en: 'Sunset · Golden',
          zh: '落日余晖 · 暖调',
          ko: '석양 · 골든',
          ja: '夕焼け・暖色',
          fr: 'Coucher · Doré',
        });
      case 'dusk':
        return pickLang(lang, {
          en: 'Moonrise · Cool',
          zh: '初月暮色 · 冷调',
          ko: '월출 · 쿨톤',
          ja: '月の出・寒色',
          fr: 'Crépuscule · Frais',
        });
      case 'night':
        return pickLang(lang, {
          en: 'Moonlight · Cool',
          zh: '星月清辉 · 冷调',
          ko: '달빛 밤 · 쿨톤',
          ja: '月夜・寒色',
          fr: 'Clair de lune · Frais',
        });
      case 'rain':
        return pickLang(lang, {
          en: 'Misty Rain · Cool',
          zh: '微雨清岚 · 冷调',
          ko: '비 내림 · 쿨톤',
          ja: '雨模様・寒色',
          fr: 'Pluie fine · Frais',
        });
    }
  })();

  const skyCardGradient = (() => {
    switch (weather.phase) {
      case 'dawn':
        return 'from-[#432344]/90 via-[#9C5266]/85 to-[#F4B082]/90';
      case 'day':
        return 'from-[#1D4E89]/88 via-[#4B8EC2]/82 to-[#CBE3F5]/90';
      case 'golden':
        return 'from-[#36264F]/92 via-[#B2544E]/86 to-[#F5AE67]/92';
      case 'dusk':
        return 'from-[#1A2140]/92 via-[#364173]/88 to-[#6772A4]/88';
      case 'night':
        return 'from-[#0D1326]/95 via-[#1A2749]/90 to-[#2B3F6B]/88';
      case 'rain':
        return 'from-[#1B2C38]/94 via-[#2D4A59]/88 to-[#4D6E7E]/86';
    }
  })();

  const isCool = weather.tone === 'cool';

  return (
    <>
      {/* 1. Site-Wide Ambient Holographic Sky & Warm/Cool Tone Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-1000"
      >
        <div
          className="absolute inset-0 transition-all duration-1000"
          style={{ backgroundImage: weather.ambientWash }}
        />

        {/* Delicate Celestial Sun / Moon Glow Orb Drifting Across Upper Sky */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-out"
          style={{
            left: `${weather.celestialX}%`,
            top: `${Math.min(26, 6 + weather.celestialY * 0.24)}%`,
          }}
        >
          {weather.isSunUp ? (
            <div className="relative flex items-center justify-center">
              <span
                className={`block rounded-full blur-2xl transition-all duration-700 ${
                  weather.phase === 'golden'
                    ? 'w-52 h-52 bg-[#F97316]/24'
                    : weather.phase === 'dawn'
                      ? 'w-44 h-44 bg-[#FB923C]/22'
                      : 'w-44 h-44 bg-[#FACC15]/18'
                }`}
              />
              <span
                className={`absolute w-10 h-10 rounded-full blur-[2px] ${
                  weather.phase === 'golden'
                    ? 'bg-gradient-to-br from-[#FDE68A] to-[#F97316]/80'
                    : 'bg-gradient-to-br from-[#FEF9C3] to-[#FBBF24]/70'
                } opacity-55`}
              />
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <span className="block w-48 h-48 rounded-full bg-[#93C5FD]/20 blur-2xl" />
              <span className="absolute w-9 h-9 rounded-full bg-gradient-to-br from-[#F8FAFC] to-[#CBD5E1] opacity-65 shadow-[0_0_24px_rgba(191,219,254,0.75)]" />
            </div>
          )}
        </div>

        {/* Subtle Rain Curtain in Upper Canopy when Raining */}
        {weather.condition === 'rain' && (
          <div className="absolute inset-x-0 top-0 h-[42vh] overflow-hidden opacity-45">
            {AMBIENT_RAIN_STREAKS.map((drop) => (
              <span
                key={drop.id}
                className="rain-drop-streak absolute -top-10 w-[1.2px] rounded-full bg-gradient-to-b from-transparent via-[#7DD3FC]/75 to-[#E0F2FE]/90"
                style={{
                  left: drop.left,
                  height: drop.height,
                  animationDelay: drop.delay,
                  animationDuration: drop.duration,
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* 2. Compact Floating Holographic Weather Orb & Expandable Sky Control Panel */}
      <div
        ref={panelRef}
        className="fixed left-3.5 sm:left-5 bottom-5 z-40 flex flex-col items-start gap-2.5"
      >
        {panelOpen && (
          <div className="w-[316px] sm:w-[344px] rounded-2xl overflow-hidden border border-white/45 bg-white/84 backdrop-blur-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] animate-modal-in">
            {/* Holographic Live Celestial Arc Stage */}
            <div
              className={`relative h-[142px] bg-gradient-to-b ${skyCardGradient} p-3.5 text-white overflow-hidden`}
            >
              {/* Iridescent Holographic Grid Shimmer */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(125deg, rgba(255,255,255,0.25) 0%, transparent 42%, rgba(167,243,208,0.28) 68%, transparent 100%)',
                }}
              />

              {/* Top Info Row */}
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/85">
                    <Sparkles className="w-3 h-3 text-[#FDE68A]" />
                    <span>
                      {pickLang(lang, {
                        en: 'Holographic Atmosphere',
                        zh: '全息天象 · 色调联动',
                        ko: '홀로그램 날씨',
                        ja: 'ホログラム気象',
                        fr: 'Météo Holographique',
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[14.5px] font-semibold tracking-tight flex items-center gap-2">
                    <span>{phaseLabel}</span>
                    <span className="font-mono-tabular text-[13px] text-white/90">
                      {weather.tempC}°C
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {!weather.autoMode && (
                    <button
                      type="button"
                      onClick={onResetAuto}
                      title={isZh ? '恢复实时时间与天气' : 'Reset to live time'}
                      className="h-6.5 px-2 rounded-lg bg-white/18 hover:bg-white/30 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isZh ? '实时' : 'Live'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPanelOpen(false)}
                    aria-label="Close weather panel"
                    className="w-6.5 h-6.5 rounded-lg bg-white/15 hover:bg-white/28 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Sun -> Sunset -> Moon Celestial Path SVG */}
              <svg
                viewBox="0 0 320 90"
                className="absolute inset-x-0 bottom-0 w-full h-[94px] pointer-events-none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="holoArcStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.15" />
                    <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.2" />
                  </linearGradient>
                  <radialGradient id="holoSunCore" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFFBEB" />
                    <stop offset="55%" stopColor="#FBBF24" />
                    <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="holoMoonCore" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#DBEAFE" />
                    <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Twinkling Stars at Night/Dusk */}
                {!weather.isSunUp &&
                  STAR_POINTS.map((st, idx) => (
                    <circle
                      key={idx}
                      cx={(st.x / 100) * 320}
                      cy={(st.y / 100) * 90}
                      r={st.r}
                      fill="#E0F2FE"
                      className="animate-pulse"
                      style={{ animationDelay: st.d }}
                    />
                  ))}

                {/* Horizon line + Celestial Trajectory Arc */}
                <line
                  x1="16"
                  y1="76"
                  x2="304"
                  y2="76"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <path
                  d="M 32 76 Q 160 -2 288 76"
                  fill="none"
                  stroke="url(#holoArcStroke)"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                />

                {/* Active Sun or Moon Orb */}
                <g
                  transform={`translate(${(weather.celestialX / 100) * 320}, ${
                    (weather.celestialY / 100) * 86
                  })`}
                >
                  {weather.isSunUp ? (
                    <>
                      <circle r="20" fill="url(#holoSunCore)" opacity="0.72" />
                      <circle r="8.5" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.2" />
                    </>
                  ) : (
                    <>
                      <circle r="18" fill="url(#holoMoonCore)" opacity="0.68" />
                      <circle r="7.5" fill="#F8FAFC" />
                      <circle cx="3" cy="-2" r="5.8" fill="#1E293B" opacity="0.55" />
                    </>
                  )}
                </g>

                {/* Mini Rain Streaks Inside Sky Preview */}
                {weather.condition === 'rain' &&
                  [45, 88, 130, 172, 214, 256, 286].map((rx, idx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1={14 + (idx % 3) * 10}
                      x2={rx - 7}
                      y2={36 + (idx % 3) * 10}
                      stroke="#BAE6FD"
                      strokeWidth="1.15"
                      strokeLinecap="round"
                      opacity="0.75"
                    />
                  ))}
              </svg>

              {/* Horizon Time Markers */}
              <div className="absolute inset-x-3.5 bottom-1.5 flex items-center justify-between text-[10px] font-mono-tabular text-white/75">
                <span>05:30 ☀️</span>
                <span className="font-semibold text-white">
                  {formatHourFloat(weather.hourFloat)}
                </span>
                <span>18:45 🌙</span>
              </div>
            </div>

            {/* Interactive Controls: Time Scrubber + Weather Switch */}
            <div className="p-3.5 space-y-3 text-[#171614]">
              {/* 24h Sun-to-Moon Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-semibold text-[#4D4943]">
                    {isZh ? '太阳东升 → 日落月出时间轴' : 'Sun to Moon Timeline'}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#8A7452]">
                    {isCool
                      ? isZh
                        ? '冷色调模式'
                        : 'Cool Tone'
                      : isZh
                        ? '暖色调模式'
                        : 'Warm Tone'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.95}
                  step={0.1}
                  value={weather.hourFloat}
                  onChange={(e) => onChangeHour(Number(e.target.value))}
                  aria-label={isZh ? '调整时间查看冷暖色调与日月升降' : 'Adjust time of day'}
                  className="w-full accent-[#8A7452] cursor-pointer h-1.5 rounded-full"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { h: 6.5, icon: Sunrise, label: isZh ? '日出' : 'Dawn' },
                    { h: 12.5, icon: Sun, label: isZh ? '正午' : 'Noon' },
                    { h: 17.8, icon: Sunset, label: isZh ? '日落' : 'Sunset' },
                    { h: 22.0, icon: Moon, label: isZh ? '月夜' : 'Moon' },
                  ].map((preset) => {
                    const Icon = preset.icon;
                    const active = Math.abs(weather.hourFloat - preset.h) < 1.3;
                    return (
                      <button
                        key={preset.h}
                        type="button"
                        onClick={() => onChangeHour(preset.h)}
                        className={`h-7.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#171614] text-white'
                            : 'bg-[#F4EFE6] text-[#4D4943] hover:text-[#171614]'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weather Condition Switcher (Also drives Farm Rain Effects) */}
              <div className="pt-2 border-t border-[#E6E1D8] flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-[#4D4943] whitespace-nowrap">
                  {isZh ? '天气效果' : 'Weather'}
                </span>
                <div className="grid grid-cols-3 gap-1 flex-1">
                  {(
                    [
                      { id: 'clear' as const, icon: Sun, zh: '晴朗', en: 'Clear' },
                      { id: 'cloudy' as const, icon: Cloud, zh: '流云', en: 'Cloud' },
                      { id: 'rain' as const, icon: CloudRain, zh: '下雨', en: 'Rain' },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = weather.condition === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChangeCondition(item.id)}
                        className={`h-7.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? item.id === 'rain'
                              ? 'bg-[#0369A1] text-white'
                              : 'bg-[#8A7452] text-white'
                            : 'bg-[#F8F7F4] border border-[#E6E1D8] text-[#4D4943] hover:text-[#171614]'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{isZh ? item.zh : item.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Compact Unobtrusive Holographic Trigger Capsule */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          title={isZh ? '打开全息天气与日月色调控制' : 'Open Holographic Weather'}
          className={`h-10 px-3 rounded-full backdrop-blur-xl border shadow-md inline-flex items-center gap-2 transition-all cursor-pointer select-none ${
            isCool
              ? 'bg-[#1E293B]/80 border-[#93C5FD]/45 text-[#F1F5F9] hover:bg-[#1E293B]/92'
              : 'bg-white/82 border-[#C5AE87]/55 text-[#171614] hover:bg-white'
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              weather.condition === 'rain'
                ? 'bg-[#0284C7]/25 text-[#38BDF8]'
                : weather.isSunUp
                  ? 'bg-[#F59E0B]/20 text-[#D97706]'
                  : 'bg-[#6366F1]/25 text-[#C7D2FE]'
            }`}
          >
            {weather.condition === 'rain' ? (
              <CloudRain className="w-3.5 h-3.5" />
            ) : weather.isSunUp ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="font-mono-tabular text-[12px] font-semibold">
            {formatHourFloat(weather.hourFloat)}
          </span>
          <span className="text-[11.5px] opacity-80 hidden sm:inline whitespace-nowrap">
            {weather.condition === 'rain'
              ? isZh
                ? '细雨'
                : 'Rain'
              : weather.isSunUp
                ? isZh
                  ? '暖调'
                  : 'Warm'
                : isZh
                  ? '月夜'
                  : 'Cool'}
          </span>
        </button>
      </div>
    </>
  );
}
