import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudRain,
  Moon,
  RotateCcw,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  TreePine,
  UserCheck,
  X,
} from 'lucide-react';
import { pickLang, translate, type Lang } from '../data/i18n';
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
  onToggleChristmas: (enabled: boolean) => void;
  onResetAuto: () => void;
  onOpenAdvisor: () => void;
}

const STAR_POINTS = [
  { x: 12, y: 18, r: 1.1, d: '0s' },
  { x: 24, y: 30, r: 0.9, d: '0.6s' },
  { x: 38, y: 14, r: 1.25, d: '1.2s' },
  { x: 52, y: 23, r: 0.9, d: '0.4s' },
  { x: 66, y: 15, r: 1.3, d: '1.5s' },
  { x: 78, y: 27, r: 1.0, d: '0.9s' },
  { x: 89, y: 18, r: 1.15, d: '1.8s' },
];

interface GlassDroplet {
  x: number;
  y: number;
  r: number;
  vy: number;
  sliding: boolean;
  wobblePhase: number;
  opacity: number;
  elongation: number;
}

interface TrailBead {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  layer: 0 | 1 | 2; // 0 far, 1 mid crystal, 2 near bokeh
  phase: number;
  rot: number;
  vRot: number;
  alpha: number;
}

interface RainStreak {
  x: number;
  y: number;
  len: number;
  vy: number;
  alpha: number;
}

/**
 * Full-viewport optical Canvas renderer for iPhone-grade glass raindrops & spatial bokeh snow.
 */
