import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion, useScroll, useSpring, useTransform, PanInfo } from 'motion/react';
import { ArrowUpRight, Target } from 'lucide-react';
import { NavTab, TargetGoalCategory, TargetItem } from '../types';
import {
  getSavingsTargetProgress,
  getTargetDeadlineMeta,
  isSavingsTarget,
  normalizeTargetItem,
} from '../utils/targetUtils';
import overlayPribadi from '../assets/images/overlay_pribadi_finansial_1797105329479.jpg';

interface TargetCarouselSectionProps {
  targets?: TargetItem[];
  currencySymbol?: string;
  theme?: 'dark' | 'light';
  onNavigateToTab: (tab: NavTab) => void;
  className?: string;
  enableSharedLayout?: boolean;
}

interface CategoryVisualConfig {
  overlaySrc?: string;
  overlayAlt?: string;
  overlayPositionClass?: string;
  overlayFrameClass?: string;
  cardSurfaceClass: string;
  borderClass: string;
  shadowClass: string;
  scrimClass: string;
  eyebrowClass: string;
  barFillClass: string;
  dividerClass: string;
}

const MOTIVATIONAL_QUOTES_BY_CATEGORY: Record<
  TargetGoalCategory,
  { savings: string[]; life: string[] }
> = {
  Spiritual: {
    savings: ['Niat baik pasti dimudahkan', 'Tabung rutin wujudkan ibadah'],
    life: ['Jaga niat dan istiqomah', 'Langkah ikhlas bawa berkah'],
  },
  Pendidikan: {
    savings: ['Bekal ilmu masa depan', 'Investasi terbaik untuk ilmu'],
    life: ['Terus belajar raih puncak', 'Ilmu terang masa depan'],
  },
  Karier: {
    savings: ['Langkah cerdas bangun karier', 'Fokus capai kemandirian finansial'],
    life: ['Karya nyata wujudkan sukses', 'Fokus berkarya setiap hari'],
  },
  'Pengembangan Diri': {
    savings: ['Konsisten bangun versi terbaik', 'Sedikit demi sedikit terkumpul'],
    life: ['Terus melangkah jangan berhenti', 'Tekad kuat raih puncak'],
  },
  Pribadi: {
    savings: ['Sisihkan sedikit demi mimpi', 'Pasti bisa kamu capai'],
    life: ['Fokus wujudkan impian besarmu', 'Pasti bisa kamu capai'],
  },
  Finansial: {
    savings: ['Sisihkan rutin wujudkan target', 'Langkah cerdas capai finansial'],
    life: ['Kelola dana demi masa depan', 'Langkah cerdas capai finansial'],
  },
};

