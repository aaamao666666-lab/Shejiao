import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import type { VerificationStatus } from '../types';
import { UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';

export interface VerifyIdentityPayload {
  photoDataUrl?: string;
  realName?: string;
  city?: string;
  method: 'camera' | 'upload' | 'confirm';
}

interface VerifyModalProps {
  lang: Lang;
  open: boolean;
  targetName?: string | null;
  defaultName?: string;
  defaultCity?: string;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  existingPhotoUrl?: string;
  onCancel: () => void;
  onVerified: (payload: VerifyIdentityPayload) => void | Promise<void>;
}

type CamState = 'loading' | 'live' | 'captured' | 'denied';

async function compressVerificationImage(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(rawUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function VerifyModal({
  lang,
  open,
  targetName,
  defaultName = '',
  defaultCity = '',
  verificationStatus = 'unverified',
  verificationNote,
  existingPhotoUrl,
  onCancel,
  onVerified,
}: VerifyModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  const [camState, setCamState] = useState<CamState>('loading');
  const [realName, setRealName] = useState(defaultName);
  const [city, setCity] = useState(defaultCity);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onCancel });

  const t = (k: string) => translate(lang, k);
  const isZh = lang === 'zh';

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      setRealName(defaultName || '');
      setCity(defaultCity || '');
      setCapturedPreviewUrl('');
      setSubmitting(false);
    }
  }, [open, defaultName, defaultCity]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      if (doneTimerRef.current) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCamState('loading');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamState('denied');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCamState('live');
      })
      .catch(() => {
        if (!cancelled) {
          setCamState('denied');
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
      if (doneTimerRef.current) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const finishVerification = async (payload: VerifyIdentityPayload) => {
    setSubmitting(true);
    try {
      await onVerified(payload);
    } finally {
      setSubmitting(false);
    }
  };

  // Single-capture verification: captures real photo snapshot -> uploads to backend -> valid 1 hr
  const handleCaptureOnce = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    let photoDataUrl = '';
    if (video && canvas) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        try {
          photoDataUrl = canvas.toDataURL('image/jpeg', 0.86);
        } catch {
          photoDataUrl = '';
        }
      }
    }
    stopCamera();
    if (photoDataUrl) setCapturedPreviewUrl(photoDataUrl);
    setCamState('captured');
    doneTimerRef.current = window.setTimeout(() => {
      void finishVerification({
        photoDataUrl: photoDataUrl || undefined,
        realName: realName.trim() || undefined,
        city: city.trim() || undefined,
        method: 'camera',
      });
    }, 650);
  };

  const handleUploadPhoto = async (file: File | null) => {
    if (!file) return;
    stopCamera();
    try {
      const dataUrl = await compressVerificationImage(file, 900);
      setCapturedPreviewUrl(dataUrl);
      setCamState('captured');
      doneTimerRef.current = window.setTimeout(() => {
        void finishVerification({
          photoDataUrl: dataUrl,
          realName: realName.trim() || undefined,
          city: city.trim() || undefined,
          method: 'upload',
        });
      }, 650);
    } catch {
      // ignore read failure
    }
  };

  const handleFallbackContinue = () => {
    stopCamera();
    void finishVerification({
      realName: realName.trim() || undefined,
      city: city.trim() || undefined,
      method: 'confirm',
    });
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#171614]/55 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in max-h-[92dvh] flex flex-col"
      >
        {/* Top Swipe-Down Handle + Compact Editorial Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <div className="pt-2 flex justify-center">
            <span className="w-9 h-1 rounded-full bg-white/30" />
          </div>
          <div className="px-5 pt-2 pb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UrbanCompanionLogo size="sm" />
              <div className="min-w-0">
                <h3 className="font-display text-[17px] font-medium leading-tight truncate">
                  {targetName
                    ? isZh
                      ? `添加 ${targetName} 好友飞机认证`
                      : `Verify to Add ${targetName}`
                    : isZh
                      ? '个人信息与真人身份认证'
                      : t('verify.title')}
                </h3>
                <p className="text-[11px] text-[#C5AE87] inline-flex items-center gap-1 truncate">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>
                    {targetName
                      ? isZh
                        ? '拍照 1 次并核对资料 · 同步后台认证中心'
                        : '1 photo + profile check · synced to Admin'
                      : isZh
                        ? '提交照片与基础资料 · 实时同步审核'
                        : 'Submit selfie & profile · live review sync'}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close"
              className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 bg-white space-y-3.5 overflow-y-auto">
          {/* Existing verification status banner synced from backend */}
          {verificationStatus === 'approved' && (
            <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center gap-2.5 text-[12px] text-[#065F46]">
              <UserCheck className="w-4 h-4 text-[#059669] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {isZh ? '后台已审核通过 · 认证会员身份已激活' : 'Identity Approved · VIP Member Active'}
                </p>
                {verificationNote && <p className="text-[11px] opacity-85">{verificationNote}</p>}
              </div>
              {existingPhotoUrl && (
                <img
                  src={existingPhotoUrl}
                  alt="Verified"
                  className="w-9 h-9 rounded-lg object-cover border border-[#6EE7B7] shrink-0"
                />
              )}
            </div>
          )}

          {verificationStatus === 'pending_review' && (
            <div className="p-2.5 rounded-xl bg-[#FEF3C7]/70 border border-[#FCD34D] flex items-center gap-2.5 text-[12px] text-[#92400E]">
              <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {isZh ? '身份认证审核中（后台已收到您的照片与资料）' : 'Verification Pending Admin Review'}
                </p>
                <p className="text-[11px] opacity-85">
                  {isZh ? '您可重新拍照更新认证照，或等待客服确认开通。' : 'Submitted to backend; you can retake anytime.'}
                </p>
              </div>
              {existingPhotoUrl && (
                <img
                  src={existingPhotoUrl}
                  alt="Pending"
                  className="w-9 h-9 rounded-lg object-cover border border-[#FCD34D] shrink-0"
                />
              )}
            </div>
          )}

          {verificationStatus === 'rejected' && (
            <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-center gap-2.5 text-[12px] text-[#991B1B]">
              <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {isZh ? '认证未通过，请重新拍照或上传清晰本人照片' : 'Verification Declined — Please Retake'}
                </p>
                {verificationNote && <p className="text-[11px] opacity-90">{verificationNote}</p>}
              </div>
            </div>
          )}

          {/* Compact Personal Info Inputs */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#5C564E] mb-1">
                {isZh ? '个人称呼 / 姓名' : 'Name / Nickname'}
              </label>
              <input
                type="text"
                value={realName}
                onChange={(e) => setRealName(e.target.value)}
                placeholder={isZh ? '例如 Alex Chen' : 'Your name'}
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C564E] mb-1">
                {isZh ? '所在城市' : 'Current City'}
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={isZh ? '例如 New York / 洛杉矶' : 'e.g. New York'}
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614] focus:bg-white"
              />
            </div>
          </div>

          {/* Camera viewport */}
          <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#171614] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                camState === 'live' ? 'block' : 'hidden'
              }`}
            />
            <canvas
              ref={canvasRef}
              className={`w-full h-full object-cover ${
                camState === 'captured' && !capturedPreviewUrl ? 'block' : 'hidden'
              }`}
            />
            {camState === 'captured' && capturedPreviewUrl && (
              <img
                src={capturedPreviewUrl}
                alt="Captured identity"
                className="w-full h-full object-cover"
              />
            )}
            {camState === 'loading' && (
              <p className="text-[12.5px] text-white/70">
                {isZh ? '正在开启前置摄像头…' : 'Initializing camera…'}
              </p>
            )}
            {camState === 'captured' && (
              <div className="absolute inset-0 bg-[#171614]/55 flex flex-col items-center justify-center gap-2 text-white">
                <span className="w-11 h-11 rounded-full bg-[#10B981] flex items-center justify-center shadow-lg">
                  {submitting ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-white" />
                  )}
                </span>
                <p className="text-[13.5px] font-semibold">
                  {isZh ? '照片已采集 · 正在同步认证后台' : 'Captured · Syncing to Review Desk'}
                </p>
              </div>
            )}
            {camState === 'denied' && (
              <div className="p-5 text-center text-white/80 space-y-2.5">
                <ShieldCheck className="w-7 h-7 mx-auto text-[#C5AE87]" />
                <p className="text-[12px] leading-relaxed">{t('verify.denied')}</p>
                <label className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[12px] font-semibold cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[#E5D4B3]" />
                  <span>{isZh ? '上传本人自拍照片' : 'Upload Selfie Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      void handleUploadPhoto(f);
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Single-Step Action Bar */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="h-10 px-4 rounded-xl border border-[#E6E1D8] text-[13px] font-semibold text-[#4D4943] hover:text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
            >
              {t('verify.cancel')}
            </button>

            {camState === 'live' && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCaptureOnce}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2E2C28] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isZh ? '拍一张照片完成认证' : 'Take 1 Photo & Verify'}</span>
                </button>
                <label
                  title={isZh ? '从相册上传认证照' : 'Upload photo'}
                  className="h-10 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#171614] text-[#171614] text-[12px] font-semibold inline-flex items-center justify-center cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-[#8A7452]" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      void handleUploadPhoto(f);
                    }}
                  />
                </label>
              </>
            )}

            {camState === 'denied' && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFallbackContinue}
                className="flex-1 h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer disabled:opacity-50"
              >
                {targetName
                  ? isZh
                    ? '确认身份并添加好友飞机'
                    : 'Confirm & Add Telegram'
                  : isZh
                    ? '提交个人信息认证'
                    : 'Submit Verification'}
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#8D867B] leading-relaxed text-center">
            {isZh
              ? '照片与认证资料将同步至礼宾审核后台，审核通过后自动解锁认证会员权限；拍照 1 次 1 小时内免重复拍摄。'
              : 'Submitted photo & info sync to our Concierge desk for approval; valid for 1 hour per capture.'}
          </p>
        </div>
      </div>
    </div>
  );
}
