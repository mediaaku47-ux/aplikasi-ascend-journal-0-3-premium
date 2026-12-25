import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Check, 
  X, 
  Flag, 
  Trash2,
  MoreVertical,
  Edit3,
  CheckSquare,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Lock,
  Save,
  Loader2,
  AlertCircle,
  Search
} from 'lucide-react';
import { Task, TaskDayStatus } from '../types';
import { getDayInfo } from '../utils/dateUtils';
import { triggerConfetti } from '../utils/confetti';

interface AgendaTableProps {
  tasks: Task[];
  onUpdateTasks: (tasks: Task[]) => void | Promise<void>;
  onAddTask?: (task: Task) => void | Promise<void>;
  monthName: string;
  monthIndex?: number;
  year?: number;
  totalDaysInMonth?: number;
  onShowToast?: (msg: string) => void;
  theme?: 'dark' | 'light';
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  filterType?: 'all' | 'flagged';
  onFilterTypeChange?: (filter: 'all' | 'flagged') => void;
  totalTasksCount?: number;
  flaggedTasksCount?: number;
}

export const AgendaTable: React.FC<AgendaTableProps> = ({
  tasks,
  onUpdateTasks,
  monthName,
  monthIndex = 2,
  year = 2026,
  totalDaysInMonth = 31,
  onShowToast,
  theme = 'dark',
  searchQuery = '',
  onSearchChange,
  filterType = 'all',
  onFilterTypeChange,
  totalTasksCount,
  flaggedTasksCount,
}) => {
  const isLight = theme === 'light';
  const today = new Date();
  const isCurrentMonthActive = today.getFullYear() === year && today.getMonth() === monthIndex;
  const currentRealDay = today.getDate();

  // Active day for daily checklist mode (defaults to current real day if viewing current month, or day 1)
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    if (isCurrentMonthActive) {
      return Math.min(Math.max(1, currentRealDay), totalDaysInMonth);
    }
    return 1;
  });

  // Mode: 'daily' (optimized for mobile touch) vs 'matrix' (full 31-day spreadsheet)
  // Default to 'daily' on small screens (< 768px)
  const [viewMode, setViewMode] = useState<'daily' | 'matrix'>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768 ? 'daily' : 'matrix';
    }
    return 'daily';
  });

  const [activeDayHover, setActiveDayHover] = useState<number | null>(null);

  // Draft/pending checkmarks sebelum tombol "Simpan" diklik
  const [pendingDays, setPendingDays] = useState<Record<string, Record<number, TaskDayStatus>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Menu titik tiga (Edit & Hapus), konfirmasi hapus, dan modal edit agenda
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [pendingDeleteModalTask, setPendingDeleteModalTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFlagged, setEditFlagged] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuTaskId) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuTaskId(null);
        setConfirmDeleteTaskId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openMenuTaskId]);

  useEffect(() => {
    if (!openMenuTaskId && !editingTask && !pendingDeleteModalTask) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuTaskId(null);
        setConfirmDeleteTaskId(null);
        setEditingTask(null);
        setPendingDeleteModalTask(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [openMenuTaskId, editingTask, pendingDeleteModalTask]);

  // Generate array [1, 2, ..., totalDaysInMonth]
  const daysArray = useMemo(
    () => Array.from({ length: totalDaysInMonth }, (_, i) => i + 1),
    [totalDaysInMonth]
  );

  // Precompute metadata tanggal sebulan penuh agar tidak membuat puluhan objek Date setiap render
  const daysMetadata = useMemo(
    () => daysArray.map((day) => ({ day, info: getDayInfo(year, monthIndex, day) })),
    [daysArray, year, monthIndex]
  );

  // Cek apakah hari pada agenda sudah tersimpan di database (terkunci & tidak bisa diubah)
  const isDayLocked = (task: Task, day: number): boolean => {
    const saved = task.days?.[day];
    return saved === 'done' || saved === 'missed';
  };

  // Cek apakah hari pada agenda masih berupa draft yang baru dicentang
  const isDayPending = (taskId: string, day: number): boolean => {
    const pending = pendingDays[taskId]?.[day];
    return pending === 'done' || pending === 'missed';
  };

  // Status efektif (prioritaskan status terkunci dari DB, lalu draft pending)
  const getEffectiveDayStatus = (task: Task, day: number): TaskDayStatus => {
    if (isDayLocked(task, day)) {
      return task.days[day];
    }
    const pending = pendingDays[task.id]?.[day];
    return pending ?? null;
  };

  // Hitung total ceklis draft yang menunggu untuk disimpan
  const pendingCount = useMemo(() => {
    let count = 0;
    Object.values(pendingDays).forEach((dayMap) => {
      Object.values(dayMap).forEach((st) => {
        if (st === 'done' || st === 'missed') count++;
      });
    });
    return count;
  }, [pendingDays]);

  // Helper update pendingDays secara aman
  const setPendingStatus = (taskId: string, day: number, status: TaskDayStatus) => {
    setSaveError(null);
    setPendingDays((prev) => {
      const taskMap = { ...(prev[taskId] || {}) };
      if (status === null) {
        delete taskMap[day];
      } else {
        taskMap[day] = status;
      }
      const next = { ...prev };
      if (Object.keys(taskMap).length === 0) {
        delete next[taskId];
      } else {
        next[taskId] = taskMap;
      }
      return next;
    });
  };

  // Toggle task status for a specific day (Hanya untuk hari yang belum terkunci)
  const handleCellClick = (taskId: string, day: number) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (isDayLocked(task, day)) {
      onShowToast?.('Ceklis ini sudah disimpan ke database dan terkunci.');
      return;
    }

    const currentPending = pendingDays[taskId]?.[day] ?? null;
    if (currentPending === 'done' || currentPending === 'missed') {
      setPendingStatus(taskId, day, null);
    } else {
      setPendingStatus(taskId, day, 'done');
      triggerConfetti({
        particleCount: 18,
        spread: 45,
        origin: { y: 0.7 },
        colors: ['#f97316', '#fbbf24', '#10b981'],
      });
    }
  };

  // Toggle status terlewat/tidak dilakukan (silang) — hanya untuk hari yang belum terkunci
  const handleToggleMissed = (taskId: string, day: number) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (isDayLocked(task, day)) {
      onShowToast?.('Status ini sudah disimpan ke database dan terkunci.');
      return;
    }

    const currentPending = pendingDays[taskId]?.[day] ?? null;
    const nextStatus: TaskDayStatus = currentPending === 'missed' ? null : 'missed';
    setPendingStatus(taskId, day, nextStatus);
  };

  // Handler klik kanan untuk menandai silang langsung di tabel matriks
  const handleCellContextMenu = (e: React.MouseEvent, taskId: string, day: number) => {
    e.preventDefault();
    handleToggleMissed(taskId, day);
  };

  // Simpan seluruh ceklis pending ke database dan kunci permanen
  const handleSavePending = async () => {
    if (pendingCount === 0 || isSaving) return;

    const updatedTasks = tasks.map((t) => {
      const taskPending = pendingDays[t.id];
      if (!taskPending) return t;

      const mergedDays: Record<number, TaskDayStatus> = { ...t.days };
      Object.entries(taskPending).forEach(([dayKey, status]) => {
        const dayNum = Number(dayKey);
        // Jangan pernah menimpa hari yang sudah terkunci sebelumnya
        if (!isDayLocked(t, dayNum) && (status === 'done' || status === 'missed')) {
          mergedDays[dayNum] = status;
        }
      });

      return {
        ...t,
        days: mergedDays,
      };
    });

    setIsSaving(true);
    setSaveError(null);
    try {
      await onUpdateTasks(updatedTasks);
      setPendingDays({});
      onShowToast?.('Agenda berhasil disimpan ke database & dikunci!');
      triggerConfetti({
        particleCount: 40,
        spread: 65,
        origin: { y: 0.7 },
        colors: ['#10b981', '#14b8a6', '#34d399'],
      });
    } catch (err: any) {
      setSaveError(err?.message || 'Gagal menyimpan ke database. Silakan periksa koneksi lalu coba lagi.');
    } finally {
      setIsSaving(false);
    }
  };


  // Precompute jumlah tugas selesai per hari & persentase konsistensi per tugas
  const { doneCountByDay, consistencyByTaskId } = useMemo(() => {
    const dayCounts: Record<number, number> = {};
    const taskConsistency: Record<string, number> = {};

    for (const task of tasks) {
      let recordedCount = 0;
      let doneCount = 0;
      const taskPending = pendingDays[task.id];

      for (let d = 1; d <= totalDaysInMonth; d++) {
        const saved = task.days?.[d];
        const effective: TaskDayStatus =
          saved === 'done' || saved === 'missed' ? saved : taskPending?.[d] ?? null;
        if (effective === 'done' || effective === 'missed') {
          recordedCount++;
          if (effective === 'done') {
            doneCount++;
            dayCounts[d] = (dayCounts[d] || 0) + 1;
          }
        }
      }

      taskConsistency[task.id] = recordedCount === 0 ? 0 : Math.round((doneCount / recordedCount) * 100);
    }

    return { doneCountByDay: dayCounts, consistencyByTaskId: taskConsistency };
  }, [tasks, pendingDays, totalDaysInMonth]);

  // Helper to get color styling for percentage pill
  const getConsistencyBadgeClass = (percentage: number) => {
    if (percentage >= 90) {
      return 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold shadow-xs';
    }
    if (percentage >= 60) {
      return 'bg-sky-500/20 border border-sky-500/40 text-sky-300 font-bold shadow-xs';
    }
    return 'bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold shadow-xs';
  };

  // Hapus agenda (aktif untuk semua agenda)
  const handleDeleteTask = async (taskId: string) => {
    setPendingDays((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });
    try {
      await onUpdateTasks(tasks.filter((t) => t.id !== taskId));
      onShowToast?.('Agenda berhasil dihapus.');
    } catch {
      onShowToast?.('Gagal menghapus agenda.');
    }
  };

  // Buka modal edit agenda
  const openEditTaskModal = (task: Task) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditFlagged(Boolean(task.flagged));
  };

  const hasEditTaskChanges =
    editingTask !== null &&
    editTitle.trim().length > 0 &&
    (editTitle.trim() !== editingTask.title || editFlagged !== Boolean(editingTask.flagged));

  const handleSaveEditedTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !hasEditTaskChanges || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      await onUpdateTasks(
        tasks.map((t) =>
          t.id === editingTask.id
            ? { ...t, title: editTitle.trim(), flagged: editFlagged }
            : t
        )
      );
      setEditingTask(null);
      onShowToast?.('Agenda berhasil diperbarui.');
    } catch {
      onShowToast?.('Gagal memperbarui agenda.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Toggle flag
  const handleToggleFlag = async (taskId: string) => {
    try {
      await onUpdateTasks(
        tasks.map((t) => (t.id === taskId ? { ...t, flagged: !t.flagged } : t))
      );
    } catch {
      onShowToast?.('Gagal memperbarui prioritas agenda.');
    }
  };


  // Info for currently selected day
  const selectedDayInfo = getDayInfo(year, monthIndex, selectedDay);
  const isSelectedDayToday = isCurrentMonthActive && currentRealDay === selectedDay;

  // Selected day statistics
  const dayDoneCount = doneCountByDay[selectedDay] || 0;
  const dayPercent = tasks.length > 0 ? Math.round((dayDoneCount / tasks.length) * 100) : 0;

  return (
    <div
      id="agenda-harian-card"
      className={`${
        isLight ? 'text-slate-900' : 'text-white'
      } relative`}
    >
      {/* ========================================================================= */}
      {/* MODE 1: CEKLIS HARIAN (MOBILE TOUCH-OPTIMIZED - NO OVERLAPPING COLUMNS) */}
      {/* ========================================================================= */}
      {viewMode === 'daily' && (
        <div className={`space-y-4 relative ${openMenuTaskId ? 'z-30' : 'z-10'}`}>
          {/* Kontrol Navigasi Hari, Pencarian & Tampilan (Terbuka Tanpa Kartu Besar) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedDay((prev) => Math.max(1, prev - 1))}
                disabled={selectedDay <= 1}
                className={`p-2 rounded-xl border disabled:opacity-20 cursor-pointer transition-all active:scale-95 ${
                  isLight 
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800' 
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70 hover:text-white'
                }`}
                title="Hari Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center">
                <div className="flex items-center justify-center gap-2">
                  <span className={`text-sm font-black ${isLight ? 'text-slate-950' : 'text-white'}`}>
                    {selectedDayInfo.name}, {selectedDay} {monthName}
                  </span>
                  {isSelectedDayToday && (
                    <span className="text-[10px] font-bold bg-teal-600 text-white px-2 py-0.5 rounded-full shadow-xs">
                      Hari Ini ✨
                    </span>
                  )}
                </div>
                <div className={`text-[11px] font-semibold mt-0.5 ${isLight ? 'text-slate-600' : 'text-white/50'}`}>
                  {dayDoneCount} dari {tasks.length} agenda selesai ({dayPercent}%)
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDay((prev) => Math.min(totalDaysInMonth, prev + 1))}
                disabled={selectedDay >= totalDaysInMonth}
                className={`p-2 rounded-xl border disabled:opacity-20 cursor-pointer transition-all active:scale-95 ${
                  isLight 
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800' 
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70 hover:text-white'
                }`}
                title="Hari Berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Day Scroller Ribbon */}
            <div className="overflow-x-auto custom-scrollbar pb-1 -mx-1 px-1">
              <div className="flex items-center gap-1.5 min-w-max">
                {daysMetadata.map(({ day, info: dInfo }) => {
                  const isDaySelected = selectedDay === day;
                  const isDayToday = isCurrentMonthActive && currentRealDay === day;
                  const doneInDay = doneCountByDay[day] || 0;
                  const allDone = tasks.length > 0 && doneInDay === tasks.length;

                  return (
                    <button
                      key={`day-btn-${day}`}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`px-2.5 py-1.5 rounded-xl flex flex-col items-center min-w-[38px] transition-colors duration-150 cursor-pointer ${
                        isDaySelected
                          ? isLight 
                            ? 'bg-[#003B2F] text-white font-bold shadow-md scale-105' 
                            : 'bg-teal-600 text-white font-bold shadow-md scale-105'
                          : isDayToday
                          ? isLight
                            ? 'bg-teal-100 text-teal-900 border border-teal-300 font-bold'
                            : 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold'
                          : isLight
                          ? 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-100 font-bold'
                          : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10 border border-white/5'
                      }`}
                    >
                      <span className="text-[9px] uppercase tracking-tighter opacity-85 font-semibold">
                        {dInfo.short}
                      </span>
                      <span className="text-xs font-mono font-bold leading-tight">
                        {day}
                      </span>
                      {allDone ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-0.5 shadow-xs" />
                      ) : doneInDay > 0 ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mt-0.5" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-transparent mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pengalih Tampilan: Ceklis Harian vs Matriks 31 Hari */}
            <div
              className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${
                isLight ? 'bg-slate-100/90 border-slate-200' : 'bg-white/5 border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isLight ? 'bg-[#003B2F] text-white shadow-xs' : 'bg-teal-600 text-white shadow-xs'
                }`}
                title="Tampilan Ceklis Harian Mobile (Besar & Mudah Ditekan)"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Ceklis Harian</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isLight ? 'text-slate-700 hover:text-slate-950' : 'text-white/60 hover:text-white'
                }`}
                title="Tampilan Matriks Tabel 31 Hari Lengkap"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Matriks 31 Hari</span>
              </button>
            </div>

            {/* Pencarian & Filter */}
            {onSearchChange && (
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search
                    className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                      isLight ? 'text-slate-400' : 'text-white/40'
                    }`}
                  />
                  <input
                    type="text"
                    placeholder="Cari agenda atau tugas..."
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    className={`w-full pl-8 pr-8 py-2 text-xs rounded-xl outline-hidden transition-all font-medium ${
                      isLight
                        ? 'bg-white border border-slate-200 focus:border-teal-500 text-slate-900 placeholder-slate-400'
                        : 'bg-white/5 border border-white/10 focus:border-teal-400 text-white placeholder-white/35'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Hapus pencarian"
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${
                        isLight ? 'text-slate-400 hover:text-slate-700' : 'text-white/40 hover:text-white'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Daftar Agenda Harian bergaya Timeline Vertikal */}
          <div className="w-full" role="list" aria-label="Timeline agenda harian">
            {tasks.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border text-center text-xs font-semibold ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-600 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]'
                    : 'bg-[#0F172A] border-slate-700/60 text-slate-300/75 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.4)]'
                }`}
              >
                {searchQuery.trim() || filterType === 'flagged'
                  ? 'Tidak ada agenda yang cocok dengan pencarian atau filter ini.'
                  : 'Belum ada agenda bulan ini. Tekan tombol Tambah Agenda Baru di atas!'}
              </div>
            ) : (
              tasks.map((task, idx) => {
                const locked = isDayLocked(task, selectedDay);
                const pending = !locked && isDayPending(task.id, selectedDay);
                const status = getEffectiveDayStatus(task, selectedDay);
                const isDone = status === 'done';
                const isMissed = status === 'missed';
                const isPriorityPending = !isDone && !isMissed && Boolean(task.flagged);
                const consistency = consistencyByTaskId[task.id] ?? 0;
                const isMenuOpen = openMenuTaskId === task.id;
                const isConfirmingDelete = confirmDeleteTaskId === task.id;
                const isFirst = idx === 0;
                const isLast = idx === tasks.length - 1;

                const prevTaskDone =
                  !isFirst && getEffectiveDayStatus(tasks[idx - 1], selectedDay) === 'done';
                const topSegmentColor =
                  prevTaskDone && isDone
                    ? isLight
                      ? 'bg-emerald-400/70'
                      : 'bg-emerald-500/45'
                    : isLight
                    ? 'bg-slate-200'
                    : 'bg-slate-700/80';
                const bottomSegmentColor =
                  isDone && !isLast && getEffectiveDayStatus(tasks[idx + 1], selectedDay) === 'done'
                    ? isLight
                      ? 'bg-emerald-400/70'
                      : 'bg-emerald-500/45'
                    : isLight
                    ? 'bg-slate-200'
                    : 'bg-slate-700/80';

                const nodeClass = isDone
                  ? isLight
                    ? 'bg-emerald-500 border-emerald-500 text-white shadow-[0_2px_8px_-2px_rgba(16,185,129,0.55)]'
                    : 'bg-emerald-500 border-emerald-400/80 text-slate-950 shadow-[0_0_10px_-2px_rgba(16,185,129,0.55)]'
                  : isMissed
                  ? isLight
                    ? 'bg-rose-500 border-rose-500 text-white shadow-[0_2px_8px_-2px_rgba(244,63,94,0.5)]'
                    : 'bg-rose-500 border-rose-400/80 text-white shadow-[0_0_10px_-2px_rgba(244,63,94,0.45)]'
                  : isPriorityPending
                  ? isLight
                    ? 'bg-rose-50 border-rose-400 text-rose-600 shadow-[0_1px_4px_rgba(244,63,94,0.18)]'
                    : 'bg-[#1D1A2B] border-rose-400/80 text-rose-300 shadow-[0_0_8px_-2px_rgba(244,63,94,0.35)]'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-400'
                  : 'bg-[#0F172A] border-slate-500/70 text-slate-400';

                const cardSurfaceClass = isDone
                  ? isLight
                    ? 'bg-emerald-50/75 border-emerald-300/80 shadow-[0_2px_10px_-4px_rgba(16,185,129,0.18)]'
                    : 'bg-[#0C2122] border-emerald-500/40 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.48)]'
                  : isMissed
                  ? isLight
                    ? 'bg-rose-50/75 border-rose-300/80 shadow-[0_2px_10px_-4px_rgba(244,63,94,0.14)]'
                    : 'bg-[#201424] border-rose-500/40 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.48)]'
                  : isPriorityPending
                  ? isLight
                    ? 'bg-white border-rose-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]'
                    : 'bg-[#111C31] border-rose-400/35 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.45)]'
                  : isLight
                  ? 'bg-white border-slate-200/90 hover:border-teal-500/40 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.07)]'
                  : 'bg-[#0F172A] border-slate-700/65 hover:border-slate-500/80 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.42)]';

                return (
                  <div
                    key={`daily-task-${task.id}`}
                    role="listitem"
                    className={`relative flex items-stretch gap-2.5 sm:gap-3.5 ${
                      isLast ? 'pb-0' : 'pb-2.5 sm:pb-3'
                    } ${isMenuOpen ? 'z-30' : 'z-0'}`}
                  >
                    {/* Rel & Node Penanda Status Timeline Vertikal */}
                    <div
                      aria-hidden="true"
                      className="relative flex flex-col items-center w-[24px] sm:w-[28px] shrink-0 select-none"
                    >
                      {/* Garis penghubung segmen atas (terputus rapi sebelum node) */}
                      <span
                        className={`w-[2px] rounded-full transition-opacity duration-150 motion-reduce:transition-none ${
                          isFirst ? 'opacity-0' : `opacity-100 ${topSegmentColor}`
                        } h-[10px] sm:h-[18px]`}
                      />

                      {/* Titik / Node status */}
                      <span
                        className={`relative z-10 w-[22px] h-[22px] sm:w-[24px] sm:h-[24px] rounded-full border-2 flex items-center justify-center shrink-0 my-[3px] transition-[transform,opacity] duration-150 motion-reduce:transition-none will-change-transform ${nodeClass}`}
                      >
                        {isDone ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : isMissed ? (
                          <X className="w-3 h-3 stroke-[3]" />
                        ) : isPriorityPending ? (
                          <Flag className="w-2.5 h-2.5 fill-current stroke-[2.2]" />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isLight ? 'bg-slate-300' : 'bg-slate-500'
                            }`}
                          />
                        )}
                      </span>

                      {/* Garis penghubung segmen bawah (berhenti rapi pada item terakhir) */}
                      <span
                        className={`flex-1 w-[2px] rounded-full transition-opacity duration-150 motion-reduce:transition-none ${
                          isLast ? 'opacity-0' : `opacity-100 ${bottomSegmentColor}`
                        }`}
                      />
                    </div>

                    {/* Kartu Konten Agenda Timeline */}
                    <div
                      className={`relative flex-1 min-w-0 p-3 sm:px-4 sm:py-3.5 rounded-2xl border transition-[border-color,background-color] duration-150 motion-reduce:transition-none flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3.5 ${cardSurfaceClass}`}
                    >
                      {/* Kiri/Atas: Judul & Skor Konsistensi (kapsul kotak) */}
                      <div className="min-w-0 w-full sm:flex-1">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                            <span
                              className={`text-[15px] sm:text-base font-bold leading-snug break-words ${
                                isDone
                                  ? isLight
                                    ? 'line-through text-slate-500'
                                    : 'line-through text-slate-400'
                                  : isMissed
                                  ? isLight
                                    ? 'line-through text-rose-700'
                                    : 'line-through text-rose-300/75'
                                  : isLight
                                  ? 'text-slate-900'
                                  : 'text-slate-50'
                              }`}
                            >
                              {task.title}
                            </span>

                            {task.category && (
                              <span
                                className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap ${
                                  isLight
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-slate-800/90 text-slate-300'
                                }`}
                              >
                                {task.category}
                              </span>
                            )}
                          </div>

                          <span
                            title={`Skor konsistensi: ${consistency}%`}
                            aria-label={`Skor konsistensi ${consistency} persen`}
                            className={`shrink-0 inline-flex items-center justify-center min-w-[44px] px-2 py-1 rounded-lg border text-[11px] font-bold tabular-nums leading-none whitespace-nowrap ${
                              consistency >= 90
                                ? isLight
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300/85'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                : consistency >= 60
                                ? isLight
                                  ? 'bg-sky-50 text-sky-700 border-sky-300/85'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                                : isLight
                                ? 'bg-rose-50 text-rose-700 border-rose-300/85'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                            }`}
                          >
                            {consistency}%
                          </span>
                        </div>
                      </div>

                      {/* Kanan/Bawah: Tombol Selesai, Melewati & Menu Titik Tiga */}
                      <div
                        className={`flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 shrink-0 ${
                          isLight ? 'border-slate-200/80' : 'border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => handleCellClick(task.id, selectedDay)}
                            aria-label={
                              locked
                                ? `Selesai (terkunci): ${task.title}`
                                : `Tandai selesai: ${task.title}`
                            }
                            className={`w-[36px] h-[36px] rounded-lg border shrink-0 flex items-center justify-center will-change-transform transition-[transform,opacity,background-color,border-color] duration-150 motion-reduce:transition-none ${
                              locked
                                ? isDone
                                  ? 'bg-emerald-600 border-emerald-500 text-white cursor-not-allowed opacity-90'
                                  : isLight
                                  ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                                  : 'opacity-40 cursor-not-allowed bg-slate-800/60 border-slate-700/60 text-slate-500'
                                : isDone
                                ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-xs cursor-pointer active:scale-[0.96] ring-2 ring-amber-400/65'
                                : isLight
                                ? 'bg-emerald-50 border-emerald-300/85 text-emerald-700 hover:bg-emerald-100 cursor-pointer active:scale-[0.96]'
                                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer active:scale-[0.96]'
                            }`}
                            title={
                              locked
                                ? 'Sudah tersimpan di database & terkunci'
                                : 'Tandai Selesai (Melakukan)'
                            }
                          >
                            {locked && isDone ? (
                              <Lock className="w-4 h-4 stroke-[2.5] shrink-0" />
                            ) : (
                              <Check className="w-4 h-4 stroke-[2.75] shrink-0" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => handleToggleMissed(task.id, selectedDay)}
                            aria-label={
                              locked
                                ? `Melewati (terkunci): ${task.title}`
                                : `Tandai melewati: ${task.title}`
                            }
                            className={`w-[36px] h-[36px] rounded-lg border shrink-0 flex items-center justify-center will-change-transform transition-[transform,opacity,background-color,border-color] duration-150 motion-reduce:transition-none ${
                              locked
                                ? isMissed
                                  ? 'bg-rose-600 border-rose-500 text-white cursor-not-allowed opacity-90'
                                  : isLight
                                  ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                                  : 'opacity-40 cursor-not-allowed bg-slate-800/60 border-slate-700/60 text-slate-500'
                                : isMissed
                                ? 'bg-rose-500 border-rose-400 text-white shadow-xs cursor-pointer active:scale-[0.96] ring-2 ring-amber-400/65'
                                : isLight
                                ? 'bg-rose-50 border-rose-300/85 text-rose-700 hover:bg-rose-100 cursor-pointer active:scale-[0.96]'
                                : 'bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500/25 cursor-pointer active:scale-[0.96]'
                            }`}
                            title={
                              locked
                                ? 'Sudah tersimpan di database & terkunci'
                                : 'Tandai Melewati (Tidak Melakukan)'
                            }
                          >
                            {locked && isMissed ? (
                              <Lock className="w-4 h-4 stroke-[2.5] shrink-0" />
                            ) : (
                              <X className="w-4 h-4 stroke-[2.75] shrink-0" />
                            )}
                          </button>
                        </div>

                        <div
                          ref={isMenuOpen ? menuContainerRef : null}
                          className="relative flex items-center shrink-0"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteTaskId(null);
                              setOpenMenuTaskId((prev) => (prev === task.id ? null : task.id));
                            }}
                            aria-label={`Opsi untuk agenda ${task.title}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            title="Opsi Agenda (Status, Prioritas, Edit & Hapus)"
                            className={`p-2 min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center will-change-transform transition-[transform,background-color,color] duration-150 motion-reduce:transition-none cursor-pointer active:scale-[0.94] ${
                              isMenuOpen
                                ? isLight
                                  ? 'bg-slate-200 text-slate-900'
                                  : 'bg-slate-700/80 text-white'
                                : isLight
                                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              aria-label={`Menu opsi ${task.title}`}
                              className={`absolute right-0 ${
                                isLast && tasks.length > 1 ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                              } w-52 rounded-2xl border p-1.5 shadow-xl z-50 ${
                                isLight
                                  ? 'bg-white border-slate-200 text-slate-800'
                                  : 'bg-[#0F172A] border-slate-700 text-slate-100'
                              }`}
                            >
                              {/* Ringkasan Status & Label */}
                              <div
                                className={`px-2.5 py-2 mb-1 border-b space-y-1.5 ${
                                  isLight ? 'border-slate-200/80' : 'border-slate-700/70'
                                }`}
                              >
                                <div
                                  className={`text-[11px] font-semibold ${
                                    isDone
                                      ? isLight
                                        ? 'text-emerald-700'
                                        : 'text-emerald-400'
                                      : isMissed
                                      ? isLight
                                        ? 'text-rose-700'
                                        : 'text-rose-400'
                                      : isLight
                                      ? 'text-slate-600'
                                      : 'text-slate-300'
                                  }`}
                                >
                                  {isDone
                                    ? locked
                                      ? 'Selesai · Tersimpan'
                                      : 'Selesai (klik Simpan)'
                                    : isMissed
                                    ? locked
                                      ? 'Melewati · Tersimpan'
                                      : 'Melewati (klik Simpan)'
                                    : 'Belum diisi'}
                                </div>

                                {(task.flagged || locked || pending) && (
                                  <div className="flex items-center flex-wrap gap-1">
                                    {task.flagged && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                                          isLight
                                            ? 'bg-rose-50 text-rose-700 border-rose-200/90'
                                            : 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                                        }`}
                                      >
                                        <Flag className="w-2.5 h-2.5 fill-current" />
                                        <span>Prioritas</span>
                                      </span>
                                    )}
                                    {locked && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                                          isLight
                                            ? 'bg-slate-100 text-slate-700 border-slate-300/90'
                                            : 'bg-slate-800 text-slate-200 border-slate-600/80'
                                        }`}
                                      >
                                        <Lock className="w-2.5 h-2.5" />
                                        <span>Terkunci</span>
                                      </span>
                                    )}
                                    {pending && (
                                      <span
                                        className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                                          isLight
                                            ? 'bg-amber-50 text-amber-800 border-amber-300'
                                            : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                                        }`}
                                      >
                                        <span>Belum disimpan</span>
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuTaskId(null);
                                  setConfirmDeleteTaskId(null);
                                  void handleToggleFlag(task.id);
                                }}
                                className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                  task.flagged
                                    ? isLight
                                      ? 'text-rose-600 hover:bg-rose-50'
                                      : 'text-rose-300 hover:bg-rose-500/15'
                                    : isLight
                                    ? 'hover:bg-slate-100 text-slate-700'
                                    : 'hover:bg-slate-800 text-slate-200'
                                }`}
                              >
                                <Flag
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    task.flagged ? 'fill-current' : ''
                                  }`}
                                />
                                <span>{task.flagged ? 'Hapus Prioritas' : 'Tandai Prioritas'}</span>
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuTaskId(null);
                                  setConfirmDeleteTaskId(null);
                                  openEditTaskModal(task);
                                }}
                                className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                  isLight
                                    ? 'hover:bg-slate-100 text-slate-700'
                                    : 'hover:bg-slate-800 text-slate-200'
                                }`}
                              >
                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                <span>Edit</span>
                              </button>

                              {!isConfirmingDelete ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => setConfirmDeleteTaskId(task.id)}
                                  className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                    isLight
                                      ? 'hover:bg-rose-50 text-rose-600'
                                      : 'hover:bg-rose-500/15 text-rose-400'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Hapus</span>
                                </button>
                              ) : (
                                <div
                                  className={`mt-1 p-2 rounded-xl border space-y-2 ${
                                    isLight
                                      ? 'bg-rose-50/80 border-rose-200'
                                      : 'bg-rose-500/10 border-rose-500/30'
                                  }`}
                                >
                                  <p
                                    className={`text-[11px] font-semibold ${
                                      isLight ? 'text-rose-800' : 'text-rose-200'
                                    }`}
                                  >
                                    Yakin ingin menghapus?
                                  </p>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTaskId(null)}
                                      className={`flex-1 min-h-[32px] px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                        isLight
                                          ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                                      }`}
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteTaskId(null);
                                        setOpenMenuTaskId(null);
                                        void handleDeleteTask(task.id);
                                      }}
                                      className="flex-1 min-h-[32px] px-2 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                                    >
                                      Ya, Hapus
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: MATRIKS 31 HARI (RESPONSIVE TABLE - FIXED OVERLAPPING ISSUE)     */}
      {/* ========================================================================= */}
      {viewMode === 'matrix' && (
        <div className="relative z-10 space-y-2">
          {/* Pengalih Tampilan di Mode Matriks */}
          <div className="flex justify-end">
            <div className={`flex items-center p-1 rounded-xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}>
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isLight ? 'text-slate-700 hover:text-slate-950' : 'text-white/60 hover:text-white'
                }`}
                title="Tampilan Ceklis Harian Mobile (Besar & Mudah Ditekan)"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Ceklis Harian</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isLight ? 'bg-[#003B2F] text-white shadow-xs' : 'bg-teal-600 text-white shadow-xs'
                }`}
                title="Tampilan Matriks Tabel 31 Hari Lengkap"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Matriks 31 Hari</span>
              </button>
            </div>
          </div>
          {/* Scroll instruction hint on mobile */}
          <div className={`md:hidden flex items-center justify-between text-[11px] px-3 py-1.5 rounded-xl border font-bold ${
            isLight 
              ? 'bg-teal-50 text-teal-900 border-teal-200' 
              : 'text-sky-300/80 bg-sky-500/10 border-sky-500/20'
          }`}>
            <span>👉 Geser tabel ke kanan untuk melihat tanggal 1 - {totalDaysInMonth}</span>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`underline font-bold ml-2 ${isLight ? 'text-teal-950' : 'text-white'}`}
            >
              Mode Ceklis HP
            </button>
          </div>

          <div className="overflow-x-auto pb-2 custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr>
                  {/* Left Column: Agenda Title (Sticky only on desktop, compact on mobile to prevent overlapping) */}
                  <th className={`font-bold text-[11px] tracking-wider uppercase border-b py-3 pr-3 w-[130px] md:w-auto md:min-w-[200px] md:max-w-[220px] md:sticky md:left-0 z-20 ${
                    isLight 
                      ? 'bg-white text-slate-900 border-slate-200' 
                      : 'bg-[#0d0d12] text-white/50 border-white/10'
                  }`}>
                    Agenda / Tugas
                  </th>

                  {daysMetadata.map(({ day, info: dayInfo }) => {
                    const isToday = isCurrentMonthActive && currentRealDay === day;

                    return (
                      <th
                        key={`th-day-${day}`}
                        className={`font-mono-label text-center border-b p-1 min-w-[34px] md:min-w-[28px] select-none transition-colors ${
                          isLight ? 'border-slate-200' : 'border-white/10 grid-cell'
                        } ${
                          isToday
                            ? isLight
                              ? 'bg-teal-100 text-teal-950 font-black border-x border-teal-300'
                              : 'bg-sky-500/20 text-sky-300 font-bold border-x border-sky-500/30'
                            : activeDayHover === day
                            ? isLight ? 'bg-slate-100 text-slate-950 font-bold' : 'bg-white/10 text-white font-bold'
                            : dayInfo.isWeekend
                            ? isLight ? 'text-slate-400 bg-slate-50' : 'text-white/30 bg-white/[0.01]'
                            : isLight ? 'text-slate-700 font-bold' : 'text-white/60'
                        }`}
                        onMouseEnter={() => setActiveDayHover(day)}
                        onMouseLeave={() => setActiveDayHover(null)}
                        title={`${dayInfo.name}, ${day} ${monthName}${isToday ? ' (Hari Ini)' : ''}`}
                      >
                        <div className="flex flex-col items-center">
                          <span className={`text-[9px] uppercase font-sans tracking-tighter ${isLight ? 'text-slate-500 font-bold' : 'text-white/40'}`}>
                            {dayInfo.short}
                          </span>
                          <span className="text-[11px] font-mono leading-none mt-0.5 font-bold">
                            {day}
                          </span>
                        </div>
                      </th>
                    );
                  })}

                  {/* Right Column: Konsistensi (Sticky ONLY on desktop md:screens so it doesn't overlap day cells on mobile) */}
                  <th className={`font-bold text-[11px] text-right tracking-wider uppercase border-b py-3 pl-4 min-w-[90px] md:sticky md:right-0 z-20 ${
                    isLight 
                      ? 'bg-white text-slate-900 border-slate-200' 
                      : 'bg-[#0d0d12] text-white/50 border-white/10'
                  }`}>
                    Konsistensi
                  </th>
                </tr>
              </thead>

              <tbody>
                {tasks.map((task) => {
                  const consistency = consistencyByTaskId[task.id] ?? 0;
                  const badgeClass = getConsistencyBadgeClass(consistency);

                  return (
                    <tr
                      key={task.id}
                      className={`group transition-colors border-b ${
                        isLight ? 'hover:bg-slate-50 border-slate-100' : 'hover:bg-white/[0.03] border-white/5'
                      }`}
                    >
                      {/* Task title column */}
                      <td className={`py-2.5 pr-3 md:sticky md:left-0 transition-colors z-10 border-r ${
                        isLight 
                          ? 'bg-white group-hover:bg-slate-50 border-slate-200' 
                          : 'bg-[#0d0d12]/95 group-hover:bg-[#13131c]/95 border-white/5'
                      }`}>
                        <div className="flex items-center justify-between space-x-1.5">
                          <div className="flex items-center space-x-1.5 min-w-0">
                            <span
                              className={`text-xs block truncate max-w-[110px] md:max-w-[170px] font-bold ${
                                isLight ? 'text-slate-900' : 'text-white/90 font-medium'
                              }`}
                              title={task.title}
                            >
                              {task.title}
                            </span>
                            {task.flagged && (
                              <button
                                type="button"
                                onClick={() => handleToggleFlag(task.id)}
                                title="Tandai Prioritas"
                                className="shrink-0 cursor-pointer"
                              >
                                <Flag className="w-3 h-3 text-rose-500 fill-rose-500" />
                              </button>
                            )}
                          </div>

                          {/* Quick action controls */}
                          <div className="flex md:hidden md:group-hover:flex items-center space-x-0.5 opacity-85">
                            <button
                              type="button"
                              onClick={() => handleToggleFlag(task.id)}
                              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                task.flagged 
                                  ? 'text-rose-500' 
                                  : isLight ? 'text-slate-400 hover:text-rose-500' : 'text-white/40 hover:text-rose-400'
                              }`}
                              title={task.flagged ? 'Hapus Prioritas' : 'Tandai Prioritas'}
                            >
                              <Flag className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditTaskModal(task)}
                              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                isLight ? 'text-slate-400 hover:text-teal-700' : 'text-white/40 hover:text-teal-300'
                              }`}
                              title="Edit Agenda"
                            >
                              <Edit3 className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteModalTask(task)}
                              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                isLight ? 'text-slate-400 hover:text-rose-600' : 'text-white/40 hover:text-rose-400'
                              }`}
                              title="Hapus Agenda"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Day cells 1..31 with touch-friendly spacing & glowing grid buttons */}
                      {daysArray.map((day) => {
                        const locked = isDayLocked(task, day);
                        const pending = !locked && isDayPending(task.id, day);
                        const status = getEffectiveDayStatus(task, day);
                        const isDone = status === 'done';
                        const isMissed = status === 'missed';

                        return (
                          <td
                            key={`cell-${task.id}-${day}`}
                            onMouseEnter={() => setActiveDayHover(day)}
                            onMouseLeave={() => setActiveDayHover(null)}
                            className={`p-1 text-center align-middle select-none transition-colors h-11 ${
                              isLight ? 'border-r border-slate-100' : 'grid-cell'
                            } ${
                              activeDayHover === day ? (isLight ? 'bg-slate-100' : 'bg-white/[0.04]') : ''
                            }`}
                          >
                            <button
                              type="button"
                              disabled={locked}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCellClick(task.id, day);
                              }}
                              onContextMenu={(e) => handleCellContextMenu(e, task.id, day)}
                              className={`relative w-7 h-7 sm:w-7.5 sm:h-7.5 mx-auto rounded-lg flex items-center justify-center transition-colors duration-150 shrink-0 font-bold ${
                                locked
                                  ? isDone
                                    ? isLight
                                      ? 'bg-teal-700 text-white shadow-xs cursor-not-allowed'
                                      : 'bg-emerald-600/40 border border-emerald-400 text-emerald-200 cursor-not-allowed'
                                    : isLight
                                    ? 'bg-rose-200 border border-rose-400 text-rose-900 cursor-not-allowed'
                                    : 'bg-rose-500/35 border border-rose-400 text-rose-200 cursor-not-allowed'
                                  : isDone
                                  ? isLight
                                    ? 'bg-teal-600 text-white shadow-xs ring-2 ring-amber-400 cursor-pointer active:scale-90'
                                    : 'bg-gradient-to-br from-emerald-500/25 to-teal-500/30 border border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.45)] text-emerald-300 ring-1 ring-amber-400/50 cursor-pointer active:scale-90'
                                  : isMissed
                                  ? isLight
                                    ? 'bg-rose-100 border border-amber-400 ring-1 ring-amber-400 text-rose-800 cursor-pointer active:scale-90'
                                    : 'bg-rose-500/20 border border-amber-400 text-rose-300 cursor-pointer active:scale-90'
                                  : isLight
                                  ? 'bg-slate-100 border border-slate-200 hover:border-teal-500 hover:bg-teal-50 text-transparent hover:text-teal-700 group/cell cursor-pointer active:scale-90'
                                  : 'bg-white/[0.03] border border-white/10 hover:border-emerald-400/60 hover:bg-emerald-500/10 hover:shadow-[0_0_10px_rgba(16,185,129,0.3)] text-transparent hover:text-emerald-400/60 group/cell cursor-pointer active:scale-90'
                              }`}
                              title={`Tanggal ${day} ${monthName}: ${task.title} - ${
                                locked
                                  ? isDone
                                    ? 'Selesai (Tersimpan di database & terkunci)'
                                    : 'Tidak Dilakukan (Tersimpan di database & terkunci)'
                                  : pending
                                  ? 'Draft baru dicentang — klik Simpan di bawah untuk mengunci ke database'
                                  : 'Klik untuk ceklis selesai, klik kanan untuk tanda silang'
                              }`}
                              aria-label={`Tanggal ${day}: ${task.title}`}
                            >
                              {isDone && (
                                <Check className={`w-4 h-4 stroke-[3] ${isLight ? 'text-white' : 'text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.9)]'}`} />
                              )}
                              {isMissed && (
                                <X className={`w-3.5 h-3.5 stroke-[3] ${isLight ? 'text-rose-700' : 'text-rose-300 drop-shadow-[0_0_6px_rgba(244,63,94,0.6)]'}`} />
                              )}
                              {locked && (
                                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-slate-900/90 border border-white/40 flex items-center justify-center">
                                  <Lock className="w-1.5 h-1.5 text-white" />
                                </span>
                              )}
                              {!status && (
                                <>
                                  <span className={`w-1.5 h-1.5 rounded-full transition-opacity ${isLight ? 'bg-slate-300 group-hover/cell:opacity-0' : 'bg-white/15 group-hover/cell:opacity-0'}`} />
                                  <Check className={`w-3.5 h-3.5 stroke-[2.5] hidden group-hover/cell:block ${isLight ? 'text-teal-700' : 'text-emerald-400'}`} />
                                </>
                              )}
                            </button>
                          </td>
                        );
                      })}

                      {/* Consistency badge column (Non-sticky on mobile so it doesn't crush the table) */}
                      <td className={`py-2.5 pl-4 text-right md:sticky md:right-0 transition-colors z-10 border-l ${
                        isLight 
                          ? 'bg-white group-hover:bg-slate-50 border-slate-200' 
                          : 'bg-[#0d0d12]/95 group-hover:bg-[#13131c]/95 border-white/5'
                      }`}>
                        <span
                          className={`font-mono-label text-[11px] px-2.5 py-1 rounded-full inline-block min-w-[48px] text-center font-bold ${badgeClass}`}
                        >
                          {consistency}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TANDA / BAR SIMPAN DI BAGIAN BAWAH (MUNCUL SAAT ADA CEKLIS BARU)         */}
      {/* ========================================================================= */}
      {(pendingCount > 0 || saveError) && (
        <div className="mt-5 relative z-0 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
          {saveError && (
            <div className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              isLight ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{saveError}</span>
            </div>
          )}

          {pendingCount > 0 && (
            <div
              id="agenda-save-bar"
              className="flex items-center justify-end"
            >
              <button
                type="button"
                id="btn-save-agenda-checklist"
                disabled={isSaving || pendingCount === 0}
                onClick={handleSavePending}
                className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-md disabled:opacity-60 disabled:cursor-wait ${
                  isLight
                    ? 'bg-[#003B2F] hover:bg-[#002a21] text-white'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950'
                }`}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Simpan Agenda Harian</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal Edit Agenda */}
      {editingTask && (
        <div
          onClick={() => setEditingTask(null)}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4"
        >
          <form
            onSubmit={handleSaveEditedTask}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xl ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#101B33] border-slate-700/80 text-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black tracking-tight">Edit Agenda</h4>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                  isLight ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-700' : 'text-white/50 hover:bg-white/10 hover:text-white'
                }`}
                aria-label="Tutup modal edit"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="edit-agenda-title"
                  className={`block text-[11px] font-bold mb-1.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}
                >
                  Nama Agenda / Tugas
                </label>
                <input
                  id="edit-agenda-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Masukkan nama agenda..."
                  autoFocus
                  className={`w-full text-xs sm:text-sm p-3 rounded-xl border outline-hidden font-bold transition-colors ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-950 focus:bg-white focus:border-teal-600'
                      : 'bg-[#0B1222] border-slate-700 text-white focus:border-teal-400'
                  }`}
                />
              </div>

              <label
                className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    : 'bg-white/5 border-white/10 hover:border-white/20'
                }`}
              >
                <span className="inline-flex items-center gap-2 text-xs font-bold">
                  <Flag className={`w-3.5 h-3.5 ${editFlagged ? 'text-rose-500 fill-rose-500' : 'text-slate-400'}`} />
                  <span>Tandai sebagai Prioritas</span>
                </span>
                <input
                  type="checkbox"
                  checked={editFlagged}
                  onChange={(e) => setEditFlagged(e.target.checked)}
                  className="accent-rose-500 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className={`flex-1 py-2.5 rounded-xl font-bold text-xs border transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                }`}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!hasEditTaskChanges || isSavingEdit}
                className={`flex-1 py-2.5 rounded-xl font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                  isLight
                    ? 'bg-[#003B2F] hover:bg-[#002a21] text-white'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950'
                }`}
              >
                {isSavingEdit ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Agenda (dari Mode Matriks) */}
      {pendingDeleteModalTask && (
        <div
          onClick={() => setPendingDeleteModalTask(null)}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 sm:p-6 space-y-4 shadow-2xl ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#101B33] border-slate-700/80 text-white'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="text-center space-y-1.5">
              <h4 className="text-base font-black tracking-tight">Yakin ingin menghapus?</h4>
              <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Apakah Anda yakin ingin menghapus agenda{' '}
                <strong className="font-bold text-rose-500">{pendingDeleteModalTask.title}</strong>?
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteModalTask(null)}
                className={`flex-1 py-2.5 rounded-xl font-bold text-xs border transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                }`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToDelete = pendingDeleteModalTask.id;
                  setPendingDeleteModalTask(null);
                  void handleDeleteTask(idToDelete);
                }}
                className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
