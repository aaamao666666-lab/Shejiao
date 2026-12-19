export type WeatherCondition = 'clear' | 'cloudy' | 'rain';
export type AtmospherePhase = 'dawn' | 'day' | 'golden' | 'dusk' | 'night' | 'rain';

export interface HolographicWeatherState {
  hourFloat: number; // 0..24
  condition: WeatherCondition;
  tempC: number;
  autoMode: boolean;
  phase: AtmospherePhase;
  tone: 'warm' | 'cool';
  isSunUp: boolean;
  sunProgress: number; // 0..1 when sun is above horizon
  moonProgress: number; // 0..1 when moon is above horizon
  celestialX: number; // 8..92 (% across sky)
  celestialY: number; // 14..82 (% from top of sky arc)
  canvasBg: string;
  headerBg: string;
  footerBg: string;
  ambientWash: string;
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
  autoMode: boolean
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
  // Parabolic arc across sky
  const celestialX = 10 + activeProgress * 80;
  const arcHeight = Math.sin(activeProgress * Math.PI); // 0 at horizons, 1 at zenith
  const celestialY = 82 - arcHeight * 64;

  let phase: AtmospherePhase;
  if (condition === 'rain') {
    phase = 'rain';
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

  const tone: 'warm' | 'cool' =
    phase === 'dawn' || phase === 'day' || phase === 'golden' ? 'warm' : 'cool';

  // Refined site-wide atmosphere palettes preserving high legibility for dark ink typography
  const paletteMap: Record<
    AtmospherePhase,
    { canvasBg: string; headerBg: string; footerBg: string; ambientWash: string }
  > = {
    dawn: {
      canvasBg: '#FBF5EE',
      headerBg: 'rgba(251, 245, 238, 0.88)',
      footerBg: '#F5ECE2',
      ambientWash: `radial-gradient(62% 48% at ${celestialX}% 8%, rgba(251, 191, 146, 0.34), rgba(244, 179, 194, 0.14) 48%, transparent 82%)`,
    },
    day: {
      canvasBg: '#F8F7F3',
      headerBg: 'rgba(248, 247, 243, 0.9)',
      footerBg: '#F1EFE9',
      ambientWash: `radial-gradient(58% 44% at ${celestialX}% 4%, rgba(253, 224, 155, 0.28), rgba(219, 234, 254, 0.14) 55%, transparent 85%)`,
    },
    golden: {
      canvasBg: '#FCF2E6',
      headerBg: 'rgba(252, 242, 230, 0.88)',
      footerBg: '#F4E6D5',
      ambientWash: `radial-gradient(68% 52% at ${celestialX}% 10%, rgba(249, 154, 92, 0.36), rgba(245, 196, 128, 0.18) 48%, transparent 84%)`,
    },
    dusk: {
      canvasBg: '#F1F1F7',
      headerBg: 'rgba(241, 241, 247, 0.88)',
      footerBg: '#E7E8F1',
      ambientWash: `radial-gradient(66% 52% at ${celestialX}% 10%, rgba(129, 140, 248, 0.24), rgba(192, 132, 252, 0.14) 45%, transparent 82%)`,
    },
    night: {
      canvasBg: '#ECEFF6',
      headerBg: 'rgba(236, 239, 246, 0.88)',
      footerBg: '#E1E6F0',
      ambientWash: `radial-gradient(64% 52% at ${celestialX}% 8%, rgba(99, 132, 224, 0.25), rgba(148, 163, 184, 0.16) 46%, transparent 84%)`,
    },
    rain: {
      canvasBg: '#ECF3F5',
      headerBg: 'rgba(236, 243, 245, 0.88)',
      footerBg: '#E1ECEF',
      ambientWash: `radial-gradient(72% 54% at 50% 0%, rgba(56, 152, 184, 0.24), rgba(100, 146, 168, 0.15) 50%, transparent 84%)`,
    },
  };

  const palette = paletteMap[phase];

  return {
    hourFloat,
    condition,
    tempC,
    autoMode,
    phase,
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
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
    return 'rain';
  }
  if (code >= 2 && code <= 48) {
    return 'cloudy';
  }
  return 'clear';
}
