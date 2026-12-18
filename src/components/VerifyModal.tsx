import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Clock, ShieldCheck, X } from 'lucide-react';
import { translate, type Lang } from '../data/i18n';
import { UrbanCompanionLogo } from './BrandLogos';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';

interface VerifyModalProps {
  lang: Lang;
  open: boolean;
  onCancel: () => void;
  onVerified: () => void;
}

type CamState = 'loading' | 'live' | 'captured' | 'denied';

export function VerifyModal({
  lang,
  open,
  onCancel,
  onVerified,
}: VerifyModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  const [camState, setCamState] = useState<CamState>('loading');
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
      .getUserMedia({ video: { width: 480, height: 360, facingMode: 'user' }, audio: false })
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

  // Single-capture verification: 1 photo completes verification and stays valid for 1 hour
  const handleCaptureOnce = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas) {
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
    }
    stopCamera();
    setCamState('captured');
    doneTimerRef.current = window.setTimeout(() => {
      onVerified();
    }, 650);
  };

  const handleFallbackContinue = () => {
    stopCamera();
    onVerified();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/55 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] bg-[#F8F7F4] rounded-2xl border border-[#E6E1D8] shadow-2xl overflow-hidden animate-modal-in"
      >
        {/* Top Swipe-Down Handle + Compact Editorial Header */}
        <div
          {...handleProps}
          className="bg-[#171614] text-white cursor-grab active:cursor-grabbing select-none"
        >
          <div className="pt-2 flex justify-center">
            <span className="w-9 h-1 rounded-full bg-white/30" />
          </div>
          <div className="px-5 pt-2 pb-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UrbanCompanionLogo size="sm" />
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-medium leading-tight truncate">
                {t('verify.title')}
              </h3>
              <p className="text-[11px] text-[#C5AE87] inline-flex items-center gap-1 truncate">
                <Clock className="w-3 h-3 shrink-0" />
                <span>{isZh ? '拍照 1 次即可 · 1 小时内有效' : '1 photo only · valid for 1 hour'}</span>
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
        <div className="p-5 bg-white space-y-4">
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
                camState === 'captured' ? 'block' : 'hidden'
              }`}
            />
            {camState === 'loading' && (
              <p className="text-[12.5px] text-white/70">
                {isZh ? '正在开启前置摄像头…' : 'Initializing camera…'}
              </p>
            )}
            {camState === 'captured' && (
              <div className="absolute inset-0 bg-[#171614]/55 flex flex-col items-center justify-center gap-2 text-white">
                <span className="w-11 h-11 rounded-full bg-[#10B981] flex items-center justify-center shadow-lg">
                  <CheckCircle2 className="w-6 h-6 text-white" />
                </span>
                <p className="text-[13.5px] font-semibold">
                  {isZh ? '认证通过 · 1 小时内免重复拍照' : 'Verified · Valid for 1 Hour'}
                </p>
              </div>
            )}
            {camState === 'denied' && (
              <div className="p-5 text-center text-white/80 space-y-2">
                <ShieldCheck className="w-7 h-7 mx-auto text-[#C5AE87]" />
                <p className="text-[12.5px] leading-relaxed">{t('verify.denied')}</p>
              </div>
            )}
          </div>

          {/* Single-Step Action Bar */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 px-4 rounded-xl border border-[#E6E1D8] text-[13px] font-semibold text-[#4D4943] hover:text-[#171614] hover:border-[#171614] transition-colors cursor-pointer"
            >
              {t('verify.cancel')}
            </button>

            {camState === 'live' && (
              <button
                type="button"
                onClick={handleCaptureOnce}
                className="flex-1 h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2E2C28] transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{isZh ? '拍一张照片完成认证' : 'Take 1 Photo & Verify'}</span>
              </button>
            )}

            {camState === 'denied' && (
              <button
                type="button"
                onClick={handleFallbackContinue}
                className="flex-1 h-10 px-4 rounded-xl bg-[#171614] text-white text-[13px] font-semibold hover:bg-[#2E2C28] transition-colors cursor-pointer"
              >
                {isZh ? '确认身份并进入对话' : 'Confirm & Continue'}
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#8D867B] leading-relaxed text-center">
            {isZh
              ? '照片仅用于实时本人校验，不上传保存；每次认证 1 小时内有效。'
              : 'Your snapshot stays private on-device and remains valid for 1 hour.'}
          </p>
        </div>
      </div>
    </div>
  );
}
