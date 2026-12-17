import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AppLogo } from './AppLogo';

export const AppSplashScreen: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  const isDark = useMemo(() => {
    try {
      if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
        return true;
      }
      return localStorage.getItem('ascend_theme') === 'dark';
    } catch {
      return false;
    }
  }, []);

  return (
    <motion.div
      role="status"
      aria-label="Memuat Ascend Journal"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.12 } }
          : {
              opacity: 0,
              scale: 1.03,
              transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
            }
      }
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden select-none will-change-[transform,opacity] ${
        isDark ? 'bg-[#0B1222] text-white' : 'bg-[#F7FAF9] text-slate-900'
      }`}
    >
      {/* Aksen cahaya radial ringan tanpa backdrop-blur */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 48%, rgba(20, 184, 166, 0.16) 0%, rgba(16, 27, 51, 0.35) 44%, transparent 72%)'
            : 'radial-gradient(circle at 50% 48%, rgba(16, 185, 129, 0.12) 0%, rgba(20, 184, 166, 0.05) 44%, transparent 72%)',
        }}
      />

      {/* Konten Logo ASCEND di Tengah Layar */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6">
        <div className="relative flex items-center justify-center mb-4">
          {/* Cincin gelombang halus saat logo muncul */}
          {!prefersReducedMotion && (
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.68, opacity: 0.55 }}
              animate={{ scale: 1.5, opacity: 0 }}
              transition={{ duration: 0.72, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute inset-0 rounded-[30px] border-2 pointer-events-none will-change-[transform,opacity] ${
                isDark ? 'border-teal-400/50' : 'border-emerald-500/40'
              }`}
            />
          )}

          {/* Kartu Emblem Logo dengan GPU Scale Pop */}
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.58, opacity: 0, y: 10 }}
            animate={
              prefersReducedMotion
                ? { scale: 1, opacity: 1, y: 0 }
                : { scale: [0.58, 1.07, 1], opacity: 1, y: 0 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.12 }
                : {
                    scale: { duration: 0.52, times: [0, 0.65, 1], ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.3, ease: 'easeOut' },
                    y: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
                  }
            }
            className={`w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] sm:rounded-[32px] p-3 flex items-center justify-center border will-change-[transform,opacity] ${
              isDark
                ? 'bg-[#101B33] border-teal-400/30 shadow-[0_18px_44px_-10px_rgba(0,0,0,0.75),0_0_28px_-8px_rgba(45,212,191,0.28)]'
                : 'bg-white border-emerald-200/90 shadow-[0_18px_42px_-12px_rgba(4,120,87,0.18),0_6px_16px_-6px_rgba(15,23,42,0.08)]'
            }`}
          >
            <AppLogo size="2xl" theme={isDark ? 'dark' : 'light'} />
          </motion.div>
        </div>

        {/* Wordmark ASCEND & Subjudul JOURNAL */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.1 }
              : { duration: 0.36, delay: 0.16, ease: [0.22, 1, 0.36, 1] }
          }
          className="inline-flex flex-col items-center leading-tight will-change-[transform,opacity]"
        >
          <span
            className={`font-['Montserrat',sans-serif] font-extrabold text-2xl sm:text-3xl tracking-[0.16em] uppercase leading-none bg-clip-text text-transparent ${
              isDark
                ? 'bg-gradient-to-b from-[#FBBF24] to-[#F59E0B]'
                : 'bg-gradient-to-b from-[#D9822B] to-[#B85E14]'
            }`}
          >
            ASCEND
          </span>
          <span
            className={`font-['Montserrat',sans-serif] font-semibold text-xs sm:text-sm tracking-[0.34em] uppercase block mt-1.5 ${
              isDark ? 'text-[#5EEAD4]' : 'text-[#0E7469]'
            }`}
          >
            JOURNAL
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
};
