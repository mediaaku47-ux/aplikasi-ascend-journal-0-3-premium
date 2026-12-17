import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'motion/react';
import { 
  Check, 
  Send, 
  X, 
  Wallet, 
  PiggyBank,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import { TransactionReceiptData, generateTransactionReceiptPDF } from '../utils/transactionReceiptPdf';

interface TransactionSuccessModalProps {
  receipt: TransactionReceiptData | null;
  onClose: () => void;
  isLight?: boolean;
  autoCloseSeconds?: number;
}

const checkmarkContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.11,
      delayChildren: 0.04,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.94,
    y: -14,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
  },
};

const checkmarkItemVariants: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.94 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 380,
      damping: 26,
    },
  },
};

const receiptWrapperVariants: Variants = {
  hidden: { opacity: 0, y: 76, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 310,
      damping: 28,
      mass: 0.9,
      staggerChildren: 0.065,
      delayChildren: 0.08,
    },
  },
  exit: {
    opacity: 0,
    y: 36,
    scale: 0.97,
    transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
  },
};

const receiptStaggerSectionVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 350,
      damping: 28,
    },
  },
};

export const TransactionSuccessModal: React.FC<TransactionSuccessModalProps> = ({
  receipt,
  onClose,
  isLight = false,
  autoCloseSeconds = 15,
}) => {
  void isLight;
  const prefersReducedMotion = useReducedMotion();
  const [stage, setStage] = useState<'checkmark' | 'receipt'>('checkmark');
  const [isProcessingShare, setIsProcessingShare] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [, setSecondsRemaining] = useState(autoCloseSeconds);
  const [isPaused, setIsPaused] = useState(false);

  // Tahap 1: Tampilkan tanda centang sukses berurutan, lalu munculkan struk dari bawah
  useEffect(() => {
    if (!receipt) return;
    setStage('checkmark');
    setIsPaused(false);
    setShareFeedback(null);

    const timer = window.setTimeout(
      () => {
        setStage('receipt');
      },
      prefersReducedMotion ? 320 : 1080
    );

    return () => window.clearTimeout(timer);
  }, [receipt, prefersReducedMotion]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!receipt) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [receipt, onClose]);

  // Auto-close timer aktif setelah struk muncul & pause saat hover / interaksi
  useEffect(() => {
    if (!receipt || stage !== 'receipt') return;
    setSecondsRemaining(autoCloseSeconds);

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (isPaused) return prev;
        if (prev <= 1) {
          clearInterval(interval);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [receipt, stage, isPaused, onClose, autoCloseSeconds]);

  if (!receipt) return null;

  // Format nominal uang sesuai data yang sudah ada
  const formattedAmount = `${receipt.currencySymbol} ${Math.abs(receipt.amount).toLocaleString('id-ID')}`;
  const formattedBefore = `${receipt.currencySymbol} ${receipt.balanceBefore.toLocaleString('id-ID')}`;
  const formattedAfter = `${receipt.currencySymbol} ${receipt.balanceAfter.toLocaleString('id-ID')}`;

  // Pisahkan Tanggal dan Waktu secara rapi jika tersedia format gabungan
  let datePart = receipt.dateTime;
  let timePart = '';
  if (receipt.dateTime.includes(',')) {
    const parts = receipt.dateTime.split(',');
    datePart = parts[0]?.trim() || receipt.dateTime;
    timePart = parts.slice(1).join(',').trim();
  } else if (receipt.dateTime.includes('|')) {
    const parts = receipt.dateTime.split('|');
    datePart = parts[0]?.trim() || receipt.dateTime;
    timePart = parts.slice(1).join('|').trim();
  }

  const receiptPlainText = 
    `========================================\n` +
    `             ASCEND JOURNAL             \n` +
    `        BUKTI TRANSAKSI ELEKTRONIK       \n` +
    `========================================\n` +
    `TANGGAL   : ${datePart}\n` +
    (timePart ? `WAKTU     : ${timePart}\n` : '') +
    `PENGGUNA  : ${receipt.userName || 'Pengguna ASCEND'}\n` +
    `JENIS     : ${receipt.type}\n` +
    `KATEGORI  : ${receipt.category}\n` +
    (receipt.title ? `KET.      : ${receipt.title}\n` : '') +
    `----------------------------------------\n` +
    `SALDO AWAL: ${formattedBefore}\n` +
    `NOMINAL   : ${formattedAmount}\n` +
    `----------------------------------------\n` +
    `TOTAL     : ${formattedAmount}\n` +
    `SISA SALDO: ${formattedAfter}\n` +
    `========================================\n` +
    `  *** SIMPAN STRUK SEBAGAI BUKTI SAH *** \n` +
    `========================================`;

  // Salin teks struk format kode
  const handleCopyText = async () => {
    setIsPaused(true);
    try {
      await navigator.clipboard.writeText(receiptPlainText);
      setShareFeedback('Teks struk berhasil disalin!');
      setTimeout(() => setShareFeedback(null), 2500);
    } catch {
      setShareFeedback('Gagal menyalin teks.');
      setTimeout(() => setShareFeedback(null), 2000);
    }
  };

  // Fungsi Bagikan Struk (Web Share API atau unduh PDF resmi)
  const handleShare = async () => {
    setIsPaused(true);
    setIsProcessingShare(true);
    setShareFeedback(null);

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Bukti Transaksi ASCEND - ${receipt.title || receipt.type}`,
          text: receiptPlainText,
        });
        setShareFeedback('Bukti berhasil dibagikan!');
        setTimeout(() => setShareFeedback(null), 3000);
        setIsProcessingShare(false);
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          setIsProcessingShare(false);
          return;
        }
      }
    }

    try {
      generateTransactionReceiptPDF(receipt);
      setShareFeedback('Bukti transaksi PDF berhasil diunduh!');
      setTimeout(() => setShareFeedback(null), 3500);
    } catch {
      setShareFeedback('Gagal menyiapkan bukti.');
      setTimeout(() => setShareFeedback(null), 2500);
    } finally {
      setIsProcessingShare(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="w-full max-w-[360px] sm:max-w-[390px] my-auto py-2 flex flex-col items-center"
      >
        <AnimatePresence mode="wait">
          {stage === 'checkmark' ? (
            /* TAHAP 1: TANDA CENTANG SUKSES DENGAN ANIMASI STAGGER */
            <motion.div
              key="tx-success-checkmark-stage"
              variants={prefersReducedMotion ? undefined : checkmarkContainerVariants}
              initial={prefersReducedMotion ? { opacity: 0 } : 'hidden'}
              animate={prefersReducedMotion ? { opacity: 1 } : 'visible'}
              exit={prefersReducedMotion ? { opacity: 0 } : 'exit'}
              className="w-full py-10 px-6 flex flex-col items-center text-center select-none"
            >
              {/* 1. Lingkaran & Centang Animasi */}
              <motion.div
                variants={prefersReducedMotion ? undefined : checkmarkItemVariants}
                className="relative flex items-center justify-center mb-5"
              >
                {!prefersReducedMotion && (
                  <>
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.65, opacity: 0.75 }}
                      animate={{ scale: 1.85, opacity: 0 }}
                      transition={{ duration: 0.75, ease: 'easeOut' }}
                      className="absolute inset-0 rounded-full border-2 border-emerald-400/75 pointer-events-none"
                    />
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.75, opacity: 0.5 }}
                      animate={{ scale: 1.45, opacity: 0 }}
                      transition={{ duration: 0.65, delay: 0.14, ease: 'easeOut' }}
                      className="absolute inset-0 rounded-full bg-emerald-400/20 pointer-events-none"
                    />
                  </>
                )}
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 flex items-center justify-center shadow-[0_14px_36px_rgba(16,185,129,0.45)] border-2 border-emerald-200/40 relative">
                  <svg viewBox="0 0 24 24" className="w-10 h-10 text-white" aria-hidden="true">
                    <motion.path
                      d="M5 13l4 4L19 7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={
                        prefersReducedMotion
                          ? { pathLength: 1, opacity: 1 }
                          : { pathLength: 0, opacity: 0 }
                      }
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: prefersReducedMotion ? 0.01 : 0.36,
                        delay: prefersReducedMotion ? 0 : 0.12,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    />
                  </svg>
                </div>
              </motion.div>

              {/* 2. Judul Status Sukses */}
              <motion.h3
                variants={prefersReducedMotion ? undefined : checkmarkItemVariants}
                className="text-xl sm:text-2xl font-black tracking-tight text-white"
              >
                Transaksi Berhasil!
              </motion.h3>

              {/* 3. Nominal Transaksi */}
              <motion.p
                variants={prefersReducedMotion ? undefined : checkmarkItemVariants}
                className="mt-1.5 text-lg sm:text-xl font-black font-mono tabular-nums text-emerald-300"
              >
                {formattedAmount}
              </motion.p>

              {/* 4. Keterangan Menyiapkan Struk */}
              <motion.p
                variants={prefersReducedMotion ? undefined : checkmarkItemVariants}
                className="mt-2 text-xs font-medium text-slate-300 tracking-wide"
              >
                Mencetak bukti transaksi...
              </motion.p>
            </motion.div>
          ) : (
            /* TAHAP 2: STRUK MUNCUL DARI BAWAH DENGAN ANIMASI STAGGER */
            <motion.div
              key="tx-success-receipt-stage"
              variants={prefersReducedMotion ? undefined : receiptWrapperVariants}
              initial={prefersReducedMotion ? { opacity: 0 } : 'hidden'}
              animate={prefersReducedMotion ? { opacity: 1 } : 'visible'}
              exit={prefersReducedMotion ? { opacity: 0 } : 'exit'}
              className="w-full flex flex-col items-center"
            >
              {/* KARTU STRUK KOTAK ASLI (RECTANGULAR FLAT PAPER BOX - ZERO CURVES) */}
              <div className="w-full bg-[#FAF9F5] text-slate-900 rounded-none shadow-2xl relative border-2 border-slate-300 font-mono overflow-hidden">
                <div className="pt-4 px-5 sm:px-6 pb-3">
                  {/* Stagger 1: Header Struk: Status & Tombol Tutup */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="flex items-center justify-between border-b-2 border-dashed border-slate-300 pb-3 mb-3"
                  >
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-emerald-700 text-white font-mono text-[10px] font-bold uppercase tracking-wider rounded-none">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>[ LUNAS / BERHASIL ]</span>
                    </span>

                    <button
                      type="button"
                      onClick={onClose}
                      className="p-1 rounded-none text-slate-400 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
                      title="Tutup"
                      aria-label="Tutup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>

                  {/* Stagger 2: Nama Toko / Header POS Struk */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="text-center mb-4"
                  >
                    <div className="font-mono font-black text-base sm:text-lg tracking-wider text-slate-900 uppercase">
                      ASCEND JOURNAL
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 uppercase tracking-widest mt-0.5">
                      ================================
                    </div>
                    <div className="text-[10px] font-mono font-bold text-slate-600 uppercase tracking-wider">
                      BUKTI TRANSAKSI ELEKTRONIK
                    </div>
                  </motion.div>

                  {/* Stagger 3: SEKSI 1 Rincian Data Monospace / Kode */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="space-y-1.5 text-xs font-mono"
                  >
                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-slate-500 shrink-0">TANGGAL</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {datePart}
                      </span>
                    </div>

                    {timePart && (
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-slate-500 shrink-0">WAKTU</span>
                        <span className="font-semibold text-slate-900 text-right">
                          {timePart}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-slate-500 shrink-0">PENGGUNA</span>
                      <span className="font-bold text-slate-900 text-right truncate max-w-[60%]">
                        {receipt.userName || 'Pengguna ASCEND'}
                      </span>
                    </div>

                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-slate-500 shrink-0">JENIS</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {receipt.type}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-500 shrink-0">KATEGORI</span>
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 border border-emerald-300 text-[11px] rounded-none">
                        {receipt.category === 'Tabungan' || receipt.category === 'Tabungan Target' ? (
                          <PiggyBank className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Wallet className="w-3 h-3 text-emerald-700" />
                        )}
                        <span>[{receipt.category.toUpperCase()}]</span>
                      </span>
                    </div>

                    {receipt.title && (
                      <div className="flex justify-between items-start gap-2 pt-0.5">
                        <span className="text-slate-500 shrink-0">KET.</span>
                        <span className="text-slate-800 text-right break-words max-w-[65%] font-medium">
                          {receipt.title}
                        </span>
                      </div>
                    )}
                  </motion.div>

                  {/* Garis Putus-Putus Pembatas Monospace */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="border-b-2 border-dashed border-slate-300 my-3"
                  />

                  {/* Stagger 4: SEKSI 2 Rincian Nominal & Saldo */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="space-y-1.5 text-xs font-mono"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-500">SALDO SEBELUM</span>
                      <span className="text-slate-700 font-semibold text-right">
                        {formattedBefore}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-800 font-bold">NOMINAL</span>
                      <span className="text-slate-900 font-black text-right">
                        {formattedAmount}
                      </span>
                    </div>
                  </motion.div>

                  {/* Garis Tebal Solid Sebelum Total */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="border-b-2 border-slate-900 my-2.5"
                  />

                  {/* Stagger 5: SEKSI 3 Total & Saldo Akhir */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="space-y-1.5 font-mono"
                  >
                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-xs sm:text-sm font-black text-slate-900 uppercase">
                        TOTAL BAYAR
                      </span>
                      <span className="text-lg sm:text-xl font-black text-emerald-700 text-right">
                        {formattedAmount}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-2 text-xs pt-1.5 border-t border-dashed border-slate-200">
                      <span className="text-slate-500">SALDO AKHIR</span>
                      <span className="font-bold text-emerald-800 text-right">
                        {formattedAfter}
                      </span>
                    </div>
                  </motion.div>

                  {/* Stagger 6: Footer Kasir */}
                  <motion.div
                    variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                    className="mt-3.5 pt-2 border-t-2 border-dashed border-slate-300 text-center font-mono"
                  >
                    <p className="text-[9.5px] font-mono text-slate-500 uppercase tracking-wider">
                      *** SIMPAN STRUK INI SEBAGAI BUKTI SAH ***
                    </p>
                  </motion.div>
                </div>

                {/* Garis Sobekan Kertas Struk Kotak Otentik */}
                <motion.div
                  variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                  className="border-t-2 border-dashed border-slate-300 py-1.5 px-3 bg-slate-100/80 text-center font-mono text-[9px] uppercase tracking-widest text-slate-500 select-none"
                >
                  - - - - - SOBEK / POTONG DISINI - - - - -
                </motion.div>
              </div>

              {/* Notifikasi Toast Feedback */}
              {shareFeedback && (
                <div className="mt-2.5 px-3.5 py-1.5 rounded-none bg-emerald-600 text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg animate-in fade-in slide-in-from-top-2 duration-200">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{shareFeedback}</span>
                </div>
              )}

              {/* Stagger 7: TOMBOL AKSI: SALIN, BAGIKAN & SELESAI */}
              <motion.div
                variants={prefersReducedMotion ? undefined : receiptStaggerSectionVariants}
                className="w-full space-y-2 pt-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="w-full bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-600 font-mono font-bold py-2.5 px-2 rounded-none flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-[0.99] text-xs uppercase tracking-wider"
                    title="Salin teks struk ke clipboard"
                  >
                    <Copy className="w-3.5 h-3.5 text-emerald-700" />
                    <span>SALIN STRUK</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    disabled={isProcessingShare}
                    className="w-full bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-600 font-mono font-bold py-2.5 px-2 rounded-none flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-[0.99] text-xs uppercase tracking-wider disabled:opacity-70"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{isProcessingShare ? 'PROSES...' : 'BAGIKAN'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-bold py-3 px-4 rounded-none flex items-center justify-center shadow-md shadow-emerald-700/25 transition-all cursor-pointer active:scale-[0.99] text-xs sm:text-sm uppercase tracking-wider"
                >
                  SELESAI (OK)
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
