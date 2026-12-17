import React from 'react';
import { Lock, BellOff, X } from 'lucide-react';
import { NOTIFICATION_BLOCKED_GUIDE_MESSAGE } from '../utils/notifications';

interface BlockedNotificationGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme?: 'dark' | 'light';
}

export const BlockedNotificationGuideModal: React.FC<BlockedNotificationGuideModalProps> = ({
  isOpen,
  onClose,
  theme = 'light',
}) => {
  if (!isOpen) return null;

  const isLight = theme === 'light';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blocked-notif-guide-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 relative ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#0F172A] border-white/15 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panduan izin notifikasi"
          className={`absolute top-4 right-4 p-1.5 rounded-full transition-colors cursor-pointer ${
            isLight
              ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
              : 'text-white/50 hover:text-white hover:bg-white/10'
          }`}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-6">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-600'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
            }`}
          >
            <BellOff className="w-5 h-5" />
          </div>
          <div>
            <h3
              id="blocked-notif-guide-title"
              className="text-base font-bold leading-snug"
            >
              Izin Notifikasi Diblokir Browser
            </h3>
            <p
              className={`text-xs mt-0.5 ${
                isLight ? 'text-slate-500' : 'text-white/60'
              }`}
            >
              Perlu diaktifkan dari pengaturan situs browser
            </p>
          </div>
        </div>

        <div
          className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
            isLight
              ? 'bg-amber-50/80 border-amber-200 text-amber-950'
              : 'bg-amber-500/10 border-amber-500/25 text-amber-100'
          }`}
        >
          {NOTIFICATION_BLOCKED_GUIDE_MESSAGE}
        </div>

        <ol
          className={`space-y-2 text-xs pl-1 ${
            isLight ? 'text-slate-600' : 'text-white/80'
          }`}
        >
          <li className="flex items-start gap-2.5">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white'
              }`}
            >
              1
            </span>
            <span className="flex items-center gap-1.5 flex-wrap">
              <span>Klik ikon gembok</span>
              <Lock className="w-3.5 h-3.5 inline text-teal-600 dark:text-teal-400" />
              <span>atau setelan di bilah alamat URL.</span>
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white'
              }`}
            >
              2
            </span>
            <span>
              Buka <strong>Setelan Situs</strong> lalu ubah izin <strong>Notifikasi</strong> menjadi <strong>Izinkan</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white'
              }`}
            >
              3
            </span>
            <span>Tutup dialog ini, lalu klik tombol izin notifikasi kembali.</span>
          </li>
        </ol>

        <div className="pt-1 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
