import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useKeyboardInset } from '../utils/useKeyboardInset';
import {
  Camera,
  Upload,
  X,
  Check,
  AlertCircle,
  RotateCw,
  Receipt,
  Loader2,
  RefreshCw,
  ExternalLink,
  Video,
} from 'lucide-react';
import { Transaction } from '../types';
import { formatCurrency } from '../utils/formatters';
import { triggerConfetti } from '../utils/confetti';
import { toISODateString, MONTH_NAMES_SHORT_ID, formatReadableDate } from '../utils/dateUtils';

interface ScannedReceiptData {
  amount: number;
  description: string;
  category: string;
  date: string | null;
  merchant: string;
  items?: string[];
  rawTotalText?: string;
  confidence?: 'high' | 'medium' | 'low';
}

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTransaction: (tx: Transaction) => void;
  currencySymbol?: string;
  theme?: 'dark' | 'light';
  sharedLayoutPrefix?: string;
}

const CATEGORIES = [
  'Makanan & Minuman',
  'Kebutuhan Sehari-hari',
  'Belanja',
  'Transportasi',
  'Tagihan & Utilitas',
  'Kesehatan',
  'Pendidikan',
  'Hiburan',
  'Lainnya',
];

/**
 * Kompres gambar struk di sisi klien sebelum dikirim ke /api/scan-receipt
 * agar foto kamera HP beresolusi tinggi (8-20MB) mengecil menjadi ~200-450KB tanpa mengurangi ketajaman teks struk.
 */
function extractMimeTypeFromDataUrl(dataUrl: string, fallback = 'image/jpeg'): string {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  return match?.[1] || fallback;
}

