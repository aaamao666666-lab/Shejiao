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
import { useMobileViewportLock } from '../hooks/useMobileViewportLock';
import { applyDynamicSupportHandle, useSiteSupportConfig } from '../lib/siteSupport';

export interface VerifyIdentityPayload {
  photoDataUrl?: string;
  realName?: string;
  city?: string;
  telegramHandle?: string;
  whatsapp?: string;
  method: 'camera' | 'upload' | 'confirm';
}

interface VerifyModalProps {
  lang: Lang;
  open: boolean;
  targetName?: string | null;
  defaultName?: string;
  defaultCity?: string;
  defaultTelegram?: string;
  defaultWhatsapp?: string;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  existingPhotoUrl?: string;
  onCancel: () => void;
  onVerified: (payload: VerifyIdentityPayload) => void | Promise<void>;
}

type CamState = 'idle' | 'loading' | 'live' | 'captured' | 'denied';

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
  defaultTelegram = '',
  defaultWhatsapp = '',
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
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [camState, setCamState] = useState<CamState>('idle');
  const [camRequested, setCamRequested] = useState(false);
  const [camAttempt, setCamAttempt] = useState(0);
  const [realName, setRealName] = useState(defaultName);
  const [city, setCity] = useState(defaultCity);
  const [telegramHandle, setTelegramHandle] = useState(defaultTelegram);
  const [whatsapp, setWhatsapp] = useState(defaultWhatsapp);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string>('');
  const [capturedMethod, setCapturedMethod] = useState<'camera' | 'upload'>('camera');
  const [nameError, setNameError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { sheetStyle, handleProps } = useBottomSheetDrag({ onDismiss: onCancel });
  const { viewportStyle } = useMobileViewportLock(open);
  const supportConfig = useSiteSupportConfig();

  const t = (k: string) => translate(lang, k);
  const isZh = lang === 'zh';

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (open) {
      setRealName(defaultName || '');
      setCity(defaultCity || '');
      setTelegramHandle(defaultTelegram || '');
      setWhatsapp(defaultWhatsapp || '');
      setCapturedPreviewUrl('');
      setCapturedMethod('camera');
      setNameError('');
      setSubmitting(false);
      setCamRequested(false);
      setCamState('idle');
    } else {
      stopCamera();
      setCamRequested(false);
      setCamState('idle');
    }
  }, [open, defaultName, defaultCity, defaultTelegram, defaultWhatsapp]);

  useEffect(() => {
    if (!open || !camRequested) {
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
  }, [open, camRequested, camAttempt]);

  if (!open) return null;

  const finishVerification = async (payload: VerifyIdentityPayload) => {
    setSubmitting(true);
    try {
      await onVerified(payload);
    } finally {
      setSubmitting(false);
    }
  };

  const validateAndSubmitCaptured = (photoDataUrl: string, method: 'camera' | 'upload' | 'confirm') => {
    const trimmedName = realName.trim() || defaultName.trim() || undefined;
    setNameError('');
    doneTimerRef.current = window.setTimeout(() => {
      void finishVerification({
        photoDataUrl: photoDataUrl || undefined,
        realName: trimmedName,
        city: city.trim() || undefined,
        telegramHandle: telegramHandle.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        method,
      });
    }, 250);
  };

  const handleSaveProfileDeferred = () => {
    stopCamera();
    validateAndSubmitCaptured(capturedPreviewUrl || '', 'confirm');
  };

  // Single-capture verification: captures real photo snapshot -> uploads to backend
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
    setCapturedMethod('camera');
    setCamState('captured');
    if (photoDataUrl) {
      validateAndSubmitCaptured(photoDataUrl, 'camera');
    }
  };

  const handleUploadPhoto = async (file: File | null) => {
    if (!file) return;
    stopCamera();
    try {
      const dataUrl = await compressVerificationImage(file, 900);
      setCapturedPreviewUrl(dataUrl);
      setCapturedMethod('upload');
      setCamState('captured');
      validateAndSubmitCaptured(dataUrl, 'upload');
    } catch {
      // ignore read failure
    }
  };

  const handleConfirmCapturedWithName = () => {
    if (!capturedPreviewUrl) return;
    validateAndSubmitCaptured(capturedPreviewUrl, capturedMethod);
  };

  return (
    <div
      style={viewportStyle}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#171614]/55 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in max-h-[92dvh] flex flex-col"
      >
        {/* Top Compact Editorial Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white select-none shrink-0"
        >
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UrbanCompanionLogo size="sm" />
              <div className="min-w-0">
                <h3 className="font-display text-[17px] font-medium leading-tight truncate">
                  {targetName
                    ? isZh
                      ? `编辑资料与拍照认证（可后面再填）`
                      : `Profile & Photo Verification (Optional)`
                    : isZh
                      ? '编辑资料与照片认证（可后面再填）'
                      : 'Profile & Photo Verification (Optional)'}
                </h3>
                <p className="text-[11px] text-[#C5AE87] inline-flex items-center gap-1 truncate">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>
                    {isZh
                      ? '上传照片、摄像头认证、资料编辑均可随时补充'
                      : 'Photo, camera verification & profile edits can be filled later'}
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
        <div className="p-5 bg-white space-y-3.5 overflow-y-auto overscroll-y-contain">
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
                {isZh ? '我的名字 / 称呼备注（选填）' : 'Your Name Remark (Optional)'}
              </label>
              <input
                ref={nameInputRef}
                type="text"
                value={realName}
                onChange={(e) => {
                  setRealName(e.target.value);
                  if (nameError) setNameError('');
                }}
                placeholder={isZh ? '例如 Alex / 陈先生' : 'Your name'}
                className={`w-full h-9 px-3 rounded-lg border bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:bg-white ${
                  nameError
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#E6E1D8] focus:border-[#171614]'
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C564E] mb-1">
                {isZh ? '所在城市（选填）' : 'City (Optional)'}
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#5C564E] mb-1">
                {isZh ? 'Telegram 飞机号（选填）' : 'Telegram Handle (Optional)'}
              </label>
              <input
                type="text"
                value={telegramHandle}
                onChange={(e) => setTelegramHandle(e.target.value)}
                placeholder={isZh ? '例如 @alex_chen（可留空）' : '@username (Optional)'}
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C564E] mb-1">
                {isZh ? 'WhatsApp（选填可不填）' : 'WhatsApp (Optional)'}
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder={isZh ? '例如 +1 555-0199（可留空）' : '+1 555-0199 (Optional)'}
                className="w-full h-9 px-3 rounded-lg border border-[#E6E1D8] bg-[#F8F7F4] text-[12.5px] text-[#171614] focus:outline-none focus:border-[#171614] focus:bg-white"
              />
            </div>
          </div>

          {nameError && (
            <p className="text-[11.5px] font-medium text-[#DC2626] leading-snug">{nameError}</p>
          )}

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
            {camState === 'idle' && (
              <div className="p-5 text-center text-white/90 space-y-2.5">
                <Camera className="w-7 h-7 mx-auto text-[#C5AE87]" />
                <p className="text-[12px] leading-relaxed">
                  {isZh
                    ? '可随时上传相册照片或开启摄像头认证（不拍也可以先保存下方资料）'
                    : 'Upload a photo or open camera when ready (optional — save profile below first)'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCamRequested(true);
                      setCamAttempt((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#8A7452] hover:bg-[#766242] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isZh ? '开启摄像头拍照' : 'Open Camera'}</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[12px] font-medium cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{isZh ? '相册上传照片' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        void handleUploadPhoto(f);
                      }}
                    />
                  </label>
                </div>
              </div>
            )}
            {camState === 'loading' && (
              <p className="text-[12.5px] text-white/75 px-4 text-center">
                {isZh ? '正在开启前置摄像头… 也可直接点下方上传自拍' : 'Opening camera… or upload a selfie below'}
              </p>
            )}
            {camState === 'captured' && (
              <div className="absolute inset-0 bg-[#171614]/50 flex flex-col items-center justify-center gap-2 text-white px-4 text-center">
                <span className="w-11 h-11 rounded-full bg-[#10B981] flex items-center justify-center shadow-lg">
                  {submitting ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-white" />
                  )}
                </span>
                <p className="text-[13.5px] font-semibold">
                  {realName.trim()
                    ? isZh
                      ? '照片已采集 · 正在同步认证后台'
                      : 'Captured · Syncing to Review Desk'
                    : isZh
                      ? '自拍已采集 · 请先在上方填写您的称呼备注'
                      : 'Photo ready · Enter your name remark above'}
                </p>
              </div>
            )}
            {camState === 'denied' && (
              <div className="p-5 text-center text-white/85 space-y-2.5">
                <ShieldCheck className="w-7 h-7 mx-auto text-[#C5AE87]" />
                <p className="text-[12px] leading-relaxed">
                  {applyDynamicSupportHandle(t('verify.denied'), supportConfig, 'verify')}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-semibold cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{isZh ? '上传本人自拍照片' : 'Upload Selfie Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        void handleUploadPhoto(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCamAttempt((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[12px] font-medium cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isZh ? '重试摄像头' : 'Retry Camera'}</span>
                  </button>
                </div>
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
                  <span>{isZh ? '摄像头拍照认证' : 'Take Selfie & Verify'}</span>
                </button>
                <label
                  title={isZh ? '上传本人自拍照片' : 'Upload selfie'}
                  className="h-10 px-3 rounded-xl border border-[#E6E1D8] bg-[#F8F7F4] hover:border-[#171614] text-[#171614] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4 text-[#8A7452]" />
                  <span>{isZh ? '上传自拍' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*"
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

            {(camState === 'idle' || camState === 'loading' || camState === 'denied') && (
              <label className="flex-1 h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2E2C28] transition-colors cursor-pointer">
                <ImagePlus className="w-4 h-4 text-[#E5D4B3]" />
                <span>{isZh ? '上传本人自拍完成认证' : 'Upload Selfie & Verify'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    void handleUploadPhoto(f);
                  }}
                />
              </label>
            )}

            {camState === 'captured' && capturedPreviewUrl && !submitting && (
              <button
                type="button"
                onClick={handleConfirmCapturedWithName}
                className="flex-1 h-10 px-4 rounded-xl bg-[#059669] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#047857] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isZh ? '确认名字并提交认证' : 'Confirm Name & Submit'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSaveProfileDeferred}
            className="w-full h-9.5 px-4 rounded-xl border border-[#8A7452]/40 bg-[#F4EFE6] hover:bg-[#EAE2D3] text-[#171614] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#8A7452]" />
            <span>
              {isZh
                ? '仅保存已填资料 · 照片与摄像头认证可后面再填'
                : 'Save Info Only · Photo & Camera Later'}
            </span>
          </button>

          <p className="text-[11px] text-[#8D867B] leading-relaxed text-center">
            {isZh
              ? '上传照片、打开摄像头认证与编辑会员资料均支持后面再填；所有已填内容都会保留并同步至后台。'
              : 'Photo upload, camera verification & member editing can all be completed later; saved details stay synced.'}
          </p>
        </div>
      </div>
    </div>
  );
}
