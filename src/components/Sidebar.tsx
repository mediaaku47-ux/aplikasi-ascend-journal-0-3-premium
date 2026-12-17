import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import { 
  LayoutGrid, 
  Calendar, 
  CalendarDays,
  CheckCircle2, 
  Landmark, 
  TrendingUp, 
  Target, 
  StickyNote, 
  FolderArchive, 
  Settings
} from 'lucide-react';
import { NavTab, UserProfile } from '../types';
import { User } from '@supabase/supabase-js';
import { AscendBrand } from './AscendBrand';
import { HeaderCurveOverlay } from './HeaderCurveOverlay';

interface SidebarProps {
  activeTab: NavTab;
  isOpen?: boolean;
  onToggle?: () => void;
  onTabChange: (tab: NavTab) => void;
  onOpenNewEntry?: () => void;
  currentUser?: User | null;
  userProfile?: UserProfile;
  isSupabaseConfigured?: boolean;
  onOpenSupabaseModal?: () => void;
  onLogout?: () => void;
  onToggleTheme?: () => void;
  onOpenHelp?: () => void;
  onOpenAnnouncementsAdmin?: () => void;
  announcements?: any[];
  theme?: 'dark' | 'light';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  theme = 'light',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();

  // Daftar Navigasi Pilihan Fitur (Sesuai Referensi Gambar Pengguna)
  const navItems = [
    { id: 'dashboard' as NavTab, label: 'Dasbor Awal', icon: LayoutGrid },
    { id: 'agenda' as NavTab, label: 'Agenda Harian', icon: Calendar },
    { id: 'calendar' as NavTab, label: 'Kalender Acara', icon: CalendarDays },
    { id: 'habits' as NavTab, label: 'Pelacak Kebiasaan', icon: CheckCircle2 },
    { id: 'finance' as NavTab, label: 'Keuangan & Kas', icon: Landmark },
    { id: 'progress' as NavTab, label: 'Perkembangan', icon: TrendingUp },
    { id: 'targets' as NavTab, label: 'Target & Gol', icon: Target },
    { id: 'notes' as NavTab, label: 'Catatan & Memo', icon: StickyNote },
    { id: 'archive' as NavTab, label: 'Arsip & Riwayat', icon: FolderArchive },
  ];

  return (
    <aside 
      id="desktop-sidebar"
      className={`hidden md:flex fixed left-0 top-0 bottom-0 z-30 flex-col select-none transition-all duration-300 w-[250px] ${
        isLight 
          ? 'bg-[#02231A] text-white shadow-2xl border-r border-teal-500/20' 
          : 'bg-[#111827] text-white shadow-xl border-r border-[#263449]'
      }`}
    >
      {/* 1. Header Logo & Nama ASCEND JOURNAL */}
      <div className={`relative overflow-hidden h-[70px] px-4 flex items-center shrink-0 border-b ${
        isLight
          ? 'bg-gradient-to-r from-[#02231A] to-[#032D22] border-emerald-400/25'
          : 'bg-gradient-to-r from-[#090F1B] to-[#0D1728] border-teal-400/20'
      }`}>
        <HeaderCurveOverlay isLight={isLight} idPrefix="desk-sidebar" subtle />
        <div className="relative z-10">
          <AscendBrand
            size="md"
            theme="dark"
            onClick={() => onTabChange('dashboard')}
            showDot={false}
          />
        </div>
      </div>

      <LayoutGroup id="desktop-sidebar-nav">
        {/* 2. Navigasi Bagian Tengah: Tampilkan Semua Fitur Secara Langsung */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 custom-scrollbar">
          {/* Label Bagian "PILIHAN FITUR" (Tanpa Ikon/Lambang) */}
          <div className={`px-2.5 py-1.5 mb-1 text-[11px] font-bold tracking-[0.18em] uppercase font-mono ${
            isLight ? 'text-teal-400/80' : 'text-cyan-400/80'
          }`}>
            <span>PILIHAN FITUR</span>
          </div>

          {/* Daftar Modul Menu Utama */}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                title={item.label}
                className={`relative w-full flex items-center px-3 py-2.5 space-x-3 text-left rounded-xl transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'text-white font-semibold'
                    : isLight
                      ? 'text-teal-100 hover:text-white hover:bg-white/10 font-medium'
                      : 'text-slate-200 hover:text-white hover:bg-slate-800/50 font-medium'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktop-sidebar-active-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className={`absolute inset-0 rounded-xl border pointer-events-none ${
                      isLight
                        ? 'bg-[#003B2F] border-teal-500/40 shadow-xs'
                        : 'bg-[#131D2E] border-cyan-500/40 shadow-xs'
                    }`}
                  />
                )}
                <Icon className={`relative z-10 w-4.5 h-4.5 shrink-0 stroke-[2] ${
                  isActive
                    ? isLight ? 'text-teal-300' : 'text-cyan-400'
                    : isLight ? 'text-teal-300' : 'text-slate-300'
                }`} />
                <div className="relative z-10 flex-1 flex items-center justify-between min-w-0">
                  <span
                    className="text-[13px] tracking-wide truncate font-semibold"
                    style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600 }}
                  >
                    {item.label}
                  </span>
                  {isActive && (
                    <motion.span
                      layoutId="desktop-sidebar-active-dot"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 34 }
                      }
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isLight
                          ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]'
                          : 'bg-cyan-400 shadow-[0_0_8px_#22D3EE]'
                      }`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 3. Pengaturan di Bagian Bawah */}
        <div className={`p-3 border-t ${isLight ? 'border-teal-500/20' : 'border-[#263449]'}`}>
          <button
            type="button"
            onClick={() => onTabChange('settings')}
            title="Pengaturan"
            className={`relative w-full flex items-center px-3.5 py-2.5 space-x-3 text-left rounded-xl transition-colors duration-150 cursor-pointer ${
              activeTab === 'settings'
                ? 'text-white font-semibold'
                : isLight
                  ? 'text-teal-100 hover:text-white hover:bg-white/10 font-medium'
                  : 'text-slate-200 hover:text-white hover:bg-slate-800/50 font-medium'
            }`}
          >
            {activeTab === 'settings' && (
              <motion.span
                layoutId="desktop-sidebar-active-pill"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 34 }
                }
                className={`absolute inset-0 rounded-xl border pointer-events-none ${
                  isLight
                    ? 'bg-[#003B2F] border-teal-500/40 shadow-xs'
                    : 'bg-[#131D2E] border-cyan-500/40 shadow-xs'
                }`}
              />
            )}
            <Settings className={`relative z-10 w-4.5 h-4.5 shrink-0 stroke-[2] ${
              activeTab === 'settings'
                ? isLight ? 'text-teal-300' : 'text-cyan-400'
                : isLight ? 'text-teal-300' : 'text-slate-300'
            }`} />
            <span
              className="relative z-10 text-[13px] tracking-wide truncate font-semibold"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600 }}
            >
              Pengaturan
            </span>
          </button>
        </div>
      </LayoutGroup>
    </aside>
  );
};