async function compressReceiptDataUrl(dataUrl: string, maxDimension = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const ratio = Math.min(maxDimension / width, maxDimension / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const ReceiptScannerModal: React.FC<ReceiptScannerModalProps> = ({
  isOpen,
  onClose,
  onSaveTransaction,
  currencySymbol = 'Rp',
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  useBodyScrollLock(isOpen);
  const { keyboardInset, viewportHeight, isKeyboardOpen } = useKeyboardInset(isOpen);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<ScannedReceiptData | null>(null);

  // Form edit states
  const [editedTitle, setEditedTitle] = useState<string>('');
  const [editedAmount, setEditedAmount] = useState<string>('');
  const [editedCategory, setEditedCategory] = useState<string>('Kebutuhan Sehari-hari');
  const [editedDate, setEditedDate] = useState<string>(toISODateString(new Date()));

  // Live Camera states & Permissions
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraPermissionStatus, setCameraPermissionStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);
  const scanAbortRef = useRef<AbortController | null>(null);
  const scanTimeoutRef = useRef<number | null>(null);

  // Hidden file inputs
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const abortPendingScan = () => {
    if (scanTimeoutRef.current !== null) {
      window.clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
    if (scanAbortRef.current) {
      scanAbortRef.current.abort();
      scanAbortRef.current = null;
    }
  };

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      cameraRequestIdRef.current += 1;
      abortPendingScan();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, []);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      cameraRequestIdRef.current += 1;
      abortPendingScan();
      stopCamera();
      setImagePreview(null);
      setIsScanning(false);
      setScanError(null);
      setScannedResult(null);
      setEditedTitle('');
      setEditedAmount('');
      setCameraError(null);
      setCameraPermissionStatus('idle');
    }
  }, [isOpen]);

  // Attach MediaStream to mounted <video> element whenever live camera becomes active
  useEffect(() => {
    if (isCameraActive && videoRef.current && streamRef.current) {
      const video = videoRef.current;
      video.srcObject = streamRef.current;
      video.play().catch(() => {});
    }
  }, [isCameraActive]);

  // Handle stop camera
  const stopCamera = () => {
    cameraRequestIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  // Start Live Camera & Request Browser Permission
  const startLiveCamera = async () => {
    if (typeof window === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraPermissionStatus('unsupported');
      setCameraError('Peramban Anda belum mendukung akses kamera langsung. Gunakan tombol Unggah Foto.');
      return;
    }

    const requestId = ++cameraRequestIdRef.current;
    setCameraPermissionStatus('requesting');
    setCameraError(null);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
          },
          audio: false,
        });
      } catch (constraintErr: any) {
        if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'TypeError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }

      if (cameraRequestIdRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      setCameraPermissionStatus('granted');
      setIsCameraActive(true);
    } catch (err: any) {
      if (cameraRequestIdRef.current !== requestId) return;
      console.warn('[ReceiptScanner] Gagal memperoleh izin kamera:', err);
      const rawMsg = String(err?.message || '').toLowerCase();
      let msg = 'Akses kamera ditolak oleh perangkat atau peramban.';

      if (rawMsg.includes('permissions policy') || rawMsg.includes('feature policy')) {
        msg = 'Akses kamera masih dibatasi oleh bingkai pratinjau. Klik "Coba Minta Izin Lagi" atau buka langsung di tab Chrome penuh.';
      } else if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        msg = 'Akses kamera ditolak. Silakan izinkan akses kamera pada setelan perangkat atau ikon kunci/izin di bilah alamat peramban Anda.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        msg = 'Perangkat kamera tidak ditemukan pada perangkat Anda. Gunakan opsi Unggah Foto.';
      } else if (err?.name === 'NotReadableError') {
        msg = 'Kamera sedang digunakan oleh aplikasi lain.';
      }

      setCameraPermissionStatus('denied');
      setCameraError(msg);
      setIsCameraActive(false);
    }
  };

  // Capture photo from live camera
  const capturePhotoFromLiveCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    stopCamera();
    const compressed = await compressReceiptDataUrl(dataUrl);
    setImagePreview(compressed);
    processReceiptImage(compressed, extractMimeTypeFromDataUrl(compressed));
  };

  // Handle selected file from input (camera or file gallery)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const rawResult = reader.result as string;
      const compressed = await compressReceiptDataUrl(rawResult);
      setImagePreview(compressed);
      processReceiptImage(compressed, extractMimeTypeFromDataUrl(compressed, file.type || 'image/jpeg'));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Send image to backend Gemini API
  const processReceiptImage = async (base64Url: string, detectedMimeType?: string) => {
    abortPendingScan();
    setIsScanning(true);
    setScanError(null);
    setScannedResult(null);

    const controller = new AbortController();
    scanAbortRef.current = controller;
    scanTimeoutRef.current = window.setTimeout(() => {
      controller.abort();
    }, 40000);

    try {
      const response = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          image: base64Url,
          mimeType: detectedMimeType || extractMimeTypeFromDataUrl(base64Url),
        }),
      });

      const rawText = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          response.status === 413
            ? 'Ukuran foto terlalu besar. Silakan foto ulang atau gunakan gambar yang lebih ringan.'
            : response.status === 404
              ? 'Endpoint pemindai AI (/api/scan-receipt) belum tersedia pada host ini (HTTP 404). Pastikan server backend berjalan atau gunakan input manual di bawah.'
              : `Server pemindai AI mengembalikan respons tidak valid (HTTP ${response.status}). Pastikan server aplikasi aktif.`
        );
      }

      if (!response.ok || !json?.success) {
        throw new Error(json?.error || 'Gagal memindai struk dengan AI.');
      }

      const data: ScannedReceiptData = json.data;
      setScannedResult(data);

      // Isi form koreksi dengan hasil scan AI
      setEditedTitle(data.description || data.merchant || 'Pengeluaran Struk');
      setEditedAmount(data.amount ? String(data.amount) : '');
      setEditedCategory(
        CATEGORIES.includes(data.category) ? data.category : 'Kebutuhan Sehari-hari'
      );
      if (data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
        setEditedDate(data.date);
      } else {
        setEditedDate(toISODateString(new Date()));
      }
    } catch (err: any) {
      if (scanAbortRef.current !== controller) return;
      console.error('Receipt Scan Error:', err);
      if (err?.name === 'AbortError') {
        setScanError('Waktu pemindaian AI habis (timeout). Periksa koneksi internet Anda lalu klik Pindai Ulang.');
      } else {
        setScanError(
          err?.message || 'Gagal menganalisis struk. Pastikan foto struk terlihat jelas dan terang.'
        );
      }
    } finally {
      if (scanAbortRef.current === controller) {
        if (scanTimeoutRef.current !== null) {
          window.clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = null;
        }
        scanAbortRef.current = null;
        setIsScanning(false);
      }
    }
  };

  // Submit and save transaction
  const handleSaveExpense = () => {
    const amountNum = parseFloat(editedAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setScanError('Nominal pengeluaran harus berupa angka yang valid dan lebih dari 0.');
      return;
    }

    if (!editedTitle.trim()) {
      setScanError('Keterangan atau nama toko tidak boleh kosong.');
      return;
    }

    const parsedD = new Date(editedDate);
    const day = parsedD.getDate();
    const month = MONTH_NAMES_SHORT_ID[parsedD.getMonth()];
    const formattedDate = !isNaN(day) && month ? `${day} ${month}` : formatReadableDate(editedDate);

    const isToday = editedDate === toISODateString(new Date());
    let timestamp = Date.now();
    if (!isToday) {
      const d = new Date(`${editedDate}T12:00:00`);
      timestamp = !isNaN(d.getTime()) ? d.getTime() : Date.now();
    }

    const newTx: Transaction = {
      id: `tx-receipt-${Date.now()}`,
      title: editedTitle.trim(),
      amount: amountNum,
      type: 'expense',
      category: editedCategory,
      date: formattedDate,
      timestamp,
    };

    onSaveTransaction(newTx);

    triggerConfetti({
      particleCount: 30,
      spread: 60,
      origin: { y: 0.65 },
      colors: ['#059669', '#10b981', '#34d399'],
    });

    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="receipt-scanner-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0 } }
              : { opacity: 0, transition: { duration: 0.24, ease: [0.32, 0, 0.67, 0] } }
          }
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          onClick={() => {
            abortPendingScan();
            stopCamera();
            onClose();
          }}
          style={isKeyboardOpen ? { paddingBottom: `${keyboardInset}px` } : undefined}
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 overscroll-none transition-[padding-bottom] duration-150 ease-out will-change-[opacity]"
        >
          {/* Hidden file inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <motion.div
            initial={prefersReducedMotion ? false : { y: '105%' }}
            animate={{ y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { y: '105%', transition: { duration: 0.24, ease: [0.32, 0, 0.67, 0] } }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
            style={isKeyboardOpen ? { maxHeight: `${Math.max(220, viewportHeight - 16)}px` } : undefined}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl max-h-[88vh] max-h-[88dvh] flex flex-col rounded-t-[24px] sm:rounded-[28px] border-t border-x sm:border overflow-hidden overscroll-contain relative shadow-2xl opacity-100 will-change-transform ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0F172A] border-slate-800 text-white'
            }`}
          >
            {/* Header Modal */}
            <div
              className={`flex items-center justify-between gap-3 p-4 sm:p-5 border-b shrink-0 ${
                isLight ? 'border-slate-100 bg-slate-50/70' : 'border-slate-800 bg-[#131D31]/80'
              }`}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-xs'
                      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  <Camera className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                      Pindai Struk Belanja
                    </h3>
                  </div>
                  <p
                    className={`text-xs mt-0.5 leading-snug ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Foto nota atau struk kasir, data pengeluaran dicatat otomatis
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                aria-label="Tutup pemindai struk"
                className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  isLight
                    ? 'border-slate-200 text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                    : 'border-slate-700/60 text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {/* 1. TAMPILAN AWAL: BELUM ADA FOTO & KAMERA BELUM AKTIF */}
          {!imagePreview && !isCameraActive && (
            <div className="space-y-4 text-center">
              {cameraPermissionStatus === 'denied' && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={startLiveCamera}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Izinkan &amp; Buka Kamera</span>
                  </button>
                  {typeof window !== 'undefined' && window.self !== window.top && (
                    <a
                      href={window.location.origin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`py-2.5 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                        isLight
                          ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                          : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                      }`}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Buka di Tab Chrome</span>
                    </a>
                  )}
                </div>
              )}

              {cameraPermissionStatus === 'unsupported' && cameraError && (
                <div
                  className={`p-4 rounded-2xl border text-xs text-left flex items-start gap-2.5 ${
                    isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span className="font-semibold leading-relaxed">{cameraError}</span>
                </div>
              )}

              <div
                className={`border-2 border-dashed rounded-none p-6 sm:p-8 flex flex-col items-center justify-center gap-4 transition-colors duration-150 font-mono ${
                  isLight
                    ? 'border-emerald-300 bg-emerald-50/30 hover:bg-emerald-50/60'
                    : 'border-emerald-500/30 bg-emerald-950/15 hover:bg-emerald-950/25'
                }`}
              >
                <div
                  className={`w-14 h-14 rounded-none border flex items-center justify-center shadow-md ${
                    isLight
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-emerald-500 text-slate-950 border-emerald-400'
                  }`}
                >
                  <Receipt className="w-7 h-7 stroke-[2.2]" />
                </div>

                <div className="max-w-sm space-y-1">
                  <h4 className="text-sm sm:text-base font-bold uppercase tracking-wider">
                    [ PINDAI STRUK BELANJA ]
                  </h4>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Posisikan struk kasir di tempat datar &amp; terang
                  </p>
                </div>

                {/* Tombol Opsi: Kamera Langsung (Izin Kamera) & Unggah Foto / Kamera HP */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-md pt-2">
                  <button
                    type="button"
                    disabled={cameraPermissionStatus === 'requesting'}
                    onClick={startLiveCamera}
                    className="p-3.5 rounded-none flex items-center justify-center gap-2 font-mono font-bold text-xs uppercase tracking-wider transition-[transform,background-color] duration-150 cursor-pointer shadow-md bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.99] disabled:opacity-60"
                  >
                    <Video className="w-4 h-4 stroke-[2.5]" />
                    <span>
                      {cameraPermissionStatus === 'requesting' ? 'MEMINTA IZIN...' : 'BUKA KAMERA'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.click();
                      }
                    }}
                    className={`p-3.5 rounded-none border-2 flex items-center justify-center gap-2 font-mono font-bold text-xs uppercase tracking-wider transition-colors duration-150 cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-300 hover:bg-slate-50 text-slate-800'
                        : 'bg-slate-800/70 border-slate-700 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>UNGGAH FOTO</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (cameraInputRef.current) {
                      cameraInputRef.current.click();
                    }
                  }}
                  className={`text-[11px] font-semibold underline cursor-pointer transition-colors ${
                    isLight
                      ? 'text-emerald-700 hover:text-emerald-900'
                      : 'text-emerald-300/80 hover:text-emerald-200'
                  }`}
                >
                  Atau ambil foto lewat aplikasi kamera bawaan HP
                </button>
              </div>
            </div>
          )}

          {/* 2. TAMPILAN LIVE VIEWFINDER KAMERA */}
          {isCameraActive && (
            <div className="space-y-4">
              <div className="relative rounded-3xl overflow-hidden border border-emerald-500/40 bg-black aspect-4/3 flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />

                {/* Panduan Batas Struk (Overlay Guide) */}
                <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-emerald-400/70 rounded-2xl flex flex-col justify-between p-3">
                  <div className="flex justify-between text-[11px] font-mono font-bold text-emerald-300 bg-black/50 px-2 py-0.5 rounded-md self-start">
                    Posisikan Struk di Dalam Kotak Ini
                  </div>
                  <div className="w-full h-0.5 bg-emerald-400/40 animate-pulse" />
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={capturePhotoFromLiveCamera}
                  className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-700/25 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                >
                  <Camera className="w-4 h-4 stroke-[2.5]" />
                  <span>Jepret Foto Struk</span>
                </button>

                <button
                  type="button"
                  onClick={stopCamera}
                  className={`px-4 py-3.5 rounded-2xl border font-bold text-xs cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-slate-800 border-slate-700 text-white'
                  }`}
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {/* 3. TAMPILAN PREVIEW FOTO & ANIMASI SCANNING */}
          {imagePreview && (
            <div className="space-y-4">
              <div
                className={`relative rounded-2xl overflow-hidden border ${
                  isLight ? 'border-slate-200 bg-slate-100' : 'border-[#263449] bg-[#0A101D]'
                } max-h-52 sm:max-h-60 flex items-center justify-center`}
              >
                <img
                  src={imagePreview}
                  alt="Foto Struk"
                  className="w-full h-full object-contain max-h-52 sm:max-h-60"
                />

                {/* Efek Garis Laser Pemindai AI */}
                {isScanning && (
                  <div className="absolute inset-0 bg-emerald-950/60 flex flex-col items-center justify-center p-4">
                    <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_15px_#10b981] animate-bounce" />
                    <div className="flex flex-col items-center gap-2 text-center p-4 rounded-2xl bg-black/75 border border-emerald-500/40 text-white shadow-2xl">
                      <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                      <p className="text-xs font-black text-emerald-300">
                        AI Sedang Menganalisis Struk...
                      </p>
                      <p className="text-[11px] text-white/70">
                        Mengekstrak total pembayaran, tanggal, dan kategori
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Tombol Ambil Ulang */}
              <div className="flex justify-between items-center text-xs">
                <span
                  className={`text-[11px] font-medium ${
                    isLight ? 'text-slate-600' : 'text-white/60'
                  }`}
                >
                  {isScanning ? 'Memproses dengan AI...' : 'Foto struk berhasil dimuat.'}
                </span>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => {
                    setImagePreview(null);
                    setScannedResult(null);
                    setScanError(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-bold text-xs transition-colors duration-150 cursor-pointer shadow-xs disabled:opacity-50 ${
                    isLight
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Foto Ulang</span>
                </button>
              </div>

              {/* Tampilan Error jika gagal scan */}
              {scanError && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-2 ${
                    isLight
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>Gagal membaca data struk otomatis:</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">{scanError}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] font-semibold">
                      Anda tetap dapat mengisi rincian pengeluaran secara manual di bawah.
                    </p>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => processReceiptImage(imagePreview, extractMimeTypeFromDataUrl(imagePreview))}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Pindai Ulang</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. FORM KONFIRMASI HASIL SCAN (KARTU STRUK KOTAK ASLI MONOSPACE) */}
              <div
                className={`p-4 sm:p-5 rounded-none border-2 border-dashed space-y-3.5 font-mono ${
                  isLight
                    ? 'bg-[#FAF9F5] border-slate-300 text-slate-900 shadow-sm'
                    : 'bg-[#111827] border-emerald-500/30 text-white'
                }`}
              >
                <div
                  className={`flex items-center justify-between gap-2 pb-2 border-b-2 border-dashed ${
                    isLight ? 'border-slate-300' : 'border-white/10'
                  }`}
                >
                  <h4
                    className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                      scannedResult
                        ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                        : isScanning
                          ? (isLight ? 'text-teal-700' : 'text-teal-300')
                          : (isLight ? 'text-amber-700' : 'text-amber-300')
                    }`}
                  >
                    {scannedResult ? (
                      <>
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>[ DATA STRUK TERBACA ]</span>
                      </>
                    ) : isScanning ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>[ MEMINDAI STRUK AI... ]</span>
                      </>
                    ) : (
                      <>
                        <Receipt className="w-3.5 h-3.5" />
                        <span>[ ISI RINCIAN STRUK MANUAL ]</span>
                      </>
                    )}
                  </h4>
                  {scannedResult?.rawTotalText && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-none border font-bold bg-emerald-100 text-emerald-900 border-emerald-300 shrink-0">
                      RAW: {scannedResult.rawTotalText}
                    </span>
                  )}
                </div>

                {/* Input Nominal Pengeluaran */}
                <div>
                  <label
                    className={`block text-xs font-bold mb-1 uppercase tracking-wider ${
                      isLight ? 'text-slate-700' : 'text-white/80'
                    }`}
                  >
                    NOMINAL PENGELUARAN ({currencySymbol}) *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      required
                      min="1"
                      placeholder="0"
                      value={editedAmount}
                      onChange={(e) => setEditedAmount(e.target.value)}
                      className={`w-full p-2.5 text-base sm:text-lg font-black font-mono border-2 rounded-none outline-hidden transition-all ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-950 focus:border-emerald-600'
                          : 'bg-white/5 border-white/20 text-white focus:border-emerald-400'
                      }`}
                    />
                    {editedAmount && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-emerald-600 pointer-events-none">
                        {formatCurrency(parseFloat(editedAmount) || 0, currencySymbol)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Input Keterangan / Toko */}
                <div>
                  <label
                    className={`block text-xs font-bold mb-1 uppercase tracking-wider ${
                      isLight ? 'text-slate-700' : 'text-white/80'
                    }`}
                  >
                    KETERANGAN / TOKO *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Alfamart - Belanja Bulanan"
                    value={editedTitle}
                    onChange={(e) => setEditedTitle(e.target.value)}
                    className={`w-full p-2.5 text-xs sm:text-sm font-mono border-2 rounded-none outline-hidden transition-all ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-950 focus:border-emerald-600'
                        : 'bg-white/5 border-white/20 text-white focus:border-emerald-400'
                    }`}
                  />
                </div>

                {/* Grid Kategori & Tanggal */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 uppercase tracking-wider ${
                        isLight ? 'text-slate-700' : 'text-white/80'
                      }`}
                    >
                      KATEGORI
                    </label>
                    <select
                      value={editedCategory}
                      onChange={(e) => setEditedCategory(e.target.value)}
                      className={`w-full p-2 text-xs border-2 rounded-none outline-hidden font-mono font-bold transition-all ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-950 focus:border-emerald-600'
                          : 'bg-[#1a2333] border-white/20 text-white focus:border-emerald-400'
                      }`}
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 uppercase tracking-wider ${
                        isLight ? 'text-slate-700' : 'text-white/80'
                      }`}
                    >
                      TANGGAL TRANSAKSI
                    </label>
                    <input
                      type="date"
                      value={editedDate}
                      onChange={(e) => setEditedDate(e.target.value)}
                      className={`w-full p-2 text-xs border-2 rounded-none outline-hidden font-mono transition-all ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-950 focus:border-emerald-600 [color-scheme:light]'
                          : 'bg-white/5 border-white/20 text-white focus:border-emerald-400 [color-scheme:dark]'
                      }`}
                    />
                  </div>
                </div>

                {/* Rincian Barang yang Terdeteksi */}
                {scannedResult?.items && scannedResult.items.length > 0 && (
                  <div className="pt-2 border-t border-dashed border-slate-300">
                    <span
                      className={`text-[11px] font-bold block mb-1.5 uppercase tracking-wider ${
                        isLight ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      BARANG TERTERA DI STRUK ({scannedResult.items.length} ITEM):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {scannedResult.items.map((item, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-none border border-dashed font-mono bg-slate-100 border-slate-300 text-slate-800"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Tombol Simpan Transaksi Kotak Monospace */}
              <button
                type="button"
                disabled={isScanning || !editedAmount || parseFloat(editedAmount) <= 0}
                onClick={handleSaveExpense}
                className="w-full py-3.5 px-4 rounded-none font-mono font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-[transform,background-color] duration-150 cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>CATAT KE PENGELUARAN SEKARANG</span>
              </button>
            </div>
          )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
