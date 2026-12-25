import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { LevelRoadmapModal } from './LevelRoadmapModal';
import { MobileDashboardHero } from './MobileDashboardHero';
import { AscendDesktopDashboard } from './AscendDesktopDashboard';
import { GlobalSearchBar } from './GlobalSearchBar';
import { PageTransitionSkeleton, BouncingDotsLoader } from './PageTransitionSkeleton';
import { AdminAnnouncementsModal } from './AdminAnnouncementsModal';
import { HomeOnboardingTour } from './HomeOnboardingTour';
import { dbService, subscribeToRealtimeSync, CloudFullData, isValidSupabaseUserId } from '../lib/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';
import { checkIsAdminUser, sanitizeCachedProfile } from '../utils/admin';
import { SupabaseAuthModal } from './SupabaseAuthModal';
import { User as SupabaseUser } from '@supabase/supabase-js';

// Sub-views and modals static imports (prevents dynamic import fetch errors)
import { NewEntryModal } from './NewEntryModal';
import { SettingsModal } from './SettingsModal';
import { HelpModal } from './HelpModal';
import { ResetConfirmModal } from './ResetConfirmModal';
import { DeviceSyncModal } from './DeviceSyncModal';
import { InstallAppModal } from './InstallAppModal';
import { ProfileModal } from './ProfileModal';
import { ExperienceFeedbackModal } from './ExperienceFeedbackModal';
import { CloseMonthModal } from './CloseMonthModal';
import { RollingProfileBadge } from './RollingProfileBadge';
import { HeaderCurveOverlay } from './HeaderCurveOverlay';

import { ProgressView } from './Views/ProgressView';
import { AgendaView } from './Views/AgendaView';
import { HabitsView } from './Views/HabitsView';
import { TargetsView } from './Views/TargetsView';
import { NotesView } from './Views/NotesView';
import { FinanceView } from './Views/FinanceView';
import { ArchiveView } from './Views/ArchiveView';
import { ProfileView } from './ProfileView';
import { AdminFeedbackView } from './Views/AdminFeedbackView';
import { AdminPortalView } from './Views/AdminPortalView';
import { SettingsView } from './Views/SettingsView';
import { NotificationsView } from './Views/NotificationsView';
import { EventCalendarView } from './Views/EventCalendarView';

import { useDeviceNotifications } from '../hooks/useDeviceNotifications';
import { useIsDesktopViewport } from '../hooks/useIsDesktopViewport';
import {
  checkAllAgendasForReminders,
  checkAllCalendarEventsForReminders,
  checkAllHabitsForDeadlineReminders,
  checkAndTriggerMonthClosingDeviceNotification,
  applySentPushDedupKeyLocally,
  syncSentPushDedupKeysFromServer,
  getClosedMonthKeys,
  getMonthClosingStatus,
  isCalendarEventFromEndedOrClosedMonth,
  isTaskActiveUpToDate,
  splitExpiredAndActiveCalendarEvents,
  markMonthAsClosed,
  sendTestNotification,
} from '../utils/notifications';
import { TransactionSuccessModal } from './TransactionSuccessModal';
import { TransactionReceiptData } from '../utils/transactionReceiptPdf';
import { DeviceNotificationPermissionPrompt } from './DeviceNotificationPermissionPrompt';

import { 
  Task, 
  Habit, 
  Transaction, 
  QuickNote, 
  UserProfile, 
  NavTab,
  TargetItem,
  TargetGoalCategory,
  TargetGoalStatus,
  TargetGoalType,
  TargetSavingsFundingSource,
  AppAnnouncement,
  CalendarEvent
} from '../types';
import {
  computeSavingsTargetStatus,
  isSavingsTarget,
  normalizeTargetCategory,
  normalizeTargetItem,
  normalizeTargetStatus,
} from '../utils/targetUtils';
import { 
  initialTasks, 
  initialHabits, 
  initialTransactions, 
  initialQuickNotes, 
  initialUserProfile 
} from '../data/initialData';
import { initialTargets } from '../data/initialTargets';
import { getUserLevelProgress } from '../utils/levelUtils';
import { 
  getRealToday, 
  getDaysInMonth, 
  toISODateString, 
  isTransactionToday,
  MONTH_NAMES_ID,
  MONTH_NAMES_SHORT_ID
} from '../utils/dateUtils';
import { getAvatarSignedUrl } from '../lib/avatarService';
import { 
  AlertCircle,
  Bell
} from 'lucide-react';

const SLIDE_LEFT_FEATURE_TABS: ReadonlySet<NavTab> = new Set<NavTab>([
  'agenda',
  'habits',
  'finance',
  'progress',
  'targets',
  'notes',
  'archive',
  'calendar',
]);
const SLIDE_TRANSITION_DURATION_MS = 620;
const SKELETON_POST_SLIDE_TABS: ReadonlySet<NavTab> = new Set<NavTab>([
  'agenda',
  'progress',
  'notes',
  'archive',
  'calendar',
]);
const DOTS_POST_SLIDE_TABS: ReadonlySet<NavTab> = new Set<NavTab>([
  'finance',
  'targets',
]);
const POST_SLIDE_SKELETON_MS = 950;
const POST_SLIDE_DOTS_MS = 1100;
const PRIMARY_SWIPE_TABS: readonly NavTab[] = ['dashboard', 'notifications', 'settings', 'profile'];
const NAV_SLIDE_DURATION_MS = 320;

const shouldIgnoreSwipeTarget = (target: EventTarget | null, boundary: HTMLElement | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [data-no-swipe]')
  ) {
    return true;
  }
  let el: HTMLElement | null = target;
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 4) {
      const ox = window.getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
};

interface MainDashboardProps {
  currentUser: SupabaseUser;
  initialProfile?: UserProfile | null;
  onLogout: () => void;
  onUserChange?: (user: SupabaseUser | null) => void;
}

