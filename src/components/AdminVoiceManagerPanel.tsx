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

export interface CloneAccountVoiceOption {
  id: string;
  name: string;
  category?: string;
  accent?: string;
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
  cloneAccountVoices?: CloneAccountVoiceOption[];
  onVoicePacksChanged: (packs: VoicePackRecord[], overrides?: CompanionOverridesMap) => void;
  onAuthExpired: () => void;
}

export function AdminVoiceManagerPanel({
  token,
  lang,
  voicePacks,
  cloneAccountVoices = [],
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
  const [cloneStatus, setCloneStatus] = useState<{
    active: boolean;
    provider: string | null;
    envConfigured: boolean;
  } | null>(null);
  const [cloneVoicesError, setCloneVoicesError] = useState<string>('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/voice-packs', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.cloneEngineStatus) {
          setCloneStatus(data.cloneEngineStatus);
        }
      })
      .catch(() => undefined);
    fetch('/api/admin/clone-voices', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.error) {
          setCloneVoicesError(String(data.error));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, [token]);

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

      {/* Live Voice Cloning Engine Status */}
      <div
        className={`px-3.5 py-2.5 rounded-xl border text-[12px] leading-relaxed ${
          cloneStatus?.active
            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
            : 'bg-[#FAF7F0] border-[#E6DDC8] text-[#5C5346]'
        }`}
      >
        {cloneStatus?.active ? (
          <span>
            <strong>
              {isZh
                ? `1:1 真实声纹克隆已激活（${
                    cloneStatus.provider === 'fish_audio'
                      ? 'Fish Audio'
                      : cloneStatus.provider === 'elevenlabs'
                        ? 'ElevenLabs'
                        : cloneStatus.provider
                  }${cloneAccountVoices.length > 0 ? ` · 已同步账号内 ${cloneAccountVoices.length} 个声音` : ''}）`
                : `1:1 Voice Cloning Active (${cloneStatus.provider}${
                    cloneAccountVoices.length > 0 ? ` · ${cloneAccountVoices.length} account voices synced` : ''
                  })`}
            </strong>
            {cloneVoicesError ? (
              <span className="block mt-1 text-[#B91C1C] font-medium">
                {isZh ? `账号连接提示：${cloneVoicesError}` : `Account notice: ${cloneVoicesError}`}
              </span>
            ) : isZh ? (
              ' — 系统会自动克隆上传的两段参考母带，并在下方每张人物卡下拉框直接同步您账号里的所有声音（若欠费或额度耗尽会自动静默转纯文字，绝不突兀切回 AI 声）。'
            ) : (
              ' — Reference masters auto-clone and all your paid account voices appear in each companion dropdown below.'
            )}
          </span>
        ) : (
          <span>
            <strong>
              {isZh
                ? '当前为动态声线高仿真模式（已保留两段英语女声母带供一键克隆）'
                : 'Dynamic Acoustic-Match Mode (Reference Masters Ready for 1:1 Cloning)'}
            </strong>
            {isZh
              ? ' — 谷歌 Gemini 接口本身不支持直接读取音频做 1:1 声纹克隆，因此当前会按这两段参考音频的音色、气声与微口音动态朗读每条回复。如需 100% 真人 1:1 声纹克隆，只需在 Railway 环境变量中添加 FISH_API_KEY（推荐）或 ELEVENLABS_API_KEY，重启后即自动克隆这两段音频母带。'
              : ' — Add FISH_API_KEY (recommended) or ELEVENLABS_API_KEY in your server environment variables to automatically activate 1:1 waveform voice cloning using the uploaded reference masters.'}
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
  cloneAccountVoices?: CloneAccountVoiceOption[];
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
  cloneAccountVoices = [],
  onOverridesUpdated,
  onAuthExpired,
}: CompanionVoiceSelectorProps) {
  const isZh = lang === 'zh';
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [previewPreset, setPreviewPreset] = useState<string>('smiling');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const currentSelectValue =
    override?.voiceMode === 'clone_api' && override.externalVoiceId
      ? `clone:${override.externalVoiceId}`
      : override?.voiceMode === 'voice_pack' && override.voicePackId
        ? `pack:${override.voicePackId}`
        : override?.voiceMode === 'gemini' && override.geminiVoice
          ? `gemini:${override.geminiVoice}`
          : 'default';

  const handleVoiceChange = async (value: string) => {
    setSaving(true);
    try {
      let body: Record<string, unknown> = { voiceMode: 'default' };
      if (value.startsWith('clone:')) {
        body = { voiceMode: 'clone_api', externalVoiceId: value.slice(6) };
      } else if (value.startsWith('pack:')) {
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
      const presetSamples: Record<
        string,
        { lang: string; mouthCue: string; mood: string; text: string }
      > = {
        smiling: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'smiling',
          mood: 'warm',
          text: isZh
            ? `嗨，我是${profileName}……刚才正泡着茶呢，你今晚有空聊会儿吗？`
            : `Hi... I'm ${profileName}, just making some tea, you know... how is your day?`,
        },
        exhale: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'exhale',
          mood: 'relaxed',
          text: isZh
            ? `呼……今天终于忙完坐下来了，不过说真的，还是有点想找人随便聊聊。`
            : `Finally finished work... actually, I'm just sitting on the sofa now, feels so nice.`,
        },
        happy: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'happy',
          mood: 'happy',
          text: isZh
            ? `哈哈你太会说话了吧，听你这么一讲，我心情一下就好起来了。`
            : `Haha, you are so funny... honestly, that really made my day, you know?`,
        },
        speechless_laugh: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'speechless_laugh',
          mood: 'amused',
          text: isZh
            ? `行吧……你这话说的，我都不知道该怎么接你了，真服了你。`
            : `Wait... really? Haha, I don't even know how to say... you are too much.`,
        },
        enthusiastic: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'enthusiastic',
          mood: 'excited',
          text: isZh
            ? `真的吗？那太巧了！我最近正好也在找那家店，回头你一定得带我去试试。`
            : `Oh really? That's so nice! Wait... I actually want to go there too, maybe we can go together?`,
        },
        bored: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'bored',
          mood: 'bored',
          text: isZh
            ? `哎，今天外面也没啥好逛的……窝在家里刷手机，感觉挺无聊的。`
            : `So bored today... I just stay at home, scrolling my phone... nothing much to do.`,
        },
        sleepy: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'sleepy',
          mood: 'sleepy',
          text: isZh
            ? `唔……有点犯困了，刚靠在床头闭了会儿眼，你还没睡呀？`
            : `Mm... a little bit sleepy now... just lying in bed, why are you still awake?`,
        },
        lip_smack: {
          lang: isZh ? 'zh' : 'en',
          mouthCue: 'lip_smack',
          mood: 'casual',
          text: isZh
            ? `怎么说呢……其实我也刚吃完点心，对了，你平时周末都喜欢去哪儿？`
            : `Well... how to say, I just had some snack, actually... what do you usually do on weekend?`,
        },
        en_accent: {
          lang: 'en',
          mouthCue: 'smiling',
          mood: 'casual',
          text: `Hi... I'm ${profileName}, um... my English is not so good, you know... but I'm very happy to talk with you.`,
        },
      };
      const chosen = presetSamples[previewPreset] || presetSamples.smiling;
      const res = await fetch('/api/companion-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: chosen.text,
          lang: chosen.lang,
          profileId,
          profileName,
          mood: chosen.mood,
          mouthCue: chosen.mouthCue,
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
        ) : override?.voiceMode === 'clone_api' && override.externalVoiceId ? (
          <span className="px-1.5 py-0.5 rounded bg-[#DBEAFE] text-[#1E40AF] text-[10px] font-semibold truncate max-w-[140px]">
            {cloneAccountVoices.find((v) => v.id === override.externalVoiceId)?.name || override.externalVoiceId}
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
            <optgroup label={isZh ? '── 上传参考母带（自动1:1克隆）──' : '── Cloned Reference Voice Packs ──'}>
              {voicePacks.map((vp) => (
                <option key={vp.id} value={`pack:${vp.id}`}>
                  🎙️ {vp.name} ({vp.clips.length} {isZh ? '条' : 'clips'})
                </option>
              ))}
            </optgroup>
          )}
          {cloneAccountVoices.length > 0 && (
            <optgroup label={isZh ? '── 您 ElevenLabs / 克隆账号内已有声音 ──' : '── Account Cloned / Saved Voices ──'}>
              {cloneAccountVoices.map((cv) => (
                <option key={cv.id} value={`clone:${cv.id}`}>
                  ⭐ {cv.name}{cv.category ? ` (${cv.category})` : ''}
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
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={previewPreset}
          disabled={testing || saving}
          onChange={(e) => setPreviewPreset(e.target.value)}
          aria-label={isZh ? '试听情绪与口吻' : 'Preview vocal mood'}
          className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-white border border-[#E6E1D8] text-[11.5px] font-medium text-[#4D4943] focus:outline-none focus:border-[#8A7452] cursor-pointer"
        >
          <option value="smiling">{isZh ? '情绪试听：微笑着说' : 'Mood: Smiling'}</option>
          <option value="exhale">{isZh ? '情绪试听：轻呼气停顿' : 'Mood: Soft Exhale'}</option>
          <option value="happy">{isZh ? '情绪试听：开心的笑' : 'Mood: Happy Laugh'}</option>
          <option value="speechless_laugh">{isZh ? '情绪试听：无语的笑' : 'Mood: Speechless Chuckle'}</option>
          <option value="enthusiastic">{isZh ? '情绪试听：热情地' : 'Mood: Enthusiastic'}</option>
          <option value="bored">{isZh ? '情绪试听：无聊懒散' : 'Mood: Bored'}</option>
          <option value="sleepy">{isZh ? '情绪试听：犯困低声' : 'Mood: Sleepy'}</option>
          <option value="lip_smack">{isZh ? '情绪试听：抿嘴思考停顿' : 'Mood: Mouth Cue & Pause'}</option>
          <option value="en_accent">{isZh ? '口音试听：英文(带华人微口音)' : 'Accent: Chinese-Accented English'}</option>
        </select>

        <button
          type="button"
          disabled={testing || saving}
          onClick={() => void handleTestVoice()}
          title={isZh ? '试听当前声音与情绪' : 'Test active voice and mood'}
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
