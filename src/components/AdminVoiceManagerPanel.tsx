import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { Lang } from '../catalog/i18n';
import type {
  CompanionOverridesMap,
  CompanionPhotoOverride,
  VoicePackRecord,
} from '../types';

export interface BuiltinVoiceOption {
  id: string;
  labelZh: string;
  labelEn: string;
}

export const DEFAULT_BUILTIN_VOICES: BuiltinVoiceOption[] = [
  { id: 'Sulafat', labelZh: 'Sulafat · 温润微哑 (Vivian)', labelEn: 'Sulafat · Warm Slightly Husky' },
  { id: 'Aoede', labelZh: 'Aoede · 爽朗轻熟 (Serena)', labelEn: 'Aoede · Bright Breezy Mature' },
  { id: 'Vindemiatrix', labelZh: 'Vindemiatrix · 低柔御姐 (Diana)', labelEn: 'Vindemiatrix · Velvety Calm' },
  { id: 'Despina', labelZh: 'Despina · 干脆灵动 (Michelle)', labelEn: 'Despina · Crisp Expressive' },
  { id: 'Leda', labelZh: 'Leda · 居家柔和 (Grace)', labelEn: 'Leda · Soft Relaxed' },
  { id: 'Kore', labelZh: 'Kore · 饱满磁性 (Sophia)', labelEn: 'Kore · Rich Magnetic' },
  { id: 'Zephyr', labelZh: 'Zephyr · 慵懒轻软 (Natalie)', labelEn: 'Zephyr · Soft Playful' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed reading audio file'));
    reader.readAsDataURL(file);
  });
}

function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (sec: number) => {
      URL.revokeObjectURL(url);
      resolve(sec);
    };
    audio.onloadedmetadata = () => {
      const d = Number.isFinite(audio.duration) ? Math.max(1, Math.round(audio.duration)) : 4;
      done(d);
    };
    audio.onerror = () => done(4);
    audio.src = url;
  });
}

interface AdminVoiceManagerPanelProps {
  token: string;
  lang: Lang;
  voicePacks: VoicePackRecord[];
  onVoicePacksChanged: (packs: VoicePackRecord[], overrides?: CompanionOverridesMap) => void;
  onAuthExpired: () => void;
}

