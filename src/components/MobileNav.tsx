import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { 
  Home,
  Bell,
  Megaphone,
  Plus,
  Settings,
  User as UserIcon,
  X,
  Landmark,
  Calendar,
  CheckCircle2,
  StickyNote,
  ExternalLink,
  Flame,
  ArrowLeft,
} from 'lucide-react';
import { NavTab, UserProfile, AppAnnouncement } from '../types';
import { User } from '@supabase/supabase-js';
import { HeaderCurveOverlay } from './HeaderCurveOverlay';

interface MobileNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenNewEntry?: (type?: 'task' | 'habit' | 'transaction' | 'note') => void;
  onOpenSettings?: () => void;
  onOpenProfile?: () => void;
  isProfileOpen?: boolean;
  isSettingsOpen?: boolean;
  currentUser?: User | null;
  userProfile?: UserProfile;
  isSupabaseConfigured?: boolean;
  onOpenSupabaseModal?: () => void;
  onLogout?: () => void;
  onOpenAnnouncementsAdmin?: () => void;
  announcements?: AppAnnouncement[];
  notificationCount?: number;
  hideBottomNav?: boolean;
  theme?: 'dark' | 'light';
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeTab,
  onTabChange,
  onOpenNewEntry,
  onOpenSettings,
  onOpenProfile,
  isProfileOpen = false,
  isSettingsOpen = false,
  currentUser,
  userProfile,
  onOpenAnnouncementsAdmin,
  announcements = [],
  notificationCount = 0,
  hideBottomNav = false,
  theme = 'dark',
}) => {
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState<boolean>(false);
  const prefersReducedMotion = useReducedMotion();
  const isLight = theme === 'light';

  const getPageTitle = (tab: NavTab) => {
    switch (tab) {
      case 'dashboard': return 'Beranda';
      case 'finance': return 'Keuangan & Tabungan';
      case 'progress': return 'Analytics & XP';
      case 'agenda': return 'Agenda Harian';
      case 'calendar': return 'Kalender Acara';
      case 'habits': return 'Pelacak Kebiasaan';
      case 'targets': return 'Target & Gol';
      case 'notes': return 'Catatan & Memo';
      case 'archive': return 'Arsip & Laporan';
      case 'profile': return 'Profil Pengguna';
      case 'settings': return 'Pengaturan & Cloud';
      case 'notifications': return 'Pemberitahuan & Update';
      case 'admin-feedback': return 'Penilaian Pengguna';
      case 'admin-portal': return 'Portal Administrator';
      default: return 'Ascend Journal';
    }
  };

  const READ_ANNOUNCEMENTS_STORAGE_KEY = 'ascend_read_announcements_ids';
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(READ_ANNOUNCEMENTS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    const handleReadUpdate = () => {
      try {
        const stored = localStorage.getItem(READ_ANNOUNCEMENTS_STORAGE_KEY);
        setReadAnnouncementIds(stored ? JSON.parse(stored) : []);
      } catch {
        setReadAnnouncementIds([]);
      }
    };

    window.addEventListener('ascend-announcements-read-updated', handleReadUpdate);
    window.addEventListener('storage', handleReadUpdate);
    return () => {
      window.removeEventListener('ascend-announcements-read-updated', handleReadUpdate);
      window.removeEventListener('storage', handleReadUpdate);
    };
  }, []);

  // Hitung pengumuman yang aktif dan belum dibaca serta total pemberitahuan aktif
  const activeAnnouncements = announcements.filter(a => a.isActive);
  const unreadCount = activeAnnouncements.filter(a => !readAnnouncementIds.includes(a.id)).length;
  const hasNotificationDot = unreadCount + notificationCount > 0;

  // Tentukan ID item navigasi yang aktif (Setiap item memiliki halaman sendiri)
  const currentActiveId: 'home' | 'notifications' | 'add' | 'settings' | 'profile' = isAddMenuOpen
    ? 'add'
    : activeTab === 'notifications' || isNotificationsOpen
    ? 'notifications'
    : isProfileOpen || activeTab === 'profile'
    ? 'profile'
    : isSettingsOpen || activeTab === 'settings'
    ? 'settings'
    : 'home';

  const navItems = [
    { id: 'home' as const, label: 'Beranda', icon: Home },
    { id: 'notifications' as const, label: 'Notifikasi', icon: Bell },
    { id: 'add' as const, label: 'Tambah', icon: Plus },
    { id: 'settings' as const, label: 'Pengaturan', icon: Settings },
    { id: 'profile' as const, label: 'Profil', icon: UserIcon },
  ];

  const handleItemClick = (id: 'home' | 'notifications' | 'add' | 'settings' | 'profile') => {
    if (id === 'home') {
      setIsAddMenuOpen(false);
      setIsNotificationsOpen(false);
      onTabChange('dashboard');
    } else if (id === 'notifications') {
      setIsAddMenuOpen(false);
      setIsNotificationsOpen(false);
      onTabChange('notifications');
    } else if (id === 'add') {
      setIsNotificationsOpen(false);
      setIsAddMenuOpen(prev => !prev);
    } else if (id === 'settings') {
      setIsAddMenuOpen(false);
      setIsNotificationsOpen(false);
      onTabChange('settings');
    } else if (id === 'profile') {
      setIsAddMenuOpen(false);
      setIsNotificationsOpen(false);
      onTabChange('profile');
    }
  };

  // Item menu aksi melingkar (Radial Action Menu) di sekitar tombol (+)
  const radialMenuItems = [
    {
      id: 'task',
      title: 'Agenda',
      sublabel: 'Tugas Harian',
      icon: Calendar,
      x: -92,
      y: -52,
      gradient: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
      glow: '0 8px 22px rgba(16, 185, 129, 0.45)',
      onClick: () => {
        setIsAddMenuOpen(false);
        onOpenNewEntry?.('task');
      },
    },
    {
      id: 'habit',
      title: 'Kebiasaan',
      sublabel: 'Rutinitas',
      icon: CheckCircle2,
      x: -38,
      y: -104,
      gradient: 'linear-gradient(135deg, #059669 0%, #064E3B 100%)',
      glow: '0 8px 22px rgba(5, 150, 105, 0.45)',
      onClick: () => {
        setIsAddMenuOpen(false);
        onOpenNewEntry?.('habit');
      },
    },
    {
      id: 'transaction',
      title: 'Keuangan',
      sublabel: 'Catat Kas',
      icon: Landmark,
      x: 38,
      y: -104,
      gradient: 'linear-gradient(135deg, #0D9488 0%, #115E59 100%)',
      glow: '0 8px 22px rgba(13, 148, 136, 0.45)',
      onClick: () => {
        setIsAddMenuOpen(false);
        onOpenNewEntry?.('transaction');
      },
    },
    {
      id: 'note',
      title: 'Catatan',
      sublabel: 'Memo & Ide',
      icon: StickyNote,
      x: 92,
      y: -52,
      gradient: 'linear-gradient(135deg, #06B6D4 0%, #0891B2 100%)',
      glow: '0 8px 22px rgba(6, 182, 212, 0.45)',
      onClick: () => {
        setIsAddMenuOpen(false);
        onOpenNewEntry?.('note');
      },
    },
  ];

  return (
    <>
      {/* Mobile Top App Bar (Hanya ditampilkan pada halaman sub-view selain dashboard) */}
      {activeTab !== 'dashboard' && (
        <header
          className={`md:hidden sticky top-0 z-20 overflow-hidden rounded-b-[24px] border-b flex items-center justify-between w-full px-3.5 pt-[env(safe-area-inset-top,0px)] min-h-[calc(56px+env(safe-area-inset-top,0px))] text-white transition-colors ${
            isLight
              ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_10px_24px_-10px_rgba(3,45,34,0.45)]'
              : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)]'
          }`}
        >
          <HeaderCurveOverlay isLight={isLight} idPrefix="mob-sub" />

          {/* Sisi Kiri: Ikon panah kembali + Nama Halaman Fitur */}
          <div className="relative z-10 flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className={`p-2 rounded-xl transition-colors cursor-pointer active:scale-95 flex items-center justify-center shrink-0 ${
                isLight
                  ? 'text-emerald-200 hover:text-white hover:bg-white/10'
                  : 'text-teal-200 hover:text-white hover:bg-white/10'
              }`}
              title="Kembali ke Dashboard"
              aria-label="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>

            <span className="text-[15px] font-bold tracking-tight truncate text-white">
              {getPageTitle(activeTab)}
            </span>
          </div>
        </header>
      )}

      {/* MENU POP-UP MELINGKAR (RADIAL ACTION MENU) */}
      <AnimatePresence>
        {!hideBottomNav && isAddMenuOpen && (
          <div className="fixed inset-0 z-45 md:hidden pointer-events-none select-none">
            {/* Backdrop Gelap GPU Ringan Tanpa Blur Berat */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' }}
              onClick={() => setIsAddMenuOpen(false)}
              className="absolute inset-0 bg-slate-950/70 pointer-events-auto cursor-pointer will-change-[opacity]"
            />

            {/* Radial Menu Hub - Berpusat tepat di atas tombol lingkaran Tambah */}
            <div className="absolute bottom-[calc(96px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 pointer-events-none z-50">
              {/* Soft Radial Ambient Glow */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.55 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.55 }}
                transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full pointer-events-none will-change-[transform,opacity]"
                style={{
                  background: 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.06) 50%, transparent 72%)',
                }}
              />

              {/* Faint Dotted Radial Arc Line */}
              <motion.svg
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 0.45, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.2 }}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 pointer-events-none"
                viewBox="0 0 256 256"
              >
                <path
                  d="M 34 85 A 106 106 0 0 1 222 85"
                  fill="none"
                  stroke={isLight ? '#2DD4BF' : '#10B981'}
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                />
              </motion.svg>

              {/* Tombol-tombol Fitur Melingkar (Radial Action Buttons) */}
              {radialMenuItems.map((opt, idx) => {
                const OptIcon = opt.icon;
                return (
                  <motion.div
                    key={opt.id}
                    initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    animate={{ opacity: 1, scale: 1, x: opt.x, y: opt.y }}
                    exit={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    transition={{
                      type: 'spring',
                      damping: 18,
                      stiffness: 280,
                      delay: idx * 0.03,
                    }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        opt.onClick();
                      }}
                      className="flex flex-col items-center group cursor-pointer active:scale-90 transition-transform focus:outline-none"
                    >
                      {/* Tombol Bulat Bernuansa Emerald */}
                      <div
                        style={{
                          background: opt.gradient,
                          boxShadow: opt.glow,
                        }}
                        className="w-12 h-12 rounded-full flex items-center justify-center border-2 border-white/35 relative overflow-hidden transition-all duration-200 group-hover:scale-110"
                      >
                        {/* Glossy Top Glass Reflex */}
                        <div
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0.08) 50%, transparent 100%)',
                          }}
                          className="absolute top-0 inset-x-0 h-1/2 rounded-t-full pointer-events-none"
                        />
                        <OptIcon className="w-5 h-5 text-white stroke-[2.4] relative z-10 drop-shadow-sm" />
                      </div>

                      {/* Label Badge */}
                      <span
                        className={`mt-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold tracking-tight shadow-lg border whitespace-nowrap select-none transition-colors ${
                          isLight
                            ? 'bg-[#032D22]/95 border-teal-400/40 text-teal-50 shadow-teal-950/40'
                            : 'bg-[#0E141E]/95 border-emerald-500/35 text-white shadow-black/70'
                        }`}
                      >
                        {opt.title}
                      </span>
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* DOCKED BOTTOM NAVIGATION BAR (Full-Bleed Menempel Rata di Tepi Bawah Layar + Safe Area) */}
      <AnimatePresence initial={false}>
        {!hideBottomNav && (
          <motion.nav
            key="mobile-bottom-nav"
            aria-label="Navigasi Bawah Mobile"
            initial={prefersReducedMotion ? false : { y: '135%', opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { y: '145%', opacity: 0, transition: { duration: 0.22, ease: [0.32, 0, 0.67, 0] } }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
            }
            className={`md:hidden fixed bottom-0 inset-x-0 w-full select-none pointer-events-none will-change-transform ${
              isAddMenuOpen ? 'z-50' : 'z-40'
            }`}
          >
        <div
          className={`pointer-events-auto relative w-full min-h-[calc(62px+env(safe-area-inset-bottom,0px))] rounded-t-[16px] border-t px-2 sm:px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom,0px))] flex items-end justify-between gap-1 sm:gap-1.5 text-white transition-colors duration-200 ${
            isLight
              ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_-10px_26px_-10px_rgba(3,45,34,0.48)]'
              : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_-10px_26px_-10px_rgba(0,0,0,0.72)]'
          }`}
        >
          {/* Perpanjangan gradasi bawah agar menyatu penuh sampai tepi layar HP / gesture bar */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-full h-[calc(env(safe-area-inset-bottom,0px)+64px)] ${
              isLight
                ? 'bg-gradient-to-r from-[#02261C] via-[#033427] to-[#064C39]'
                : 'bg-gradient-to-r from-[#0A111E] via-[#0F1B2E] to-[#12263C]'
            }`}
          />
          {navItems.map((item) => {
            const isActive = currentActiveId === item.id;
            const Icon = item.icon;
            const displayLabel = item.id === 'add' && isAddMenuOpen ? 'Tutup' : item.label;

            if (item.id === 'add') {
              return (
                <div
                  key={item.id}
                  className="relative z-20 flex flex-col items-center justify-end w-[56px] h-[46px] shrink-0"
                >
                  <motion.button
                    type="button"
                    id="mobile-nav-add"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.12, ease: [0.22, 1, 0.36, 1] }
                    }
                    onClick={() => handleItemClick('add')}
                    aria-label={isAddMenuOpen ? 'Tutup Pilihan Tambah' : 'Tambah'}
                    aria-expanded={isAddMenuOpen}
                    className={`absolute bottom-[22px] inset-x-0 mx-auto w-[46px] h-[46px] rounded-full flex items-center justify-center cursor-pointer border focus-visible:outline-none focus-visible:ring-2 will-change-transform transition-[background-color,border-color,box-shadow] duration-150 ${
                      isLight
                        ? 'bg-gradient-to-br from-[#10B981] via-[#059669] to-[#034C39] border-emerald-200/55 focus-visible:ring-[#2DD4BF] shadow-[0_8px_20px_-4px_rgba(3,45,34,0.6),0_3px_8px_rgba(0,0,0,0.24)]'
                        : 'bg-gradient-to-br from-[#0EA5E9] via-[#0D9488] to-[#0B4A52] border-cyan-200/45 focus-visible:ring-cyan-400 shadow-[0_8px_22px_-4px_rgba(0,0,0,0.78),0_3px_10px_rgba(45,212,191,0.3)]'
                    }`}
                  >
                    <Icon
                      className={`w-[22px] h-[22px] text-white stroke-[2.6] will-change-transform transition-transform duration-150 ${
                        isAddMenuOpen ? 'rotate-45' : 'rotate-0'
                      }`}
                    />
                  </motion.button>
                  <span
                    className={`mt-1 text-[9.5px] sm:text-[10.5px] font-semibold leading-none tracking-tight whitespace-nowrap pb-0.5 ${
                      isAddMenuOpen
                        ? isLight
                          ? 'text-[#5EEAD4]'
                          : 'text-cyan-200'
                        : isLight
                        ? 'text-teal-100/85'
                        : 'text-slate-300/90'
                    }`}
                  >
                    {displayLabel}
                  </span>
                </div>
              );
            }

            return (
              <motion.button
                key={item.id}
                type="button"
                id={`mobile-nav-${item.id}`}
                layout={!prefersReducedMotion ? 'position' : false}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 34 }
                }
                onClick={() => handleItemClick(item.id)}
                aria-label={
                  item.id === 'notifications' && hasNotificationDot
                    ? `${item.label} (ada pemberitahuan)`
                    : item.label
                }
                aria-current={isActive ? 'page' : undefined}
                className={`relative z-10 min-h-[46px] rounded-xl flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                  isLight ? 'focus-visible:ring-[#2DD4BF]' : 'focus-visible:ring-cyan-400'
                } transition-[background-color,box-shadow,color] duration-200 group ${
                  isActive
                    ? 'shrink-0 px-3 sm:px-3.5 py-2.5'
                    : 'flex-1 min-w-0 px-1 py-1.5'
                }`}
              >
                {/* Sorotan Aktif dengan Bentuk Kotak Lonjong & Bayangan */}
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-active-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 34 }
                    }
                    className={`absolute inset-0 rounded-xl border pointer-events-none ${
                      isLight
                        ? 'bg-[#2DD4BF]/18 border-[#2DD4BF]/35 shadow-[0_6px_14px_-3px_rgba(0,0,0,0.42),0_2px_6px_rgba(45,212,191,0.22)]'
                        : 'bg-cyan-400/18 border-cyan-400/35 shadow-[0_6px_14px_-3px_rgba(0,0,0,0.58),0_2px_6px_rgba(56,189,248,0.2)]'
                    }`}
                  />
                )}

                {isActive ? (
                  /* Tab Aktif: Ikon menonjol di kiri + Teks label sejajar horizontal di kanan */
                  <motion.span
                    key={`active-${item.id}`}
                    initial={prefersReducedMotion ? false : { opacity: 0.75, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.18, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="relative z-10 flex flex-row items-center justify-center gap-1.5"
                  >
                    <span className="relative flex items-center justify-center shrink-0">
                      <Icon
                        className={`w-[20px] h-[20px] stroke-[2.55] transition-transform duration-200 ${
                          isLight
                            ? 'text-[#5EEAD4] drop-shadow-[0_1px_6px_rgba(94,234,212,0.4)]'
                            : 'text-cyan-300 drop-shadow-[0_1px_8px_rgba(103,232,249,0.45)]'
                        }`}
                      />
                      {item.id === 'notifications' && hasNotificationDot && (
                        <span
                          aria-hidden="true"
                          className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 ${
                            prefersReducedMotion ? '' : 'animate-pulse'
                          } ring-2 shadow-[0_0_6px_rgba(244,63,94,0.65)] ${
                            isLight ? 'ring-[#0A473A]' : 'ring-[#162C46]'
                          }`}
                        />
                      )}
                    </span>
                    <span
                      className={`text-[11px] sm:text-xs font-bold leading-none tracking-tight whitespace-nowrap ${
                        isLight ? 'text-[#5EEAD4]' : 'text-cyan-200'
                      }`}
                    >
                      {displayLabel}
                    </span>
                  </motion.span>
                ) : (
                  /* Tab Tidak Aktif: Susunan vertikal (ikon lebih menonjol/tebal di atas, teks label kecil di bawah) tanpa kapsul */
                  <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 transition-transform duration-150 group-active:scale-95">
                    <span className="relative flex items-center justify-center">
                      <Icon
                        className={`w-[21px] h-[21px] stroke-[2.25] transition-colors duration-200 ${
                          isLight
                            ? 'text-teal-50/90 group-hover:text-white'
                            : 'text-slate-200/90 group-hover:text-white'
                        }`}
                      />
                      {item.id === 'notifications' && hasNotificationDot && (
                        <span
                          aria-hidden="true"
                          className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ${
                            prefersReducedMotion ? '' : 'animate-pulse'
                          } ring-2 shadow-[0_0_8px_rgba(244,63,94,0.7)] ${
                            isLight ? 'ring-[#032D22]' : 'ring-[#141A2E]'
                          }`}
                        />
                      )}
                    </span>
                    <span
                      className={`text-[9.5px] sm:text-[10.5px] font-medium leading-none tracking-tight whitespace-nowrap transition-colors duration-200 ${
                        isLight
                          ? 'text-teal-100/80 group-hover:text-white'
                          : 'text-slate-300/85 group-hover:text-white'
                      }`}
                    >
                      {displayLabel}
                    </span>
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* DRAWER / BOTTOM SHEET PEMBERITAHUAN & NOTIFIKASI MOBILE */}
      <AnimatePresence>
        {isNotificationsOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
            {/* Backdrop Gelap GPU Ringan */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' }}
              onClick={() => setIsNotificationsOpen(false)}
              className="absolute inset-0 bg-slate-950/70 will-change-[opacity]"
            />

            {/* Kontainer Lembar Bawah (Bottom Sheet) */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="relative w-full max-w-lg mx-auto bg-[#12172A] text-white rounded-t-[32px] p-5 pb-28 border-t border-indigo-400/25 shadow-2xl z-10 max-h-[85vh] overflow-y-auto space-y-5"
            >
              {/* Handle Bar */}
              <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto" />

              {/* Header Lembar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Megaphone className="w-5 h-5 -rotate-12" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                      Pemberitahuan
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
                          {unreadCount} Baru
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-400">Pengumuman & update sistem terbaru</p>
                  </div>
                </div>

                <button
                  onClick={() => setIsNotificationsOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
                  aria-label="Tutup Pemberitahuan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Ringkasan Streak & Pengingat */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-indigo-950/40 border border-indigo-400/20 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">Konsistensi Hari Ini</h4>
                    <p className="text-[11px] text-slate-300">
                      Streak aktif: <span className="text-orange-400 font-bold">{userProfile?.streakDays || 0} hari</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Aktif</span>
                </div>
              </div>

              {/* Daftar Pengumuman Resmi */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Pengumuman Resmi</span>
                </div>

                {activeAnnouncements.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeAnnouncements.map((announcement) => {
                      const isEvent = announcement.type === 'event';
                      const isWarning = announcement.type === 'warning';
                      const isUpdate = announcement.type === 'update';

                      return (
                        <div
                          key={announcement.id}
                          className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-indigo-400/30 transition-all space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                isEvent 
                                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' 
                                  : isWarning 
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : isUpdate
                                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                  : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                              }`}>
                                {announcement.type}
                              </span>
                              <h4 className="text-xs font-bold text-white tracking-tight">
                                {announcement.title}
                              </h4>
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {announcement.createdAt?.slice(0, 10) || 'Baru'}
                            </span>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">
                            {announcement.message}
                          </p>

                          {announcement.actionUrl && (
                            <div className="pt-1">
                              <a
                                href={announcement.actionUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 hover:text-indigo-200"
                              >
                                <span>{announcement.actionLabel || 'Pelajari Lebih Lanjut'}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-white/5 mx-auto flex items-center justify-center text-slate-400">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    </div>
                    <h5 className="text-xs font-semibold text-slate-300">Semua Pemberitahuan Sudah Terbaca</h5>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Belum ada pengumuman baru dari administrator. Semua aktivitas berjalan optimal!
                    </p>
                  </div>
                )}
              </div>

              {/* Tombol Tutup */}
              <div className="pt-2">
                <button
                  onClick={() => setIsNotificationsOpen(false)}
                  className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Tutup Notifikasi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