function SpatialAtmosphereCanvas({
  condition,
  christmasMode,
}: {
  condition: WeatherCondition;
  christmasMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showRain = condition === 'rain';
  const showSnow = condition === 'snow';
  const showGoldDust = !showRain && !showSnow && christmasMode;

  useEffect(() => {
    if (!showRain && !showSnow && !showGoldDust) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Rain state: clinging optical droplets + sliding beads + misty streaks
    const dropletCount = width < 640 ? 28 : 44;
    const droplets: GlassDroplet[] = Array.from({ length: dropletCount }, (_, idx) => {
      const sliding = idx < (width < 640 ? 5 : 8);
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: sliding ? 4.2 + Math.random() * 3.4 : 1.8 + Math.random() * 4.4,
        vy: sliding ? 0.55 + Math.random() * 0.95 : 0,
        sliding,
        wobblePhase: Math.random() * Math.PI * 2,
        opacity: 0.48 + Math.random() * 0.36,
        elongation: sliding ? 1.32 : 1.06 + Math.random() * 0.14,
      };
    });
    const trails: TrailBead[] = [];
    const streaks: RainStreak[] = Array.from({ length: width < 640 ? 22 : 36 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: 28 + Math.random() * 42,
      vy: 11 + Math.random() * 7,
      alpha: 0.12 + Math.random() * 0.18,
    }));

    // Snow state: 3-depth bokeh + crystalline flakes
    const snowCount = width < 640 ? 44 : 74;
    const flakes: SnowFlake[] = Array.from({ length: snowCount }, (_, idx) => {
      const layer: 0 | 1 | 2 = idx % 8 === 0 ? 2 : idx % 3 === 0 ? 1 : 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r:
          layer === 2
            ? 5.5 + Math.random() * 4.5
            : layer === 1
              ? 3.2 + Math.random() * 2.2
              : 1.4 + Math.random() * 1.6,
        vy: layer === 2 ? 0.85 + Math.random() * 0.55 : layer === 1 ? 0.6 + Math.random() * 0.45 : 0.32 + Math.random() * 0.3,
        vx: -0.25 + Math.random() * 0.5,
        layer,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.015,
        alpha: layer === 2 ? 0.34 : layer === 1 ? 0.78 : 0.6,
      };
    });

    // Subtle Christmas gold stardust motes when clear + christmasMode
    const goldMotes = Array.from({ length: width < 640 ? 14 : 24 }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.55),
      r: 1.2 + Math.random() * 1.8,
      vy: 0.12 + Math.random() * 0.18,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let tick = 0;

    const drawCrystal = (x: number, y: number, r: number, rot: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = Math.max(0.8, r * 0.22);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r);
        ctx.moveTo(0, -r * 0.58);
        ctx.lineTo(r * 0.24, -r * 0.78);
        ctx.moveTo(0, -r * 0.58);
        ctx.lineTo(-r * 0.24, -r * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawGlassDroplet = (d: GlassDroplet) => {
      const rx = d.r;
      const ry = d.r * d.elongation;

      // Soft contact shadow below droplet
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(d.x + 0.8, d.y + 1.8, rx * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(12, 34, 54, ${0.15 * d.opacity})`;
      ctx.fill();

      // Refractive lens body (inverted sky gradient: cool shade top -> bright caustic bottom)
      const grad = ctx.createRadialGradient(
        d.x,
        d.y + ry * 0.35,
        rx * 0.12,
        d.x,
        d.y,
        ry * 1.05
      );
      grad.addColorStop(0, `rgba(255, 255, 255, ${0.72 * d.opacity})`);
      grad.addColorStop(0.55, `rgba(195, 224, 244, ${0.26 * d.opacity})`);
      grad.addColorStop(1, `rgba(54, 102, 138, ${0.32 * d.opacity})`);

      ctx.beginPath();
      ctx.ellipse(d.x, d.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp glass rim
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.52 * d.opacity})`;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Specular pinpoint highlight (top-left iPhone glass sheen)
      ctx.beginPath();
      ctx.ellipse(
        d.x - rx * 0.32,
        d.y - ry * 0.32,
        Math.max(0.7, rx * 0.26),
        Math.max(0.55, ry * 0.19),
        -0.5,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * d.opacity})`;
      ctx.fill();
      ctx.restore();
    };

    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      if (showRain) {
        // 1. Subtle distant diagonal atmospheric rain streaks
        ctx.save();
        ctx.lineCap = 'round';
        for (const s of streaks) {
          s.y += s.vy;
          s.x -= s.vy * 0.16;
          if (s.y > height + s.len) {
            s.y = -s.len;
            s.x = Math.random() * (width + 120);
          }
          const lg = ctx.createLinearGradient(s.x, s.y, s.x - s.len * 0.16, s.y + s.len);
          lg.addColorStop(0, 'rgba(203, 232, 248, 0)');
          lg.addColorStop(1, `rgba(186, 226, 248, ${s.alpha})`);
          ctx.strokeStyle = lg;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.len * 0.16, s.y + s.len);
          ctx.stroke();
        }
        ctx.restore();

        // 2. Condensation micro-trails left by sliding drops
        for (let i = trails.length - 1; i >= 0; i--) {
          const tb = trails[i];
          tb.alpha -= 0.0045;
          if (tb.alpha <= 0.02) {
            trails.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(tb.x, tb.y, tb.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(230, 244, 255, ${tb.alpha})`;
          ctx.fill();
        }

        // 3. Clinging & slowly rolling iPhone screen water droplets
        for (const d of droplets) {
          if (d.sliding) {
            const burst = Math.sin(tick * 0.04 + d.wobblePhase) > 0.35 ? 1.55 : 0.45;
            d.y += d.vy * burst;
            d.x += Math.sin(tick * 0.03 + d.wobblePhase) * 0.28;
            if (tick % 9 === 0 && trails.length < 90) {
              trails.push({
                x: d.x + (Math.random() - 0.5) * 1.5,
                y: d.y - d.r * 1.1,
                r: 0.9 + Math.random() * 1.1,
                alpha: 0.42,
              });
            }
            if (d.y > height + 16) {
              d.y = -12;
              d.x = Math.random() * width;
            }
          } else {
            // Subtle breathing shimmer & rare spontaneous drop refresh
            if (tick % 320 === 0 && Math.random() < 0.08) {
              d.x = Math.random() * width;
              d.y = Math.random() * height;
            }
          }
          drawGlassDroplet(d);
        }
      } else if (showSnow) {
        for (const f of flakes) {
          f.y += f.vy;
          f.x += f.vx + Math.sin(tick * 0.014 + f.phase) * (f.layer === 2 ? 0.55 : 0.3);
          f.rot += f.vRot;
          if (f.y > height + 14) {
            f.y = -14;
            f.x = Math.random() * width;
          }
          if (f.x < -16) f.x = width + 16;
          if (f.x > width + 16) f.x = -16;

          if (f.layer === 1) {
            drawCrystal(f.x, f.y, f.r, f.rot, f.alpha);
          } else if (f.layer === 2) {
            // Soft foreground bokeh snow orb
            const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
            g.addColorStop(0, `rgba(255, 255, 255, ${f.alpha})`);
            g.addColorStop(0.65, `rgba(224, 242, 254, ${f.alpha * 0.45})`);
            g.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = g;
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
            ctx.fill();
          }
        }
      } else if (showGoldDust) {
        for (const m of goldMotes) {
          m.y += m.vy;
          m.x += Math.sin(tick * 0.012 + m.phase) * 0.18;
          if (m.y > height * 0.6) {
            m.y = -6;
            m.x = Math.random() * width;
          }
          const twinkle = 0.25 + 0.45 * Math.abs(Math.sin(tick * 0.025 + m.phase));
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.2);
          g.addColorStop(0, `rgba(253, 230, 154, ${twinkle})`);
          g.addColorStop(1, 'rgba(212, 180, 117, 0)');
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [showRain, showSnow, showGoldDust]);

  if (!showRain && !showSnow && !showGoldDust) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 w-full h-full"
    />
  );
}

