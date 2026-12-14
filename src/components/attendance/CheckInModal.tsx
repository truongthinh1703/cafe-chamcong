'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  QrCode,
  Keyboard,
  RefreshCw,
  CheckCircle2,
  X,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface CheckInModalProps {
  action: 'CHECK_IN' | 'CHECK_OUT';
  staffName: string;
  requireSelfie: boolean;
  enableGpsCheck: boolean;
  shiftAssignmentId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function CheckInModal({
  action,
  staffName,
  requireSelfie,
  enableGpsCheck,
  shiftAssignmentId,
  onClose,
  onSuccess,
}: CheckInModalProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<'QR' | 'SELFIE' | 'CONFIRM'>('QR');
  const [qrMode, setQrMode] = useState<'camera' | 'code'>('camera');
  const [qrInput, setQrInput] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // Acquire GPS in background if enabled
  useEffect(() => {
    if (!enableGpsCheck || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [enableGpsCheck]);

  // Start rear camera for QR scan OR front camera for Selfie
  useEffect(() => {
    setCameraError('');
    stopCamera();

    const needCamera = (step === 'QR' && qrMode === 'camera') || step === 'SELFIE';
    if (!needCamera) return;

    let cancelled = false;
    const facingMode = step === 'QR' ? 'environment' : 'user';

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        step === 'QR'
          ? 'Trình duyệt không hỗ trợ mở camera trực tiếp (cần HTTPS). Hãy nhập mã 6 số trên màn hình quầy.'
          : 'Không thể mở camera trực tiếp. Hãy dùng nút chụp ảnh bên dưới.'
      );
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play();
        }

        if (step === 'QR') {
          const scanLoop = () => {
            if (cancelled) return;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height);
                if (decoded?.data && decoded.data.startsWith('CAFEQR.v1.')) {
                  setQrInput(decoded.data);
                  stopCamera();
                  toast('Đã quét mã QR thành công!', 'success');
                  setStep(requireSelfie ? 'SELFIE' : 'CONFIRM');
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(
            step === 'QR'
              ? 'Không thể mở camera quét QR. Hãy cấp quyền camera hoặc chuyển sang nhập mã 6 số tại quầy.'
              : 'Không thể mở camera trước. Hãy bấm "Mở camera điện thoại" bên dưới.'
          );
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [step, qrMode, requireSelfie, stopCamera, toast]);

  const stampAndCompress = (source: HTMLVideoElement | HTMLImageElement, width: number, height: number) => {
    const maxW = 640;
    const scale = width > maxW ? maxW / width : 1;
    const targetW = Math.round(width * scale);
    const targetH = Math.round(height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.drawImage(source, 0, 0, targetW, targetH);

    // Watermark bar
    const barH = Math.max(44, Math.round(targetH * 0.11));
    ctx.fillStyle = 'rgba(44, 24, 16, 0.78)';
    ctx.fillRect(0, targetH - barH, targetW, barH);

    const nowStr = new Date().toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour12: false,
    });
    const label = `${action === 'CHECK_IN' ? 'VÀO CA' : 'RA CA'} • ${staffName} • ${nowStr}`;
    ctx.fillStyle = '#fde68a';
    ctx.font = `bold ${Math.max(13, Math.round(targetW * 0.025))}px sans-serif`;
    ctx.fillText(label, 12, targetH - Math.round(barH * 0.35));

    return canvas.toDataURL('image/jpeg', 0.72);
  };

  const captureSelfieFromVideo = () => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0) {
      toast('Camera chưa sẵn sàng, vui lòng chờ 1 giây.', 'error');
      return;
    }
    const dataUrl = stampAndCompress(v, v.videoWidth, v.videoHeight);
    setSelfieDataUrl(dataUrl);
    stopCamera();
    setStep('CONFIRM');
  };

  const handleNativeCameraFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = stampAndCompress(img, img.width, img.height);
        setSelfieDataUrl(dataUrl);
        stopCamera();
        setStep('CONFIRM');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const confirmManualCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) {
      toast('Vui lòng nhập mã 6 số hiển thị trên màn hình quầy.', 'error');
      return;
    }
    setStep(requireSelfie ? 'SELFIE' : 'CONFIRM');
  };

  const submitPunch = async () => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/attendance/punch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          qrInput: qrInput.trim(),
          selfieDataUrl: selfieDataUrl || undefined,
          shiftAssignmentId,
          gpsLat: gps?.lat ?? null,
          gpsLng: gps?.lng ?? null,
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Chấm công thất bại.', 'error');
        if (String(d.error || '').toLowerCase().includes('qr') || String(d.error || '').includes('mã')) {
          setStep('QR');
        }
        return;
      }
      toast(d.message || 'Chấm công thành công!', 'success');
      onSuccess();
    } catch {
      toast('Mất kết nối mạng, vui lòng thử lại.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-lg text-espresso-950">
              {action === 'CHECK_IN' ? 'Chấm công VÀO CA' : 'Chấm công RA CA'}
            </h2>
            <p className="text-xs text-espresso-500">
              {step === 'QR'
                ? 'Bước 1/2: Quét mã QR động trên màn hình quầy'
                : step === 'SELFIE'
                ? 'Bước 2/2: Chụp ảnh Selfie xác thực'
                : 'Xác nhận gửi chấm công'}
            </p>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-xl hover:bg-cream-100"
          >
            <X className="w-5 h-5 text-espresso-600" />
          </button>
        </div>

        {/* Step 1: QR Scanner / 6-digit fallback */}
        {step === 'QR' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 bg-cream-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setQrMode('camera')}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  qrMode === 'camera' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
                }`}
              >
                <QrCode className="w-4 h-4" /> Quét mã QR
              </button>
              <button
                type="button"
                onClick={() => setQrMode('code')}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  qrMode === 'code' ? 'bg-white text-espresso-950 shadow-sm' : 'text-espresso-600'
                }`}
              >
                <Keyboard className="w-4 h-4" /> Nhập mã 6 số
              </button>
            </div>

            {qrMode === 'camera' ? (
              <div className="space-y-2">
                {cameraError ? (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{cameraError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQrMode('code')}
                      className="btn-primary w-full text-xs py-2"
                    >
                      Chuyển sang nhập mã 6 số
                    </button>
                  </div>
                ) : (
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-square">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-52 h-52 rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                    </div>
                    <div className="absolute bottom-3 inset-x-0 text-center text-xs font-semibold text-white">
                      Đưa mã QR trên POS/iPad vào khung vuông
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={confirmManualCode} className="space-y-3 pt-1">
                <div>
                  <label className="label-text">Nhập mã 6 số trên màn hình Kiosk quầy</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    placeholder="VD: 482915"
                    className="input-field text-center text-2xl font-mono tracking-[0.25em]"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-primary w-full py-3">
                  Tiếp tục {requireSelfie ? '→ Chụp Selfie' : '→ Xác nhận'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Step 2: Live Front Camera Selfie */}
        {step === 'SELFIE' && (
          <div className="space-y-3">
            {cameraError ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-3">
                <p>{cameraError}</p>
                <label className="btn-primary w-full cursor-pointer py-3">
                  <Camera className="w-4 h-4" /> Mở Camera điện thoại chụp Selfie
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={handleNativeCameraFile}
                  />
                </label>
              </div>
            ) : (
              <>
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
                <button
                  type="button"
                  onClick={captureSelfieFromVideo}
                  className="btn-primary w-full py-3.5 text-base"
                >
                  <Camera className="w-5 h-5" /> Chụp ảnh Selfie ngay
                </button>
                <label className="block text-center text-xs text-espresso-600 underline cursor-pointer">
                  Hoặc mở ứng dụng camera mặc định của máy
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={handleNativeCameraFile}
                  />
                </label>
              </>
            )}
          </div>
        )}

        {/* Step 3: Confirm & Submit */}
        {step === 'CONFIRM' && (
          <div className="space-y-4">
            {selfieDataUrl && (
              <div className="rounded-2xl overflow-hidden border border-espresso-200">
                <img src={selfieDataUrl} alt="Selfie chấm công" className="w-full object-cover" />
              </div>
            )}

            {enableGpsCheck && (
              <div className="flex items-center gap-2 text-xs rounded-xl bg-cream-100 px-3 py-2 text-espresso-700">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                {gps
                  ? `Đã lấy tọa độ GPS (${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)})`
                  : 'Đang lấy tọa độ GPS (nếu không bật vẫn tiếp tục tùy cài đặt quán)...'}
              </div>
            )}

            <div className="flex gap-2">
              {requireSelfie && (
                <button
                  type="button"
                  onClick={() => {
                    setSelfieDataUrl('');
                    setStep('SELFIE');
                  }}
                  className="btn-secondary flex-1"
                >
                  <RefreshCw className="w-4 h-4" /> Chụp lại
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={submitPunch}
                className="btn-primary flex-[2] py-3"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting
                  ? 'Đang gửi...'
                  : action === 'CHECK_IN'
                  ? 'Xác nhận VÀO CA'
                  : 'Xác nhận RA CA'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
