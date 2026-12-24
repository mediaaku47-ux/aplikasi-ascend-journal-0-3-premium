import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { getAvatarSignedUrl } from '../lib/avatarService';
import { 
  Eye, 
  EyeOff, 
  ArrowUpRight, 
  Check, 
  Calendar, 
  Landmark,
  LayoutList,
  ChevronDown,
  Clock,
  CheckCircle2,
  CalendarX2
} from 'lucide-react';
import { 
  UserProfile, 
  Transaction, 
  Task, 
  NavTab, 
  Habit, 
  TargetItem, 
  QuickNote, 
  AppAnnouncement,
  CalendarEvent
} from '../types';
import { GlobalSearchBar } from './GlobalSearchBar';
import { AscendBrand } from './AscendBrand';
import { getRealToday, toISODateString } from '../utils/dateUtils';
import { parseCalendarCategory } from '../lib/calendarCategories';
import { UserLevelProgress } from '../utils/levelUtils';
import { NexAlignHeroIllustration } from './NexAlignHeroIllustration';
import { QuickAccessSection } from './QuickAccessSection';
import { RollingProfileBadge } from './RollingProfileBadge';
import { HeaderCurveOverlay } from './HeaderCurveOverlay';
import { TargetCarouselSection } from './TargetCarouselSection';
import { RollingCurrency } from './RollingNumber';
import { useIsDesktopViewport } from '../hooks/useIsDesktopViewport';

const mobileSignedAvatarCache = new Map<string, string>();

interface MobileDashboardHeroProps {
  userProfile: UserProfile;
  totalBalance: number;
  savingsBalance?: number;
  incomeToday: number;
  expenseToday: number;
  currencySymbol?: string;
  transactions: Transaction[];
  tasks: Task[];
  habits?: Habit[];
  targets?: TargetItem[];
  notes?: QuickNote[];
  calendarEvents?: CalendarEvent[];
  levelProgress?: UserLevelProgress;
  onOpenNewEntry: (type?: 'task' | 'habit' | 'transaction' | 'note') => void;
  onAddTransaction?: (tx: Transaction) => void;
  onNavigateToTab: (tab: NavTab) => void;
  onUpdateTasks?: (tasks: Task[]) => void;
  onUpdateHabits?: (habits: Habit[]) => void;
  onSaveNote?: (note: QuickNote) => void;
  onDeleteNote?: (id: string) => void;
  onOpenRoadmap?: () => void;
  onExportPDF?: () => void;
  onExportData?: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenFeedback?: () => void;
  onOpenSync?: () => void;
  onOpenAnnouncementsAdmin?: () => void;
  announcements?: AppAnnouncement[];
  isAdmin?: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onLogout?: () => void;
  suppressTargetSharedLayout?: boolean;
  staggerEntrance?: boolean;
}

