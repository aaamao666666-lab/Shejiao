import { useEffect, useState } from 'react';
import { Check, Clock3, Loader2, Moon, PlayCircle, Power, SlidersHorizontal } from 'lucide-react';
import type { Lang } from '../catalog/i18n';
import type { AutoReplySettings } from '../types';

interface AdminAutoReplyPanelProps {
  token: string;
  lang: Lang;
  settings: AutoReplySettings;
  onSettingsUpdated: (next: AutoReplySettings) => void;
  onAuthExpired: () => void;
  compact?: boolean;
}

const PACE_PRESETS = [
  { id: 'recommended', labelZh: '30–55秒 · 推荐', labelEn: '30–55s · Recommended', min: 30, max: 55 },
  { id: 'busy', labelZh: '45–90秒 · 忙碌', labelEn: '45–90s · Busy', min: 45, max: 90 },
  { id: 'slow', labelZh: '60–180秒 · 佛系', labelEn: '60–180s · Slow', min: 60, max: 180 },
  { id: 'active', labelZh: '15–30秒 · 活跃', labelEn: '15–30s · Active', min: 15, max: 30 },
];

export function AdminAutoReplyPanel({
  token,
  lang,
  settings,
  onSettingsUpdated,
  onAuthExpired,
  compact = false,
}: AdminAutoReplyPanelProps) {
  const isZh = lang === 'zh';
  const [minDelaySec, setMinDelaySec] = useState(settings.minDelaySec);
  const [maxDelaySec, setMaxDelaySec] = useState(settings.maxDelaySec);
  const [maxPerMin, setMaxPerMin] = useState(settings.maxRepliesPerMinute);
  const [maxPerSession, setMaxPerSession] = useState(settings.maxRepliesPerSession);
  const [expanded, setExpanded] = useState(!compact);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setMinDelaySec(settings.minDelaySec);
    setMaxDelaySec(settings.maxDelaySec);
    setMaxPerMin(settings.maxRepliesPerMinute);
    setMaxPerSession(settings.maxRepliesPerSession);
  }, [
    settings.minDelaySec,
    settings.maxDelaySec,
    settings.maxRepliesPerMinute,
    settings.maxRepliesPerSession,
  ]);

  const persist = async (patch: Partial<AutoReplySettings>, mode: 'toggle' | 'save') => {
    if (mode === 'toggle') setToggling(true);
    else setSaving(true);
    setSavedNotice('');
    try {
      const res = await fetch('/api/admin/auto-reply-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { settings?: AutoReplySettings };
      if (res.ok && data.settings) {
        onSettingsUpdated(data.settings);
        setSavedNotice(
          mode === 'toggle'
            ? data.settings.autoReplyEnabled
              ? isZh
                ? '已开启自动回复聊天'
                : 'Auto-reply enabled'
              : isZh
                ? '已进入休息模式，暂停全部自动回复'
                : 'Rest mode active — auto-reply paused'
            : isZh
              ? '回复节奏与条数限制已保存并实时生效'
              : 'Reply pacing & limits saved'
        );
        window.setTimeout(() => setSavedNotice(''), 3200);
      }
    } finally {
      if (mode === 'toggle') setToggling(false);
      else setSaving(false);
    }
  };

  const handleToggleMaster = () => {
    void persist({ autoReplyEnabled: !settings.autoReplyEnabled }, 'toggle');
  };

  const handleSaveNumbers = (e: React.FormEvent) => {
    e.preventDefault();
    const safeMin = Math.max(5, Math.min(600, Math.round(Number(minDelaySec) || 30)));
    const safeMax = Math.max(safeMin, Math.min(900, Math.round(Number(maxDelaySec) || safeMin + 20)));
    const safePerMin = Math.max(1, Math.min(30, Math.round(Number(maxPerMin) || 2)));
    const safePerSess = Math.max(0, Math.min(200, Math.round(Number(maxPerSession) || 0)));
    setMinDelaySec(safeMin);
    setMaxDelaySec(safeMax);
    setMaxPerMin(safePerMin);
    setMaxPerSession(safePerSess);
    void persist(
      {
        minDelaySec: safeMin,
        maxDelaySec: safeMax,
        maxRepliesPerMinute: safePerMin,
        maxRepliesPerSession: safePerSess,
      },
      'save'
    );
  };

  const isEnabled = settings.autoReplyEnabled;

  return (
    <div
      className={`rounded-2xl border bg-white transition-colors ${
        isEnabled ? 'border-[#E6E1D8]' : 'border-[#FECACA] bg-[#FFFBFB]'
      }`}
    >
      {/* Top Bar: Rest-Mode Switch + Live Summary */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isEnabled ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF2F2] text-[#B91C1C]'
            }`}
          >
            {isEnabled ? <PlayCircle className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[13.5px] font-semibold text-[#171614]">
                {isZh
                  ? isEnabled
                    ? '自动回复聊天：已开启'
                    : '休息时间：自动回复已关闭'
                  : isEnabled
                    ? 'Auto-Reply Chat: Active'
                    : 'Rest Mode: Auto-Reply Paused'}
              </span>
              <span className="text-[11.5px] text-[#7A746C] font-mono-tabular">
                {isZh
                  ? `延迟 ${settings.minDelaySec}–${settings.maxDelaySec}秒 · 最多 ${settings.maxRepliesPerMinute}条/分 · ${
                      settings.maxRepliesPerSession > 0 ? `${settings.maxRepliesPerSession}条/次` : '不限次'
                    }`
                  : `${settings.minDelaySec}–${settings.maxDelaySec}s delay · max ${settings.maxRepliesPerMinute}/min · ${
                      settings.maxRepliesPerSession > 0 ? `${settings.maxRepliesPerSession}/session` : 'unlimited'
                    }`}
              </span>
            </div>
            <p className="text-[11.5px] text-[#7A746C] truncate">
              {isEnabled
                ? isZh
                  ? '拒绝秒回，按真实生活节奏随机等待后回复；休息时可随时一键关闭。'
                  : 'Never replies instantly — waits naturally before replying. Pause anytime for rest hours.'
                : isZh
                  ? '客户消息仍会正常进入独立聊天窗，不会自动回复，您上线后可人工回复。'
                  : 'Customer messages still arrive in each companion inbox; no automatic replies will be sent.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleMaster}
            className={`h-9 px-3.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isEnabled
                ? 'bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]'
                : 'bg-[#059669] hover:bg-[#047857] text-white'
            }`}
          >
            {toggling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Power className="w-3.5 h-3.5" />
            )}
            <span>
              {isEnabled
                ? isZh
                  ? '休息 · 关闭自动回复'
                  : 'Rest · Pause Auto-Reply'
                : isZh
                  ? '开启自动回复聊天'
                  : 'Enable Auto-Reply'}
            </span>
          </button>

          {compact && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="h-9 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#8A7452] text-[12px] font-semibold text-[#171614] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#8A7452]" />
              <span>{expanded ? (isZh ? '收起参数' : 'Hide') : isZh ? '调速与条数' : 'Pace & Limits'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Detailed Controls */}
      {expanded && (
        <form
          onSubmit={handleSaveNumbers}
          className="px-4 pb-4 pt-3 border-t border-[#EFECE6] space-y-3"
        >
          {/* Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-medium text-[#7A746C] inline-flex items-center gap-1 mr-1">
              <Clock3 className="w-3.5 h-3.5 text-[#8A7452]" />
              {isZh ? '快捷生活节奏：' : 'Quick presets:'}
            </span>
            {PACE_PRESETS.map((p) => {
              const active = minDelaySec === p.min && maxDelaySec === p.max;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setMinDelaySec(p.min);
                    setMaxDelaySec(p.max);
                  }}
                  className={`h-7 px-2.5 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#171614] text-white border-[#171614]'
                      : 'bg-[#F8F7F4] text-[#4D4943] border-[#E6E1D8] hover:border-[#8A7452]'
                  }`}
                >
                  {isZh ? p.labelZh : p.labelEn}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium text-[#4D4943]">
                {isZh ? '最短等待回复（秒）' : 'Min Reply Delay (sec)'}
              </span>
              <input
                type="number"
                min={5}
                max={600}
                value={minDelaySec}
                onChange={(e) => setMinDelaySec(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl bg-[#F8F7F4] border border-[#D7D1C6] text-[13px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#8A7452]"
              />
              <span className="block text-[10.5px] text-[#7A746C]">
                {isZh ? '建议 ≥ 30 秒，拒绝秒回' : 'Recommended ≥ 30s'}
              </span>
            </label>

            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium text-[#4D4943]">
                {isZh ? '最长等待回复（秒）' : 'Max Reply Delay (sec)'}
              </span>
              <input
                type="number"
                min={minDelaySec}
                max={900}
                value={maxDelaySec}
                onChange={(e) => setMaxDelaySec(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl bg-[#F8F7F4] border border-[#D7D1C6] text-[13px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#8A7452]"
              />
              <span className="block text-[10.5px] text-[#7A746C]">
                {isZh ? '在最短~最长之间随机停顿' : 'Randomized between min & max'}
              </span>
            </label>

            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium text-[#4D4943]">
                {isZh ? '每分钟最多回复（条）' : 'Max Replies / Min'}
              </span>
              <input
                type="number"
                min={1}
                max={30}
                value={maxPerMin}
                onChange={(e) => setMaxPerMin(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl bg-[#F8F7F4] border border-[#D7D1C6] text-[13px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#8A7452]"
              />
              <span className="block text-[10.5px] text-[#7A746C]">
                {isZh ? '防止高频连续自动刷屏' : 'Prevents rapid automated bursts'}
              </span>
            </label>

            <label className="block space-y-1">
              <span className="text-[11.5px] font-medium text-[#4D4943]">
                {isZh ? '单次会话最多回复（条）' : 'Max Replies / Session'}
              </span>
              <input
                type="number"
                min={0}
                max={200}
                value={maxPerSession}
                onChange={(e) => setMaxPerSession(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl bg-[#F8F7F4] border border-[#D7D1C6] text-[13px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#8A7452]"
              />
              <span className="block text-[10.5px] text-[#7A746C]">
                {isZh ? '达上限后暂停，0 表示不限' : '0 = unlimited per thread'}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11.5px] text-[#059669] font-medium inline-flex items-center gap-1 min-h-[18px]">
              {savedNotice && (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{savedNotice}</span>
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-xl bg-[#171614] hover:bg-[#2A2825] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isZh ? '保存回复速度与限制' : 'Save Pace & Limits'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
