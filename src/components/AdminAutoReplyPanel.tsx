import { useEffect, useState } from 'react';
import {
  Check,
  Clock3,
  Loader2,
  Mic,
  Moon,
  PlayCircle,
  Power,
  SlidersHorizontal,
} from 'lucide-react';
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
  { id: 'active', labelZh: '8–12秒 · 活跃', labelEn: '8–12s · Active', min: 8, max: 12 },
];

const VOICE_RATIO_PRESETS = [
  { id: 'default23', labelZh: '每5句 2–3 句语音（默认）', labelEn: '2–3 / 5 msgs (Default)', enabled: true, firstTurn: 2, min: 2, max: 3 },
  { id: 'light12', labelZh: '每5句 1–2 句语音', labelEn: '1–2 / 5 msgs', enabled: true, firstTurn: 2, min: 1, max: 2 },
  { id: 'rich34', labelZh: '每5句 3–4 句语音', labelEn: '3–4 / 5 msgs', enabled: true, firstTurn: 2, min: 3, max: 4 },
  { id: 'textonly', labelZh: '全部纯文字', labelEn: 'Text Only', enabled: false, firstTurn: 2, min: 0, max: 0 },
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
  const [voiceChatEnabled, setVoiceChatEnabled] = useState(settings.voiceChatEnabled ?? true);
  const [voiceFirstTurn, setVoiceFirstTurn] = useState(settings.voiceFirstTurn ?? 2);
  const [voiceMinPerFive, setVoiceMinPerFive] = useState(settings.voiceMinPerFive ?? 2);
  const [voiceMaxPerFive, setVoiceMaxPerFive] = useState(settings.voiceMaxPerFive ?? 3);
  const [replyVoiceOnUserVoice, setReplyVoiceOnUserVoice] = useState(
    settings.replyVoiceOnUserVoice ?? true
  );
  const [expanded, setExpanded] = useState(!compact);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setMinDelaySec(settings.minDelaySec);
    setMaxDelaySec(settings.maxDelaySec);
    setMaxPerMin(settings.maxRepliesPerMinute);
    setMaxPerSession(settings.maxRepliesPerSession);
    setVoiceChatEnabled(settings.voiceChatEnabled ?? true);
    setVoiceFirstTurn(settings.voiceFirstTurn ?? 2);
    setVoiceMinPerFive(settings.voiceMinPerFive ?? 2);
    setVoiceMaxPerFive(settings.voiceMaxPerFive ?? 3);
    setReplyVoiceOnUserVoice(settings.replyVoiceOnUserVoice ?? true);
  }, [
    settings.minDelaySec,
    settings.maxDelaySec,
    settings.maxRepliesPerMinute,
    settings.maxRepliesPerSession,
    settings.voiceChatEnabled,
    settings.voiceFirstTurn,
    settings.voiceMinPerFive,
    settings.voiceMaxPerFive,
    settings.replyVoiceOnUserVoice,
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
              ? '回复节奏与语音频率设置已保存并实时生效'
              : 'Reply pacing & voice chat settings saved'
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
    const safeMin = Math.max(5, Math.min(600, Math.round(Number(minDelaySec) || 8)));
    const safeMax = Math.max(safeMin, Math.min(900, Math.round(Number(maxDelaySec) || safeMin + 4)));
    const safePerMin = Math.max(1, Math.min(30, Math.round(Number(maxPerMin) || 6)));
    const safePerSess = Math.max(0, Math.min(200, Math.round(Number(maxPerSession) || 0)));
    const safeVoiceFirst = Math.max(1, Math.min(5, Math.round(Number(voiceFirstTurn) || 2)));
    const safeVoiceMin = voiceChatEnabled
      ? Math.max(0, Math.min(5, Math.round(Number(voiceMinPerFive) || 0)))
      : 0;
    const safeVoiceMax = voiceChatEnabled
      ? Math.max(safeVoiceMin, Math.min(5, Math.round(Number(voiceMaxPerFive) || safeVoiceMin)))
      : 0;
    setMinDelaySec(safeMin);
    setMaxDelaySec(safeMax);
    setMaxPerMin(safePerMin);
    setMaxPerSession(safePerSess);
    setVoiceFirstTurn(safeVoiceFirst);
    setVoiceMinPerFive(safeVoiceMin);
    setVoiceMaxPerFive(safeVoiceMax);
    void persist(
      {
        minDelaySec: safeMin,
        maxDelaySec: safeMax,
        maxRepliesPerMinute: safePerMin,
        maxRepliesPerSession: safePerSess,
        voiceChatEnabled,
        voiceFirstTurn: safeVoiceFirst,
        voiceMinPerFive: safeVoiceMin,
        voiceMaxPerFive: safeVoiceMax,
        replyVoiceOnUserVoice,
      },
      'save'
    );
  };

  const isEnabled = settings.autoReplyEnabled;
  const liveVoiceOn = settings.voiceChatEnabled ?? true;
  const liveVoiceMin = settings.voiceMinPerFive ?? 2;
  const liveVoiceMax = settings.voiceMaxPerFive ?? 3;
  const liveVoiceFirst = settings.voiceFirstTurn ?? 2;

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
                    ? '自动回复 & 语音聊天：已开启'
                    : '休息时间：自动回复已关闭'
                  : isEnabled
                    ? 'Auto-Reply & Voice Chat: Active'
                    : 'Rest Mode: Auto-Reply Paused'}
              </span>
              <span className="text-[11.5px] text-[#7A746C] font-mono-tabular">
                {isZh
                  ? `延迟 ${settings.minDelaySec}–${settings.maxDelaySec}秒 · ${
                      liveVoiceOn
                        ? `第${liveVoiceFirst}句发语音 · 每5句 ${liveVoiceMin}–${liveVoiceMax} 句语音`
                        : '语音已关'
                    }`
                  : `${settings.minDelaySec}–${settings.maxDelaySec}s · ${
                      liveVoiceOn
                        ? `Voice turn ${liveVoiceFirst} · ${liveVoiceMin}–${liveVoiceMax}/5 msgs`
                        : 'Voice off'
                    }`}
              </span>
            </div>
            <p className="text-[11.5px] text-[#7A746C] truncate">
              {isEnabled
                ? isZh
                  ? '用户发语音对方也会回语音；可随时在此调整每 5 句语音条数与回复节奏。'
                  : 'Replies naturally with voice when users send voice; adjust voice cadence & speed here.'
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
              <span>{expanded ? (isZh ? '收起参数' : 'Hide') : isZh ? '语音与节奏设置' : 'Voice & Pace'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Detailed Controls */}
      {expanded && (
        <form
          onSubmit={handleSaveNumbers}
          className="px-4 pb-4 pt-3 border-t border-[#EFECE6] space-y-3.5"
        >
          {/* Voice Chat Settings Block */}
          <div className="p-3.5 rounded-xl bg-[#F4FBF7] border border-[#B7E6D0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#059669]" />
                <span className="text-[12.5px] font-semibold text-[#065F46]">
                  {isZh ? '语音聊天回复设置（全站人物默认同步）' : 'Voice Chat Reply Settings'}
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#065F46] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={voiceChatEnabled}
                  onChange={(e) => setVoiceChatEnabled(e.target.checked)}
                  className="rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
                />
                <span>{isZh ? '开启语音回复' : 'Enable Voice Replies'}</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {VOICE_RATIO_PRESETS.map((vp) => {
                const active =
                  voiceChatEnabled === vp.enabled &&
                  (!vp.enabled ||
                    (voiceMinPerFive === vp.min &&
                      voiceMaxPerFive === vp.max &&
                      voiceFirstTurn === vp.firstTurn));
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => {
                      setVoiceChatEnabled(vp.enabled);
                      setVoiceFirstTurn(vp.firstTurn);
                      setVoiceMinPerFive(vp.min);
                      setVoiceMaxPerFive(vp.max);
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#059669] text-white border-[#059669]'
                        : 'bg-white text-[#065F46] border-[#B7E6D0] hover:border-[#059669]'
                    }`}
                  >
                    {isZh ? vp.labelZh : vp.labelEn}
                  </button>
                );
              })}
            </div>

            {voiceChatEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#065F46]">
                    {isZh ? '第几句首次发语音' : 'First Voice on Turn'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={voiceFirstTurn}
                    onChange={(e) => setVoiceFirstTurn(Number(e.target.value))}
                    className="w-full h-8.5 px-3 rounded-lg bg-white border border-[#A7F3D0] text-[12.5px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#065F46]">
                    {isZh ? '每 5 句最少语音数' : 'Min Voices / 5 Msgs'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={voiceMinPerFive}
                    onChange={(e) => setVoiceMinPerFive(Number(e.target.value))}
                    className="w-full h-8.5 px-3 rounded-lg bg-white border border-[#A7F3D0] text-[12.5px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#065F46]">
                    {isZh ? '每 5 句最多语音数' : 'Max Voices / 5 Msgs'}
                  </span>
                  <input
                    type="number"
                    min={voiceMinPerFive}
                    max={5}
                    value={voiceMaxPerFive}
                    onChange={(e) => setVoiceMaxPerFive(Number(e.target.value))}
                    className="w-full h-8.5 px-3 rounded-lg bg-white border border-[#A7F3D0] text-[12.5px] font-mono-tabular font-semibold text-[#171614] focus:outline-none focus:border-[#059669]"
                  />
                </label>
              </div>
            )}

            {voiceChatEnabled && (
              <label className="inline-flex items-center gap-2 text-[11.5px] text-[#065F46] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replyVoiceOnUserVoice}
                  onChange={(e) => setReplyVoiceOnUserVoice(e.target.checked)}
                  className="rounded border-[#059669] text-[#059669] focus:ring-[#059669]"
                />
                <span>
                  {isZh
                    ? '用户端发送语音条时，人物直接用语音回复'
                    : 'Always reply with voice when user sends a voice note'}
                </span>
              </label>
            )}
          </div>

          {/* Pace Presets */}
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
                {isZh ? '建议 ≥ 8 秒，像真人打字' : 'Natural human pause'}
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
              <span>{isZh ? '保存语音与回复设置' : 'Save Voice & Pace Settings'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