export const MainDashboard: React.FC<MainDashboardProps> = ({
  currentUser,
  initialProfile,
  onLogout,
  onUserChange,
}) => {
  const realToday = getRealToday();

  // Theme State (Dark & Light Mode) - Pengguna baru selalu dimulai dengan Mode Terang (Light)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('ascend_theme');
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
      // Simpan mode terang sebagai bawaan awal
      localStorage.setItem('ascend_theme', 'light');
      return 'light';
    } catch {
      return 'light';
    }
  });

  const [toastState, setToastState] = useState<{
    key: number;
    message: string;
    variant: 'success' | 'error';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string, durationMs = 3000) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const lower = msg.trim().toLowerCase();
    const isError =
      lower.startsWith('gagal') ||
      lower.startsWith('akses ditolak') ||
      lower.startsWith('pastikan') ||
      lower.startsWith('izin notifikasi') ||
      lower.startsWith('bulan untuk tanggal');
    setToastState({
      key: Date.now(),
      message: msg,
      variant: isError ? 'error' : 'success',
    });
    toastTimerRef.current = window.setTimeout(() => {
      setToastState(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const toggleTheme = (silentOrEvent?: boolean | unknown) => {
    const silent = silentOrEvent === true;
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('ascend_theme', next);
      } catch (e) {
        // ignore
      }
      if (!silent) {
        showToast(`Mode ${next === 'light' ? 'Terang' : 'Gelap'} Aktif`, 2500);
      }
      return next;
    });
  };

  // Sinkronisasi kelas dark/light dan theme-color status bar HP sesuai tema aktif
  useEffect(() => {
    const themeColor = theme === 'light' ? '#02261C' : '#0A111E';
    if (theme === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeColor);
    }
  }, [theme]);

  // Navigation & Loading State
  const prefersReducedMotion = useReducedMotion();
  const isDesktopViewport = useIsDesktopViewport();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [settledTab, setSettledTab] = useState<NavTab | null>('dashboard');
  const [returningFromTargets, setReturningFromTargets] = useState<boolean>(false);
  const [returningToDashboard, setReturningToDashboard] = useState<boolean>(false);
  const [isInitialEntryLoading, setIsInitialEntryLoading] = useState<boolean>(true);
  const [isNoteSheetOpen, setIsNoteSheetOpen] = useState<boolean>(false);
  const [slideTransition, setSlideTransition] = useState<{
    fromTab: NavTab | null;
    id: number;
    direction: 'left' | 'right';
    speed: 'feature' | 'nav';
  }>({ fromTab: null, id: 0, direction: 'left', speed: 'feature' });
  const [postSlideLoadingTab, setPostSlideLoadingTab] = useState<NavTab | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);
  const swipeGestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);
  const mainViewportRef = useRef<HTMLElement | null>(null);
  const slideTimerRef = useRef<number | null>(null);
  const postSlideLoadTimerRef = useRef<number | null>(null);

  const clearSlideTimer = () => {
    if (slideTimerRef.current !== null) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (postSlideLoadTimerRef.current !== null) {
      window.clearTimeout(postSlideLoadTimerRef.current);
      postSlideLoadTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearSlideTimer();
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion && (slideTransition.fromTab !== null || postSlideLoadingTab !== null)) {
      clearSlideTimer();
      setSlideTransition((prev) => ({ ...prev, fromTab: null }));
      setPostSlideLoadingTab(null);
    }
  }, [prefersReducedMotion, slideTransition.fromTab, postSlideLoadingTab]);

  useEffect(() => {
    if (activeTab !== 'notes' && isNoteSheetOpen) {
      setIsNoteSheetOpen(false);
    }
  }, [activeTab, isNoteSheetOpen]);

  useEffect(() => {
    if (activeTab !== 'dashboard' || !returningFromTargets) return;
    const raf = window.requestAnimationFrame(() => {
      setReturningFromTargets(false);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab, returningFromTargets]);

  useEffect(() => {
    const entryTimer = setTimeout(() => {
      setIsInitialEntryLoading(false);
    }, 420);

    return () => {
      clearTimeout(entryTimer);
    };
  }, []);

  // Arahkan langsung ke halaman Tutup Bulan atau Kalender Acara saat pengguna mengklik notifikasi dari perangkat
  useEffect(() => {
    const openCloseMonthPage = () => {
      setActiveTab('archive');
      setIsCloseMonthModalOpen(true);
    };

    const openCalendarPage = () => {
      setActiveTab('calendar');
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const openParam = params.get('open');
      if (openParam === 'close-month') {
        openCloseMonthPage();
        window.history.replaceState({}, '', window.location.pathname);
      } else if (openParam === 'calendar') {
        openCalendarPage();
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {}

    const handleCustomCloseMonth = () => openCloseMonthPage();
    const handleCustomCalendar = () => openCalendarPage();
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'ASCEND_NOTIFICATION_ACTION') {
        if (event.data?.action === 'close-month') {
          openCloseMonthPage();
        } else if (event.data?.action === 'calendar') {
          openCalendarPage();
        }
      } else if (event.data?.type === 'ASCEND_PUSH_RECEIVED' && typeof event.data?.dedupKey === 'string') {
        applySentPushDedupKeyLocally(event.data.dedupKey);
      }
    };

    window.addEventListener('ascend-notification-open-close-month', handleCustomCloseMonth);
    window.addEventListener('ascend-notification-open-calendar', handleCustomCalendar);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      window.removeEventListener('ascend-notification-open-close-month', handleCustomCloseMonth);
      window.removeEventListener('ascend-notification-open-calendar', handleCustomCalendar);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Modals
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);
  const [newEntryInitialType, setNewEntryInitialType] = useState<'task' | 'habit' | 'transaction' | 'note'>('task');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isCloseMonthModalOpen, setIsCloseMonthModalOpen] = useState(false);
  const [isRoadmapModalOpen, setIsRoadmapModalOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isAnnouncementsAdminOpen, setIsAnnouncementsAdminOpen] = useState(false);
  const [supabaseModalTab, setSupabaseModalTab] = useState<'login' | 'register' | 'account' | 'config' | 'migration' | undefined>(undefined);

  const handleOpenSupabaseModal = (tab?: 'login' | 'register' | 'account' | 'config' | 'migration') => {
    if (tab) {
      setSupabaseModalTab(tab);
    } else {
      setSupabaseModalTab(isValidSupabaseUserId(currentUser?.id) ? 'account' : 'login');
    }
    setIsSupabaseModalOpen(true);
  };

  const handleSimulateReminder = async () => {
    const sent = await sendTestNotification();
    if (sent) {
      showToast('Notifikasi uji coba berhasil dikirim ke perangkat Anda!');
    } else {
      showToast('Pastikan izin notifikasi browser/perangkat sudah diaktifkan.');
    }
  };

  const [realtimeStatus, setRealtimeStatus] = useState<string>('SUBSCRIBED');

  // Melacak waktu mutasi lokal untuk mencegah tabrakan / penimpaan (overwrite) oleh realtime Supabase
  const lastMutationTimeRef = useRef<{ [key: string]: number }>({
    agendas: 0,
    journals: 0,
    habits: 0,
    wallets: 0,
    targets: 0,
    calendar: 0,
  });

  // App Data State with LocalStorage Initialization
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const normalizeMonthName = (rawName: string | undefined, monthIdx: number): string => {
      const trimmed = (rawName || '').trim();
      if (!trimmed || trimmed.toLowerCase() === 'bulan berjalan') {
        return MONTH_NAMES_ID[monthIdx] || realToday.monthName;
      }
      return trimmed;
    };

    if (initialProfile) {
      const initMonthIdx =
        typeof initialProfile.monthIndex === 'number' && initialProfile.monthIndex >= 0 && initialProfile.monthIndex <= 11
          ? initialProfile.monthIndex
          : realToday.monthIndex;
      const initYear = initialProfile.year || realToday.year;
      return {
        ...initialProfile,
        monthIndex: initMonthIdx,
        year: initYear,
        monthName: normalizeMonthName(initialProfile.monthName, initMonthIdx),
        totalDaysInMonth: getDaysInMonth(initYear, initMonthIdx),
      };
    }
    const saved = localStorage.getItem('journalstream_user_profile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.name === 'Alex' || parsed.currencySymbol === '$') {
          return initialUserProfile;
        }
        const currentMonthIdx = parsed.monthIndex ?? realToday.monthIndex;
        const currentYear = parsed.year ?? realToday.year;
        const currentMonthName = normalizeMonthName(parsed.monthName, currentMonthIdx);
        const daysInM = getDaysInMonth(currentYear, currentMonthIdx);

        return sanitizeCachedProfile({
          ...parsed,
          monthIndex: currentMonthIdx,
          year: currentYear,
          monthName: currentMonthName,
          totalDaysInMonth: daysInM,
          selectedDay: parsed.selectedDay || realToday.day,
        }) || initialUserProfile;
      } catch (e) {
        return initialUserProfile;
      }
    }
    return {
      ...initialUserProfile,
      monthIndex: realToday.monthIndex,
      year: realToday.year,
      monthName: realToday.monthName,
      totalDaysInMonth: realToday.totalDaysInMonth,
      selectedDay: realToday.day,
    };
  });

  useEffect(() => {
    if (initialProfile?.role) {
      setUserProfile((prev) =>
        prev.role === initialProfile.role ? prev : { ...prev, role: initialProfile.role }
      );
    }
  }, [initialProfile?.role]);

  // State aplikasi utama - Inisialisasi dari LocalStorage dan sinkronisasi dengan Supabase
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_tasks');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [habits, setHabits] = useState<Habit[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_habits');
      if (!saved) return [];
      const parsed: Habit[] = JSON.parse(saved);
      const todayIso = toISODateString(new Date());
      return parsed.map((h) => ({
        ...h,
        completedToday: h.lastCompletedDate === todayIso,
      }));
    } catch {
      return [];
    }
  });
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_transactions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [quickNotes, setQuickNotes] = useState<QuickNote[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_quick_notes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [totalBalance, setTotalBalance] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('journalstream_total_balance');
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [savingsBalance, setSavingsBalance] = useState<number>(() => {
    const saved = localStorage.getItem('journalstream_savings_balance');
    if (saved) {
      const num = Number(saved);
      if (!isNaN(num)) return num;
    }
    return 0;
  });
  const [targets, setTargets] = useState<TargetItem[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_targets');
      const parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.map((t) => normalizeTargetItem(t));
    } catch {
      return [];
    }
  });
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem('journalstream_calendar_events');
      const parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) return [];
      const { activeEvents, removedEvents } = splitExpiredAndActiveCalendarEvents(parsed);
      if (removedEvents.length > 0) {
        localStorage.setItem('journalstream_calendar_events', JSON.stringify(activeEvents));
      }
      return activeEvents;
    } catch {
      return [];
    }
  });
  const [isCalendarTableMissing, setIsCalendarTableMissing] = useState<boolean>(false);
  const deletedCalendarIdsRef = useRef<Set<string>>(new Set());

  const pruneAndPersistCalendarEvents = (
    rawEvents: CalendarEvent[],
    userIdForCloud?: string
  ): CalendarEvent[] => {
    const { activeEvents, removedEvents } = splitExpiredAndActiveCalendarEvents(rawEvents);
    if (removedEvents.length > 0) {
      try {
        localStorage.setItem('journalstream_calendar_events', JSON.stringify(activeEvents));
      } catch {}

      const targetUserId = userIdForCloud ?? currentUser?.id;
      if (isSupabaseConfigured() && isValidSupabaseUserId(targetUserId)) {
        const idsToDelete = removedEvents
          .map((ev) => ev.id)
          .filter((id) => !deletedCalendarIdsRef.current.has(id));
        if (idsToDelete.length > 0) {
          idsToDelete.forEach((id) => deletedCalendarIdsRef.current.add(id));
          void dbService.deleteCalendarEvents(targetUserId, idsToDelete).catch(() => {});
        }
      }
    }
    return activeEvents;
  };
  const [isLoadingFromSupabase, setIsLoadingFromSupabase] = useState<boolean>(() => isValidSupabaseUserId(currentUser?.id));

  useEffect(() => {
    if (
      prefersReducedMotion ||
      isInitialEntryLoading ||
      isLoadingFromSupabase ||
      postSlideLoadingTab !== null
    ) {
      return;
    }
    const revealDuration =
      SKELETON_POST_SLIDE_TABS.has(activeTab) || DOTS_POST_SLIDE_TABS.has(activeTab)
        ? 820
        : 1450;
    const timer = window.setTimeout(() => {
      setSettledTab(activeTab);
    }, revealDuration);
    return () => window.clearTimeout(timer);
  }, [activeTab, prefersReducedMotion, isInitialEntryLoading, isLoadingFromSupabase, postSlideLoadingTab]);

  const isPostSlideLoaderTab =
    SKELETON_POST_SLIDE_TABS.has(activeTab) || DOTS_POST_SLIDE_TABS.has(activeTab);

  const isPostLoaderRevealing =
    !prefersReducedMotion &&
    isPostSlideLoaderTab &&
    !isInitialEntryLoading &&
    !isLoadingFromSupabase &&
    postSlideLoadingTab !== activeTab &&
    settledTab !== activeTab;

  const isSlideContentRevealing =
    !prefersReducedMotion &&
    SLIDE_LEFT_FEATURE_TABS.has(activeTab) &&
    !isPostSlideLoaderTab &&
    !isInitialEntryLoading &&
    !isLoadingFromSupabase &&
    settledTab !== activeTab;

  const isPageRiseStaggering =
    !prefersReducedMotion &&
    activeTab !== 'dashboard' &&
    !SLIDE_LEFT_FEATURE_TABS.has(activeTab) &&
    activeTab !== 'notifications' &&
    activeTab !== 'settings' &&
    activeTab !== 'profile' &&
    !isInitialEntryLoading &&
    !isLoadingFromSupabase &&
    settledTab !== activeTab;
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [isLoadingAnnouncements, setIsLoadingAnnouncements] = useState<boolean>(false);
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null);

  // Status notifikasi belum dibaca (Unread status)
  const READ_ANNOUNCEMENTS_STORAGE_KEY = 'ascend_read_announcements_ids';
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(READ_ANNOUNCEMENTS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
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

  // Hitung jumlah notifikasi aktif yang belum dibaca pengguna
  const unreadAnnouncementsCount = useMemo(() => {
    if (!announcements || announcements.length === 0) return 0;
    const active = announcements.filter((a) => a.isActive);
    return active.filter((a) => !readAnnouncementIds.includes(a.id)).length;
  }, [announcements, readAnnouncementIds]);

  const SEEN_REMINDERS_STORAGE_KEY = 'ascend_seen_reminder_keys_v1';
  const [notificationMinuteTick, setNotificationMinuteTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNotificationMinuteTick(Date.now());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const currentReminderTodayIso = useMemo(
    () => toISODateString(new Date(notificationMinuteTick)),
    [notificationMinuteTick]
  );

  const [seenReminderState, setSeenReminderState] = useState<{ date: string; keys: string[] }>(() => {
    const todayIso = toISODateString(new Date());
    try {
      const stored = localStorage.getItem(SEEN_REMINDERS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.date === todayIso && Array.isArray(parsed.keys)) {
          return { date: todayIso, keys: parsed.keys };
        }
      }
    } catch {}
    return { date: todayIso, keys: [] };
  });

  // Reset daftar pengingat yang sudah dilihat saat berganti hari
  useEffect(() => {
    if (seenReminderState.date !== currentReminderTodayIso) {
      const nextState = { date: currentReminderTodayIso, keys: [] as string[] };
      setSeenReminderState(nextState);
      try {
        localStorage.setItem(SEEN_REMINDERS_STORAGE_KEY, JSON.stringify(nextState));
      } catch {}
    }
  }, [currentReminderTodayIso, seenReminderState.date]);

  // Daftar kunci unik untuk setiap pengingat aktif yang muncul di halaman Pemberitahuan
  const activeReminderKeys = useMemo(() => {
    const now = new Date(notificationMinuteTick);
    const todayIso = toISODateString(now);
    const currentDay = now.getDate();
    const currentHour = now.getHours();
    const keys: string[] = [];

    if (currentHour >= 10) {
      const windowPhase = currentHour === 21 ? '21' : '10';
      tasks.forEach((t) => {
        if (isTaskActiveUpToDate(t, todayIso) && t.days?.[currentDay] !== 'done') {
          keys.push(`agenda:${todayIso}:${windowPhase}:${t.id}`);
        }
      });
    }

    habits.forEach((h) => {
      const doneToday =
        h.completedToday ||
        h.lastCompletedDate === todayIso ||
        (Array.isArray(h.completedDates) && h.completedDates.includes(todayIso));
      if (!doneToday) {
        keys.push(`habit:${todayIso}:${h.id}`);
      }
    });

    calendarEvents.forEach((ev) => {
      if (!ev.completed && (ev.date || '').slice(0, 10) === todayIso) {
        keys.push(`calendar:${todayIso}:${ev.id}`);
      }
    });

    const monthClosing = getMonthClosingStatus(
      userProfile.monthName,
      userProfile.monthIndex,
      userProfile.year,
      tasks
    );
    if (monthClosing.isEndOfMonth && !monthClosing.isClosed) {
      keys.push(`month-closing:${todayIso}:${userProfile.year}-${userProfile.monthIndex}`);
    }

    return keys;
  }, [
    notificationMinuteTick,
    tasks,
    habits,
    calendarEvents,
    userProfile.monthName,
    userProfile.monthIndex,
    userProfile.year,
  ]);

  const unseenReminderCount = useMemo(() => {
    const seenSet =
      seenReminderState.date === currentReminderTodayIso
        ? new Set(seenReminderState.keys)
        : new Set<string>();
    return activeReminderKeys.filter((k) => !seenSet.has(k)).length;
  }, [activeReminderKeys, seenReminderState, currentReminderTodayIso]);

  // Otomatis tandai semua pengumuman & pengingat aktif sudah dilihat saat membuka halaman Pemberitahuan
  useEffect(() => {
    if (activeTab !== 'notifications') return;

    if (announcements && announcements.length > 0) {
      const activeIds = announcements.filter((a) => a.isActive).map((a) => a.id);
      const hasUnread = activeIds.some((id) => !readAnnouncementIds.includes(id));
      if (hasUnread) {
        const updated = Array.from(new Set([...readAnnouncementIds, ...activeIds]));
        setReadAnnouncementIds(updated);
        try {
          localStorage.setItem(READ_ANNOUNCEMENTS_STORAGE_KEY, JSON.stringify(updated));
          window.dispatchEvent(new Event('ascend-announcements-read-updated'));
        } catch (e) {
          console.warn('Gagal menyimpan status baca notifikasi:', e);
        }
      }
    }

    if (activeReminderKeys.length > 0) {
      const existingKeys =
        seenReminderState.date === currentReminderTodayIso ? seenReminderState.keys : [];
      const existingSet = new Set(existingKeys);
      const hasUnseen = activeReminderKeys.some((k) => !existingSet.has(k));
      if (hasUnseen || seenReminderState.date !== currentReminderTodayIso) {
        const mergedKeys = Array.from(new Set([...existingKeys, ...activeReminderKeys]));
        const nextState = { date: currentReminderTodayIso, keys: mergedKeys };
        setSeenReminderState(nextState);
        try {
          localStorage.setItem(SEEN_REMINDERS_STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {
          console.warn('Gagal menyimpan status lihat pengingat:', e);
        }
      }
    }
  }, [
    activeTab,
    announcements,
    readAnnouncementIds,
    activeReminderKeys,
    seenReminderState,
    currentReminderTodayIso,
  ]);

  const [recentTransactionReceipt, setRecentTransactionReceipt] = useState<TransactionReceiptData | null>(null);

  const incomeToday = transactions
    .filter((t) => t.type === 'income' && isTransactionToday(t))
    .reduce((acc, curr) => acc + curr.amount, 0);

  const expenseToday = transactions
    .filter((t) => t.type === 'expense' && isTransactionToday(t))
    .reduce((acc, curr) => acc + curr.amount, 0);

  const withdrawalToday = transactions
    .filter((t) => t.type === 'withdrawal' && isTransactionToday(t))
    .reduce((acc, curr) => acc + curr.amount, 0);

  // Hook Notifikasi Perangkat (HP / Browser) untuk Pengingat Agenda, Jurnal & Kebiasaan
  useDeviceNotifications({
    tasks,
    habits,
    quickNotes,
  });



  // Format nama tampilan pengguna untuk Header Desktop
  const headerDisplayName = useMemo(() => {
    let raw = userProfile?.name?.trim() || '';
    if (!raw || raw.toLowerCase() === 'pengguna' || raw.includes('@')) {
      raw = (raw || currentUser?.email || userProfile?.email || '').split('@')[0];
    }
    const cleaned = raw.replace(/[._-]+/g, ' ').replace(/\d+$/, '').trim();
    if (!cleaned) return 'Pengguna';
    return cleaned
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }, [userProfile?.name, userProfile?.email, currentUser?.email]);

  // Resolusi Foto Profil Pengguna untuk Header Desktop (Data URL, HTTP URL, atau Path Supabase Storage)
  const [headerAvatarUrl, setHeaderAvatarUrl] = useState<string>(() => userProfile?.avatarUrl || '');

  useEffect(() => {
    let active = true;

    async function resolveAvatar() {
      const raw = userProfile?.avatarUrl;
      if (!raw) {
        setHeaderAvatarUrl('');
        return;
      }

      // Jika berupa Data URL base64 atau Blob URL lokal
      if (raw.startsWith('data:') || raw.startsWith('blob:')) {
        setHeaderAvatarUrl(raw);
        return;
      }

      // Jika URL http/https lengkap
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        setHeaderAvatarUrl(raw);
        return;
      }

      // Jika berupa path di Supabase Storage (misal: 'userId/avatar_123.jpg')
      try {
        const signed = await getAvatarSignedUrl(raw, 86400);
        if (active && signed) {
          setHeaderAvatarUrl(signed);
        } else if (active) {
          setHeaderAvatarUrl('');
        }
      } catch {
        if (active) setHeaderAvatarUrl('');
      }
    }

    resolveAvatar();

    return () => {
      active = false;
    };
  }, [userProfile?.avatarUrl]);

  // Evaluasi Pengalaman 24 Jam: Munculkan dialog rating bintang & saran HANYA SEKALI setelah 24 jam pertama; selanjutnya hanya dapat dibuka manual lewat Pengaturan
  useEffect(() => {
    if (isLoadingFromSupabase) return;

    let accountCreatedAt =
      userProfile.accountCreatedAt ||
      localStorage.getItem('ascend_account_created_at') ||
      (currentUser?.created_at && currentUser.created_at !== '2026-01-01T00:00:00.000Z' ? currentUser.created_at : null);

    // Pastikan jika belum ada atau menggunakan placeholder dummy masa lalu, set ke waktu saat ini
    if (!accountCreatedAt || accountCreatedAt === '2026-01-01T00:00:00.000Z') {
      accountCreatedAt = new Date().toISOString();
      try {
        localStorage.setItem('ascend_account_created_at', accountCreatedAt);
      } catch {}
      setUserProfile((prev) => ({ ...prev, accountCreatedAt }));
    }

    const elapsedMs = Date.now() - new Date(accountCreatedAt).getTime();
    const is24HoursPassed = elapsedMs >= 24 * 60 * 60 * 1000;

    const hasSubmittedFeedback = (() => {
      if (userProfile.feedback?.submittedAt) return true;
      try {
        return Boolean(localStorage.getItem('journalstream_app_feedback'));
      } catch {
        return false;
      }
    })();

    const hasAlreadyShown24h = (() => {
      try {
        if (localStorage.getItem('ascend_feedback_24h_shown') === 'true') return true;
        if (currentUser?.id && localStorage.getItem(`ascend_feedback_24h_shown_${currentUser.id}`) === 'true') return true;
        if (sessionStorage.getItem('journalstream_feedback_dismissed') === 'true') return true;
        return false;
      } catch {
        return false;
      }
    })();

    if (is24HoursPassed && !hasSubmittedFeedback && !hasAlreadyShown24h) {
      const timer = setTimeout(() => {
        try {
          localStorage.setItem('ascend_feedback_24h_shown', 'true');
          if (currentUser?.id) {
            localStorage.setItem(`ascend_feedback_24h_shown_${currentUser.id}`, 'true');
          }
          sessionStorage.setItem('journalstream_feedback_dismissed', 'true');
        } catch {}
        setIsFeedbackModalOpen(true);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isLoadingFromSupabase, userProfile.accountCreatedAt, userProfile.feedback?.submittedAt, currentUser?.created_at, currentUser?.id]);

  // Backup cache ke LocalStorage hanya setelah data dari Supabase selesai dimuat (role tidak disimpan sebagai klaim tepercaya di cache)
  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(userProfile)));
  }, [userProfile, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_tasks', JSON.stringify(tasks));
  }, [tasks, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_habits', JSON.stringify(habits));
  }, [habits, isLoadingFromSupabase]);

  // Pengawas Notifikasi (Agenda dalam app, serta Kalender, Kebiasaan & Akhir Bulan ke perangkat)
  // Berjalan di latar belakang setiap 10 detik dan seketika saat tab/layar aktif di seluruh aplikasi
  useEffect(() => {
    if (isLoadingFromSupabase) return;

    const runCheck = () => {
      const inAppAgendaReminder = checkAllAgendasForReminders(tasks, realToday.day);
      if (inAppAgendaReminder) {
        showToast(inAppAgendaReminder.message);
      }
      checkAllCalendarEventsForReminders(calendarEvents);
      checkAllHabitsForDeadlineReminders(habits);
      void checkAndTriggerMonthClosingDeviceNotification(
        userProfile.monthName,
        userProfile.monthIndex,
        userProfile.year,
        tasks
      );
    };

    runCheck();
    const interval = setInterval(runCheck, 10000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runCheck();
      }
    };

    const handleFocus = () => {
      runCheck();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [
    isLoadingFromSupabase,
    calendarEvents,
    habits,
    tasks,
    realToday.day,
    userProfile.monthName,
    userProfile.monthIndex,
    userProfile.year,
  ]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_transactions', JSON.stringify(transactions));
  }, [transactions, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_quick_notes', JSON.stringify(quickNotes));
  }, [quickNotes, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_total_balance', totalBalance.toString());
  }, [totalBalance, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    localStorage.setItem('journalstream_savings_balance', savingsBalance.toString());
  }, [savingsBalance, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    try {
      localStorage.setItem('journalstream_targets', JSON.stringify(targets));
      localStorage.removeItem('journalstream_target_extras');
    } catch {}
  }, [targets, isLoadingFromSupabase]);

  useEffect(() => {
    if (isLoadingFromSupabase) return;
    try {
      localStorage.setItem('journalstream_calendar_events', JSON.stringify(calendarEvents));
    } catch {}
  }, [calendarEvents, isLoadingFromSupabase]);

  // Hapus otomatis jadwal kalender dari bulan yang sudah selesai atau sudah ditutup
  useEffect(() => {
    if (isLoadingFromSupabase) return;

    const pruneActiveCalendarEvents = () => {
      setCalendarEvents((prev) => {
        const { activeEvents, removedEvents } = splitExpiredAndActiveCalendarEvents(prev);
        if (removedEvents.length === 0) return prev;
        return pruneAndPersistCalendarEvents(prev, currentUser?.id);
      });
    };

    pruneActiveCalendarEvents();
    const interval = setInterval(pruneActiveCalendarEvents, 60_000);

    const handleCheckOnResume = () => {
      if (document.visibilityState === 'visible') {
        pruneActiveCalendarEvents();
      }
    };

    window.addEventListener('ascend-month-closed-updated', pruneActiveCalendarEvents);
    window.addEventListener('focus', pruneActiveCalendarEvents);
    document.addEventListener('visibilitychange', handleCheckOnResume);

    return () => {
      clearInterval(interval);
      window.removeEventListener('ascend-month-closed-updated', pruneActiveCalendarEvents);
      window.removeEventListener('focus', pruneActiveCalendarEvents);
      document.removeEventListener('visibilitychange', handleCheckOnResume);
    };
  }, [isLoadingFromSupabase, currentUser?.id]);

  const handleResetToCleanState = () => {
    setUserProfile({
      ...initialUserProfile,
      monthIndex: realToday.monthIndex,
      monthName: realToday.monthName,
      year: realToday.year,
      selectedDay: realToday.day,
      totalDaysInMonth: realToday.totalDaysInMonth,
    });
    setTasks([]);
    setHabits([]);
    setTransactions([]);
    setQuickNotes([]);
    setTargets([]);
    setCalendarEvents([]);
    setTotalBalance(0);
    setSavingsBalance(0);

    localStorage.removeItem('journalstream_user_profile');
    localStorage.removeItem('journalstream_tasks');
    localStorage.removeItem('journalstream_habits');
    localStorage.removeItem('journalstream_transactions');
    localStorage.removeItem('journalstream_quick_notes');
    localStorage.removeItem('journalstream_targets');
    localStorage.removeItem('journalstream_target_extras');
    localStorage.removeItem('journalstream_calendar_events');
    localStorage.removeItem('journalstream_total_balance');
    localStorage.removeItem('journalstream_savings_balance');
    localStorage.removeItem('ascend_device_notification_settings');
  };

  const handleApplyCloudData = (data: CloudFullData, sourceTable?: string) => {
    const now = Date.now();
    const MUTATION_PROTECT_MS = 4500; // Lindungi perubahan lokal pengguna agar tidak tertimpa data lama

    if (data.totalBalance !== undefined) {
      if (sourceTable !== 'wallets' || now - lastMutationTimeRef.current.wallets > MUTATION_PROTECT_MS) {
        setTotalBalance(data.totalBalance);
      }
    }
    if (data.savingsBalance !== undefined) {
      if (sourceTable !== 'wallets' || now - lastMutationTimeRef.current.wallets > MUTATION_PROTECT_MS) {
        setSavingsBalance(data.savingsBalance);
      }
    }
    if (data.transactions !== undefined) {
      if (sourceTable !== 'wallets' || now - lastMutationTimeRef.current.wallets > MUTATION_PROTECT_MS) {
        setTransactions(data.transactions);
      }
    }
    if (data.tasks !== undefined) {
      if (sourceTable !== 'agendas' || now - lastMutationTimeRef.current.agendas > MUTATION_PROTECT_MS) {
        setTasks(data.tasks);
      }
    }
    if (data.quickNotes !== undefined) {
      if (sourceTable !== 'journals' || now - lastMutationTimeRef.current.journals > MUTATION_PROTECT_MS) {
        setQuickNotes(data.quickNotes);
      }
    }
    if (data.habits !== undefined) {
      if (sourceTable !== 'habits' || now - lastMutationTimeRef.current.habits > MUTATION_PROTECT_MS) {
        const todayIso = toISODateString(new Date());
        setHabits(data.habits.map((h) => ({
          ...h,
          completedToday: h.lastCompletedDate === todayIso,
        })));
      }
    }
    if (data.targets !== undefined) {
      if (sourceTable !== 'targets' || now - lastMutationTimeRef.current.targets > MUTATION_PROTECT_MS) {
        setTargets(data.targets.map((t) => normalizeTargetItem(t)));
      }
    }
    if (data.calendarEventsTableMissing !== undefined) {
      setIsCalendarTableMissing(Boolean(data.calendarEventsTableMissing));
    }
    if (data.calendarEvents !== undefined) {
      if (sourceTable !== 'calendar_events' || now - lastMutationTimeRef.current.calendar > MUTATION_PROTECT_MS) {
        if (!data.calendarEventsTableMissing) {
          setCalendarEvents(pruneAndPersistCalendarEvents(data.calendarEvents, currentUser?.id));
        }
      }
    }
    if (data.userProfile) {
      setUserProfile((prev) => ({
        ...prev,
        ...data.userProfile,
        feedback: data.userProfile?.feedback ?? prev.feedback,
      }));
    }
  };

  // Inisialisasi saat aplikasi pertama kali dimuat (load/refresh) untuk mengambil (SELECT) seluruh data dari Supabase berdasarkan user_id yang sedang login
  useEffect(() => {
    let isMounted = true;
    if (!isValidSupabaseUserId(currentUser?.id)) {
      setIsLoadingFromSupabase(false);
      return;
    }

    const recentAgendaMutation = Date.now() - lastMutationTimeRef.current.agendas <= 5000;
    if (!recentAgendaMutation) {
      setIsLoadingFromSupabase(true);
    }

    // Mengambil (SELECT) data lengkap dari Supabase (wallets, agendas, journals, habits, targets, user_profiles)
    dbService.fetchAllUserData(currentUser.id)
      .then(async (cloudData) => {
        if (!isMounted || !cloudData) return;

        // Pastikan state aplikasi (saldo, agenda, jurnal) diisi (set state) langsung dari hasil pengambilan data Supabase
        if (cloudData.totalBalance !== undefined) {
          setTotalBalance(cloudData.totalBalance);
        }
        if (cloudData.savingsBalance !== undefined) {
          setSavingsBalance(cloudData.savingsBalance);
        } else if (cloudData.transactions) {
          const compSavings = cloudData.transactions.reduce((sum, t) => {
            if (t.type === 'savings_deposit') return sum + t.amount;
            if (t.type === 'target_savings_deposit' && t.fundingSource === 'savings') return sum - t.amount;
            if (t.type === 'savings_withdrawal' || (t.type === 'withdrawal' && t.category?.toLowerCase().includes('tabung'))) return sum - t.amount;
            return sum;
          }, 0);
          if (compSavings > 0) setSavingsBalance(compSavings);
        }
        if (cloudData.transactions !== undefined) {
          setTransactions(cloudData.transactions);
        }
        if (cloudData.tasks !== undefined && Date.now() - lastMutationTimeRef.current.agendas > 5000) {
          setTasks(cloudData.tasks);
        }
        if (cloudData.quickNotes !== undefined) {
          try {
            const noteExtrasRaw = localStorage.getItem('journalstream_note_extras');
            const noteExtras: Record<string, Partial<QuickNote>> = noteExtrasRaw
              ? JSON.parse(noteExtrasRaw)
              : {};
            setQuickNotes(
              cloudData.quickNotes.map((n) => {
                const ext = noteExtras[n.id];
                return ext ? { ...n, ...ext, id: n.id, text: n.text || ext.text || '' } : n;
              })
            );
          } catch {
            setQuickNotes(cloudData.quickNotes);
          }
        }
        if (cloudData.habits !== undefined) {
          const todayIso = toISODateString(new Date());
          setHabits(cloudData.habits.map((h) => ({
            ...h,
            completedToday: h.lastCompletedDate === todayIso,
          })));
        }
        if (cloudData.targets !== undefined) {
          setTargets(cloudData.targets.map((t) => normalizeTargetItem(t)));
        }
        if (cloudData.calendarEventsTableMissing !== undefined) {
          setIsCalendarTableMissing(Boolean(cloudData.calendarEventsTableMissing));
        }
        if (cloudData.calendarEvents !== undefined && !cloudData.calendarEventsTableMissing) {
          if (Date.now() - lastMutationTimeRef.current.calendar > 5000) {
            setCalendarEvents(pruneAndPersistCalendarEvents(cloudData.calendarEvents, currentUser.id));
          }
        }
        if (cloudData.userProfile) {
          setUserProfile((prev) => {
            const preferPrevOnboarding = Boolean(prev.onboardingCompleted && prev.name);
            const resolvedName = preferPrevOnboarding
              ? prev.name
              : (cloudData.userProfile?.name && cloudData.userProfile.name !== 'Pengguna')
              ? cloudData.userProfile.name
              : (currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || (currentUser?.email ? currentUser.email.split('@')[0] : '') || cloudData.userProfile?.name || prev.name);

            return {
              ...prev,
              ...cloudData.userProfile,
              feedback: cloudData.userProfile?.feedback ?? prev.feedback,
              name: resolvedName,
              greetingTitle: preferPrevOnboarding ? prev.greetingTitle : (cloudData.userProfile?.greetingTitle || prev.greetingTitle),
              greetingSubtitle: preferPrevOnboarding ? prev.greetingSubtitle : (cloudData.userProfile?.greetingSubtitle || prev.greetingSubtitle),
              primaryFocus: prev.primaryFocus ?? cloudData.userProfile?.primaryFocus ?? currentUser?.user_metadata?.primary_focus,
              reminderEnabled: prev.reminderEnabled ?? cloudData.userProfile?.reminderEnabled ?? currentUser?.user_metadata?.reminder_enabled,
              notificationPermission: prev.notificationPermission ?? cloudData.userProfile?.notificationPermission ?? currentUser?.user_metadata?.notification_permission,
              onboardingCompleted: prev.onboardingCompleted ?? cloudData.userProfile?.onboardingCompleted ?? Boolean(currentUser?.user_metadata?.onboarding_completed),
              email: currentUser?.email || cloudData.userProfile?.email || prev.email,
              monthIndex: prev.monthIndex ?? cloudData.userProfile?.monthIndex ?? realToday.monthIndex,
              year: prev.year ?? cloudData.userProfile?.year ?? realToday.year,
              monthName:
                prev.monthName && prev.monthName.toLowerCase() !== 'bulan berjalan'
                  ? prev.monthName
                  : cloudData.userProfile?.monthName && cloudData.userProfile.monthName.toLowerCase() !== 'bulan berjalan'
                  ? cloudData.userProfile.monthName
                  : MONTH_NAMES_ID[prev.monthIndex ?? realToday.monthIndex],
              totalDaysInMonth: prev.totalDaysInMonth || cloudData.userProfile?.totalDaysInMonth || realToday.totalDaysInMonth,
              selectedDay: prev.selectedDay || realToday.day,
            };
          });
        }
        await syncSentPushDedupKeysFromServer();
      })
      .catch((err) => {
        console.warn('Gagal memuat data dari Supabase:', err);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingFromSupabase(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [currentUser?.id]);

  // Muat daftar pengumuman aplikasi langsung dari Supabase dengan status error & loading akurat
  const loadAnnouncements = async (silent = false) => {
    if (!silent) {
      setIsLoadingAnnouncements(true);
    }
    setAnnouncementsError(null);
    try {
      const res = await dbService.fetchAnnouncementsWithStatus(true);
      if (res.error) {
        setAnnouncementsError(res.error);
        const fallback = await dbService.fetchAnnouncements(true);
        setAnnouncements(fallback);
      } else {
        setAnnouncements(res.announcements);
        try {
          localStorage.setItem('ascend_app_announcements_cache', JSON.stringify(res.announcements));
        } catch {}
      }
    } catch (err: any) {
      setAnnouncementsError(err?.message || 'Gagal memuat pemberitahuan dari Supabase.');
      console.warn('Gagal memuat pengumuman:', err);
    } finally {
      if (!silent) {
        setIsLoadingAnnouncements(false);
      }
    }
  };

  useEffect(() => {
    void loadAnnouncements();
  }, [currentUser?.id]);

  useEffect(() => {
    if (activeTab === 'notifications') {
      void loadAnnouncements(true);
    }
  }, [activeTab]);

  useEffect(() => {
    const handleUpdated = () => {
      void loadAnnouncements(true);
    };
    window.addEventListener('ascend-announcements-updated', handleUpdated);
    window.addEventListener('focus', handleUpdated);
    return () => {
      window.removeEventListener('ascend-announcements-updated', handleUpdated);
      window.removeEventListener('focus', handleUpdated);
    };
  }, []);

  // Realtime live sync
  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = subscribeToRealtimeSync(currentUser.id, {
      onRefreshNeeded: async (table) => {
        try {
          if (table === 'announcements') {
            await loadAnnouncements();
            showToast('Ada pembaruan pengumuman aplikasi!');
            return;
          }
          if (table === 'targets' && Date.now() - lastMutationTimeRef.current.targets <= 4500) {
            return;
          }
          const cloudData = await dbService.fetchAllUserData(currentUser.id);
          if (cloudData) {
            handleApplyCloudData(cloudData, table);
            showToast(`Sinkronisasi Realtime: Perubahan ${table} diperbarui!`);
          }
        } catch (err) {
          console.warn('Realtime sync notification failed:', err);
        }
      },
      onStatusChange: (status) => {
        setRealtimeStatus(status);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const levelProgress = useMemo(() => {
    return getUserLevelProgress(
      tasks,
      habits,
      userProfile.streakDays,
      userProfile.selectedDay || realToday.day,
      targets
    );
  }, [tasks, habits, userProfile.streakDays, userProfile.selectedDay, realToday.day, targets]);

  const handleAddTarget = (newTarget: {
    title: string;
    targetType: TargetGoalType;
    category: TargetGoalCategory;
    status: TargetGoalStatus;
    targetAmount?: number;
    deadlineDate?: string;
  }) => {
    lastMutationTimeRef.current.targets = Date.now();
    const category = normalizeTargetCategory(newTarget.category);
    const nowIso = new Date().toISOString();
    const isSavings = newTarget.targetType === 'savings';
    const cleanDeadline = newTarget.deadlineDate?.trim() || undefined;

    if (isSavings) {
      const targetAmount = Math.max(1, Math.round(Number(newTarget.targetAmount) || 0));
      const status = normalizeTargetStatus(newTarget.status);
      const item: TargetItem = {
        id: 'target_' + Date.now(),
        title: newTarget.title.trim(),
        targetType: 'savings',
        category,
        status,
        targetAmount,
        savedAmount: 0,
        deadlineDate: cleanDeadline,
        completed: false,
        period: 'savings',
        targetCount: targetAmount,
        currentCount: 0,
        unit: status,
        isManual: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setTargets((prev) => [item, ...prev]);
      if (currentUser?.id) {
        dbService.upsertTarget(currentUser.id, item).catch(console.warn);
      }
      showToast(`Target tabungan "${item.title}" ditambahkan dan tersinkronisasi ke Finansial!`);
      return;
    }

    const status = normalizeTargetStatus(newTarget.status);
    const item: TargetItem = {
      id: 'target_' + Date.now(),
      title: newTarget.title.trim(),
      targetType: 'life',
      category,
      status,
      deadlineDate: cleanDeadline,
      completed: false,
      period: 'long_term',
      targetCount: 1,
      currentCount: 0,
      unit: status,
      isManual: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setTargets((prev) => [item, ...prev]);
    if (currentUser?.id) {
      dbService.upsertTarget(currentUser.id, item).catch(console.warn);
    }
    showToast(`Target "${item.title}" berhasil ditambahkan!`);
  };

  const handleUpdateTarget = (
    id: string,
    updates: {
      title: string;
      targetType: TargetGoalType;
      category: TargetGoalCategory;
      status: TargetGoalStatus;
      targetAmount?: number;
      deadlineDate?: string;
    }
  ) => {
    lastMutationTimeRef.current.targets = Date.now();
    const nextCategory = normalizeTargetCategory(updates.category);
    const nextTitle = updates.title.trim();
    const nowIso = new Date().toISOString();
    const isSavings = updates.targetType === 'savings';
    const nextDeadline = updates.deadlineDate?.trim() || undefined;

    setTargets((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;

        if (isSavings) {
          const existingSaved = Math.max(0, Number(t.savedAmount ?? t.currentCount ?? 0) || 0);
          const nextTargetAmount = Math.max(
            1,
            Math.round(Number(updates.targetAmount ?? t.targetAmount ?? t.targetCount ?? 1) || 1)
          );
          const nextStatus = normalizeTargetStatus(updates.status);
          const achieved = existingSaved >= nextTargetAmount;
          const updated: TargetItem = {
            ...t,
            title: nextTitle || t.title,
            targetType: 'savings',
            category: nextCategory,
            status: nextStatus,
            targetAmount: nextTargetAmount,
            savedAmount: existingSaved,
            deadlineDate: nextDeadline,
            completed: achieved,
            period: 'savings',
            targetCount: nextTargetAmount,
            currentCount: existingSaved,
            unit: nextStatus,
            isManual: true,
            updatedAt: nowIso,
          };
          if (currentUser?.id) {
            dbService.upsertTarget(currentUser.id, updated).catch(console.warn);
          }
          showToast(`Target tabungan "${updated.title}" diperbarui (${nextStatus}).`);
          return updated;
        }

        const nextStatus = normalizeTargetStatus(updates.status);
        const achieved = Boolean(t.completed);
        const updated: TargetItem = {
          ...t,
          title: nextTitle || t.title,
          targetType: 'life',
          category: nextCategory,
          status: nextStatus,
          targetAmount: undefined,
          savedAmount: undefined,
          deadlineDate: nextDeadline,
          completed: achieved,
          period: 'long_term',
          targetCount: 1,
          currentCount: achieved ? 1 : 0,
          unit: nextStatus,
          isManual: true,
          updatedAt: nowIso,
        };
        if (currentUser?.id) {
          dbService.upsertTarget(currentUser.id, updated).catch(console.warn);
        }
        showToast(`Target "${updated.title}" diperbarui (${nextStatus}).`);
        return updated;
      })
    );
  };

  const handleUpdateTargetStatus = (id: string, status: TargetGoalStatus) => {
    lastMutationTimeRef.current.targets = Date.now();
    const nextStatus = normalizeTargetStatus(status);
    const nowIso = new Date().toISOString();

    setTargets((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.status === nextStatus) return t;
        const isSavings = isSavingsTarget(t);
        const targetAmt = Math.max(1, Number(t.targetAmount ?? t.targetCount ?? 1) || 1);
        const savedAmt = Math.max(0, Number(t.savedAmount ?? t.currentCount ?? 0) || 0);
        const achieved = isSavings ? savedAmt >= targetAmt : Boolean(t.completed);
        const updated: TargetItem = isSavings
          ? {
              ...t,
              targetType: 'savings',
              status: nextStatus,
              completed: achieved,
              period: 'savings',
              targetAmount: targetAmt,
              savedAmount: savedAmt,
              targetCount: targetAmt,
              currentCount: savedAmt,
              unit: nextStatus,
              isManual: true,
              updatedAt: nowIso,
            }
          : {
              ...t,
              targetType: 'life',
              status: nextStatus,
              completed: achieved,
              period: 'long_term',
              targetCount: 1,
              currentCount: achieved ? 1 : 0,
              unit: nextStatus,
              isManual: true,
              updatedAt: nowIso,
            };
        if (currentUser?.id) {
          dbService.upsertTarget(currentUser.id, updated).catch(console.warn);
        }
        showToast(`Status "${t.title}" diubah menjadi ${nextStatus}.`);
        return updated;
      })
    );
  };

  const handleDeleteTarget = (id: string) => {
    lastMutationTimeRef.current.targets = Date.now();
    setTargets((prev) => prev.filter((t) => t.id !== id));
    if (currentUser?.id) {
      dbService.deleteTarget(currentUser.id, id).catch(console.warn);
    }
    showToast('Target berhasil dihapus.');
  };

  const isAdmin = checkIsAdminUser(currentUser, userProfile);

  useEffect(() => {
    if (!isAdmin && isAnnouncementsAdminOpen) {
      setIsAnnouncementsAdminOpen(false);
    }
  }, [isAdmin, isAnnouncementsAdminOpen]);

  const handleOpenAnnouncementsAdmin = () => {
    if (!isAdmin) {
      showToast('Akses ditolak: Hanya Administrator yang dapat mengelola pengumuman.');
      return;
    }
    setIsAnnouncementsAdminOpen(true);
  };

  const handleTabChange = (tab: NavTab) => {
    if ((tab === 'admin-portal' || tab === 'admin-feedback') && !isAdmin) {
      showToast('Akses ditolak: Halaman ini khusus Administrator.');
      return;
    }
    if (tab === 'help') {
      setIsHelpOpen(true);
      return;
    }
    if (tab === activeTab) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      return;
    }
    const prevSwipeIdx = PRIMARY_SWIPE_TABS.indexOf(activeTab);
    const nextSwipeIdx = PRIMARY_SWIPE_TABS.indexOf(tab);
    const isPrimaryHorizontalSwitch = prevSwipeIdx !== -1 && nextSwipeIdx !== -1;

    if (tab === 'dashboard' && activeTab !== 'dashboard' && !isPrimaryHorizontalSwitch) {
      setReturningToDashboard(true);
      setReturningFromTargets(activeTab === 'targets');
    } else {
      if (returningToDashboard) setReturningToDashboard(false);
      if (returningFromTargets) setReturningFromTargets(false);
    }
    clearSlideTimer();
    setDragOffsetX(0);
    const shouldSlideLeft = !prefersReducedMotion && SLIDE_LEFT_FEATURE_TABS.has(tab);
    if (shouldSlideLeft) {
      const previousTab = activeTab;
      const needsSkeleton = SKELETON_POST_SLIDE_TABS.has(tab);
      const needsDots = DOTS_POST_SLIDE_TABS.has(tab);
      setSettledTab(null);
      setPostSlideLoadingTab(needsSkeleton || needsDots ? tab : null);
      setSlideTransition((prev) => ({
        fromTab: previousTab,
        id: prev.id + 1,
        direction: 'left',
        speed: 'feature',
      }));
      slideTimerRef.current = window.setTimeout(() => {
        slideTimerRef.current = null;
        setSlideTransition((prev) => ({ ...prev, fromTab: null }));
      }, SLIDE_TRANSITION_DURATION_MS + 40);
      if (needsSkeleton || needsDots) {
        const extraMs = needsDots ? POST_SLIDE_DOTS_MS : POST_SLIDE_SKELETON_MS;
        postSlideLoadTimerRef.current = window.setTimeout(() => {
          postSlideLoadTimerRef.current = null;
          setPostSlideLoadingTab(null);
        }, SLIDE_TRANSITION_DURATION_MS + extraMs);
      }
    } else if (!prefersReducedMotion && isPrimaryHorizontalSwitch) {
      const previousTab = activeTab;
      const direction: 'left' | 'right' = nextSwipeIdx > prevSwipeIdx ? 'left' : 'right';
      setPostSlideLoadingTab(null);
      setSlideTransition((prev) => ({
        fromTab: previousTab,
        id: prev.id + 1,
        direction,
        speed: 'nav',
      }));
      slideTimerRef.current = window.setTimeout(() => {
        slideTimerRef.current = null;
        setSlideTransition((prev) => ({ ...prev, fromTab: null }));
      }, NAV_SLIDE_DURATION_MS + 30);
    } else {
      setPostSlideLoadingTab(null);
      setSlideTransition((prev) => (prev.fromTab === null ? prev : { ...prev, fromTab: null }));
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const isAnySwipeBlockingModalOpen =
    isInitialEntryLoading ||
    isLoadingFromSupabase ||
    isNoteSheetOpen ||
    isNewEntryOpen ||
    isSettingsOpen ||
    isProfileModalOpen ||
    isFeedbackModalOpen ||
    isSyncModalOpen ||
    isInstallModalOpen ||
    isHelpOpen ||
    isResetModalOpen ||
    isCloseMonthModalOpen ||
    isRoadmapModalOpen ||
    isSupabaseModalOpen ||
    isAnnouncementsAdminOpen;

  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1 || isAnySwipeBlockingModalOpen) {
      swipeGestureRef.current = null;
      return;
    }
    if (!PRIMARY_SWIPE_TABS.includes(activeTab)) {
      swipeGestureRef.current = null;
      return;
    }
    if (shouldIgnoreSwipeTarget(e.target, mainViewportRef.current)) {
      swipeGestureRef.current = null;
      return;
    }
    const touch = e.touches[0];
    swipeGestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      lockedAxis: null,
    };
  };

  const handleMainTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const gesture = swipeGestureRef.current;
    if (!gesture || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (gesture.lockedAxis === null) {
      if (Math.max(absX, absY) < 10) return;
      if (absY >= absX * 1.15) {
        gesture.lockedAxis = 'y';
        return;
      }
      if (absX > absY * 1.15) {
        gesture.lockedAxis = 'x';
      } else {
        return;
      }
    }

    if (gesture.lockedAxis !== 'x' || prefersReducedMotion) return;

    const currentIdx = PRIMARY_SWIPE_TABS.indexOf(activeTab);
    const atLeftEdge = currentIdx <= 0 && dx > 0;
    const atRightEdge = currentIdx >= PRIMARY_SWIPE_TABS.length - 1 && dx < 0;
    const damped =
      atLeftEdge || atRightEdge
        ? Math.max(-28, Math.min(28, dx * 0.22))
        : Math.max(-96, Math.min(96, dx * 0.55));
    setDragOffsetX(damped);
  };

  const handleMainTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const gesture = swipeGestureRef.current;
    swipeGestureRef.current = null;
    if (dragOffsetX !== 0) setDragOffsetX(0);
    if (!gesture || gesture.lockedAxis !== 'x' || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - gesture.startX;
    const elapsed = Math.max(1, Date.now() - gesture.startTime);
    const velocity = Math.abs(dx) / elapsed;

    const didSwipe = Math.abs(dx) >= 58 || (Math.abs(dx) >= 32 && velocity >= 0.36);
    if (!didSwipe) return;

    const currentIdx = PRIMARY_SWIPE_TABS.indexOf(activeTab);
    if (currentIdx === -1) return;

    // Geser kiri (dx < 0) -> tab kanan (Beranda -> Notifikasi -> Pengaturan -> Profil)
    // Geser kanan (dx > 0) -> tab kiri (Profil -> Pengaturan -> Notifikasi -> Beranda)
    const nextIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;
    if (nextIdx >= 0 && nextIdx < PRIMARY_SWIPE_TABS.length) {
      handleTabChange(PRIMARY_SWIPE_TABS[nextIdx]);
    }
  };

  const handleMainTouchCancel = () => {
    swipeGestureRef.current = null;
    if (dragOffsetX !== 0) setDragOffsetX(0);
  };

  const handleAddTask = async (newTask: Task): Promise<void> => {
    lastMutationTimeRef.current.agendas = Date.now();
    const res = await dbService.upsertAgenda(currentUser?.id, newTask);
    const err = (res as { error?: { code?: string; message?: string } | null })?.error;
    if (err) {
      const errMsg = err.message || 'Gagal menyimpan agenda ke cloud.';
      showToast(`Gagal menyimpan ke cloud: ${errMsg}`);
      throw new Error(errMsg);
    }

    const sessionUser = (res as { sessionUser?: SupabaseUser | null })?.sessionUser;
    const nextTasks = [...tasks, newTask];

    if (sessionUser && sessionUser.id !== currentUser?.id) {
      lastMutationTimeRef.current.agendas = Date.now();
      if (tasks.length > 0) {
        dbService.syncAllAgendas(sessionUser.id, nextTasks).catch(console.warn);
      }
      onUserChange?.(sessionUser);
    }

    setTasks(nextTasks);
    try {
      localStorage.setItem('journalstream_tasks', JSON.stringify(nextTasks));
    } catch {}
    showToast('Agenda langsung tersimpan ke cloud!');
  };

  const handleUpdateTasks = async (newTasks: Task[]): Promise<void> => {
    lastMutationTimeRef.current.agendas = Date.now();
    const res = await dbService.syncAllAgendas(currentUser?.id, newTasks);
    const err = (res as { error?: { code?: string; message?: string } | null })?.error;
    if (err) {
      const errMsg = err.message || 'Gagal menyinkronkan agenda ke cloud.';
      showToast(`Gagal menyinkronkan ke cloud: ${errMsg}`);
      throw new Error(errMsg);
    }

    const sessionUser = (res as { sessionUser?: SupabaseUser | null })?.sessionUser;
    if (sessionUser && sessionUser.id !== currentUser?.id) {
      lastMutationTimeRef.current.agendas = Date.now();
      onUserChange?.(sessionUser);
    }

    setTasks(newTasks);
    try {
      localStorage.setItem('journalstream_tasks', JSON.stringify(newTasks));
    } catch {}
  };

  // Handler CRUD Kalender Jadwal Acara (dengan sinkronisasi Supabase RLS user_id + fallback lokal)
  const handleSaveCalendarEvent = async (
    event: CalendarEvent
  ): Promise<{ ok: boolean; error?: string; tableMissing?: boolean }> => {
    if (isCalendarEventFromEndedOrClosedMonth(event.date)) {
      const msg = 'Bulan untuk tanggal tersebut sudah berakhir atau ditutup.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    lastMutationTimeRef.current.calendar = Date.now();
    const prevSnapshot = calendarEvents;
    const exists = prevSnapshot.some((item) => item.id === event.id);
    const nextEvents = exists
      ? prevSnapshot.map((item) => (item.id === event.id ? event : item))
      : [event, ...prevSnapshot];

    setCalendarEvents(nextEvents);
    try {
      localStorage.setItem('journalstream_calendar_events', JSON.stringify(nextEvents));
    } catch {}

    if (!isSupabaseConfigured()) {
      showToast('Acara disimpan di perangkat.');
      return { ok: true };
    }

    const res = await dbService.upsertCalendarEvent(currentUser?.id, event);
    if (res.sessionUser && res.sessionUser.id !== currentUser?.id) {
      onUserChange?.(res.sessionUser);
    }

    if (res.tableMissing) {
      setIsCalendarTableMissing(true);
      showToast('Tersimpan di perangkat. Jalankan SQL calendar_events untuk sinkronisasi cloud.');
      return { ok: false, tableMissing: true, error: res.error?.message };
    }

    if (res.error) {
      setCalendarEvents(prevSnapshot);
      try {
        localStorage.setItem('journalstream_calendar_events', JSON.stringify(prevSnapshot));
      } catch {}
      showToast(`Gagal menyimpan ke cloud: ${res.error.message}`);
      return { ok: false, error: res.error.message };
    }

    setIsCalendarTableMissing(false);
    showToast(exists ? 'Jadwal acara diperbarui di cloud!' : 'Jadwal acara tersimpan ke cloud!');
    return { ok: true };
  };

  const handleDeleteCalendarEvent = async (
    id: string
  ): Promise<{ ok: boolean; error?: string }> => {
    lastMutationTimeRef.current.calendar = Date.now();
    const prevSnapshot = calendarEvents;
    const nextEvents = prevSnapshot.filter((item) => item.id !== id);

    setCalendarEvents(nextEvents);
    try {
      localStorage.setItem('journalstream_calendar_events', JSON.stringify(nextEvents));
    } catch {}

    if (!isSupabaseConfigured()) {
      showToast('Acara dihapus dari perangkat.');
      return { ok: true };
    }

    const res = await dbService.deleteCalendarEvent(currentUser?.id, id);
    if (res.sessionUser && res.sessionUser.id !== currentUser?.id) {
      onUserChange?.(res.sessionUser);
    }

    if (res.tableMissing) {
      setIsCalendarTableMissing(true);
      showToast('Acara dihapus dari perangkat.');
      return { ok: true };
    }

    if (res.error) {
      setCalendarEvents(prevSnapshot);
      try {
        localStorage.setItem('journalstream_calendar_events', JSON.stringify(prevSnapshot));
      } catch {}
      showToast(`Gagal menghapus dari cloud: ${res.error.message}`);
      return { ok: false, error: res.error.message };
    }

    setIsCalendarTableMissing(false);
    showToast('Jadwal acara dihapus dari cloud.');
    return { ok: true };
  };

  const handleToggleCalendarEvent = async (id: string): Promise<void> => {
    const target = calendarEvents.find((item) => item.id === id);
    if (!target) return;
    await handleSaveCalendarEvent({
      ...target,
      completed: !target.completed,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRefreshCalendarEvents = async (): Promise<void> => {
    if (!isSupabaseConfigured()) return;
    const res = await dbService.fetchCalendarEvents(currentUser?.id);
    setIsCalendarTableMissing(res.tableMissing);
    if (!res.error && !res.tableMissing) {
      const activeEvents = pruneAndPersistCalendarEvents(res.events, currentUser?.id);
      setCalendarEvents(activeEvents);
      try {
        localStorage.setItem('journalstream_calendar_events', JSON.stringify(activeEvents));
      } catch {}
    } else if (res.error && !res.tableMissing) {
      showToast(`Gagal memuat kalender: ${res.error}`);
    }
  };

  // Sinkronisasi jujur untuk pembaruan profil dan pengiriman bintang & saran pengguna
  const handlePersistProfileAndFeedback = async (
    updatedProfile: UserProfile
  ): Promise<{ ok: boolean; error?: string }> => {
    setUserProfile(updatedProfile);
    try {
      localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(updatedProfile)));
      if (updatedProfile.feedback) {
        localStorage.setItem('journalstream_app_feedback', JSON.stringify(updatedProfile.feedback));
        window.dispatchEvent(new CustomEvent('ascend-feedback-updated'));
      }
    } catch {}

    if (!isSupabaseConfigured()) {
      return { ok: true };
    }

    if (updatedProfile.feedback) {
      const fbRes = await dbService.submitUserFeedback(
        currentUser?.id,
        updatedProfile,
        updatedProfile.feedback
      );
      if (fbRes.sessionUser && fbRes.sessionUser.id !== currentUser?.id) {
        onUserChange?.(fbRes.sessionUser);
      }
      if (!fbRes.ok) {
        showToast(`Gagal menyimpan penilaian ke cloud: ${fbRes.error || 'Kesalahan server'}`);
        return { ok: false, error: fbRes.error };
      }
      window.dispatchEvent(new CustomEvent('ascend-feedback-synced'));
      return { ok: true };
    }

    const profRes = await dbService.syncProfile(currentUser?.id, updatedProfile);
    if (profRes.sessionUser && profRes.sessionUser.id !== currentUser?.id) {
      onUserChange?.(profRes.sessionUser);
    }
    if (profRes.error) {
      return { ok: false, error: profRes.error.message };
    }
    return { ok: true };
  };



  const handleAddHabit = (newHabit: Habit) => {
    lastMutationTimeRef.current.habits = Date.now();
    setHabits((prev) => [...prev, newHabit]);
    if (currentUser?.id) {
      dbService.upsertHabit(currentUser.id, newHabit)
        .then(() => showToast('Kebiasaan tersimpan di cloud!'))
        .catch(() => showToast('Kebiasaan berhasil disimpan!'));
    } else {
      showToast('Kebiasaan berhasil disimpan!');
    }
  };

  const handleUpdateHabits = (newHabits: Habit[]) => {
    lastMutationTimeRef.current.habits = Date.now();
    setHabits(newHabits);
    if (currentUser?.id) {
      dbService.syncAllHabits(currentUser.id, newHabits).catch(console.warn);
    }
  };



  const handleAddTransaction = (newTx: Transaction) => {
    lastMutationTimeRef.current.wallets = Date.now();
    const updated = [newTx, ...transactions];
    let newBal = totalBalance;
    let newSavings = savingsBalance;

    const isTabungan = newTx.type === 'savings_deposit' || newTx.type === 'savings_withdrawal';
    let typeLabel = 'Transaksi Kas';
    let balanceBefore = isTabungan ? savingsBalance : totalBalance;
    let balanceAfter = balanceBefore;

    if (newTx.type === 'income') {
      newBal = totalBalance + newTx.amount;
      typeLabel = 'Pemasukan Kas';
      balanceBefore = totalBalance;
      balanceAfter = newBal;
    } else if (newTx.type === 'expense') {
      newBal = totalBalance - newTx.amount;
      typeLabel = 'Pengeluaran Kas';
      balanceBefore = totalBalance;
      balanceAfter = newBal;
    } else if (newTx.type === 'savings_deposit') {
      newSavings = savingsBalance + newTx.amount;
      typeLabel = 'Isi Saldo Tabungan';
      balanceBefore = savingsBalance;
      balanceAfter = newSavings;
      if (newTx.affectsCash !== false) {
        newBal = totalBalance - newTx.amount;
      }
    } else if (newTx.type === 'savings_withdrawal') {
      newSavings = Math.max(0, savingsBalance - newTx.amount);
      typeLabel = 'Tarik Saldo Tabungan';
      balanceBefore = savingsBalance;
      balanceAfter = newSavings;
      if (newTx.affectsCash !== false) {
        newBal = totalBalance + newTx.amount;
      }
    } else if (newTx.type === 'withdrawal') {
      newBal = Math.max(0, totalBalance - newTx.amount);
      typeLabel = 'Penarikan Kas';
      balanceBefore = totalBalance;
      balanceAfter = newBal;
    }

    setTransactions(updated);
    setTotalBalance(newBal);
    setSavingsBalance(newSavings);

    // Siapkan data bukti transaksi resmi ASCEND
    const now = new Date();
    const formattedDateTime = now.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }) + ' WIB';

    const receiptData: TransactionReceiptData = {
      id: newTx.id || `TX-${Date.now()}`,
      userName: userProfile.name || currentUser?.email || 'Pengguna ASCEND',
      category: isTabungan ? 'Tabungan' : 'Kas',
      type: typeLabel,
      title: newTx.title || (isTabungan ? 'Tabungan Simpanan' : 'Kas Utama'),
      amount: newTx.amount,
      currencySymbol: userProfile.currencySymbol || 'Rp',
      dateTime: formattedDateTime,
      balanceBefore,
      balanceAfter,
    };

    // Tampilkan notifikasi & konfirmasi transaksi seketika (hanya 1x per transaksi)
    setRecentTransactionReceipt(receiptData);

    if (currentUser?.id) {
      dbService.syncWallet(currentUser.id, newBal, updated, newSavings)
        .then(() => showToast('Transaksi & Tabungan tersimpan di cloud!'))
        .catch(console.warn);
    }
  };

  const handleFundSavingsTarget = (params: {
    targetId: string;
    amount: number;
    source: TargetSavingsFundingSource;
    note?: string;
    dateIso?: string;
  }): { ok: boolean; error?: string; completedNow?: boolean } => {
    const cleanAmount = Math.round(Number(params.amount) || 0);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return { ok: false, error: 'Masukkan nominal dana yang valid (lebih dari 0).' };
    }

    const target = targets.find((t) => t.id === params.targetId && isSavingsTarget(t));
    if (!target) {
      return { ok: false, error: 'Target tabungan tidak ditemukan.' };
    }

    if (params.source === 'cash' && cleanAmount > totalBalance) {
      return { ok: false, error: 'Nominal melebihi saldo Kas Belanja yang tersedia.' };
    }
    if (params.source === 'savings' && cleanAmount > savingsBalance) {
      return { ok: false, error: 'Nominal melebihi saldo Tabungan Biasa yang tersedia.' };
    }

    lastMutationTimeRef.current.wallets = Date.now();
    lastMutationTimeRef.current.targets = Date.now();

    const prevSaved = Math.max(0, Number(target.savedAmount ?? target.currentCount ?? 0) || 0);
    const targetGoalAmount = Math.max(1, Number(target.targetAmount ?? target.targetCount ?? 1) || 1);
    const nextSaved = prevSaved + cleanAmount;
    const nextStatus = computeSavingsTargetStatus(nextSaved, targetGoalAmount, target.status);
    const achievedNow = nextSaved >= targetGoalAmount && prevSaved < targetGoalAmount;
    const nowIso = new Date().toISOString();

    const updatedTarget: TargetItem = {
      ...target,
      targetType: 'savings',
      period: 'savings',
      targetAmount: targetGoalAmount,
      savedAmount: nextSaved,
      targetCount: targetGoalAmount,
      currentCount: nextSaved,
      status: nextStatus,
      unit: nextStatus,
      completed: nextSaved >= targetGoalAmount,
      updatedAt: nowIso,
    };

    let nextTotalBalance = totalBalance;
    let nextSavingsBalance = savingsBalance;
    let sourceCategory = 'Setoran Langsung Target';
    if (params.source === 'cash') {
      nextTotalBalance = Math.max(0, totalBalance - cleanAmount);
      sourceCategory = 'Pindah Kas ke Target';
    } else if (params.source === 'savings') {
      nextSavingsBalance = Math.max(0, savingsBalance - cleanAmount);
      sourceCategory = 'Pindah Tabungan ke Target';
    }

    const todayIso = toISODateString(new Date());
    const dateIso = params.dateIso || todayIso;
    const selectedD = new Date(`${dateIso}T12:00:00`);
    const day = selectedD.getDate();
    const month = MONTH_NAMES_SHORT_ID[selectedD.getMonth()];
    const formattedDate = !isNaN(day) && month ? `${day} ${month}` : 'Hari ini';
    const timestamp = dateIso === todayIso || isNaN(selectedD.getTime()) ? Date.now() : selectedD.getTime();

    const defaultTitle =
      params.source === 'cash'
        ? `Pindah dari Kas ke ${target.title}`
        : params.source === 'savings'
        ? `Pindah dari Tabungan ke ${target.title}`
        : `Setoran ke ${target.title}`;

    const newTx: Transaction = {
      id: `tx-target-${Date.now()}`,
      title: params.note?.trim() || defaultTitle,
      amount: cleanAmount,
      type: 'target_savings_deposit',
      category: sourceCategory,
      date: formattedDate,
      timestamp,
      affectsCash: params.source === 'cash',
      targetId: target.id,
      targetTitle: target.title,
      fundingSource: params.source,
    };

    const updatedTransactions = [newTx, ...transactions];

    setTargets((prev) => prev.map((t) => (t.id === target.id ? updatedTarget : t)));
    setTransactions(updatedTransactions);
    setTotalBalance(nextTotalBalance);
    setSavingsBalance(nextSavingsBalance);

    const now = new Date();
    const formattedDateTime =
      now.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }) + ' WIB';

    setRecentTransactionReceipt({
      id: newTx.id,
      userName: userProfile.name || currentUser?.email || 'Pengguna ASCEND',
      category: 'Tabungan Target',
      type: sourceCategory,
      title: `${target.title}${params.note?.trim() ? ` (${params.note.trim()})` : ''}`,
      amount: cleanAmount,
      currencySymbol: userProfile.currencySymbol || 'Rp',
      dateTime: formattedDateTime,
      balanceBefore: prevSaved,
      balanceAfter: nextSaved,
    });

    if (currentUser?.id) {
      Promise.all([
        dbService.upsertTarget(currentUser.id, updatedTarget),
        dbService.syncWallet(currentUser.id, nextTotalBalance, updatedTransactions, nextSavingsBalance),
      ]).catch(console.warn);
    }

    if (achievedNow) {
      showToast(`Target tabungan "${target.title}" resmi Tercapai 100%!`);
    } else {
      showToast(`Dana berhasil masuk ke target "${target.title}".`);
    }

    return { ok: true, completedNow: achievedNow };
  };

  const handleDeleteTransaction = (id: string, options?: { refundFunds?: boolean }) => {
    lastMutationTimeRef.current.wallets = Date.now();
    const shouldRefund = options?.refundFunds !== false;
    const target = transactions.find((t) => t.id === id);
    if (target) {
      let newBal = totalBalance;
      let newSavings = savingsBalance;
      let updatedTargetToSync: TargetItem | null = null;

      if (shouldRefund) {
        if (target.type === 'income') {
          newBal = totalBalance - target.amount;
        } else if (target.type === 'expense') {
          newBal = totalBalance + target.amount;
        } else if (target.type === 'savings_deposit') {
          newSavings = Math.max(0, savingsBalance - target.amount);
          if (target.affectsCash !== false) {
            newBal = totalBalance + target.amount;
          }
        } else if (target.type === 'savings_withdrawal' || target.type === 'withdrawal') {
          newSavings = savingsBalance + target.amount;
          if (target.affectsCash !== false) {
            newBal = Math.max(0, totalBalance - target.amount);
          }
        } else if (target.type === 'target_savings_deposit') {
          if (target.fundingSource === 'cash') {
            newBal = totalBalance + target.amount;
          } else if (target.fundingSource === 'savings') {
            newSavings = savingsBalance + target.amount;
          }
          if (target.targetId) {
            lastMutationTimeRef.current.targets = Date.now();
            setTargets((prev) =>
              prev.map((tg) => {
                if (tg.id !== target.targetId || !isSavingsTarget(tg)) return tg;
                const prevSaved = Math.max(0, Number(tg.savedAmount ?? tg.currentCount ?? 0) || 0);
                const nextSaved = Math.max(0, prevSaved - target.amount);
                const targetGoalAmount = Math.max(1, Number(tg.targetAmount ?? tg.targetCount ?? 1) || 1);
                const preservedStatus = tg.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
                const nextStatus = computeSavingsTargetStatus(nextSaved, targetGoalAmount, preservedStatus);
                const updatedTg: TargetItem = {
                  ...tg,
                  savedAmount: nextSaved,
                  currentCount: nextSaved,
                  status: nextStatus,
                  unit: nextStatus,
                  completed: nextSaved >= targetGoalAmount,
                  updatedAt: new Date().toISOString(),
                };
                updatedTargetToSync = updatedTg;
                return updatedTg;
              })
            );
          }
        }
      }

      const updated = transactions.filter((t) => t.id !== id);
      if (shouldRefund) {
        setTotalBalance(newBal);
        setSavingsBalance(newSavings);
      }
      setTransactions(updated);

      if (currentUser?.id) {
        const tasksSync: Promise<unknown>[] = [
          dbService.syncWallet(currentUser.id, newBal, updated, newSavings),
        ];
        if (updatedTargetToSync) {
          tasksSync.push(dbService.upsertTarget(currentUser.id, updatedTargetToSync));
        }
        Promise.all(tasksSync)
          .then(() =>
            showToast(
              shouldRefund
                ? 'Transaksi dihapus & dana dikembalikan!'
                : 'Transaksi dihapus total tanpa mengubah saldo!'
            )
          )
          .catch(console.warn);
      } else {
        showToast(
          shouldRefund
            ? 'Transaksi dihapus & dana dikembalikan.'
            : 'Transaksi dihapus total tanpa mengubah saldo.'
        );
      }
    }
  };

  const handleUpdateBalance = (newBal: number) => {
    lastMutationTimeRef.current.wallets = Date.now();
    setTotalBalance(newBal);
    if (currentUser?.id) {
      dbService.syncWallet(currentUser.id, newBal, transactions, savingsBalance)
        .then(() => showToast('Saldo kas berhasil disimpan di cloud!'))
        .catch(console.warn);
    }
  };

  const handleUpdateSavingsBalance = (newSavings: number) => {
    lastMutationTimeRef.current.wallets = Date.now();
    setSavingsBalance(newSavings);
    if (currentUser?.id) {
      dbService.syncWallet(currentUser.id, totalBalance, transactions, newSavings)
        .then(() => showToast('Saldo tabungan berhasil disimpan di cloud!'))
        .catch(console.warn);
    }
  };

  const handleSaveNote = (newNote: QuickNote) => {
    lastMutationTimeRef.current.journals = Date.now();
    try {
      const raw = localStorage.getItem('journalstream_note_extras');
      const extras: Record<string, Partial<QuickNote>> = raw ? JSON.parse(raw) : {};
      extras[newNote.id] = {
        title: newNote.title,
        richContent: newNote.richContent,
        fontFamily: newNote.fontFamily,
        fontSize: newNote.fontSize,
        date: newNote.date,
        noteNumber: newNote.noteNumber,
        audioUrl: newNote.audioUrl,
        audioDuration: newNote.audioDuration,
        isVoiceNote: newNote.isVoiceNote,
      };
      localStorage.setItem('journalstream_note_extras', JSON.stringify(extras));
    } catch {
      // Ignore storage errors
    }
    setQuickNotes((prev) => {
      const exists = prev.some((n) => n.id === newNote.id);
      return exists ? prev.map((n) => (n.id === newNote.id ? newNote : n)) : [newNote, ...prev];
    });
    if (currentUser?.id) {
      dbService.upsertJournal(currentUser.id, newNote)
        .then(() => {
          showToast('Jurnal tersimpan di cloud!');
        })
        .catch((err: any) => {
          console.warn('Gagal simpan jurnal ke cloud:', err);
          if (err?.code === 'PGRST205' || err?.message?.includes('PGRST205')) {
            showToast('Tabel journals belum terdaftar di cloud. Klik "Migrasi Tabel" untuk mendaftarkannya.');
          }
        });
    } else {
      showToast('Jurnal tersimpan di memori perangkat.');
    }
  };

  const handleDeleteNote = (id: string) => {
    lastMutationTimeRef.current.journals = Date.now();
    try {
      const raw = localStorage.getItem('journalstream_note_extras');
      if (raw) {
        const extras: Record<string, Partial<QuickNote>> = JSON.parse(raw);
        delete extras[id];
        localStorage.setItem('journalstream_note_extras', JSON.stringify(extras));
      }
    } catch {
      // Ignore storage errors
    }
    setQuickNotes((prev) => prev.filter((n) => n.id !== id));
    if (currentUser?.id) {
      dbService.deleteJournal(currentUser.id, id)
        .then(() => showToast('Jurnal dihapus dari cloud.'))
        .catch(console.warn);
    }
  };

  const handleWipeAll = () => {
    handleResetToCleanState();
    setIsResetModalOpen(false);
    showToast('Seluruh data berhasil di-reset menjadi bersih.');
  };

  const handleResetToSample = () => {
    setUserProfile(initialUserProfile);
    setTasks(initialTasks);
    setHabits(initialHabits);
    setTransactions(initialTransactions);
    setQuickNotes(initialQuickNotes);
    setTargets(initialTargets);
    setTotalBalance(0);
    setIsResetModalOpen(false);
    showToast('Data direset ke kondisi awal.');
  };

  const handleClearTasks = () => {
    setTasks([]);
    setIsResetModalOpen(false);
  };

  const handleClearHabits = () => {
    setHabits([]);
    setIsResetModalOpen(false);
  };

  const handleClearTransactions = () => {
    setTransactions([]);
    setTotalBalance(0);
    setIsResetModalOpen(false);
  };

  const handleClearNotes = () => {
    setQuickNotes([]);
    setIsResetModalOpen(false);
  };

  // Penutupan bulan dan reset aman (hanya dipanggil setelah berkas PDF sukses terverifikasi di storage)
  const handleCloseMonthAndReset = async () => {
    // 1. Bersihkan status centang checklist agenda untuk menyambut bulan baru
    const resetTasks = tasks.map((t) => ({
      ...t,
      days: {},
    }));
    setTasks(resetTasks);

    // 2. Reset progres hari kebiasaan ke 0 untuk bulan baru
    const resetHabits = habits.map((h) => ({
      ...h,
      completedDays: 0,
      completedToday: false,
      completedDayIndices: [],
      completedDates: [],
    }));
    setHabits(resetHabits);

    // 3. Bersihkan transaksi bulan berjalan yang telah tercatat rapi di laporan PDF
    setTransactions([]);

    // 4. Catat bulan yang telah ditutup agar pengingat tutup bulan berhenti, lalu majukan ke bulan berikutnya
    const monthNames = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const closedMonthIdx = userProfile.monthIndex ?? new Date().getMonth();
    const closedYear = userProfile.year || new Date().getFullYear();
    const updatedClosedKeys = markMonthAsClosed(closedYear, closedMonthIdx);
    const closedMonthKey = `${closedYear}-${String(closedMonthIdx + 1).padStart(2, '0')}`;
    const effectiveClosedKeys = Array.from(new Set([...getClosedMonthKeys(), ...updatedClosedKeys, closedMonthKey]));

    const { activeEvents: remainingCalendarEvents, removedEvents: closedCalendarEvents } =
      splitExpiredAndActiveCalendarEvents(calendarEvents, effectiveClosedKeys);
    setCalendarEvents(remainingCalendarEvents);
    try {
      localStorage.setItem('journalstream_calendar_events', JSON.stringify(remainingCalendarEvents));
    } catch {}

    const nextMonthIdx = (closedMonthIdx + 1) % 12;
    const nextYear = nextMonthIdx === 0 ? closedYear + 1 : closedYear;
    const nextMonthName = monthNames[nextMonthIdx];

    const updatedProfile: UserProfile = {
      ...userProfile,
      monthIndex: nextMonthIdx,
      monthName: nextMonthName,
      year: nextYear,
      totalDaysInMonth: getDaysInMonth(nextYear, nextMonthIdx),
    };
    setUserProfile(updatedProfile);

    // 5. Sinkronisasi data bulan baru ke Supabase jika login (termasuk hapus jadwal kalender bulan yang ditutup/selesai)
    if (currentUser?.id) {
      const closedIds = closedCalendarEvents.map((ev) => ev.id);
      closedIds.forEach((id) => deletedCalendarIdsRef.current.add(id));
      try {
        await Promise.all([
          dbService.syncAllAgendas(currentUser.id, resetTasks),
          dbService.syncAllHabits(currentUser.id, resetHabits),
          dbService.syncWallet(currentUser.id, totalBalance, []),
          dbService.syncProfile(currentUser.id, updatedProfile),
          ...(closedIds.length > 0 ? [dbService.deleteCalendarEvents(currentUser.id, closedIds)] : []),
        ]);
      } catch (err) {
        console.warn('Sync setelah penutupan bulan:', err);
      }
    }

    showToast(`Bulan ${nextMonthName} ${nextYear} dimulai! Data telah bersih dan siap diisi.`);
  };

  const handleUpdateStreak = (incrementOrVal: boolean | number) => {
    setUserProfile((prev) => {
      let newStreak: number;
      if (typeof incrementOrVal === 'number') {
        newStreak = Math.max(0, incrementOrVal);
      } else {
        newStreak = incrementOrVal ? prev.streakDays + 1 : Math.max(0, prev.streakDays - 1);
      }
      const updated = { ...prev, streakDays: newStreak };
      dbService.syncProfile(currentUser.id, updated).catch(console.warn);
      return updated;
    });
  };

  const handleExportPDF = async () => {
    try {
      showToast('Menyiapkan dokumen PDF bulanan...');
      const { exportMonthlyReportPDF } = await import('../utils/pdfExport');
      exportMonthlyReportPDF({
        userProfile,
        tasks,
        habits,
        transactions,
        quickNotes,
        totalBalance,
      });
      showToast('Laporan PDF berhasil diunduh!');
    } catch (err) {
      console.error('Failed to export PDF:', err);
      alert('Terjadi kendala saat membuat PDF. Silakan coba lagi.');
    }
  };

  const handleExportData = () => {
    const backupData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      userProfile,
      tasks,
      habits,
      transactions,
      quickNotes,
      targets,
      totalBalance,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `journalstream_backup_${toISODateString(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup JSON berhasil diunduh.');
  };

  const handleApplySyncData = (data: any) => {
    if (data.userProfile) setUserProfile(data.userProfile);
    if (data.tasks) setTasks(data.tasks);
    if (data.habits) setHabits(data.habits);
    if (data.transactions) setTransactions(data.transactions);
    if (data.quickNotes) setQuickNotes(data.quickNotes);
    if (data.totalBalance !== undefined) setTotalBalance(data.totalBalance);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        handleApplySyncData(parsed);
        showToast('Data berhasil diimpor & disimpan!');
        setIsSettingsOpen(false);
      } catch (err) {
        alert('Gagal membaca file backup.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div 
      className={`${theme === 'light' ? 'bg-white text-slate-900' : 'bg-[#090D16] text-white'} flex flex-col md:flex-row antialiased relative overflow-x-hidden selection:bg-cyan-500/30 selection:text-white min-h-screen transition-colors duration-200`}
      style={theme === 'light' ? {
        backgroundColor: '#FFFFFF',
      } : {
        backgroundColor: '#090D16',
        backgroundImage: 'radial-gradient(circle at 50% 0%, #111827 0%, #090D16 55%, #090D16 100%)',
      }}
    >
      {/* Ambient Glowing Sci-Fi Orbs for Desktop view */}
      {theme === 'dark' ? (
        <>
          <div className="hidden md:block fixed top-[-10%] left-[-10%] w-[55vw] max-w-[600px] h-[55vw] max-h-[600px] bg-cyan-500/[0.04] rounded-full blur-[140px] pointer-events-none z-0"></div>
          <div className="hidden md:block fixed bottom-[-10%] right-[-10%] w-[65vw] max-w-[700px] h-[65vw] max-h-[700px] bg-blue-500/[0.04] rounded-full blur-[150px] pointer-events-none z-0"></div>
        </>
      ) : (
        <>
          <div className="hidden md:block fixed top-[-10%] left-[-10%] w-[55vw] max-w-[600px] h-[55vw] max-h-[600px] bg-teal-300/10 rounded-full blur-[140px] pointer-events-none z-0"></div>
          <div className="hidden md:block fixed bottom-[-10%] right-[-10%] w-[65vw] max-w-[700px] h-[65vw] max-h-[700px] bg-emerald-200/20 rounded-full blur-[150px] pointer-events-none z-0"></div>
        </>
      )}

      {/* Desktop Navigation Sidebar (Sci-Fi HUD Dark Teal) */}
      <Sidebar
        activeTab={activeTab}
        isOpen={true}
        onTabChange={handleTabChange}
        onOpenNewEntry={() => {
          if (activeTab === 'agenda') setNewEntryInitialType('task');
          else if (activeTab === 'habits') setNewEntryInitialType('habit');
          else if (activeTab === 'finance') setNewEntryInitialType('transaction');
          else if (activeTab === 'notes') setNewEntryInitialType('note');
          else setNewEntryInitialType('task');
          setIsNewEntryOpen(true);
        }}
        currentUser={currentUser}
        userProfile={userProfile}
        isSupabaseConfigured={isSupabaseConfigured()}
        onOpenSupabaseModal={() => handleOpenSupabaseModal()}
        onLogout={onLogout}
        onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
        announcements={announcements}
        theme={theme}
      />

      {/* Main Container Area - Responsive Margin for Sidebar */}
      <div className="flex-1 flex flex-col min-h-screen relative z-10 w-full min-w-0 max-w-full overflow-x-clip md:ml-[250px]">
        {/* Mobile Navigation Header & Bottom Nav */}
        <MobileNav
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onOpenNewEntry={(type) => {
            if (type) setNewEntryInitialType(type);
            setIsNewEntryOpen(true);
          }}
          onOpenSettings={() => handleTabChange('settings')}
          onOpenProfile={() => handleTabChange('profile')}
          isProfileOpen={activeTab === 'profile'}
          isSettingsOpen={activeTab === 'settings'}
          currentUser={currentUser}
          userProfile={userProfile}
          isSupabaseConfigured={isSupabaseConfigured()}
          onOpenSupabaseModal={() => handleOpenSupabaseModal()}
          onLogout={onLogout}
          onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
          announcements={announcements}
          notificationCount={unseenReminderCount}
          hideBottomNav={activeTab === 'notes' && isNoteSheetOpen}
          theme={theme}
        />


        {/* Top Header Khusus Desktop: Sejajar & Menyambung dengan Header Sidebar (h-[70px] dengan lengkungan lembut & overlay) */}
        <header className={`hidden md:flex relative h-[70px] px-6 lg:px-8 items-center justify-between gap-4 shrink-0 border-b rounded-br-[22px] sticky top-0 z-30 transition-colors ${
          theme === 'light' 
            ? 'bg-gradient-to-r from-[#02261C] via-[#04382A] to-[#064E3B] border-emerald-400/25 text-white shadow-[0_8px_24px_-10px_rgba(3,45,34,0.38)]' 
            : 'bg-gradient-to-r from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 text-white shadow-[0_8px_24px_-10px_rgba(0,0,0,0.65)]'
        }`}>
          {/* Wadah Overlay Terpisah agar Dropdown Search Tidak Terpotong */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-br-[22px] z-0">
            <HeaderCurveOverlay isLight={theme === 'light'} idPrefix="desk-top" subtle />
          </div>

          {/* 1. Kolom Pencarian Berukuran Panjang Sebagai Elemen Utama */}
          <div className="relative z-10 flex-1 min-w-0 max-w-3xl">
            <GlobalSearchBar
              tasks={tasks}
              habits={habits}
              notes={quickNotes}
              transactions={transactions}
              targets={targets}
              calendarEvents={calendarEvents}
              onNavigateToTab={handleTabChange}
              theme={theme}
              placeholder="Cari agenda, acara, kebiasaan, catatan, transaksi, target..."
            />
          </div>

          {/* Sisi Kanan: Ikon Pemberitahuan & Foto Profil Pengguna */}
          <div className="relative z-10 flex items-center gap-3 shrink-0">
            {/* 2. Ikon Pemberitahuan di Sebelah Kanan Kolom Pencarian */}
            <button
              type="button"
              onClick={() => handleTabChange('notifications')}
              title={unreadAnnouncementsCount > 0 ? `${unreadAnnouncementsCount} Pemberitahuan Baru` : "Pemberitahuan & Update"}
              aria-label={unreadAnnouncementsCount > 0 ? `${unreadAnnouncementsCount} Pemberitahuan Baru` : "Pemberitahuan & Update"}
              className={`relative p-2.5 rounded-xl border transition-colors duration-200 cursor-pointer ${
                theme === 'light'
                  ? 'bg-white/12 border-emerald-300/35 text-emerald-100 hover:bg-white/20 hover:border-emerald-200/60 shadow-xs'
                  : 'bg-white/[0.07] border-teal-400/25 text-teal-200 hover:bg-white/[0.14] hover:border-teal-300/50 shadow-md'
              }`}
            >
              <Bell className="w-4.5 h-4.5 stroke-[2.2]" />
              {unreadAnnouncementsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 animate-pulse ring-2 ring-[#032D22] dark:ring-[#0F1B2E]" />
              )}
            </button>

            {/* 3. Akun Pengguna: Foto & Nama dengan Efek Transisi Menggulung */}
            <RollingProfileBadge
              avatarUrl={headerAvatarUrl}
              displayName={headerDisplayName}
              theme={theme}
              onClick={() => handleTabChange('profile')}
              variant="mobile"
              className={
                theme === 'light'
                  ? 'ring-1 ring-emerald-300/40 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'ring-1 ring-teal-400/30 shadow-[0_0_16px_rgba(45,212,191,0.25)]'
              }
            />
          </div>
        </header>

        {/* Main Content Viewport */}
        <LayoutGroup id="ascend-page-layout">
          <main
            ref={mainViewportRef}
            onTouchStart={handleMainTouchStart}
            onTouchMove={handleMainTouchMove}
            onTouchEnd={handleMainTouchEnd}
            onTouchCancel={handleMainTouchCancel}
            className="relative flex-grow w-full overflow-x-clip"
          >
            {(() => {
              const isSliding =
                !prefersReducedMotion &&
                slideTransition.fromTab !== null &&
                slideTransition.fromTab !== activeTab;
              const slideCanvasBg = theme === 'light' ? 'bg-white' : 'bg-[#090D16]';
              const slideEdgeShadow =
                slideTransition.direction === 'right'
                  ? theme === 'light'
                    ? 'shadow-[14px_0_32px_-12px_rgba(2,6,23,0.18)]'
                    : 'shadow-[16px_0_36px_-12px_rgba(0,0,0,0.58)]'
                  : theme === 'light'
                  ? 'shadow-[-14px_0_32px_-12px_rgba(2,6,23,0.18)]'
                  : 'shadow-[-16px_0_36px_-12px_rgba(0,0,0,0.58)]';
              const slideInClass =
                slideTransition.speed === 'nav'
                  ? slideTransition.direction === 'right'
                    ? 'ascend-nav-slide-in-left'
                    : 'ascend-nav-slide-in-right'
                  : 'ascend-page-slide-in';
              const slideOutClass =
                slideTransition.speed === 'nav'
                  ? slideTransition.direction === 'right'
                    ? 'ascend-nav-slide-out-right'
                    : 'ascend-nav-slide-out-left'
                  : 'ascend-page-slide-out';

              const getTabWrapperClassName = (tab: NavTab): string => {
                if (tab === 'dashboard') return 'w-full p-0';
                if (tab === 'profile' || tab === 'settings') {
                  return 'w-full p-0 max-w-[1400px] mx-auto';
                }
                if (tab === 'notes' && isNoteSheetOpen) {
                  return 'w-full px-3.5 pt-2.5 sm:p-6 md:p-8 space-y-6 pb-[calc(24px+env(safe-area-inset-bottom,0px))] md:pb-16 max-w-[1400px] mx-auto';
                }
                return 'w-full p-4 sm:p-6 md:p-8 space-y-6 pb-[calc(96px+env(safe-area-inset-bottom,0px))] md:pb-16 max-w-[1400px] mx-auto';
              };

              const renderTabContent = (tab: NavTab) => {
                if (isInitialEntryLoading || isLoadingFromSupabase) {
                  return (
                    <div className="w-full">
                      {DOTS_POST_SLIDE_TABS.has(tab) ? (
                        <BouncingDotsLoader
                          theme={theme}
                          label={tab === 'finance' ? 'Memuat Keuangan' : 'Memuat Target'}
                        />
                      ) : (
                        <PageTransitionSkeleton tab={tab} theme={theme} />
                      )}
                    </div>
                  );
                }

                if (tab === activeTab && postSlideLoadingTab === tab) {
                  return (
                    <div className="w-full">
                      {DOTS_POST_SLIDE_TABS.has(tab) ? (
                        <BouncingDotsLoader
                          theme={theme}
                          label={tab === 'finance' ? 'Memuat Keuangan' : 'Memuat Target'}
                        />
                      ) : (
                        <PageTransitionSkeleton tab={tab} theme={theme} />
                      )}
                    </div>
                  );
                }

                if (tab === 'agenda') {
                  return (
                    <div className="w-full">
                      <AgendaView
                        tasks={tasks}
                        onUpdateTasks={handleUpdateTasks}
                        onAddTask={handleAddTask}
                        userProfile={userProfile}
                        onOpenNewEntry={() => {
                          setNewEntryInitialType('task');
                          setIsNewEntryOpen(true);
                        }}
                        onOpenCloseMonthModal={() => setIsCloseMonthModalOpen(true)}
                        onShowToast={showToast}
                        theme={theme}
                      />
                    </div>
                  );
                }

                if (tab === 'dashboard') {
                  return (
                <div className="w-full">
                  {!isDesktopViewport ? (
                    <div className="md:hidden">
                      <MobileDashboardHero
                        userProfile={userProfile}
                        totalBalance={totalBalance}
                        savingsBalance={savingsBalance}
                        incomeToday={incomeToday}
                        expenseToday={expenseToday}
                        currencySymbol={userProfile.currencySymbol}
                        transactions={transactions}
                        tasks={tasks}
                        habits={habits}
                        targets={targets}
                        notes={quickNotes}
                        calendarEvents={calendarEvents}
                        levelProgress={levelProgress}
                        announcements={announcements}
                        onOpenNewEntry={(type) => {
                          if (type) setNewEntryInitialType(type);
                          setIsNewEntryOpen(true);
                        }}
                        onAddTransaction={handleAddTransaction}
                        onNavigateToTab={handleTabChange}
                        onUpdateTasks={handleUpdateTasks}
                        onUpdateHabits={handleUpdateHabits}
                        onSaveNote={handleSaveNote}
                        onDeleteNote={handleDeleteNote}
                        onOpenRoadmap={() => setIsRoadmapModalOpen(true)}
                        onExportPDF={handleExportPDF}
                        onExportData={handleExportData}
                        onOpenProfile={() => handleTabChange('profile')}
                        onOpenSettings={() => handleTabChange('settings')}
                        onOpenHelp={() => setIsHelpOpen(true)}
                        onOpenFeedback={() => setIsFeedbackModalOpen(true)}
                        onOpenSync={() => setIsSyncModalOpen(true)}
                        onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
                        isAdmin={isAdmin}
                        theme={theme}
                        onToggleTheme={toggleTheme}
                        onLogout={onLogout}
                        suppressTargetSharedLayout={returningFromTargets}
                        staggerEntrance={returningToDashboard}
                      />
                    </div>
                  ) : (
                    <div className="hidden md:block">
                      <AscendDesktopDashboard
                        userProfile={userProfile}
                        userEmail={currentUser?.email}
                        totalBalance={totalBalance}
                        savingsBalance={savingsBalance}
                        incomeToday={incomeToday}
                        expenseToday={expenseToday}
                        tasks={tasks}
                        transactions={transactions}
                        habits={habits}
                        targets={targets}
                        notes={quickNotes}
                        announcements={announcements}
                        activeTab={activeTab}
                        onNavigateToTab={handleTabChange}
                        onOpenNewEntry={(type) => {
                          if (type) setNewEntryInitialType(type);
                          setIsNewEntryOpen(true);
                        }}
                        theme={theme}
                        suppressTargetSharedLayout={returningFromTargets}
                        staggerEntrance={returningToDashboard}
                      />
                    </div>
                  )}
                </div>
                  );
                }

                if (tab === 'notifications') {
                  return (
                    <div className="w-full">
                      <Suspense fallback={<PageTransitionSkeleton tab="notifications" theme={theme} />}>
                        <NotificationsView
                          announcements={announcements}
                          tasks={tasks}
                          habits={habits}
                          targets={targets}
                          calendarEvents={calendarEvents}
                          userProfile={userProfile}
                          currentUser={currentUser}
                          isLoadingAnnouncements={isLoadingAnnouncements}
                          announcementsError={announcementsError}
                          onRefreshAnnouncements={() => loadAnnouncements(false)}
                          onNavigateToDashboard={() => handleTabChange('dashboard')}
                          onNavigateToTab={handleTabChange}
                          onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
                          onSimulateReminder={handleSimulateReminder}
                          onShowToast={showToast}
                          theme={theme}
                        />
                      </Suspense>
                    </div>
                  );
                }

                if (tab === 'settings') {
                  return (
                    <div className="w-full">
                      <Suspense fallback={<PageTransitionSkeleton tab="settings" theme={theme} />}>
                    <SettingsView
                      userProfile={userProfile}
                      onUpdateProfile={(updatedProfile) => {
                        setUserProfile(updatedProfile);
                        if (currentUser?.id) {
                          dbService.syncProfile(currentUser.id, updatedProfile).catch(console.warn);
                        }
                      }}
                      onOpenResetModal={() => setIsResetModalOpen(true)}
                      onExportData={handleExportData}
                      onExportPDF={handleExportPDF}
                      onImportData={handleImportData}
                      onOpenSync={() => setIsSyncModalOpen(true)}
                      onSimulateReminder={handleSimulateReminder}
                      currentUser={currentUser}
                      onOpenSupabaseModal={() => handleOpenSupabaseModal('account')}
                      isSupabaseConfigured={isSupabaseConfigured()}
                      onLogout={onLogout}
                      onOpenProfile={() => handleTabChange('profile')}
                      onOpenHelp={() => setIsHelpOpen(true)}
                      onOpenFeedback={() => setIsFeedbackModalOpen(true)}
                      onNavigateToDashboard={() => handleTabChange('dashboard')}
                      onShowToast={showToast}
                      theme={theme}
                      onToggleTheme={toggleTheme}
                    />
                  </Suspense>
                    </div>
                  );
                }

                if (tab === 'profile') {
                  return (
                    <div className="w-full">
                      <Suspense fallback={<PageTransitionSkeleton tab="profile" theme={theme} />}>
                    <ProfileView
                      userProfile={userProfile}
                      onUpdateProfile={(updatedProfile) => {
                        void handlePersistProfileAndFeedback(updatedProfile);
                      }}
                      currentUser={currentUser}
                      totalBalance={totalBalance}
                      onOpenSupabaseModal={() => handleOpenSupabaseModal('config')}
                      onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
                      onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
                      onNavigateToTab={(tab) => handleTabChange(tab)}
                      onOpenSync={() => setIsSyncModalOpen(true)}
                      onOpenHelp={() => setIsHelpOpen(true)}
                      onOpenSettings={() => handleTabChange('settings')}
                      onShowToast={showToast}
                      onNavigateToDashboard={() => handleTabChange('dashboard')}
                      onLogout={onLogout}
                      theme={theme}
                    />
                  </Suspense>
                    </div>
                  );
                }

                if (tab === 'finance') {
                  return (
                    <div className="w-full">
                      <Suspense fallback={<PageTransitionSkeleton tab="finance" theme={theme} />}>
                    <FinanceView
                      transactions={transactions}
                      totalBalance={totalBalance}
                      savingsBalance={savingsBalance}
                      incomeToday={incomeToday}
                      expenseToday={expenseToday}
                      withdrawalToday={withdrawalToday}
                      userProfile={userProfile}
                      targets={targets}
                      onAddTransaction={handleAddTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onFundSavingsTarget={handleFundSavingsTarget}
                      onOpenNewEntry={() => {
                        setNewEntryInitialType('transaction');
                        setIsNewEntryOpen(true);
                      }}
                      onUpdateSavingsBalance={handleUpdateSavingsBalance}
                      onUpdateTotalBalance={handleUpdateBalance}
                      onNavigateToDashboard={() => handleTabChange('dashboard')}
                      onNavigateToTargets={() => handleTabChange('targets')}
                      theme={theme}
                    />
                  </Suspense>
                    </div>
                  );
                }

                return (
                  <div className={`w-full ${isPageRiseStaggering ? 'page-rise-shell' : ''}`}>
          {tab === 'progress' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <ProgressView
                tasks={tasks}
                habits={habits}
                userProfile={userProfile}
                targets={targets}
                levelProgress={levelProgress}
                totalBalance={totalBalance}
                savingsBalance={savingsBalance}
                incomeToday={incomeToday}
                expenseToday={expenseToday}
                currencySymbol={userProfile.currencySymbol}
                transactions={transactions}
                onUpdateHabits={handleUpdateHabits}
                onUpdateStreak={handleUpdateStreak}
                onOpenRoadmap={() => setIsRoadmapModalOpen(true)}
                onOpenNewEntry={() => {
                  setNewEntryInitialType('task');
                  setIsNewEntryOpen(true);
                }}
                onExportPDF={handleExportPDF}
                onNavigateToTargets={() => handleTabChange('targets')}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'calendar' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <EventCalendarView
                events={calendarEvents}
                isLoading={isLoadingFromSupabase}
                tableMissing={isCalendarTableMissing}
                onSaveEvent={handleSaveCalendarEvent}
                onDeleteEvent={handleDeleteCalendarEvent}
                onToggleComplete={handleToggleCalendarEvent}
                onRefresh={handleRefreshCalendarEvents}
                onShowToast={showToast}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'habits' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <HabitsView
                habits={habits}
                tasks={tasks}
                userProfile={userProfile}
                streakDays={userProfile.streakDays}
                onUpdateHabits={handleUpdateHabits}
                onUpdateStreak={handleUpdateStreak}
                onAddHabit={handleAddHabit}
                onOpenNewEntry={() => {
                  setNewEntryInitialType('habit');
                  setIsNewEntryOpen(true);
                }}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'targets' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <TargetsView
                targets={targets}
                onAddTarget={handleAddTarget}
                onUpdateTarget={handleUpdateTarget}
                onUpdateTargetStatus={handleUpdateTargetStatus}
                onDeleteTarget={handleDeleteTarget}
                currencySymbol={userProfile.currencySymbol}
                onNavigateToFinance={() => handleTabChange('finance')}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'notes' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <NotesView
                notes={quickNotes}
                userProfile={userProfile}
                onSaveNote={handleSaveNote}
                onDeleteNote={handleDeleteNote}
                onSheetOpenChange={setIsNoteSheetOpen}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'archive' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <ArchiveView
                userId={currentUser?.id}
                tasks={tasks}
                habits={habits}
                transactions={transactions}
                notes={quickNotes}
                userProfile={userProfile}
                totalBalance={totalBalance}
                onExportData={handleExportData}
                onExportPDF={handleExportPDF}
                onOpenResetModal={() => setIsResetModalOpen(true)}
                onOpenCloseMonthModal={() => setIsCloseMonthModalOpen(true)}
                onShowToast={showToast}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'admin-feedback' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <AdminFeedbackView
                currentUser={currentUser}
                userProfile={userProfile}
                onShowToast={showToast}
                onNavigateToDashboard={() => handleTabChange('dashboard')}
                theme={theme}
              />
            </Suspense>
          )}

          {tab === 'admin-portal' && (
            <Suspense fallback={<PageTransitionSkeleton tab={tab} theme={theme} />}>
              <AdminPortalView
                currentUser={currentUser}
                userProfile={userProfile}
                announcements={announcements}
                onAnnouncementsUpdated={(updated) => setAnnouncements(updated)}
                onOpenAnnouncementsAdmin={isAdmin ? handleOpenAnnouncementsAdmin : undefined}
                onShowToast={showToast}
                onNavigateToDashboard={() => handleTabChange('dashboard')}
                theme={theme}
              />
            </Suspense>
          )}
                  </div>
                );
              };

              return (
                <>
                  {isSliding && slideTransition.fromTab && (
                    <div
                      key={`slide-out-${slideTransition.id}-${slideTransition.fromTab}`}
                      aria-hidden="true"
                      className={`${getTabWrapperClassName(slideTransition.fromTab)} absolute inset-x-0 top-0 z-0 pointer-events-none select-none ${slideOutClass} ${slideCanvasBg}`}
                    >
                      {renderTabContent(slideTransition.fromTab)}
                    </div>
                  )}
                  <div
                    key={`tab-view-${activeTab}`}
                    style={
                      dragOffsetX !== 0
                        ? { transform: `translate3d(${dragOffsetX}px, 0, 0)` }
                        : undefined
                    }
                    className={`${getTabWrapperClassName(activeTab)} ${
                      isSliding
                        ? `relative z-10 ${slideInClass} ${slideCanvasBg} ${slideEdgeShadow}`
                        : ''
                    } ${
                      isPostLoaderRevealing
                        ? 'ascend-post-loader-reveal'
                        : isSlideContentRevealing
                        ? 'ascend-slide-reveal'
                        : ''
                    }`}
                  >
                    {renderTabContent(activeTab)}
                  </div>
                </>
              );
            })()}
          </main>
        </LayoutGroup>
      </div>

      <AnimatePresence>
        {toastState && (
          <div className="fixed bottom-24 md:bottom-8 inset-x-4 flex justify-center pointer-events-none z-[110]">
            <motion.div
              key={toastState.key}
              role="status"
              aria-live="polite"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? undefined
                  : { opacity: 0, y: 14, scale: 0.96, transition: { duration: 0.2, ease: 'easeIn' } }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
              }
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-xl max-w-[calc(100vw-2rem)] sm:max-w-md will-change-[transform,opacity] ${
                toastState.variant === 'error'
                  ? theme === 'light'
                    ? 'bg-white border-rose-200 text-slate-900 shadow-[0_14px_34px_-8px_rgba(190,18,60,0.2)]'
                    : 'bg-[#101B33] border-rose-400/40 text-white shadow-[0_16px_40px_-8px_rgba(0,0,0,0.72)]'
                  : theme === 'light'
                  ? 'bg-white border-emerald-200 text-slate-900 shadow-[0_14px_34px_-8px_rgba(3,45,34,0.22)]'
                  : 'bg-[#101B33] border-emerald-400/35 text-white shadow-[0_16px_40px_-8px_rgba(0,0,0,0.72)]'
              }`}
            >
              {toastState.variant === 'error' ? (
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    theme === 'light'
                      ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/25'
                      : 'bg-rose-500 text-white shadow-sm shadow-rose-500/25'
                  }`}
                >
                  <AlertCircle className="w-4 h-4" />
                </span>
              ) : (
                <motion.span
                  initial={prefersReducedMotion ? false : { scale: 0.55, opacity: 0 }}
                  animate={{ scale: [0.55, 1.15, 1], opacity: 1 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                  }
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 will-change-transform ${
                    theme === 'light'
                      ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                      : 'bg-emerald-400 text-slate-950 shadow-sm shadow-emerald-400/25'
                  }`}
                >
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <motion.path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.32, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
                      }
                    />
                  </svg>
                </motion.span>
              )}
              <span className="text-xs sm:text-sm font-bold tracking-tight leading-snug break-words">
                {toastState.message}
              </span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        {isInstallModalOpen && (
          <InstallAppModal
            isOpen={isInstallModalOpen}
            onClose={() => setIsInstallModalOpen(false)}
          />
        )}

        <NewEntryModal
          isOpen={isNewEntryOpen}
          onClose={() => setIsNewEntryOpen(false)}
          onAddTask={handleAddTask}
          onAddHabit={handleAddHabit}
          onAddTransaction={handleAddTransaction}
          onAddNote={handleSaveNote}
          currencySymbol={userProfile.currencySymbol}
          initialType={newEntryInitialType}
          theme={theme}
        />

        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            userProfile={userProfile}
            onUpdateProfile={(updatedProfile) => {
              setUserProfile(updatedProfile);
              dbService.syncProfile(currentUser.id, updatedProfile).catch(console.warn);
            }}
            onOpenResetModal={() => setIsResetModalOpen(true)}
            onExportData={handleExportData}
            onExportPDF={handleExportPDF}
            onImportData={handleImportData}
            onOpenSync={() => setIsSyncModalOpen(true)}
            onSimulateReminder={handleSimulateReminder}
            currentUser={currentUser}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
            isSupabaseConfigured={isSupabaseConfigured()}
            onLogout={onLogout}
            onOpenProfile={() => setIsProfileModalOpen(true)}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenFeedback={() => setIsFeedbackModalOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        )}

        {isProfileModalOpen && (
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            userProfile={userProfile}
            onUpdateProfile={handlePersistProfileAndFeedback}
            currentUser={currentUser}
            onLogout={onLogout}
            onShowToast={showToast}
            theme={theme}
          />
        )}

        {isFeedbackModalOpen && (
          <Suspense fallback={null}>
            <ExperienceFeedbackModal
              isOpen={isFeedbackModalOpen}
              onClose={() => {
                setIsFeedbackModalOpen(false);
                try {
                  localStorage.setItem('ascend_feedback_24h_shown', 'true');
                  if (currentUser?.id) {
                    localStorage.setItem(`ascend_feedback_24h_shown_${currentUser.id}`, 'true');
                  }
                  sessionStorage.setItem('journalstream_feedback_dismissed', 'true');
                } catch {}
              }}
              initialFeedback={userProfile.feedback}
              is24HourTrigger={
                Boolean((userProfile.accountCreatedAt || localStorage.getItem('ascend_account_created_at')) && 
                  (Date.now() - new Date(userProfile.accountCreatedAt || localStorage.getItem('ascend_account_created_at') || '').getTime()) >= 24 * 60 * 60 * 1000
                )
              }
              firstAppOpenAt={userProfile.firstAppOpenAt}
              accountCreatedAt={userProfile.accountCreatedAt || localStorage.getItem('ascend_account_created_at') || currentUser?.created_at}
              onShowToast={showToast}
              theme={theme}
              onSaveFeedback={async (newFeedback) => {
                const updatedProfile = {
                  ...userProfile,
                  feedback: newFeedback,
                };
                try {
                  localStorage.setItem('ascend_feedback_24h_shown', 'true');
                  if (currentUser?.id) {
                    localStorage.setItem(`ascend_feedback_24h_shown_${currentUser.id}`, 'true');
                  }
                  sessionStorage.setItem('journalstream_feedback_dismissed', 'true');
                } catch {}
                return handlePersistProfileAndFeedback(updatedProfile);
              }}
            />
          </Suspense>
        )}

        {isSyncModalOpen && (
          <DeviceSyncModal
            isOpen={isSyncModalOpen}
            onClose={() => setIsSyncModalOpen(false)}
            userProfile={userProfile}
            tasks={tasks}
            habits={habits}
            transactions={transactions}
            quickNotes={quickNotes}
            totalBalance={totalBalance}
            onApplySyncData={handleApplySyncData}
            showToast={showToast}
            onOpenSupabaseModal={() => handleOpenSupabaseModal('login')}
            currentUser={isValidSupabaseUserId(currentUser?.id) ? currentUser : null}
            theme={theme}
          />
        )}

        <SupabaseAuthModal
          isOpen={isSupabaseModalOpen}
          onClose={() => {
            setIsSupabaseModalOpen(false);
          }}
          currentUser={isValidSupabaseUserId(currentUser?.id) ? currentUser : null}
          onUserChange={(u) => {
            onUserChange?.(u);
          }}
          userProfile={userProfile}
          tasks={tasks}
          habits={habits}
          transactions={transactions}
          quickNotes={quickNotes}
          targets={targets}
          totalBalance={totalBalance}
          onApplyCloudData={handleApplyCloudData}
          showToast={showToast}
          realtimeStatus={realtimeStatus}
          initialTab={supabaseModalTab}
        />

        {/* Modal Khusus Admin: Menulis & Mengelola Pengumuman Aplikasi */}
        {isAdmin && isAnnouncementsAdminOpen && (
          <AdminAnnouncementsModal
            isOpen={isAnnouncementsAdminOpen}
            onClose={() => setIsAnnouncementsAdminOpen(false)}
            currentUser={currentUser}
            userProfile={userProfile}
            onShowToast={showToast}
            onAnnouncementsUpdated={(updatedList) => {
              setAnnouncements(updatedList.filter((a) => a.isActive));
              setAnnouncementsError(null);
            }}
          />
        )}

        {isResetModalOpen && (
          <ResetConfirmModal
            isOpen={isResetModalOpen}
            onClose={() => setIsResetModalOpen(false)}
            onWipeAll={handleWipeAll}
            onResetToSample={handleResetToSample}
            onClearTasks={handleClearTasks}
            onClearHabits={handleClearHabits}
            onClearTransactions={handleClearTransactions}
            onClearNotes={handleClearNotes}
            theme={theme}
          />
        )}

        {isHelpOpen && (
          <HelpModal
            isOpen={isHelpOpen}
            onClose={() => setIsHelpOpen(false)}
            theme={theme}
          />
        )}

        <CloseMonthModal
          isOpen={isCloseMonthModalOpen}
          onClose={() => setIsCloseMonthModalOpen(false)}
          userId={currentUser?.id}
          userProfile={userProfile}
          tasks={tasks}
          habits={habits}
          transactions={transactions}
          notes={quickNotes}
          totalBalance={totalBalance}
          onResetMonthData={handleCloseMonthAndReset}
          onArchiveCompleted={(report) => {
            showToast(`Laporan ${report.monthName} berhasil diarsipkan ke penyimpanan cloud!`);
          }}
          theme={theme}
        />
      </Suspense>

      <LevelRoadmapModal
        isOpen={isRoadmapModalOpen}
        onClose={() => setIsRoadmapModalOpen(false)}
        levelProgress={levelProgress}
        theme={theme}
      />

      {/* Modal Notifikasi Sukses Transaksi & Unduh Bukti PDF */}
      {recentTransactionReceipt && (
        <TransactionSuccessModal
          receipt={recentTransactionReceipt}
          onClose={() => setRecentTransactionReceipt(null)}
          isLight={theme === 'light'}
        />
      )}

      {/* Prompt Permintaan Izin Notifikasi Perangkat Resmi Browser */}
      <DeviceNotificationPermissionPrompt isLight={theme === 'light'} />

      {/* Product Tour / Coach Marks 3 Langkah untuk Navigasi Bawah Beranda */}
      <HomeOnboardingTour
        isActive={
          activeTab === 'dashboard' &&
          !isInitialEntryLoading &&
          !isLoadingFromSupabase &&
          !isNewEntryOpen &&
          !isSettingsOpen &&
          !isProfileModalOpen &&
          !isFeedbackModalOpen &&
          !isSyncModalOpen &&
          !isInstallModalOpen &&
          !isHelpOpen &&
          !isResetModalOpen &&
          !isCloseMonthModalOpen &&
          !isRoadmapModalOpen &&
          !isSupabaseModalOpen &&
          !isAnnouncementsAdminOpen
        }
        theme={theme}
      />
    </div>
  );
};