export const MobileDashboardHero: React.FC<MobileDashboardHeroProps> = ({
  userProfile,
  totalBalance,
  savingsBalance = 275000,
  incomeToday,
  expenseToday,
  currencySymbol = 'Rp',
  transactions,
  tasks,
  habits = [],
  targets = [],
  notes = [],
  calendarEvents = [],
  levelProgress,
  onOpenNewEntry,
  onAddTransaction,
  onSaveNote,
  onNavigateToTab,
  onUpdateTasks,
  onOpenRoadmap,
  onOpenProfile,
  onOpenHelp,
  onExportPDF,
  onOpenAnnouncementsAdmin,
  announcements = [],
  isAdmin = false,
  theme = 'light',
  onToggleTheme,
  onLogout,
  suppressTargetSharedLayout = false,
  staggerEntrance = false,
}) => {
  const [isBalanceHidden, setIsBalanceHidden] = useState(false);
  const [isTodayAgendaOpen, setIsTodayAgendaOpen] = useState(false);
  const [launchingFeatureTab, setLaunchingFeatureTab] = useState<NavTab | null>(null);
  const featureNavTimerRef = useRef<number | null>(null);
  const walletCardRef = useRef<HTMLElement | null>(null);
  const featuresSectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollY, scrollYProgress: pageProgress } = useScroll();
  const smoothScrollY = useSpring(scrollY, { stiffness: 150, damping: 28, mass: 0.4 });
  const smoothPageProgress = useSpring(pageProgress, { stiffness: 160, damping: 30, mass: 0.35 });

  const headerCurveY = useTransform(smoothScrollY, [0, 200], [0, 16]);
  const headerCurveOpacity = useTransform(smoothScrollY, [0, 200], [1, 0.72]);
  const heroTextY = useTransform(smoothScrollY, [0, 240], [0, -8]);
  const heroIllusY = useTransform(smoothScrollY, [0, 280], [0, 20]);
  const heroIllusScale = useTransform(smoothScrollY, [0, 280], [1, 0.965]);
  const heroIllusOpacity = useTransform(smoothScrollY, [0, 280], [1, 0.86]);
  const heroGlowY = useTransform(smoothScrollY, [0, 280], [0, 28]);

  const { scrollYProgress: walletProgress } = useScroll({
    target: walletCardRef,
    offset: ['start end', 'end start'],
  });
  const smoothWalletProgress = useSpring(walletProgress, { stiffness: 150, damping: 28, mass: 0.4 });
  const walletGlowY = useTransform(smoothWalletProgress, [0, 1], [-16, 20]);
  const todayGlowY = useTransform(smoothWalletProgress, [0, 1], [-10, 14]);

  const { scrollYProgress: featuresProgress } = useScroll({
    target: featuresSectionRef,
    offset: ['start end', 'end start'],
  });
  const smoothFeaturesProgress = useSpring(featuresProgress, { stiffness: 150, damping: 28, mass: 0.4 });
  const featuresAuraY = useTransform(smoothFeaturesProgress, [0, 1], [-16, 16]);
  const scrollProgressOpacity = useTransform(smoothScrollY, [0, 48], [0, 1]);

  const shouldStagger = staggerEntrance && !prefersReducedMotion;
  const isDesktopViewport = useIsDesktopViewport();
  const realToday = getRealToday();
  const todayIso = useMemo(() => toISODateString(realToday.date), [realToday.year, realToday.monthIndex, realToday.day]);
  const currentDay = userProfile.selectedDay || realToday.day;
  const isLight = theme === 'light';

  useEffect(() => {
    return () => {
      if (featureNavTimerRef.current !== null) {
        window.clearTimeout(featureNavTimerRef.current);
        featureNavTimerRef.current = null;
      }
    };
  }, []);

  const handleFeatureTap = (tab: NavTab) => {
    if (launchingFeatureTab !== null) return;
    if (prefersReducedMotion || tab === 'agenda') {
      onNavigateToTab(tab);
      return;
    }

    setLaunchingFeatureTab(tab);
    featureNavTimerRef.current = window.setTimeout(() => {
      featureNavTimerRef.current = null;
      setLaunchingFeatureTab(null);
      onNavigateToTab(tab);
    }, 125);
  };

  const mainFeatures = useMemo<
    Array<{ tab: NavTab; label: string; title: string; src: string; fallbackSrc?: string }>
  >(
    () => [
      {
        tab: 'agenda' as NavTab,
        label: 'Agenda',
        title: 'Buka Agenda Harian',
        src: '/icons/agenda.svg',
        fallbackSrc: '/icons/agenda.jpg',
      },
      {
        tab: 'habits' as NavTab,
        label: 'Kebiasaan',
        title: 'Buka Pelacak Kebiasaan',
        src: '/icons/habits.svg',
        fallbackSrc: '/icons/habits.jpg',
      },
      {
        tab: 'finance' as NavTab,
        label: 'Keuangan',
        title: 'Buka Keuangan',
        src: '/icons/finance.svg',
        fallbackSrc: '/icons/finance.jpg',
      },
      {
        tab: 'progress' as NavTab,
        label: 'Perkembangan',
        title: 'Buka Analisis Perkembangan',
        src: '/icons/progress.svg',
        fallbackSrc: '/icons/progress.jpg',
      },
      {
        tab: 'targets' as NavTab,
        label: 'Target',
        title: 'Buka Target & Gol',
        src: '/icons/target.svg',
        fallbackSrc: '/icons/target.jpg',
      },
      {
        tab: 'notes' as NavTab,
        label: 'Catatan',
        title: 'Buka Catatan',
        src: '/icons/notes.svg',
        fallbackSrc: '/icons/notes.jpg',
      },
      {
        tab: 'archive' as NavTab,
        label: 'Arsip',
        title: 'Buka Arsip & Riwayat',
        src: '/icons/archive.svg',
        fallbackSrc: '/icons/archive.jpg',
      },
      {
        tab: 'calendar' as NavTab,
        label: 'Kalender',
        title: 'Buka Kalender Jadwal Acara',
        src: '/assets/aistudio/calendar-clock-icon_34472_41d92f8e.png',
      },
    ],
    [],
  );

  // Sinkronisasi jadwal khusus tanggal hari ini dari fitur Kalender
  const todayCalendarEvents = useMemo(() => {
    return (calendarEvents || [])
      .filter((ev) => (ev.date || '').slice(0, 10) === todayIso)
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.time || '99:99').localeCompare(b.time || '99:99');
      });
  }, [calendarEvents, todayIso]);

  const totalTodayAgendas = todayCalendarEvents.length;

  // Nilai nominal saldo dan transaksi riil dari Supabase (tanpa angka dummy / fallback)
  const displayTotalBalance = totalBalance;
  const displayIncomeToday = incomeToday;
  const displayExpenseToday = expenseToday;

  const userEmail = userProfile.email || '';
  
  // Format nama asli pengguna secara bersih dari data Supabase
  const getCleanDisplayName = (name?: string, email?: string): string => {
    let raw = name?.trim() || '';
    if (!raw || raw.toLowerCase() === 'pengguna' || raw.includes('@')) {
      raw = (raw || email || '').split('@')[0];
    }
    const cleaned = raw.replace(/[._-]+/g, ' ').replace(/\d+$/, '').trim();
    if (!cleaned) return 'Pengguna';
    return cleaned
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  };
  const displayName = getCleanDisplayName(userProfile.name, userEmail);

  // Resolusi Foto Profil Pengguna untuk Header Mobile
  const [mobileAvatarUrl, setMobileAvatarUrl] = useState<string>(() => {
    const raw = userProfile?.avatarUrl || '';
    if (!raw) return '';
    if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http')) {
      return raw;
    }
    return mobileSignedAvatarCache.get(raw) || '';
  });

  useEffect(() => {
    let active = true;

    async function resolveAvatar() {
      const raw = userProfile?.avatarUrl;
      if (!raw) {
        setMobileAvatarUrl('');
        return;
      }
      if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http')) {
        setMobileAvatarUrl(raw);
        return;
      }
      const cached = mobileSignedAvatarCache.get(raw);
      if (cached) {
        setMobileAvatarUrl(cached);
        return;
      }
      try {
        const signed = await getAvatarSignedUrl(raw, 86400);
        if (active && signed) {
          mobileSignedAvatarCache.set(raw, signed);
          setMobileAvatarUrl(signed);
        } else if (active) {
          setMobileAvatarUrl('');
        }
      } catch {
        if (active) setMobileAvatarUrl('');
      }
    }

    resolveAvatar();
    return () => {
      active = false;
    };
  }, [userProfile?.avatarUrl]);

  return (
    <div 
      className={`w-full max-w-[1020px] mx-auto ${isLight ? 'bg-white text-slate-900' : 'bg-[#090D16] text-white'} px-3.5 md:px-0 pt-0 pb-[calc(96px+env(safe-area-inset-bottom,0px))] sm:pb-[calc(100px+env(safe-area-inset-bottom,0px))] font-sans selection:bg-[#2DD4BF]/30 transition-colors duration-200`}
      style={isLight ? {
        backgroundColor: '#FFFFFF',
      } : undefined}
    >
      
      {/* Indikator progres scroll halus berbasis GPU (hanya terlihat saat pengguna menggulir) */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothPageProgress, opacity: scrollProgressOpacity }}
          className={`md:hidden fixed top-[env(safe-area-inset-top,0px)] inset-x-0 h-[2.5px] origin-left z-50 pointer-events-none will-change-[transform,opacity] ${
            isLight
              ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500'
              : 'bg-gradient-to-r from-teal-400 via-cyan-300 to-emerald-400'
          }`}
        />
      )}

      {/* 1. HEADER ATAS (KHUSUS LAYAR HP - FULL-BLEED TOP SAFE AREA + FLUID CURVED HEADER) */}
      <header
        className={`md:hidden relative overflow-hidden -mx-3.5 px-4 pt-[calc(12px+env(safe-area-inset-top,0px))] pb-3.5 mb-3 flex items-center justify-between rounded-b-[26px] border-b transition-colors duration-200 ${
          isLight
            ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 text-white shadow-[0_10px_26px_-10px_rgba(3,45,34,0.48)]'
            : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 text-white shadow-[0_10px_26px_-10px_rgba(0,0,0,0.72)]'
        }`}
      >
        <motion.div
          aria-hidden="true"
          style={prefersReducedMotion ? undefined : { y: headerCurveY, opacity: headerCurveOpacity }}
          className="pointer-events-none absolute inset-0 z-0 will-change-[transform,opacity]"
        >
          <HeaderCurveOverlay isLight={isLight} idPrefix="mob-home" />
        </motion.div>

        {/* Sisi Kiri: Logo & Nama Aplikasi Premium ASCEND JOURNAL */}
        <div className="relative z-10 flex items-center min-w-0">
          <AscendBrand 
            size="md" 
            theme="dark"
            onClick={() => onNavigateToTab('dashboard')} 
            showDot={false} 
          />
        </div>

        {/* Sisi Kanan: Foto Profil Pengguna & Nama dengan Efek Transisi Menggulung */}
        <div className="relative z-10 flex items-center">
          <RollingProfileBadge
            avatarUrl={mobileAvatarUrl}
            displayName={displayName}
            theme={theme}
            onClick={onOpenProfile}
            variant="mobile"
            className={
              isLight
                ? 'ring-1 ring-emerald-300/45 shadow-[0_0_18px_rgba(16,185,129,0.4)]'
                : 'ring-1 ring-teal-400/35 shadow-[0_0_18px_rgba(45,212,191,0.28)]'
            }
          />
        </div>
      </header>

      {/* 1. HERO HEADER UTAMA / SAPAAN PENGGUNA (Halaman Terbuka, Tanpa Kartu) */}
      <div 
        className={`w-full ${!announcements || announcements.length === 0 ? 'mt-0' : 'mt-1'} px-0.5 py-1.5 sm:py-2.5 mb-3 sm:mb-3.5 relative flex items-center justify-between transition-colors duration-200 ${
          shouldStagger ? 'dashboard-rise-item dashboard-rise-0' : ''
        }`}
        style={{ fontFamily: "'Poppins', 'Inter', -apple-system, sans-serif" }}
      >
        {/* Tipografi & Teks: Susunan Vertikal Rapi di Sisi Kiri */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: heroTextY }}
          className="relative z-10 max-w-[55%] sm:max-w-[54%] pr-2 will-change-transform"
        >
          {/* Sapaan Halo di atas Nama Pengguna */}
          <span className={`block text-[11px] sm:text-xs font-bold tracking-wider uppercase mb-0.5 ${
            isLight ? 'text-teal-700' : 'text-teal-400'
          }`}>
            Halo,
          </span>

          {/* Langsung Tampil Nama Pengguna Sebagai Heading Utama (Tanpa "Selamat Datang,"): Ukuran Besar, Tebal, Fokus Utama */}
          <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-tight mb-1.5">
            <span className={`block font-black tracking-tight ${
              isLight 
                ? 'text-slate-900' 
                : 'text-white'
            }`}>
              {displayName}
            </span>
          </h2>

          {/* Teks Motivasi: Garis di sebelah kiri yang sedikit lebih tebal */}
          <p className={`text-xs sm:text-[13px] font-medium leading-relaxed pl-3 border-l-[3.5px] border-teal-400 dark:border-teal-400 rounded-l-xs break-words ${
            isLight ? 'text-slate-600' : 'text-slate-300/90'
          }`}>
            {(() => {
              const rawSubtitle = userProfile.greetingSubtitle?.trim() || '';
              const legacyDefaults = [
                'Kelola agenda, kebiasaan, dan keuangan Anda hari ini.',
                'Ayo lebih produktif lagi.',
                'Ayo lebih produktif lagi hari ini.',
                'Fokus hari ini: atur agenda & tuntaskan target harian Anda.',
                'Fokus hari ini: jaga konsistensi rutinitas & streak kebiasaan Anda.',
                'Fokus hari ini: pantau pemasukan, pengeluaran, dan target tabungan.',
              ];
              if (!rawSubtitle || legacyDefaults.includes(rawSubtitle)) {
                return 'Bangun kebiasaan dan capai tujuan.';
              }
              return rawSubtitle;
            })()}
          </p>
        </motion.div>

        {/* Ilustrasi di Sisi Kanan: Menyatu Proporsional dengan Halaman + Kedalaman Parallax Halus */}
        <div className="relative shrink-0 max-w-[44%] sm:max-w-[45%] flex items-center justify-end select-none pointer-events-none">
          {!isLight && (
            <motion.div
              aria-hidden="true"
              style={prefersReducedMotion ? undefined : { y: heroGlowY }}
              className="absolute right-0 top-1/2 -translate-y-1/2 w-36 h-36 rounded-full pointer-events-none opacity-25 will-change-transform"
              initial={false}
            >
              <div
                className="w-full h-full rounded-full"
                style={{ background: 'radial-gradient(circle, rgba(56, 189, 248, 0.25) 0%, rgba(45, 212, 191, 0.12) 50%, transparent 70%)' }}
              />
            </motion.div>
          )}
          <motion.div
            style={prefersReducedMotion ? undefined : { y: heroIllusY, scale: heroIllusScale, opacity: heroIllusOpacity }}
            className="w-full flex items-center justify-end will-change-[transform,opacity]"
          >
            <NexAlignHeroIllustration 
              isLight={isLight}
              className="w-full h-auto max-h-[132px] sm:max-h-[152px] object-contain"
            />
          </motion.div>
        </div>
      </div>

      {/* 2. PENCARIAN GLOBAL REAL-TIME DI ATAS KARTU DOMPET OPERASIONAL */}
      <div className={`w-full mb-3.5 sm:mb-4 relative z-30 ${shouldStagger ? 'dashboard-rise-item dashboard-rise-1' : ''}`}>
        <GlobalSearchBar
          id="mobile-hero-global-search"
          variant="minimal-right-icon"
          tasks={tasks}
          habits={habits}
          notes={notes}
          transactions={transactions}
          targets={targets}
          calendarEvents={calendarEvents}
          onNavigateToTab={onNavigateToTab}
          theme={theme}
          placeholder="Cari..."
        />
      </div>

      {/* 2.5. KARTU SALDO KAS & TRANSAKSI (DOMPET OPERASIONAL) */}
      <section 
        ref={walletCardRef}
        className={`w-full rounded-[14px] sm:rounded-[16px] relative z-10 transition-colors duration-200 ${
          isLight 
            ? 'bg-gradient-to-br from-[#064E3B] via-[#043E30] to-[#022C22] border border-emerald-500/40 text-white shadow-[0_12px_28px_-6px_rgba(4,62,48,0.35)]' 
            : 'bg-gradient-to-br from-[#111A29] via-[#0D1624] to-[#080E17] border border-emerald-500/35 text-white shadow-2xl'
        } p-4 sm:p-5 pb-7 sm:pb-8 relative overflow-hidden mb-0 ${shouldStagger ? 'dashboard-rise-item dashboard-rise-2' : ''}`}
      >
        {/* Top subtle highlight line for sleek tech look */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent opacity-80" />

        {/* Subtle decorative radial emerald light */}
        <motion.div
          aria-hidden="true"
          style={prefersReducedMotion ? undefined : { y: walletGlowY }}
          className="pointer-events-none absolute -right-8 -top-8 w-40 h-40 rounded-full will-change-transform"
        >
          <div
            className="w-full h-full rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(52, 211, 153, 0.16) 0%, transparent 70%)' }}
          />
        </motion.div>

        {/* Info Bar Atas: Label & Status Dompet */}
        <div className="flex items-center justify-between relative z-10 mb-3">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${
              isLight ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300' : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
            }`}>
              <Landmark className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider block text-emerald-200/90">
                Dompet Operasional
              </span>
            </div>
          </div>

          <span 
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
              isLight ? 'text-emerald-200 bg-emerald-500/20 border-emerald-400/30' : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
            }`}
          >
            {transactions.length > 0 ? `${transactions.length} Transaksi` : 'Kas Aktif'}
          </span>
        </div>

        {/* Baris Saldo: "Saldo Dompet Anda" + Mata & Angka Saldo */}
        <div className="relative z-10 mb-3.5 pb-3 border-b border-emerald-500/20">
          <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
            <span className="text-emerald-200/80">
              Saldo Kas Tersedia
            </span>
            <button 
              type="button"
              onClick={() => setIsBalanceHidden(!isBalanceHidden)}
              className="p-1 rounded-md transition-colors cursor-pointer text-emerald-300/80 hover:text-white hover:bg-white/10"
              title={isBalanceHidden ? "Tampilkan Saldo" : "Sembunyikan Saldo"}
            >
              {isBalanceHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-black tracking-tight font-mono text-white">
              {isBalanceHidden ? (
                <span className="tracking-widest text-2xl text-emerald-300/60">
                  ••••••••••
                </span>
              ) : (
                <RollingCurrency value={displayTotalBalance} currencySymbol={currencySymbol} rollFromZeroOnMount={false} />
              )}
            </span>
          </div>
        </div>

        {/* Baris Transaksi Ringkas: Masuk Hari Ini & Keluar Hari Ini */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 relative z-10">
          {/* Kartu Masuk Hari Ini */}
          <div className={`rounded-xl p-2.5 sm:p-3 flex items-center gap-2.5 transition-colors border ${
            isLight
              ? 'bg-emerald-950/75 border-emerald-500/30 text-white'
              : 'bg-[#121B2A]/90 border-slate-700/60 text-white shadow-sm'
          }`}>
            <div className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 bg-emerald-500/20 border-emerald-400/40 text-emerald-300">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[10.5px] block leading-tight font-semibold tracking-tight text-emerald-200/80">
                Masuk Hari Ini
              </span>
              <span className="text-xs sm:text-sm font-black block leading-tight truncate font-mono mt-0.5 text-emerald-300">
                <RollingCurrency value={displayIncomeToday} currencySymbol={currencySymbol} prefix="+" rollFromZeroOnMount={false} />
              </span>
            </div>
          </div>

          {/* Kartu Keluar Hari Ini */}
          <div className={`rounded-xl p-2.5 sm:p-3 flex items-center gap-2.5 transition-colors border ${
            isLight
              ? 'bg-emerald-950/75 border-emerald-500/30 text-white'
              : 'bg-[#121B2A]/90 border-slate-700/60 text-white shadow-sm'
          }`}>
            <div className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 bg-rose-500/20 border-rose-400/40 text-rose-300">
              <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[10.5px] block leading-tight font-semibold tracking-tight text-emerald-200/80">
                Keluar Hari Ini
              </span>
              <span className="text-xs sm:text-sm font-black block leading-tight truncate font-mono mt-0.5 text-rose-300">
                <RollingCurrency value={displayExpenseToday} currencySymbol={currencySymbol} prefix="-" rollFromZeroOnMount={false} />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. KARTU TANGGAL HARI INI (Di bawah & sedikit menimpa kartu hijau) */}
      <div className={`w-full px-3 sm:px-4 -mt-4 sm:-mt-5 mb-4 sm:mb-5 relative z-20 ${shouldStagger ? 'dashboard-rise-item dashboard-rise-3' : ''}`}>
        <div
          className={`w-full rounded-xl sm:rounded-2xl px-2.5 py-2 sm:px-3 sm:py-2.5 relative overflow-hidden transition-colors duration-200 ease-out border-[1.5px] ${
            isLight
              ? 'bg-white border-teal-600/55 text-slate-800 shadow-[0_8px_20px_-4px_rgba(4,62,48,0.16)] hover:border-teal-700/80'
              : 'bg-[#111827] border-teal-400/45 text-white shadow-[0_10px_24px_-6px_rgba(0,0,0,0.65)] hover:border-cyan-400/70'
          }`}
          style={{ fontFamily: "'Poppins', 'Inter', -apple-system, sans-serif" }}
        >
          {/* Top accent light bar - halus dan tipis */}
          <div className={`absolute top-0 inset-x-0 h-[1.5px] opacity-70 pointer-events-none ${
            isLight 
              ? 'bg-gradient-to-r from-teal-400/60 via-emerald-400/50 to-teal-400/60' 
              : 'bg-gradient-to-r from-cyan-400/60 via-teal-300/40 to-blue-400/60'
          }`} />

          {/* Sci-Fi HUD Corner Brackets */}
          <div className={`absolute top-1 left-1.5 text-[8px] font-mono font-bold pointer-events-none select-none ${
            isLight ? 'text-teal-600/35' : 'text-cyan-400/40'
          }`}>┌</div>
          <div className={`absolute bottom-1 right-1.5 text-[8px] font-mono font-bold pointer-events-none select-none ${
            isLight ? 'text-teal-600/35' : 'text-cyan-400/40'
          }`}>┘</div>

          {/* Ambient Glow Halus Tipis */}
          <motion.div 
            aria-hidden="true"
            style={prefersReducedMotion ? undefined : { y: todayGlowY }}
            className="absolute -right-6 -top-6 w-24 h-24 rounded-full pointer-events-none opacity-15 will-change-transform"
          >
            <div
              className="w-full h-full rounded-full"
              style={{ 
                background: isLight 
                  ? 'radial-gradient(circle, rgba(45, 212, 191, 0.4) 0%, transparent 70%)' 
                  : 'radial-gradient(circle, rgba(6, 182, 212, 0.3) 0%, transparent 70%)' 
              }}
            />
          </motion.div>

          {/* Tombol Header Kartu Hari Ini (Klik untuk Buka/Tutup Agenda Hari Ini) */}
          <button
            type="button"
            onClick={() => setIsTodayAgendaOpen((prev) => !prev)}
            aria-expanded={isTodayAgendaOpen}
            aria-controls="today-agenda-dropdown-panel"
            className="w-full flex items-center gap-2.5 relative z-10 px-0.5 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 rounded-lg"
          >
            {/* Ikon Kalender Modern */}
            <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 border shadow-2xs transition-colors ${
              isLight 
                ? 'bg-teal-50/80 border-teal-200/90 text-teal-700 group-hover:bg-teal-100/80' 
                : 'bg-[#1e293b] border-[#263449] text-cyan-300 group-hover:bg-[#253349]'
            }`}>
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.2]" />
            </div>

            {/* Teks Tanggal Lengkap */}
            <div className="min-w-0 flex-1">
              <span 
                className={`text-[9px] sm:text-[9.5px] font-bold tracking-wider uppercase block leading-none mb-0.5 ${
                  isLight ? 'text-teal-700' : 'text-teal-300'
                }`}
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                Hari Ini
              </span>
              <h3 
                className={`text-xs sm:text-[13px] font-bold tracking-tight truncate leading-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                {realToday.fullFormattedDate}
              </h3>
            </div>

            {/* Indikator Jumlah Agenda & Panah Buka/Tutup */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                aria-label={`${totalTodayAgendas} jadwal kalender hari ini`}
                className={`min-w-[19px] h-[19px] px-1 rounded-full text-[9.5px] font-bold leading-none tabular-nums flex items-center justify-center border transition-colors ${
                  totalTodayAgendas > 0
                    ? isLight
                      ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                      : 'bg-cyan-400/20 text-cyan-200 border-cyan-400/45 shadow-2xs'
                    : isLight
                      ? 'bg-slate-100 text-slate-500 border-slate-200/90'
                      : 'bg-slate-800/80 text-slate-400 border-slate-700/70'
                }`}
              >
                {totalTodayAgendas}
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-300 ${
                  isTodayAgendaOpen ? 'rotate-180' : ''
                } ${isLight ? 'text-teal-700/80 group-hover:text-teal-900' : 'text-cyan-300/80 group-hover:text-cyan-200'}`}
              />
            </div>
          </button>

          {/* Panel Daftar Agenda Khusus Hari Ini (Smooth Expand / Collapse) */}
          <AnimatePresence initial={false}>
            {isTodayAgendaOpen && (
              <motion.div
                id="today-agenda-dropdown-panel"
                initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
                transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden relative z-10"
              >
                <div
                  className={`mt-2.5 pt-2.5 border-t ${
                    isLight ? 'border-teal-600/15' : 'border-slate-700/70'
                  }`}
                >
                  {totalTodayAgendas === 0 ? (
                    <div
                      className={`rounded-xl border px-3 py-3 text-center space-y-2 ${
                        isLight
                          ? 'bg-slate-50/90 border-slate-200/80 text-slate-600'
                          : 'bg-[#0b1220]/80 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <CalendarX2 className={`w-4 h-4 shrink-0 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
                        <p className="text-xs font-semibold">
                          Tidak ada jadwal kalender hari ini.
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onNavigateToTab('calendar')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-white border-teal-200 text-teal-700 hover:bg-teal-50'
                              : 'bg-[#152035] border-cyan-500/30 text-cyan-300 hover:bg-[#1b2a44]'
                          }`}
                        >
                          Buka Kalender
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5 custom-scrollbar">
                        {/* Jadwal dari Kalender untuk tanggal hari ini */}
                        {todayCalendarEvents.map((ev) => {
                          const parsedCat = parseCalendarCategory(ev.category);
                          const cfg = parsedCat.color;
                          return (
                            <button
                              key={`today-cal-${ev.id}`}
                              type="button"
                              onClick={() => onNavigateToTab('calendar')}
                              className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                isLight
                                  ? 'bg-slate-50/90 hover:bg-teal-50/60 border-slate-200/80'
                                  : 'bg-[#0c1322]/90 hover:bg-[#162138] border-slate-800'
                              } ${ev.completed ? 'opacity-70' : ''}`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {ev.completed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                ) : (
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dotClass}`} />
                                )}
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-xs font-bold truncate ${
                                      ev.completed
                                        ? isLight
                                          ? 'line-through text-slate-500'
                                          : 'line-through text-slate-400'
                                        : isLight
                                          ? 'text-slate-900'
                                          : 'text-white'
                                    }`}
                                  >
                                    {ev.title}
                                  </p>
                                  <div className={`flex items-center gap-1.5 flex-wrap text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                                    {ev.time && (
                                      <span className="inline-flex items-center gap-0.5 font-semibold">
                                        <Clock className="w-2.5 h-2.5" />
                                        <span>{ev.time}</span>
                                      </span>
                                    )}
                                    {ev.time && <span aria-hidden="true">·</span>}
                                    <span>{parsedCat.label || cfg.name || 'Kalender'}</span>
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                                  ev.completed
                                    ? isLight
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    : isLight
                                      ? 'bg-teal-50 text-teal-700 border-teal-200'
                                      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                }`}
                              >
                                {ev.completed ? 'Selesai' : 'Terjadwal'}
                              </span>
                            </button>
                          );
                        })}

                      </div>

                      {/* Aksi Cepat ke Fitur Kalender */}
                      <div
                        className={`pt-2 border-t flex items-center justify-start gap-2 ${
                          isLight ? 'border-slate-200/80' : 'border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onNavigateToTab('calendar')}
                          className={`text-[11px] font-bold transition-colors cursor-pointer ${
                            isLight ? 'text-teal-700 hover:text-teal-900' : 'text-cyan-300 hover:text-cyan-200'
                          }`}
                        >
                          Kelola di Kalender →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 4. KARTU AKSES CEPAT (Aksi Harian Mandiri) */}
      <motion.div
        initial={prefersReducedMotion ? false : { y: 12, opacity: 0.92 }}
        whileInView={{ y: 0, opacity: 1 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className={`mb-4 sm:mb-5 ${shouldStagger ? 'dashboard-rise-item dashboard-rise-4' : ''}`}
      >
        <QuickAccessSection
          onNavigateToTab={onNavigateToTab}
          tasks={tasks}
          targets={targets}
          notes={notes}
          currentDay={currentDay}
          theme={theme}
          onSaveNote={onSaveNote}
          onAddTransaction={onAddTransaction}
          onOpenNewEntry={onOpenNewEntry}
          currencySymbol={currencySymbol}
        />
      </motion.div>

      {/* 5. SECTION FITUR UTAMA (Halaman Terbuka, Tanpa Menggunakan Kartu) */}
      <motion.section 
        ref={featuresSectionRef}
        initial={prefersReducedMotion ? false : { y: 14, opacity: 0.92 }}
        whileInView={{ y: 0, opacity: 1 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
        className={`w-full mb-4 sm:mb-5 px-0.5 py-0.5 relative ${shouldStagger ? 'dashboard-rise-item dashboard-rise-5' : ''}`}
      >
        {/* Lapisan Aksen Dekoratif Halus Berbasis GPU di Belakang Grid Fitur */}
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-2 inset-y-0 overflow-hidden rounded-3xl z-0">
          <motion.div
            style={prefersReducedMotion ? undefined : { y: featuresAuraY }}
            className="w-full h-full will-change-transform"
          >
            <div
              className="w-56 h-56 rounded-full mx-auto opacity-75"
              style={{
                background: isLight
                  ? 'radial-gradient(circle, rgba(20, 184, 166, 0.08) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(45, 212, 191, 0.1) 0%, rgba(99, 102, 241, 0.06) 45%, transparent 72%)',
              }}
            />
          </motion.div>
        </div>

        {/* Header Fitur Utama */}
        <div className="relative z-10 flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <LayoutList className="w-5 h-5 text-indigo-500" />
            <h2 
              className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700 }}
            >
              Fitur Utama
            </h2>
          </div>
        </div>

        {/* Grid Modul Fitur Utama: Grid 4 Kolom, proporsional agar seluruh 8 label rapi seragam */}
        <div
          className={`grid grid-cols-4 gap-x-2 sm:gap-x-3.5 gap-y-4 relative z-10 ${
            launchingFeatureTab !== null ? 'pointer-events-none' : ''
          }`}
        >
          {mainFeatures.map((feature) => {
            const isLaunching = launchingFeatureTab === feature.tab;
            return (
              <motion.button
                key={feature.tab}
                type="button"
                onClick={() => handleFeatureTap(feature.tab)}
                aria-busy={isLaunching}
                aria-disabled={launchingFeatureTab !== null}
                whileHover={
                  prefersReducedMotion || launchingFeatureTab !== null
                    ? undefined
                    : { y: -1 }
                }
                whileTap={
                  prefersReducedMotion || launchingFeatureTab !== null
                    ? undefined
                    : { scale: 0.92 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 650, damping: 28, mass: 0.55 }
                }
                className="flex flex-col items-center justify-start w-full cursor-pointer group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 rounded-2xl"
                title={feature.title}
              >
                {/* Wadah Ikon: Ukuran lebih ringkas & rounded halus (56 × 56 px, rounded-2xl) */}
                <motion.div
                  style={{ width: '56px', height: '56px' }}
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : isLaunching
                      ? { scale: [1, 1.13, 1.03], y: [0, -3, 0] }
                      : { scale: 1, y: 0 }
                  }
                  whileHover={
                    prefersReducedMotion || launchingFeatureTab !== null
                      ? undefined
                      : { scale: 1.05 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : isLaunching
                      ? { duration: 0.13, times: [0, 0.52, 1], ease: [0.22, 1, 0.36, 1] }
                      : { type: 'spring', stiffness: 520, damping: 26 }
                  }
                  className={`relative w-[56px] h-[56px] rounded-2xl border flex items-center justify-center shrink-0 will-change-transform transition-[border-color,box-shadow] duration-200 ${
                    isLaunching
                      ? isLight
                        ? 'bg-white border-indigo-400/75 ring-2 ring-indigo-500/25 shadow-[0_8px_20px_rgba(99,102,241,0.2)]'
                        : 'bg-[#172540] border-indigo-400/65 ring-2 ring-indigo-400/35 shadow-[0_8px_22px_rgba(99,102,241,0.34)]'
                      : isLight
                      ? 'bg-white border-slate-200/80 shadow-[0_3px_10px_rgba(0,0,0,0.03)] group-hover:border-slate-300 group-hover:shadow-md'
                      : 'bg-[#141F36] border-slate-700/60 shadow-[0_3px_10px_rgba(0,0,0,0.25)] group-hover:border-slate-600 group-hover:shadow-lg'
                  }`}
                >
                  {/* Kilau halus sesaat saat ikon ditekan */}
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      initial={false}
                      animate={
                        isLaunching
                          ? { opacity: [0, 0.45, 0], scale: [0.85, 1.08, 1.15] }
                          : { opacity: 0, scale: 0.85 }
                      }
                      transition={{ duration: 0.13, ease: 'easeOut' }}
                      className={`pointer-events-none absolute inset-0 rounded-2xl ${
                        isLight ? 'bg-indigo-400/20' : 'bg-indigo-400/25'
                      }`}
                    />
                  )}

                  {/* Area Ikon: 44 × 44 px proporsional di tengah wadah */}
                  <div
                    style={{ width: '44px', height: '44px' }}
                    className="w-[44px] h-[44px] flex items-center justify-center relative overflow-hidden rounded-xl"
                  >
                    <motion.img
                      src={feature.src}
                      alt={feature.label}
                      style={{ objectFit: 'contain', width: '44px', height: '44px' }}
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : isLaunching
                          ? { scale: [1, 1.12, 1.03] }
                          : { scale: 1 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.13, times: [0, 0.52, 1], ease: [0.22, 1, 0.36, 1] }
                      }
                      className="w-[44px] h-[44px] object-contain select-none pointer-events-none drop-shadow-sm will-change-transform"
                      loading="eager"
                      onError={
                        feature.fallbackSrc
                          ? (e) => {
                              e.currentTarget.src = feature.fallbackSrc!;
                            }
                          : undefined
                      }
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </motion.div>

                {/* Nama Fitur */}
                <span
                  className={`mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-[1.25] font-semibold tracking-[-0.02em] whitespace-nowrap transition-colors duration-150 ${
                    isLaunching
                      ? isLight
                        ? 'text-indigo-700'
                        : 'text-indigo-300'
                      : isLight
                      ? 'text-slate-800 group-hover:text-slate-950'
                      : 'text-slate-200 group-hover:text-white'
                  }`}
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600 }}
                >
                  {feature.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </motion.section>

      {/* 6. CAROUSEL / SLIDER TARGET DI BAWAH PEMILIHAN FITUR */}
      <motion.div
        initial={prefersReducedMotion ? false : { y: 14, opacity: 0.92 }}
        whileInView={{ y: 0, opacity: 1 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className={`px-0.5 ${shouldStagger ? 'dashboard-rise-item dashboard-rise-6' : ''}`}
      >
        <TargetCarouselSection
          targets={targets}
          currencySymbol={currencySymbol}
          theme={theme}
          onNavigateToTab={onNavigateToTab}
          enableSharedLayout={!isDesktopViewport && !suppressTargetSharedLayout}
        />
      </motion.div>
    </div>
  );
};
