export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow';
export type AtmospherePhase = 'dawn' | 'day' | 'golden' | 'dusk' | 'night' | 'rain' | 'snow';
export type AtmosphereThemeKey =
  | 'christmas'
  | 'snow'
  | 'rain'
  | 'dawn'
  | 'day'
  | 'golden'
  | 'dusk'
  | 'night';

export interface HolographicWeatherState {
  hourFloat: number; // 0..24
  condition: WeatherCondition;
  tempC: number;
  autoMode: boolean;
  christmasMode: boolean;
  phase: AtmospherePhase;
  themeKey: AtmosphereThemeKey;
  tone: 'warm' | 'cool';
  isSunUp: boolean;
  sunProgress: number; // 0..1 when sun is above horizon
  moonProgress: number; // 0..1 when moon is above horizon
  celestialX: number; // 10..90 (% across sky)
  celestialY: number; // 18..82 (% from top of sky arc)
  canvasBg: string;
  headerBg: string;
  footerBg: string;
  ambientWash: string;
}

export function isChristmasSeason(date = new Date()): boolean {
  const m = date.getMonth(); // 0-indexed (11 = December)
  const d = date.getDate();
  return m === 11 && d >= 10 && d <= 28;
}

export function getCurrentHourFloat(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

export function formatHourFloat(hourFloat: number): string {
  const clamped = ((hourFloat % 24) + 24) % 24;
  const h = Math.floor(clamped);
  const m = Math.floor((clamped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeHolographicWeather(
  rawHourFloat: number,
  condition: WeatherCondition,
  tempC: number,
  autoMode: boolean,
  christmasMode = true
): HolographicWeatherState {
  const hourFloat = ((rawHourFloat % 24) + 24) % 24;

  // Sun rises at 05:30 (5.5) and sets at 18:45 (18.75)
  const SUNRISE = 5.5;
  const SUNSET = 18.75;
  const isSunUp = hourFloat >= SUNRISE && hourFloat <= SUNSET;

  const sunProgress = isSunUp
    ? Math.max(0, Math.min(1, (hourFloat - SUNRISE) / (SUNSET - SUNRISE)))
    : 0;

  // Moon arc from 18:45 -> 05:30 (10.75 hours)
  const nightDuration = 24 - SUNSET + SUNRISE;
  const moonProgress = !isSunUp
    ? Math.max(
        0,
        Math.min(
          1,
          (hourFloat >= SUNSET ? hourFloat - SUNSET : hourFloat + (24 - SUNSET)) / nightDuration
        )
      )
    : 0;

  const activeProgress = isSunUp ? sunProgress : moonProgress;
  const celestialX = 10 + activeProgress * 80;
  const arcHeight = Math.sin(activeProgress * Math.PI);
  const celestialY = 82 - arcHeight * 64;

  let phase: AtmospherePhase;
  if (condition === 'rain') {
    phase = 'rain';
  } else if (condition === 'snow') {
    phase = 'snow';
  } else if (hourFloat >= 5.5 && hourFloat < 8.5) {
    phase = 'dawn';
  } else if (hourFloat >= 8.5 && hourFloat < 16.0) {
    phase = 'day';
  } else if (hourFloat >= 16.0 && hourFloat < 18.75) {
    phase = 'golden';
  } else if (hourFloat >= 18.75 && hourFloat < 20.25) {
    phase = 'dusk';
  } else {
    phase = 'night';
  }

  // Theme key drives synchronized styling across ALL page modules, cards, borders, and buttons
  const themeKey: AtmosphereThemeKey =
    phase === 'rain'
      ? 'rain'
      : phase === 'snow' && christmasMode
        ? 'christmas'
        : phase === 'snow'
          ? 'snow'
          : christmasMode && (phase === 'day' || phase === 'night' || phase === 'dusk')
            ? 'christmas'
            : phase;

  const tone: 'warm' | 'cool' =
    phase === 'dawn' || phase === 'day' || phase === 'golden' ? 'warm' : 'cool';

  // High-craft editorial glass palettes matched 1:1 with CSS variables in index.css
  const paletteMap: Record<
    AtmosphereThemeKey,
    { canvasBg: string; headerBg: string; footerBg: string; ambientWash: string }
  > = {
    christmas: {
      canvasBg: '#F2F6F5',
      headerBg: 'rgba(242, 247, 245, 0.84)',
      footerBg: '#E8F0ED',
      ambientWash: `radial-gradient(66% 50% at ${celestialX}% 4%, rgba(212, 180, 117, 0.24), rgba(15, 61, 46, 0.08) 46%, rgba(190, 218, 224, 0.16) 76%, transparent 94%)`,
    },
    snow: {
      canvasBg: '#F1F5FA',
      headerBg: 'rgba(241, 245, 250, 0.84)',
      footerBg: '#E6EEF6',
      ambientWash: `radial-gradient(68% 52% at ${celestialX}% 6%, rgba(186, 224, 253, 0.34), rgba(148, 163, 184, 0.14) 52%, transparent 86%)`,
    },
    rain: {
      canvasBg: '#EAF2F7',
      headerBg: 'rgba(234, 242, 247, 0.82)',
      footerBg: '#DFECF4',
      ambientWash: `radial-gradient(76% 56% at 50% 0%, rgba(56, 139, 184, 0.28), rgba(71, 118, 148, 0.14) 52%, transparent 86%)`,
    },
    dawn: {
      canvasBg: '#FBF4EE',
      headerBg: 'rgba(251, 244, 238, 0.86)',
      footerBg: '#F4E8DE',
      ambientWash: `radial-gradient(64% 48% at ${celestialX}% 8%, rgba(244, 162, 136, 0.32), rgba(226, 152, 178, 0.16) 50%, transparent 84%)`,
    },
    day: {
      canvasBg: '#F8F7F4',
      headerBg: 'rgba(248, 247, 244, 0.9)',
      footerBg: '#F1EFEA',
      ambientWash: `radial-gradient(58% 44% at ${celestialX}% 4%, rgba(253, 224, 155, 0.26), rgba(219, 234, 254, 0.14) 56%, transparent 86%)`,
    },
    golden: {
      canvasBg: '#FCF2E7',
      headerBg: 'rgba(252, 242, 231, 0.86)',
      footerBg: '#F4E5D4',
      ambientWash: `radial-gradient(68% 52% at ${celestialX}% 10%, rgba(245, 152, 86, 0.34), rgba(235, 185, 114, 0.18) 50%, transparent 85%)`,
    },
    dusk: {
      canvasBg: '#F0F1F8',
      headerBg: 'rgba(240, 241, 248, 0.86)',
      footerBg: '#E5E7F3',
      ambientWash: `radial-gradient(66% 52% at ${celestialX}% 10%, rgba(129, 140, 248, 0.24), rgba(192, 132, 252, 0.14) 48%, transparent 84%)`,
    },
    night: {
      canvasBg: '#EAEFF7',
      headerBg: 'rgba(234, 239, 247, 0.85)',
      footerBg: '#DFE6F2',
      ambientWash: `radial-gradient(66% 52% at ${celestialX}% 8%, rgba(79, 114, 206, 0.26), rgba(148, 163, 184, 0.16) 48%, transparent 85%)`,
    },
  };

  const palette = paletteMap[themeKey];

  return {
    hourFloat,
    condition,
    tempC,
    autoMode,
    christmasMode,
    phase,
    themeKey,
    tone,
    isSunUp,
    sunProgress,
    moonProgress,
    celestialX,
    celestialY,
    ...palette,
  };
}

export function mapWmoCodeToCondition(code: number): WeatherCondition {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return 'snow';
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
    return 'rain';
  }
  if (code >= 2 && code <= 48) {
    return 'cloudy';
  }
  return 'clear';
}