function getMotivationalLine(target: TargetItem, isSavings: boolean): string {
  if (target.status === 'Nonaktif') {
    return 'Siap lanjut kapan saja';
  }
  const pool =
    MOTIVATIONAL_QUOTES_BY_CATEGORY[target.category]?.[isSavings ? 'savings' : 'life'] ??
    ['Pasti bisa kamu capai'];

  const seedSource = `${target.id}:${target.title}`;
  let hash = 0;
  for (let i = 0; i < seedSource.length; i++) {
    hash = (hash * 31 + seedSource.charCodeAt(i)) >>> 0;
  }
  const chosen = pool[hash % pool.length];
  return chosen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function getCategoryVisual(rawCategory: string, isLight: boolean): CategoryVisualConfig {
  const key = rawCategory.trim().toLowerCase();

  if (key === 'spiritual') {
    return {
      overlaySrc: '/assets/aistudio/image_2f2c7dc3.png',
      overlayAlt: 'Nuansa ibadah di dalam masjid bercahaya hijau zamrud',
      overlayPositionClass: 'object-[58%_68%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#064E3B] via-[#054434] to-[#0A664E]',
      borderClass: isLight ? 'border-emerald-500/35' : 'border-emerald-400/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(6,78,59,0.42)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#043628]/95 from-0% via-[#043628]/82 via-44% to-transparent to-76%',
      eyebrowClass: 'text-amber-300',
      barFillClass: 'bg-amber-400',
      dividerClass: 'border-emerald-200/25',
    };
  }

  if (key === 'pendidikan') {
    return {
      overlaySrc: '/assets/aistudio/image_9515463b.png',
      overlayAlt: 'Nuansa papan tulis, topi toga, buku, dan tabungan pendidikan',
      overlayPositionClass: 'object-[72%_56%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#1A2136] via-[#222B46] to-[#2C3759]',
      borderClass: isLight ? 'border-indigo-400/40' : 'border-indigo-400/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(26,33,54,0.44)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#1A2136]/96 from-0% via-[#1A2136]/84 via-44% to-transparent to-76%',
      eyebrowClass: 'text-amber-200',
      barFillClass: 'bg-amber-300',
      dividerClass: 'border-indigo-200/25',
    };
  }

  if (key === 'karier' || key === 'karir') {
    return {
      overlaySrc: '/assets/aistudio/image_762180b8.png',
      overlayAlt: 'Nuansa kantor dan profesional tersenyum di depan laptop',
      overlayPositionClass: 'object-[75%_18%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#0B3552] via-[#0F4970] to-[#135C8C]',
      borderClass: isLight ? 'border-sky-400/40' : 'border-sky-400/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(11,53,82,0.42)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#0B3552]/96 from-0% via-[#0B3552]/84 via-44% to-transparent to-76%',
      eyebrowClass: 'text-sky-200',
      barFillClass: 'bg-sky-300',
      dividerClass: 'border-sky-200/25',
    };
  }

  if (key === 'pengembangan diri') {
    return {
      overlaySrc: '/assets/aistudio/image_facde32f.png',
      overlayAlt: 'Nuansa menulis jurnal pengembangan diri saat senja',
      overlayPositionClass: 'object-[68%_65%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#35261B] via-[#463223] to-[#5B412D]',
      borderClass: isLight ? 'border-amber-700/35' : 'border-amber-300/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(53,38,27,0.42)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#2D2016]/95 from-0% via-[#2D2016]/84 via-44% to-transparent to-76%',
      eyebrowClass: 'text-amber-200',
      barFillClass: 'bg-amber-300',
      dividerClass: 'border-amber-200/25',
    };
  }

  if (key === 'finansial') {
    return {
      overlaySrc: overlayPribadi,
      overlayAlt: 'Nuansa target finansial dan tabungan',
      overlayPositionClass: 'object-[88%_12%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#0C545C] via-[#0F6972] to-[#13808B]',
      borderClass: isLight ? 'border-teal-400/40' : 'border-teal-400/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(12,84,92,0.4)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#0B4F56]/96 from-0% via-[#0B4F56]/84 via-44% to-transparent to-74%',
      eyebrowClass: 'text-teal-200',
      barFillClass: 'bg-emerald-300',
      dividerClass: 'border-teal-200/25',
    };
  }

  if (key === 'pribadi') {
    return {
      overlaySrc: '/assets/aistudio/image_514a6068.png',
      overlayAlt: 'Meja kerja hangat dengan buku catatan, pena, secangkir kopi, dan laptop',
      overlayPositionClass: 'object-[75%_62%]',
      cardSurfaceClass: 'bg-gradient-to-br from-[#2B2018] via-[#3A2B20] to-[#4E392B]',
      borderClass: isLight ? 'border-amber-700/35' : 'border-amber-300/25',
      shadowClass: isLight
        ? 'shadow-[0_14px_30px_-10px_rgba(43,32,24,0.44)]'
        : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
      scrimClass:
        'bg-gradient-to-r from-[#221912]/96 from-0% via-[#221912]/84 via-44% to-transparent to-76%',
      eyebrowClass: 'text-amber-200',
      barFillClass: 'bg-amber-300',
      dividerClass: 'border-amber-200/25',
    };
  }

  // Fallback warna khusus untuk kategori lainnya
  return {
    cardSurfaceClass: 'bg-gradient-to-br from-[#312B5B] via-[#3F3775] to-[#4F4691]',
    borderClass: isLight ? 'border-violet-400/35' : 'border-violet-400/25',
    shadowClass: isLight
      ? 'shadow-[0_14px_30px_-10px_rgba(49,43,91,0.38)]'
      : 'shadow-[0_14px_32px_-8px_rgba(2,6,23,0.65)]',
    scrimClass:
      'bg-gradient-to-r from-[#2D2754]/96 from-0% via-[#2D2754]/84 via-44% to-transparent to-76%',
    eyebrowClass: 'text-violet-200',
    barFillClass: 'bg-violet-300',
    dividerClass: 'border-violet-200/25',
  };
}

function formatNominal(amount: number, currencySymbol: string): string {
  const safeVal = Math.max(0, Math.round(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(safeVal);
  return `${currencySymbol} ${formatted}`;
}

export const TargetCarouselSection: React.FC<TargetCarouselSectionProps> = ({
  targets = [],
  currencySymbol = 'Rp',
  theme = 'light',
  onNavigateToTab,
  className = '',
  enableSharedLayout = true,
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const shouldUseSharedLayout = Boolean(enableSharedLayout && !prefersReducedMotion);
  const sharedSpring = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.85 };

  const normalizedTargets = useMemo(() => {
    const mapped = targets.map((t) => normalizeTargetItem(t));
    return mapped.sort((a, b) => {
      if (a.status === b.status) return 0;
      return a.status === 'Aktif' ? -1 : 1;
    });
  }, [targets]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const smoothScrollProgress = useSpring(scrollYProgress, { stiffness: 150, damping: 28, mass: 0.4 });
  const artworkParallaxY = useTransform(smoothScrollProgress, [0, 1], [-16, 16]);

  const totalSlides = normalizedTargets.length;
  const safeIndex = totalSlides > 0 ? Math.min(activeIndex, totalSlides - 1) : 0;

  useEffect(() => {
    if (activeIndex !== safeIndex) {
      setActiveIndex(safeIndex);
    }
  }, [activeIndex, safeIndex]);

  useEffect(() => {
    if (totalSlides <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [totalSlides, isPaused, prefersReducedMotion]);

  const goToIndex = (nextIdx: number) => {
    if (totalSlides <= 1) return;
    const bounded = ((nextIdx % totalSlides) + totalSlides) % totalSlides;
    setDirection(nextIdx >= safeIndex ? 1 : -1);
    setActiveIndex(bounded);
  };

  const handlePrev = () => {
    if (totalSlides <= 1) return;
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const handleNext = () => {
    if (totalSlides <= 1) return;
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    swipeStartXRef.current = touch.clientX;
    swipeStartYRef.current = touch.clientY;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (totalSlides <= 1) return;
    const touch = e.changedTouches[0];
    const startX = swipeStartXRef.current;
    const startY = swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;

    if (touch && startX !== null && startY !== null && prefersReducedMotion) {
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        if (dx < 0) handleNext();
        else handlePrev();
      }
    }
    window.setTimeout(() => setIsPaused(false), 1800);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (totalSlides > 1) {
      if (info.offset.x < -38 || info.velocity.x < -280) {
        handleNext();
      } else if (info.offset.x > 38 || info.velocity.x > 280) {
        handlePrev();
      }
    }
    window.setTimeout(() => setIsPaused(false), 1800);
  };

  const currentTarget = totalSlides > 0 ? normalizedTargets[safeIndex] : null;

  return (
    <section
      ref={sectionRef}
      aria-label="Target Pilihan Anda"
      className={`relative w-full ${className}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Header Seksi Ringkas */}
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <h3
            className={`text-[15px] sm:text-base lg:text-lg font-extrabold tracking-tight truncate ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
            style={{ fontFamily: "'Bricolage Grotesque', 'Outfit', sans-serif" }}
          >
            Target Impianmu
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <motion.button
            type="button"
            layoutId={shouldUseSharedLayout ? 'shared-targets-action' : undefined}
            transition={sharedSpring}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
            onClick={() => onNavigateToTab('targets')}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer py-1 px-1.5 rounded-lg ${
              isLight
                ? 'text-teal-700 hover:text-teal-900 hover:bg-teal-50'
                : 'text-teal-400 hover:text-teal-300 hover:bg-slate-800/70'
            }`}
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            <span>Semua Target</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </motion.button>
        </div>
      </div>

      {/* Empty State jika belum ada target */}
      {!currentTarget ? (
        <motion.div
          layoutId={shouldUseSharedLayout ? 'shared-targets-empty' : undefined}
          transition={sharedSpring}
          className="rounded-[14px] md:rounded-[18px] border border-teal-400/30 bg-gradient-to-br from-[#0B4F55] via-[#0E646C] to-[#127C85] text-white px-4 py-4 sm:px-5 sm:py-5 md:px-7 md:py-6 min-h-[144px] md:min-h-[205px] lg:min-h-[224px] flex items-center justify-between gap-4 shadow-[0_12px_26px_-10px_rgba(11,79,85,0.42)]"
        >
          <div className="min-w-0">
            <p
              className="text-[10px] font-bold uppercase tracking-wider mb-0.5 text-teal-200"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              Mulai Susun Sasaran
            </p>
            <h4
              className="text-base sm:text-lg font-extrabold leading-snug mb-0.5 text-white"
              style={{ fontFamily: "'Bricolage Grotesque', 'Outfit', sans-serif" }}
            >
              Belum ada target tercatat
            </h4>
            <p
              className="text-xs text-white/85"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              Mulai langkah kecilmu sekarang
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToTab('targets')}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-white text-[#0B4F55] hover:bg-teal-50 transition-colors cursor-pointer active:scale-95"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            <Target className="w-4 h-4" />
            <span>Buat Target</span>
          </button>
        </motion.div>
      ) : (
        /* Carousel Track */
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative overflow-x-clip rounded-[14px] touch-pan-y select-none"
        >
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            {(() => {
              const target = currentTarget;
              const isSavings = isSavingsTarget(target);
              const visual = getCategoryVisual(target.category, isLight);
              const motivation = getMotivationalLine(target, isSavings);
              const savingsStats = isSavings ? getSavingsTargetProgress(target) : null;
              const isActiveStatus = target.status === 'Aktif';
              const showOverlayImage =
                Boolean(visual.overlaySrc) && !failedImages[target.category];

              return (
                <motion.article
                  key={`${target.id}-${safeIndex}`}
                  layoutId={shouldUseSharedLayout ? `shared-target-card-${target.id}` : undefined}
                  custom={direction}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: direction > 0 ? 28 : -28 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: direction > 0 ? -28 : 28 }
                  }
                  drag={totalSlides > 1 && !prefersReducedMotion ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.22}
                  onDragStart={() => setIsPaused(true)}
                  onDragEnd={handleDragEnd}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : {
                          duration: 0.26,
                          ease: [0.22, 1, 0.36, 1],
                          layout: sharedSpring,
                        }
                  }
                  className={`relative w-full min-h-[154px] sm:min-h-[176px] md:min-h-[236px] lg:min-h-[276px] rounded-[14px] md:rounded-[18px] border overflow-hidden text-white transition-colors ${
                    totalSlides > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${visual.cardSurfaceClass} ${visual.borderClass} ${visual.shadowClass}`}
                >
                  {/* Layer 1: Overlay Ilustrasi Jernih (di laptop/desktop dibingkai proporsional di sisi kanan agar tidak terpotong) */}
                  {showOverlayImage && visual.overlaySrc && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 md:left-auto md:right-0 md:w-[58%] lg:w-[48%] pointer-events-none select-none md:[mask-image:linear-gradient(to_right,transparent_0%,black_24%,black_100%)]"
                    >
                      <motion.img
                        src={visual.overlaySrc}
                        alt={visual.overlayAlt || target.category}
                        referrerPolicy="no-referrer"
                        style={
                          prefersReducedMotion
                            ? undefined
                            : { y: artworkParallaxY, scale: 1.07 }
                        }
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [target.category]: true,
                          }))
                        }
                        className={`${
                          visual.overlayFrameClass || 'w-full h-full'
                        } object-cover ${
                          visual.overlayPositionClass || 'object-[88%_12%]'
                        } opacity-100 pointer-events-none select-none will-change-transform`}
                      />
                    </div>
                  )}

                  {/* Layer 2: Scrim Gradasi Searah Warna Kartu + Pelindung Bawah agar Teks & Persentase Kontras */}
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 pointer-events-none ${visual.scrimClass}`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/25 via-transparent to-transparent"
                  />

                  {/* Layer 3: Konten Kartu */}
                  <div
                    className="relative z-10 px-4 py-4 sm:px-5 sm:py-5 md:px-7 md:py-6 lg:px-8 lg:py-7 flex flex-col justify-between min-h-[154px] sm:min-h-[176px] md:min-h-[236px] lg:min-h-[276px]"
                    style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}
                  >
                    {/* Baris Atas: Kategori + Status Aktif/Nonaktif */}
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <span
                        className={`text-[10.5px] font-bold uppercase tracking-[0.11em] truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] ${visual.eyebrowClass}`}
                      >
                        {target.category}
                        {(() => {
                          const dMeta = getTargetDeadlineMeta(target.deadlineDate);
                          return dMeta ? ` · ${dMeta.shortDate}` : '';
                        })()}
                      </span>

                      <div className="inline-flex items-center gap-1.5 shrink-0 px-2 py-0.5 rounded-md bg-slate-950/55 backdrop-blur-xs border border-white/20">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActiveStatus ? 'bg-emerald-400' : 'bg-slate-400'
                          }`}
                        />
                        <span
                          className={`text-[10.5px] font-semibold leading-none ${
                            isActiveStatus ? 'text-emerald-200' : 'text-slate-200'
                          }`}
                        >
                          {target.status}
                        </span>
                      </div>
                    </div>

                    {/* Bagian Tengah: Nama Target (tampil utuh tanpa terpotong) + Kalimat Penyemangat */}
                    <div className="max-w-[64%] sm:max-w-[58%] md:max-w-[52%] lg:max-w-[49%] my-auto">
                      <h4
                        className="text-[15.5px] sm:text-[18.5px] md:text-[21px] lg:text-[23px] font-extrabold leading-[1.22] tracking-[-0.015em] text-white break-words drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                        style={{
                          fontFamily: "'Bricolage Grotesque', 'Outfit', sans-serif",
                        }}
                      >
                        {target.title}
                      </h4>

                      <p className="mt-1 lg:mt-1.5 text-[11.5px] sm:text-[13px] lg:text-[14.5px] font-medium leading-snug text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                        {motivation}
                      </p>
                    </div>

                    {/* Bagian Bawah: Khusus Target Finansial tampilkan pencapaian nominal + progres; Target Kehidupan tidak tampilkan nominal */}
                    {isSavings && savingsStats ? (
                      <div
                        className={`mt-2.5 lg:mt-3.5 pt-2 lg:pt-3 border-t max-w-[60%] sm:max-w-[56%] md:max-w-[50%] lg:max-w-[46%] ${visual.dividerClass}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5 lg:mb-2">
                          <div className="flex items-baseline gap-1 min-w-0 flex-wrap tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                            <span className="text-[13px] sm:text-[15px] lg:text-[17px] font-extrabold text-white">
                              {formatNominal(savingsStats.targetAmount, currencySymbol)}
                            </span>
                          </div>
                          <span className="text-[11px] lg:text-xs font-extrabold tabular-nums shrink-0 px-1.5 py-0.5 rounded-md bg-slate-950/55 text-white border border-white/20 backdrop-blur-xs">
                            {savingsStats.percent}%
                          </span>
                        </div>

                        <div className="w-full h-1.5 lg:h-2 rounded-full overflow-hidden bg-white/25">
                          <div
                            className={`h-full rounded-full transition-[width] duration-500 ${visual.barFillClass}`}
                            style={{ width: `${Math.max(4, savingsStats.barPercent)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 lg:mt-3 flex items-center justify-between max-w-[60%] sm:max-w-[56%] md:max-w-[50%] lg:max-w-[46%]">
                        <button
                          type="button"
                          onClick={() => onNavigateToTab('targets')}
                          className="inline-flex items-center gap-1 text-[11.5px] lg:text-[13px] font-semibold text-white hover:text-white/90 transition-colors cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]"
                        >
                          <span>Lihat detail target</span>
                          <ArrowUpRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })()}
          </AnimatePresence>
        </div>
      )}

      {/* Indikator Titik Simetris di Bawah Carousel (Geser Langsung Kartu untuk Berpindah) */}
      {totalSlides > 1 && (
        <div
          className="flex items-center justify-center gap-1.5 mt-3 min-w-0 flex-wrap"
          role="tablist"
          aria-label="Navigasi slide target"
        >
          {normalizedTargets.map((item, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={item.id || idx}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`Target ${idx + 1}: ${item.title}`}
                onClick={() => goToIndex(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isSelected
                    ? `w-6 ${isLight ? 'bg-teal-600' : 'bg-teal-400'}`
                    : `w-1.5 ${
                        isLight
                          ? 'bg-slate-300 hover:bg-slate-400'
                          : 'bg-slate-700 hover:bg-slate-600'
                      }`
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