export function AdminVoiceManagerPanel({
  token,
  lang,
  voicePacks,
  onVoicePacksChanged,
  onAuthExpired,
}: AdminVoiceManagerPanelProps) {
  const isZh = lang === 'zh';
  const [packName, setPackName] = useState('');
  const [packDesc, setPackDesc] = useState('');
  const [creatingPack, setCreatingPack] = useState(false);
  const [uploadingPackId, setUploadingPackId] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [playingClipUrl, setPlayingClipUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const togglePlayClip = useCallback((url: string) => {
    if (playingClipUrl === url) {
      audioRef.current?.pause();
      setPlayingClipUrl(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingClipUrl(url);
    audio.onended = () => setPlayingClipUrl(null);
    audio.onerror = () => setPlayingClipUrl(null);
    void audio.play().catch(() => setPlayingClipUrl(null));
  }, [playingClipUrl]);

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = packName.trim();
    if (!cleanName || creatingPack) return;
    setCreatingPack(true);
    setFeedback('');
    try {
      const res = await fetch('/api/admin/voice-packs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: cleanName,
          description: packDesc.trim(),
          mode: 'clips',
        }),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { voicePacks?: VoicePackRecord[]; error?: string };
      if (!res.ok || !data.voicePacks) {
        setFeedback(data.error || (isZh ? '创建语音包失败' : 'Failed to create voice pack'));
        return;
      }
      onVoicePacksChanged(data.voicePacks);
      setPackName('');
      setPackDesc('');
      setFeedback(
        isZh
          ? `已创建语音包「${cleanName}」，现在可以上传克隆音频文件了。`
          : `Created voice pack "${cleanName}". Upload audio clips below.`
      );
    } catch {
      setFeedback(isZh ? '网络异常，请重试' : 'Network error');
    } finally {
      setCreatingPack(false);
    }
  };

  const handleUploadClips = async (packId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPackId(packId);
    setFeedback('');
    let uploadedCount = 0;
    let latestPacks: VoicePackRecord[] | null = null;
    try {
      for (const file of Array.from(files).slice(0, 15)) {
        const [dataUrl, durationSec] = await Promise.all([
          readFileAsDataUrl(file),
          probeAudioDuration(file),
        ]);
        const label = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
        const res = await fetch(`/api/admin/voice-packs/${encodeURIComponent(packId)}/clips`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            dataUrl,
            label,
            tags: label,
            durationSec,
          }),
        });
        if (res.status === 401) {
          onAuthExpired();
          return;
        }
        const data = (await res.json()) as { voicePacks?: VoicePackRecord[]; error?: string };
        if (res.ok && data.voicePacks) {
          latestPacks = data.voicePacks;
          uploadedCount += 1;
        } else if (data.error) {
          setFeedback(data.error);
        }
      }
      if (latestPacks) {
        onVoicePacksChanged(latestPacks);
      }
      if (uploadedCount > 0) {
        setFeedback(
          isZh
            ? `已成功上传 ${uploadedCount} 条语音，下方可直接切换绑定给任意人物。`
            : `Uploaded ${uploadedCount} clip(s). Assign this pack to any companion below.`
        );
      }
    } catch {
      setFeedback(isZh ? '音频上传失败，请检查文件格式（支持 MP3/WAV/M4A/OGG）' : 'Upload failed');
    } finally {
      setUploadingPackId(null);
    }
  };

  const handleDeleteClip = async (packId: string, clipId: string) => {
    setDeletingKey(`${packId}-${clipId}`);
    try {
      const res = await fetch(
        `/api/admin/voice-packs/${encodeURIComponent(packId)}/clips/${encodeURIComponent(clipId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { voicePacks?: VoicePackRecord[] };
      if (res.ok && data.voicePacks) {
        onVoicePacksChanged(data.voicePacks);
      }
    } finally {
      setDeletingKey(null);
    }
  };

  const handleDeletePack = async (packId: string) => {
    setDeletingKey(packId);
    try {
      const res = await fetch(`/api/admin/voice-packs/${encodeURIComponent(packId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as {
        voicePacks?: VoicePackRecord[];
        overrides?: CompanionOverridesMap;
      };
      if (res.ok && data.voicePacks) {
        onVoicePacksChanged(data.voicePacks, data.overrides);
      }
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E1D8] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#8A7452]">
            <Mic className="w-3.5 h-3.5" />
            <span>{isZh ? '人物语音包与声音切换中心' : 'CLONED VOICE PACK STUDIO'}</span>
          </div>
          <h4 className="mt-0.5 text-[15.5px] font-semibold text-[#171614]">
            {isZh ? '上传自定义克隆语音包 · 一键切换任意人物声音' : 'Upload Cloned Voice Packs & Switch Voices'}
          </h4>
          <p className="text-[12.5px] text-[#5C564E] mt-0.5">
            {isZh
              ? '创建语音包并批量上传 MP3 / WAV / M4A / OGG 克隆音频（文件名可用场景命名，如「打招呼」「晚安」「撒娇」），然后在下方人物卡片里一键切换即可立即生效。'
              : 'Create a voice pack, upload MP3/WAV/M4A/OGG cloned clips, and assign any voice pack or built-in timbre to each companion below.'}
          </p>
        </div>
        {feedback && (
          <span className="px-3 py-1.5 rounded-xl bg-[#D1FAE5] text-[#065F46] text-[12px] font-semibold">
            {feedback}
          </span>
        )}
      </div>

      {/* Create New Voice Pack Form */}
      <form onSubmit={handleCreatePack} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={packName}
          onChange={(e) => setPackName(e.target.value)}
          placeholder={isZh ? '新建语音包名称（如：温柔熟女1号、上海御姐音）' : 'New voice pack name (e.g. Warm Velvet #1)'}
          className="sm:col-span-5 h-10 px-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] text-[13px] text-[#171614] focus:outline-none focus:border-[#8A7452]"
        />
        <input
          type="text"
          value={packDesc}
          onChange={(e) => setPackDesc(e.target.value)}
          placeholder={isZh ? '备注风格（选填，如：微哑慢语速、适合晚间聊天）' : 'Style note (optional)'}
          className="sm:col-span-4 h-10 px-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] text-[13px] text-[#171614] focus:outline-none focus:border-[#8A7452]"
        />
        <button
          type="submit"
          disabled={!packName.trim() || creatingPack}
          className="sm:col-span-3 h-10 px-4 rounded-xl bg-[#171614] hover:bg-[#2E2C28] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {creatingPack ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 text-[#E5D4B3]" />}
          <span>{isZh ? '创建语音包' : 'Create Pack'}</span>
        </button>
      </form>

      {/* Existing Voice Packs Grid */}
      {voicePacks.length === 0 ? (
        <div className="px-4 py-3.5 rounded-xl bg-[#F8F7F4] border border-dashed border-[#D7D1C6] text-[12.5px] text-[#6B645A]">
          {isZh
            ? '暂无自定义语音包。上方输入名称创建后，即可批量上传你们克隆好的语音包音频；未绑定语音包的人物也可直接在下方切换内置 7 种熟女音色。'
            : 'No custom voice packs yet. Create one above to upload cloned audio clips, or switch built-in voices directly on each companion card below.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {voicePacks.map((pack) => {
            const isUploading = uploadingPackId === pack.id;
            return (
              <div
                key={pack.id}
                className="p-3.5 rounded-xl bg-[#F8F7F4] border border-[#E6E1D8] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#171614] truncate">
                        {pack.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#171614] text-[#E5D4B3] text-[10.5px] font-semibold shrink-0">
                        {isZh ? `${pack.clips.length} 条音频` : `${pack.clips.length} clips`}
                      </span>
                    </div>
                    {pack.description && (
                      <p className="text-[11.5px] text-[#6B645A] mt-0.5 truncate">{pack.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="h-8 px-2.5 rounded-lg bg-[#171614] hover:bg-[#2E2C28] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                      {isUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-[#E5D4B3]" />
                      )}
                      <span>{isZh ? '上传音频' : 'Upload'}</span>
                      <input
                        type="file"
                        multiple
                        accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac"
                        className="hidden"
                        onChange={(e) => {
                          const fl = e.target.files;
                          void handleUploadClips(pack.id, fl).then(() => {
                            e.target.value = '';
                          });
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={deletingKey === pack.id}
                      onClick={() => void handleDeletePack(pack.id)}
                      title={isZh ? '删除语音包' : 'Delete voice pack'}
                      className="h-8 w-8 rounded-lg border border-[#E6E1D8] bg-white hover:border-[#B3402F] hover:text-[#B3402F] text-[#7C766D] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {pack.clips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#E6E1D8]/80">
                    {pack.clips.map((clip) => {
                      const isPlaying = playingClipUrl === clip.url;
                      return (
                        <div
                          key={clip.id}
                          className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-lg bg-white border border-[#E6E1D8] text-[11.5px] text-[#171614]"
                        >
                          <button
                            type="button"
                            onClick={() => togglePlayClip(clip.url)}
                            className={`w-6 h-6 rounded-md inline-flex items-center justify-center cursor-pointer ${
                              isPlaying
                                ? 'bg-[#059669] text-white'
                                : 'bg-[#F4EFE6] text-[#171614] hover:bg-[#171614] hover:text-white'
                            }`}
                          >
                            {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          </button>
                          <span className="max-w-[120px] truncate font-medium">{clip.label}</span>
                          <span className="text-[10.5px] font-mono-tabular text-[#8A7452]">
                            {clip.durationSec}s
                          </span>
                          <button
                            type="button"
                            disabled={deletingKey === `${pack.id}-${clip.id}`}
                            onClick={() => void handleDeleteClip(pack.id, clip.id)}
                            className="w-5 h-5 rounded text-[#9A9389] hover:text-[#B3402F] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CompanionVoiceSelectorProps {
  profileId: string;
  profileName: string;
  lang: Lang;
  token: string;
  override?: CompanionPhotoOverride;
  voicePacks: VoicePackRecord[];
  builtinVoices: BuiltinVoiceOption[];
  onOverridesUpdated: (next: CompanionOverridesMap) => void;
  onAuthExpired: () => void;
}

export function CompanionVoiceSelector({
  profileId,
  profileName,
  lang,
  token,
  override,
  voicePacks,
  builtinVoices,
  onOverridesUpdated,
  onAuthExpired,
}: CompanionVoiceSelectorProps) {
  const isZh = lang === 'zh';
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const currentSelectValue =
    override?.voiceMode === 'voice_pack' && override.voicePackId
      ? `pack:${override.voicePackId}`
      : override?.voiceMode === 'gemini' && override.geminiVoice
        ? `gemini:${override.geminiVoice}`
        : 'default';

  const handleVoiceChange = async (value: string) => {
    setSaving(true);
    try {
      let body: Record<string, unknown> = { voiceMode: 'default' };
      if (value.startsWith('pack:')) {
        body = { voiceMode: 'voice_pack', voicePackId: value.slice(5) };
      } else if (value.startsWith('gemini:')) {
        body = { voiceMode: 'gemini', geminiVoice: value.slice(7) };
      }
      const res = await fetch(`/api/admin/companions/${encodeURIComponent(profileId)}/voice`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { overrides?: CompanionOverridesMap };
      if (res.ok && data.overrides) {
        onOverridesUpdated(data.overrides);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTestVoice = async () => {
    if (playing) {
      audioRef.current?.pause();
      setPlaying(false);
      return;
    }
    setTesting(true);
    try {
      const sampleText = isZh
        ? `你好呀，我是${profileName}，刚才正泡着茶呢，你今晚有空聊会儿吗？`
        : `Hi there, it's ${profileName}. Just having a quiet cup of tea—how is your evening going?`;
      const res = await fetch('/api/companion-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleText,
          lang: isZh ? 'zh' : 'en',
          profileId,
          profileName,
          mood: 'warm',
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) return;
      audioRef.current?.pause();
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      setPlaying(true);
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      void audio.play().catch(() => setPlaying(false));
    } finally {
      setTesting(false);
    }
  };

  const boundPack =
    override?.voiceMode === 'voice_pack' && override.voicePackId
      ? voicePacks.find((vp) => vp.id === override.voicePackId)
      : undefined;

  return (
    <div className="pt-2.5 border-t border-[#EFECE6] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#8A7452] inline-flex items-center gap-1">
          <Volume2 className="w-3.5 h-3.5" />
          <span>{isZh ? '人物语音切换' : 'Voice Assignment'}</span>
        </span>
        {boundPack ? (
          <span className="px-1.5 py-0.5 rounded bg-[#D1FAE5] text-[#065F46] text-[10px] font-semibold truncate max-w-[140px]">
            {boundPack.name}
          </span>
        ) : override?.voiceMode === 'gemini' && override.geminiVoice ? (
          <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold">
            {override.geminiVoice}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={currentSelectValue}
          disabled={saving}
          onChange={(e) => void handleVoiceChange(e.target.value)}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#F8F7F4] border border-[#D7D1C6] text-[12px] font-medium text-[#171614] focus:outline-none focus:border-[#8A7452] cursor-pointer"
        >
          <option value="default">
            {isZh ? '默认专属熟女声线' : 'Default Mature Persona'}
          </option>
          {voicePacks.length > 0 && (
            <optgroup label={isZh ? '── 自定义克隆语音包 ──' : '── Custom Voice Packs ──'}>
              {voicePacks.map((vp) => (
                <option key={vp.id} value={`pack:${vp.id}`}>
                  🎙️ {vp.name} ({vp.clips.length} {isZh ? '条' : 'clips'})
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={isZh ? '── 内置 AI 熟女音色 ──' : '── Built-in AI Voices ──'}>
            {builtinVoices.map((v) => (
              <option key={v.id} value={`gemini:${v.id}`}>
                {isZh ? v.labelZh : v.labelEn}
              </option>
            ))}
          </optgroup>
        </select>

        <button
          type="button"
          disabled={testing || saving}
          onClick={() => void handleTestVoice()}
          title={isZh ? '试听当前声音' : 'Test active voice'}
          className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
            playing
              ? 'bg-[#059669] border-[#059669] text-white'
              : 'bg-white border-[#D7D1C6] text-[#171614] hover:border-[#171614]'
          }`}
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : playing ? (
            <Square className="w-3 h-3" />
          ) : (
            <Play className="w-3 h-3" />
          )}
          <span>{isZh ? (playing ? '停止' : '试听') : playing ? 'Stop' : 'Test'}</span>
        </button>
      </div>
    </div>
  );
}