export function HolographicWeatherStage({
  lang,
  weather,
  onChangeHour,
  onChangeCondition,
  onToggleChristmas,
  onResetAuto,
  onOpenAdvisor,
}: HolographicWeatherStageProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDraggingDock, setIsDraggingDock] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [viewportH, setViewportH] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );
  const [dock, setDock] = useState<{ side: 'left' | 'right'; yRatio: number }>(() => {
    try {
      const raw = localStorage.getItem('uc_unified_dock_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { side?: string; yRatio?: number };
        if (
          (parsed.side === 'left' || parsed.side === 'right') &&
          typeof parsed.yRatio === 'number' &&
          Number.isFinite(parsed.yRatio)
        ) {
          return {
            side: parsed.side,
            yRatio: Math.min(0.78, Math.max(0.2, parsed.yRatio)),
          };
        }
      }
    } catch {
      // ignore
    }
    return { side: 'right', yRatio: 0.7 };
  });

  const panelRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const scrollIdleTimerRef = useRef<number | null>(null);
  const dragPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origLeft: 0, origTop: 0 });

  const isZh = lang === 'zh';
  const t = (k: string) => translate(lang, k);
  const isDockExpanded = isScrolling || isHovered || isDraggingDock || panelOpen;

  // Slide out smoothly while scrolling; retract flush against screen edge when stopped
  useEffect(() => {
    const handleScrollActivity = () => {
      setIsScrolling(true);
      if (scrollIdleTimerRef.current) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
      scrollIdleTimerRef.current = window.setTimeout(() => {
        setIsScrolling(false);
      }, 1050);
    };

    window.addEventListener('scroll', handleScrollActivity, { passive: true });
    window.addEventListener('wheel', handleScrollActivity, { passive: true });
    window.addEventListener('touchmove', handleScrollActivity, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollActivity);
      window.removeEventListener('wheel', handleScrollActivity);
      window.removeEventListener('touchmove', handleScrollActivity);
      if (scrollIdleTimerRef.current) {
        window.clearTimeout(scrollIdleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (typeof window !== 'undefined') setViewportH(window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        dockRef.current &&
        !dockRef.current.contains(target)
      ) {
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

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setIsDraggingDock(true);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
    }
    if (!st.moved) return;
    const w = e.currentTarget.offsetWidth || 44;
    const h = e.currentTarget.offsetHeight || 64;
    const maxX = Math.max(0, window.innerWidth - w);
    const minY = 82;
    const maxY = Math.max(minY, window.innerHeight - h - 110);
    const nextPos = {
      x: Math.min(Math.max(0, st.origLeft + dx), maxX),
      y: Math.min(Math.max(minY, st.origTop + dy), maxY),
    };
    dragPosRef.current = nextPos;
    setDragPos(nextPos);
  };

  const handleDockPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    st.active = false;
    setIsDraggingDock(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (st.moved && dragPosRef.current && typeof window !== 'undefined') {
      const w = e.currentTarget.offsetWidth || 44;
      const centerX = dragPosRef.current.x + w / 2;
      const snappedSide: 'left' | 'right' = centerX < window.innerWidth / 2 ? 'left' : 'right';
      const yRatio = Math.min(
        0.78,
        Math.max(0.2, dragPosRef.current.y / Math.max(1, window.innerHeight))
      );
      const nextDock = { side: snappedSide, yRatio };
      setDock(nextDock);
      try {
        localStorage.setItem('uc_unified_dock_v1', JSON.stringify(nextDock));
      } catch {
        // ignore
      }
    }
    dragPosRef.current = null;
    setDragPos(null);
  };

  const phaseLabel = (() => {
    if (weather.condition === 'snow') {
      return weather.christmasMode
        ? pickLang(lang, {
            en: 'Christmas Snow',
            zh: '圣诞飘雪',
            ko: '크리스마스 눈',
            ja: 'クリスマス雪',
            fr: 'Neige de Noël',
          })
        : pickLang(lang, {
            en: 'Winter Snow',
            zh: '冬日飞雪',
            ko: '겨울 눈',
            ja: '雪景色',
            fr: 'Neige fine',
          });
    }
    switch (weather.phase) {
      case 'rain':
        return pickLang(lang, {
          en: 'Rain on Glass',
          zh: '雨滴玻璃',
          ko: '빗방울 유리',
          ja: '雨粒ガラス',
          fr: 'Pluie sur verre',
        });
      case 'dawn':
        return pickLang(lang, {
          en: 'Sunrise Glow',
          zh: '日出晨曦',
          ko: '일출',
          ja: '日の出',
          fr: 'Aube dorée',
        });
      case 'day':
        return weather.christmasMode
          ? pickLang(lang, {
              en: 'Holiday Clear',
              zh: '圣诞晴日',
              ko: '크리스마스 맑음',
              ja: '聖夜の晴れ',
              fr: 'Noël ensoleillé',
            })
          : pickLang(lang, {
              en: 'Sunlit Clear',
              zh: '晴日暖阳',
              ko: '맑은 낮',
              ja: '晴天',
              fr: 'Ciel clair',
            });
      case 'golden':
        return pickLang(lang, {
          en: 'Golden Sunset',
          zh: '落日余晖',
          ko: '골든 석양',
          ja: '夕焼け',
          fr: 'Heure dorée',
        });
      case 'dusk':
        return pickLang(lang, {
          en: 'Twilight Moon',
          zh: '初月暮色',
          ko: '월출',
          ja: '月の出',
          fr: 'Crépuscule',
        });
      default:
        return weather.christmasMode
          ? pickLang(lang, {
              en: 'Silent Night',
              zh: '圣诞星夜',
              ko: '성탄 밤하늘',
              ja: '聖夜の星月',
              fr: 'Nuit de Noël',
            })
          : pickLang(lang, {
              en: 'Moonlit Night',
              zh: '星月清辉',
              ko: '달빛 밤',
              ja: '月夜',
              fr: 'Clair de lune',
            });
    }
  })();

  const skyCardGradient = (() => {
    if (weather.condition === 'snow' && weather.christmasMode) {
      return 'from-[#091E1C] via-[#123935] to-[#235652]';
    }
    if (weather.condition === 'snow') {
      return 'from-[#0E1E36] via-[#214166] to-[#4E749B]';
    }
    switch (weather.phase) {
      case 'rain':
        return 'from-[#0B1B29] via-[#19384F] to-[#325C75]';
      case 'dawn':
        return 'from-[#2A1733] via-[#83425E] to-[#E5A37B]';
      case 'day':
        return weather.christmasMode
          ? 'from-[#0E322A] via-[#1C5549] to-[#56897E]'
          : 'from-[#164175] via-[#3A7BB5] to-[#87BCE6]';
      case 'golden':
        return 'from-[#2A1D3D] via-[#9C4842] to-[#E89B5B]';
      case 'dusk':
        return 'from-[#121933] via-[#2D396B] to-[#586599]';
      default:
        return 'from-[#080F1E] via-[#142342] to-[#243B68]';
    }
  })();

  const WeatherGlyph =
    weather.condition === 'snow'
      ? Snowflake
      : weather.condition === 'rain'
        ? CloudRain
        : weather.condition === 'cloudy'
          ? Cloud
          : weather.isSunUp
            ? Sun
            : Moon;

  const glyphAccentClass =
    weather.condition === 'snow'
      ? 'text-[#BAE6FD]'
      : weather.condition === 'rain'
        ? 'text-[#7DD3FC]'
        : weather.isSunUp
          ? 'text-[#FCD34D]'
          : 'text-[#C7D2FE]';

  const dockedTopPx = Math.min(
    Math.max(88, Math.round(viewportH * dock.yRatio)),
    Math.max(88, viewportH - 148)
  );

  const dockStyle: React.CSSProperties = dragPos
    ? { left: `${dragPos.x}px`, top: `${dragPos.y}px` }
    : dock.side === 'left'
      ? { left: '0px', top: `${dockedTopPx}px` }
      : { right: '0px', top: `${dockedTopPx}px` };

  const dockCornerClass = dragPos
    ? 'rounded-2xl border border-white/22 shadow-2xl'
    : dock.side === 'left'
      ? 'rounded-r-2xl rounded-l-none border border-l-0 border-white/20'
      : 'rounded-l-2xl rounded-r-none border border-r-0 border-white/20';

  const dockBgClass =
    weather.themeKey === 'christmas'
      ? 'bg-[#0B2820]/86'
      : weather.themeKey === 'rain'
        ? 'bg-[#0F2638]/86'
        : weather.themeKey === 'golden'
          ? 'bg-[#361E11]/86'
          : 'bg-[#101824]/86';

  return (
    <>
      {/* 1. Site-Wide Subtle Atmospheric Sky Wash & Celestial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-1000"
      >
        <div
          className="absolute inset-0 transition-all duration-1000"
          style={{ backgroundImage: weather.ambientWash }}
        />

        {/* Subtle Frost Glass Edge Vignette during Snow / Rain */}
        {(weather.condition === 'snow' || weather.condition === 'rain') && (
          <div
            className="absolute inset-0 transition-opacity duration-1000"
            style={{
              background:
                weather.condition === 'snow'
                  ? 'radial-gradient(ellipse at center, transparent 62%, rgba(196, 224, 248, 0.24) 100%)'
                  : 'radial-gradient(ellipse at center, transparent 58%, rgba(30, 74, 108, 0.16) 100%)',
            }}
          />
        )}

        {/* Celestial Sun / Moon Soft Ambient Halo */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-out"
          style={{
            left: `${weather.celestialX}%`,
            top: `${Math.min(24, 5 + weather.celestialY * 0.22)}%`,
          }}
        >
          {weather.isSunUp ? (
            <span
              className={`block rounded-full blur-3xl transition-all duration-700 ${
                weather.phase === 'golden'
                  ? 'w-56 h-56 bg-[#F97316]/22'
                  : weather.phase === 'dawn'
                    ? 'w-48 h-48 bg-[#FB923C]/18'
                    : 'w-48 h-48 bg-[#FDE047]/16'
              }`}
            />
          ) : (
            <span className="block w-52 h-52 rounded-full bg-[#93C5FD]/18 blur-3xl" />
          )}
        </div>
      </div>

      {/* 2. True iPhone Spatial Optical Canvas (Raindrops on Glass / Bokeh Snow / Gold Holiday Dust) */}
      <SpatialAtmosphereCanvas
        condition={weather.condition}
        christmasMode={weather.christmasMode}
      />

      {/* 3. Luxury iPhone Lock-Screen Style Weather & Christmas Glass Sheet */}
      {panelOpen && (
        <div
          ref={panelRef}
          className={`fixed z-50 w-[316px] sm:w-[350px] rounded-[26px] overflow-hidden border border-white/22 bg-[#0B1420]/84 backdrop-blur-3xl shadow-[0_30px_84px_rgba(4,12,24,0.52)] text-white animate-modal-in ${
            dock.side === 'left' ? 'left-3 sm:left-5' : 'right-3 sm:right-5'
          }`}
          style={{
            top: `${Math.min(
              Math.max(66, dockedTopPx - 240),
              Math.max(66, viewportH - 460)
            )}px`,
          }}
        >
          {/* Apple Weather Spatial Glass Sky Hero */}
          <div
            className={`relative h-[164px] bg-gradient-to-b ${skyCardGradient} px-4 pt-3.5 pb-3 overflow-hidden`}
          >
            {/* Subtle iPhone specular glass top rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-2xl"
            />

            {/* Top Row: Large Thin Apple-Style Temperature + Actions */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono-tabular text-[40px] font-light tracking-tight leading-none text-white">
                  {weather.tempC}°
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold leading-tight text-white flex items-center gap-1.5">
                    <span>{phaseLabel}</span>
                  </p>
                  <p className="text-[11px] text-white/75 mt-0.5 font-mono-tabular">
                    {formatHourFloat(weather.hourFloat)} ·{' '}
                    {weather.christmasMode
                      ? isZh
                        ? '圣诞限定季'
                        : 'Christmas Edition'
                      : weather.tone === 'cool'
                        ? isZh
                          ? '冷色调同步'
                          : 'Cool Palette'
                        : isZh
                          ? '暖色调同步'
                          : 'Warm Palette'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!weather.autoMode && (
                  <button
                    type="button"
                    onClick={onResetAuto}
                    title={isZh ? '恢复实时天象' : 'Reset to live'}
                    className="h-7 px-2 rounded-full bg-white/15 hover:bg-white/25 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isZh ? '实时' : 'Live'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Close weather panel"
                  className="w-7 h-7 rounded-full bg-white/14 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Celestial Sun/Moon Arc + Architectural Christmas Pine Tree Skyline */}
            <svg
              viewBox="0 0 340 102"
              className="absolute inset-x-0 bottom-0 w-full h-[102px] pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="iosArcStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.12" />
                  <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.18" />
                </linearGradient>
                <radialGradient id="iosSunGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="50%" stopColor="#FCD34D" />
                  <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="iosMoonGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#DBEAFE" />
                  <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
                </radialGradient>
              </defs>

              {(!weather.isSunUp || weather.christmasMode) &&
                STAR_POINTS.map((st, idx) => (
                  <circle
                    key={idx}
                    cx={(st.x / 100) * 340}
                    cy={(st.y / 100) * 84}
                    r={st.r}
                    fill={weather.christmasMode ? '#FEF3C7' : '#E0F2FE'}
                    className="animate-twinkle"
                    style={{ animationDelay: st.d }}
                  />
                ))}

              <line
                x1="18"
                y1="82"
                x2="322"
                y2="82"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="0.9"
                strokeDasharray="2 4"
              />
              <path
                d="M 32 82 Q 170 2 308 82"
                fill="none"
                stroke="url(#iosArcStroke)"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />

              {/* Active Sun or Moon Orb */}
              <g
                transform={`translate(${(weather.celestialX / 100) * 340}, ${
                  (weather.celestialY / 100) * 90
                })`}
              >
                {weather.isSunUp ? (
                  <>
                    <circle r="21" fill="url(#iosSunGlow)" opacity="0.72" />
                    <circle r="8" fill="#FEF3C7" stroke="#FBBF24" strokeWidth="1" />
                  </>
                ) : (
                  <>
                    <circle r="19" fill="url(#iosMoonGlow)" opacity="0.65" />
                    <circle r="7.5" fill="#F8FAFC" />
                    <circle cx="3" cy="-2" r="5.6" fill="#0F172A" opacity="0.58" />
                  </>
                )}
              </g>

              {/* Bespoke Luxury Christmas Pine Trees & Twinkling Gold Fairy Lights */}
              {weather.christmasMode && (
                <g opacity="0.92">
                  {/* Left pine */}
                  <polygon points="36,98 46,66 56,98" fill="#0D3B2E" />
                  <polygon points="39,84 46,61 53,84" fill="#134E3D" />
                  <circle cx="46" cy="59" r="2" fill="#FDE68A" />
                  <circle cx="43" cy="76" r="1.2" fill="#FCD34D" />
                  <circle cx="49" cy="84" r="1.2" fill="#FCA5A5" />

                  {/* Right hero Christmas Tree */}
                  <polygon points="274,98 292,50 310,98" fill="#0A2F25" />
                  <polygon points="278,84 292,46 306,84" fill="#104436" />
                  <polygon points="282,70 292,44 302,70" fill="#175B48" />
                  {/* Golden Bethlehem star */}
                  <path
                    d="M292 37 L293.4 41.2 L297.6 42.2 L293.4 43.4 L292 47.4 L290.6 43.4 L286.4 42.2 L290.6 41.2 Z"
                    fill="#FDE68A"
                  />
                  <circle cx="288" cy="64" r="1.4" fill="#FDE68A" className="animate-twinkle" />
                  <circle cx="296" cy="72" r="1.3" fill="#FCA5A5" className="animate-twinkle" />
                  <circle cx="285" cy="80" r="1.4" fill="#FEF08A" />
                  <circle cx="299" cy="86" r="1.3" fill="#FDE68A" />
                  <circle cx="292" cy="90" r="1.4" fill="#FCA5A5" />

                  {/* Secondary mini pine */}
                  <polygon points="256,98 264,73 272,98" fill="#114034" opacity="0.85" />
                  <circle cx="264" cy="71" r="1.5" fill="#FDE68A" />
                </g>
              )}

              {/* Snow / Rain micro-preview inside iPhone sky card */}
              {weather.condition === 'rain' &&
                [58, 102, 146, 190, 232].map((rx, idx) => (
                  <line
                    key={rx}
                    x1={rx}
                    y1={18 + (idx % 3) * 12}
                    x2={rx - 6}
                    y2={38 + (idx % 3) * 12}
                    stroke="#BAE6FD"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.72"
                  />
                ))}
              {weather.condition === 'snow' &&
                [54, 96, 138, 182, 224, 260, 314].map((sx, idx) => (
                  <circle
                    key={sx}
                    cx={sx}
                    cy={22 + (idx % 4) * 14}
                    r={1.5 + (idx % 2) * 0.8}
                    fill="#FFFFFF"
                    opacity="0.82"
                  />
                ))}
            </svg>

            <div className="absolute inset-x-4 bottom-1.5 flex items-center justify-between text-[10px] font-mono-tabular text-white/65">
              <span>05:30</span>
              <span>18:45</span>
            </div>
          </div>

          {/* Frosted Glass Controls */}
          <div className="p-3.5 space-y-3">
            {/* 4 Weather Modes (Clear / Cloud / Glass Rain / Snow) */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'clear' as const, icon: Sun, zh: '晴朗', en: 'Clear' },
                  { id: 'cloudy' as const, icon: Cloud, zh: '流云', en: 'Cloud' },
                  { id: 'rain' as const, icon: CloudRain, zh: '雨滴', en: 'Rain' },
                  { id: 'snow' as const, icon: Snowflake, zh: '下雪', en: 'Snow' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = weather.condition === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeCondition(item.id)}
                    className={`h-9 rounded-xl text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      active
                        ? item.id === 'rain'
                          ? 'bg-[#0EA5E9]/32 border border-[#7DD3FC]/55 text-white shadow-inner'
                          : item.id === 'snow'
                            ? 'bg-[#10B981]/28 border border-[#6EE7B7]/50 text-white shadow-inner'
                            : 'bg-white/22 border border-white/40 text-white'
                        : 'bg-white/7 border border-white/10 text-white/72 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{isZh ? item.zh : item.en}</span>
                  </button>
                );
              })}
            </div>

            {/* Christmas Season Toggle Switch */}
            <button
              type="button"
              onClick={() => onToggleChristmas(!weather.christmasMode)}
              className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                weather.christmasMode
                  ? 'bg-[#0F3D2E]/65 border-[#D4B475]/45 text-white'
                  : 'bg-white/7 border-white/12 text-white/75 hover:bg-white/12'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-[12px] font-medium truncate">
                <TreePine className="w-4 h-4 text-[#FDE68A] shrink-0" />
                <span className="truncate">
                  {isZh ? '圣诞限定主题 · 圣诞树与礼遇' : 'Christmas Edition · Trees & Gifts'}
                </span>
              </span>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  weather.christmasMode ? 'bg-[#10B981] justify-end' : 'bg-white/22 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            {/* Sun-to-Moon Scrubber & Quick Presets */}
            <div className="space-y-2 pt-1 border-t border-white/12">
              <div className="flex items-center justify-between text-[11px] text-white/70">
                <span>{isZh ? '日月光影与整站色调' : 'Day-to-Night Site Palette'}</span>
                <span className="font-mono-tabular text-white/90">
                  {formatHourFloat(weather.hourFloat)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={23.95}
                step={0.1}
                value={weather.hourFloat}
                onChange={(e) => onChangeHour(Number(e.target.value))}
                aria-label={isZh ? '调整时间与页面色调' : 'Adjust time and palette'}
                className="w-full accent-[#D4B475] cursor-pointer h-1.5 rounded-full"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { h: 6.5, icon: Sunrise, label: isZh ? '日出' : 'Dawn' },
                  { h: 12.5, icon: Sun, label: isZh ? '正午' : 'Noon' },
                  { h: 17.6, icon: Sunset, label: isZh ? '日落' : 'Sunset' },
                  { h: 22.0, icon: Moon, label: isZh ? '月夜' : 'Night' },
                ].map((preset) => {
                  const Icon = preset.icon;
                  const active = Math.abs(weather.hourFloat - preset.h) < 1.3;
                  return (
                    <button
                      key={preset.h}
                      type="button"
                      onClick={() => onChangeHour(preset.h)}
                      className={`h-7 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-[#0B1420] font-semibold'
                          : 'bg-white/9 text-white/75 hover:bg-white/16 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Integrated Private Advisor Action inside the same luxury glass console */}
            <button
              type="button"
              onClick={() => {
                setPanelOpen(false);
                onOpenAdvisor();
              }}
              className="w-full h-9 rounded-xl bg-gradient-to-r from-[#D4B475]/28 to-[#0F3D2E]/75 hover:from-[#D4B475]/40 hover:to-[#134E3C]/85 border border-[#D4B475]/40 text-[12px] font-semibold text-[#FEF7E6] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#FDE68A]" />
              <span>
                {isZh ? '进入 1 对 1 私人顾问与行程定制' : 'Open 1-on-1 Private Concierge'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 4. UNIFIED iPhone-Style Magnetic Edge Dock (Weather + Private Advisor Combined) */}
      <div
        ref={dockRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onPointerDown={handleDockPointerDown}
        onPointerMove={handleDockPointerMove}
        onPointerUp={handleDockPointerEnd}
        onPointerCancel={handleDockPointerEnd}
        style={dockStyle}
        className={`fixed z-40 ${dockBgClass} backdrop-blur-2xl text-white touch-none select-none cursor-grab active:cursor-grabbing overflow-hidden shadow-[0_10px_30px_rgba(6,15,26,0.28)] ${
          dragPos ? '' : 'transition-all duration-300 ease-out'
        } ${dockCornerClass} ${
          isDockExpanded ? 'opacity-100' : 'opacity-78 hover:opacity-100'
        }`}
      >
        {isDockExpanded ? (
          /* Expanded Horizontal Dual-Action Apple Glass Capsule */
          <div className="h-10.5 px-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (dragStateRef.current.moved) {
                  dragStateRef.current.moved = false;
                  return;
                }
                setPanelOpen((v) => !v);
              }}
              aria-expanded={panelOpen}
              title={isZh ? '切换天气特效与圣诞氛围' : 'Weather & Atmosphere'}
              className="h-8 px-2 rounded-xl hover:bg-white/12 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <WeatherGlyph className={`w-3.5 h-3.5 shrink-0 ${glyphAccentClass}`} />
              <span className="font-mono-tabular text-[11.5px] font-semibold text-white">
                {weather.tempC}°
              </span>
              <span className="text-[11.5px] text-white/82 font-medium">{phaseLabel}</span>
            </button>

            <span aria-hidden="true" className="w-px h-4.5 bg-white/18 shrink-0" />

            <button
              type="button"
              onClick={() => {
                if (dragStateRef.current.moved) {
                  dragStateRef.current.moved = false;
                  return;
                }
                setPanelOpen(false);
                onOpenAdvisor();
              }}
              title={t('fab.tip')}
              className="h-8 px-2 rounded-xl hover:bg-white/12 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#E5C98E] shrink-0" />
              <span className="text-[11.5px] font-semibold text-[#FBF3E0]">{t('fab.tip')}</span>
            </button>
          </div>
        ) : (
          /* Collapsed Slim Flush Edge Tab: never blocks page content */
          <div className="w-9 py-2 flex flex-col items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (dragStateRef.current.moved) {
                  dragStateRef.current.moved = false;
                  return;
                }
                setPanelOpen(true);
              }}
              aria-label={isZh ? '天气与主题' : 'Weather & Theme'}
              title={`${phaseLabel} ${weather.tempC}°C`}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            >
              <WeatherGlyph className={`w-3.5 h-3.5 ${glyphAccentClass}`} />
              <span className="font-mono-tabular text-[9px] leading-none text-white/85">
                {weather.tempC}°
              </span>
            </button>

            <span aria-hidden="true" className="w-4 h-px bg-white/20" />

            <button
              type="button"
              onClick={() => {
                if (dragStateRef.current.moved) {
                  dragStateRef.current.moved = false;
                  return;
                }
                onOpenAdvisor();
              }}
              aria-label={t('fab.tip')}
              title={t('fab.tip')}
              className="w-7 h-6 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#E5C98E]" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
