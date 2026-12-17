import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Task, UserProfile } from '../../types';
import { AgendaTable } from '../AgendaTable';
import { UnifiedPageHeader } from '../HeaderCurveOverlay';
import { CheckSquare, Plus, CalendarClock, Archive, BellRing } from 'lucide-react';
import {
  getMonthClosingStatus,
  checkAndTriggerMonthClosingDeviceNotification,
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '../../utils/notifications';

interface AgendaViewProps {
  tasks: Task[];
  onUpdateTasks: (tasks: Task[]) => void | Promise<void>;
  onAddTask?: (task: Task) => void | Promise<void>;
  userProfile: UserProfile;
  onOpenNewEntry: () => void;
  onOpenCloseMonthModal?: () => void;
  onShowToast?: (msg: string) => void;
  theme?: 'dark' | 'light';
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  tasks,
  onUpdateTasks,
  onAddTask,
  userProfile,
  onOpenNewEntry,
  onOpenCloseMonthModal,
  onShowToast,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'flagged'>('all');
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermissionStatus());
  const [isAddButtonPopping, setIsAddButtonPopping] = useState(false);
  const [isCloseMonthButtonPopping, setIsCloseMonthButtonPopping] = useState(false);
  const popResetTimerRef = useRef<number | null>(null);
  const closeMonthPopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
      if (closeMonthPopTimerRef.current !== null) {
        window.clearTimeout(closeMonthPopTimerRef.current);
      }
    };
  }, []);

  const handleOpenAddAgenda = () => {
    if (!prefersReducedMotion) {
      setIsAddButtonPopping(true);
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
      popResetTimerRef.current = window.setTimeout(() => {
        setIsAddButtonPopping(false);
      }, 220);
    }
    onOpenNewEntry();
  };

  const handleOpenCloseMonth = () => {
    if (!prefersReducedMotion) {
      setIsCloseMonthButtonPopping(true);
      if (closeMonthPopTimerRef.current !== null) {
        window.clearTimeout(closeMonthPopTimerRef.current);
      }
      closeMonthPopTimerRef.current = window.setTimeout(() => {
        setIsCloseMonthButtonPopping(false);
      }, 220);
    }
    onOpenCloseMonthModal?.();
  };

  const monthClosing = useMemo(
    () => getMonthClosingStatus(userProfile.monthName, userProfile.monthIndex, userProfile.year, tasks),
    [userProfile.monthName, userProfile.monthIndex, userProfile.year, tasks]
  );

  // Picu notifikasi langsung ke HP/perangkat pengguna saat akhir bulan (sesuai jadwal 2 hari terakhir) jika izin sudah aktif
  useEffect(() => {
    if (monthClosing.isEndOfMonth && !monthClosing.isClosed) {
      void checkAndTriggerMonthClosingDeviceNotification(
        userProfile.monthName,
        userProfile.monthIndex,
        userProfile.year,
        tasks
      );
    }
  }, [monthClosing.isEndOfMonth, monthClosing.isClosed, userProfile.monthName, userProfile.monthIndex, userProfile.year, tasks]);

  const handleEnableDeviceNotif = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(getNotificationPermissionStatus());
    if (res === 'granted') {
      if (!monthClosing.isClosed) {
        await checkAndTriggerMonthClosingDeviceNotification(
          userProfile.monthName,
          userProfile.monthIndex,
          userProfile.year,
          tasks,
          true
        );
      }
      onShowToast?.('Notifikasi HP diaktifkan! Pengingat akhir bulan telah dikirim ke perangkat Anda.');
    } else {
      onShowToast?.('Izin notifikasi HP ditolak atau belum diaktifkan di pengaturan browser.');
    }
  };

  const filteredTasks = useMemo(
    () =>
      tasks.filter((t) => {
        const matchesSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesFilter = filterType === 'all' || (filterType === 'flagged' && t.flagged);
        return matchesSearch && matchesFilter;
      }),
    [tasks, searchQuery, filterType]
  );

  const flaggedTasksCount = useMemo(
    () => tasks.filter((t) => t.flagged).length,
    [tasks]
  );

  const handleUpdateTasks = async (newFilteredTasks: Task[]): Promise<void> => {
    if (filterType === 'all' && !searchQuery.trim()) {
      await onUpdateTasks(newFilteredTasks);
    } else {
      const updatedMap = new Map(newFilteredTasks.map((t) => [t.id, t]));
      const filteredIds = new Set(filteredTasks.map((t) => t.id));
      const existingIds = new Set(tasks.map((t) => t.id));
      const merged = tasks
        .filter((t) => !filteredIds.has(t.id) || updatedMap.has(t.id))
        .map((t) => updatedMap.get(t.id) || t);
      const newlyAdded = newFilteredTasks.filter((t) => !existingIds.has(t.id));
      await onUpdateTasks([...merged, ...newlyAdded]);
    }
  };

  return (
    <div className="space-y-6 pb-32 md:pb-14">
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="agenda-hdr"
        icon={<CheckSquare className="w-5 h-5 sm:w-6 sm:h-6" />}
        title="Agenda & Matriks Harian"
        subtitle={`Pantau agenda dan tugas ${userProfile.monthName}.`}
        rightSlot={
          <motion.button
            type="button"
            onClick={handleOpenAddAgenda}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
            }
            className={`w-full sm:w-auto justify-center text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-colors duration-150 cursor-pointer will-change-transform border ${
              isLight
                ? 'bg-white text-[#032D22] hover:bg-emerald-50 border-emerald-200/60'
                : 'bg-teal-400 hover:bg-teal-300 text-slate-950 border-teal-300/40'
            }`}
          >
            <motion.span
              aria-hidden="true"
              className="inline-flex items-center justify-center will-change-transform"
              animate={
                prefersReducedMotion
                  ? undefined
                  : isAddButtonPopping
                  ? { scale: [1, 1.3, 1], rotate: [0, 90, 90] }
                  : { scale: 1, rotate: 0 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </motion.span>
            <span>Tambah Agenda Baru</span>
          </motion.button>
        }
      />

      {/* Pemberitahuan Khusus Halaman Agenda: Peringatan Akhir Bulan / Bulan Akan Tutup */}
      {monthClosing.isEndOfMonth && (
        <div
          id="agenda-month-closing-notice"
          className={`p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-sm ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-amber-500/10 border-amber-400/35 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isLight ? 'bg-amber-500 text-white' : 'bg-amber-500/20 border border-amber-400/40 text-amber-300'
            }`}>
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-sm font-black ${isLight ? 'text-amber-950' : 'text-amber-200'}`}>
                {monthClosing.title}
              </h3>
              <p className={`text-xs font-medium mt-0.5 leading-relaxed ${isLight ? 'text-amber-900/90' : 'text-amber-100/80'}`}>
                {monthClosing.body}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={handleEnableDeviceNotif}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-white/5 border-amber-400/30 text-amber-200 hover:bg-white/10'
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Aktifkan Notif HP</span>
              </button>
            )}
            {onOpenCloseMonthModal && (
              <motion.button
                type="button"
                onClick={handleOpenCloseMonth}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
                }
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shadow-sm will-change-transform ${
                  isLight
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                }`}
              >
                <motion.span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center will-change-transform"
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : isCloseMonthButtonPopping
                      ? { scale: [1, 1.28, 1], rotate: [0, -8, 0] }
                      : { scale: 1, rotate: 0 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                  }
                >
                  <Archive className="w-3.5 h-3.5" />
                </motion.span>
                <span>Tutup Bulan & Arsip PDF</span>
              </motion.button>
            )}
          </div>
        </div>
      )}

      {/* The Core Table (with integrated Search & Filter inside Day Navigator Card) */}
      <AgendaTable
        tasks={filteredTasks}
        onUpdateTasks={handleUpdateTasks}
        onAddTask={onAddTask}
        monthName={userProfile.monthName}
        monthIndex={userProfile.monthIndex}
        year={userProfile.year}
        totalDaysInMonth={userProfile.totalDaysInMonth}
        onShowToast={onShowToast}
        theme={theme}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filterType={filterType}
        onFilterTypeChange={setFilterType}
        totalTasksCount={tasks.length}
        flaggedTasksCount={flaggedTasksCount}
      />
    </div>
  );
};
