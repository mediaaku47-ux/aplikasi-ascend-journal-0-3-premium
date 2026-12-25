import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { UserProfile } from '../../types';
import { 
  User as UserIcon, 
  Smartphone, 
  Save,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Star,
  ShieldAlert,
  Quote
} from 'lucide-react';
import { MONTH_NAMES_ID, getDaysInMonth, getYearOptions } from '../../utils/dateUtils';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { AppLogo } from '../AppLogo';
import { AccordionSection } from '../AccordionSection';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { SecurityAuditModal } from '../SecurityAuditModal';
import { BlockedNotificationGuideModal } from '../BlockedNotificationGuideModal';
import { checkIsAdminUser } from '../../utils/admin';
import { 
  getNotificationPermissionStatus, 
  requestNotificationPermission, 
  getNotificationSettings, 
  saveNotificationSettings, 
  sendTestNotification,
  isWebNotificationSupported,
  isIOSNotStandalone,
  setDismissedPermissionPrompt,
  subscribeToWebPush,
  NOTIFICATION_BLOCKED_GUIDE_MESSAGE,
  DeviceNotificationSettings 
} from '../../utils/notifications';

interface SettingsViewProps {
  userProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onOpenResetModal: () => void;
  onExportData: () => void;
  onExportPDF: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenSync?: () => void;
  onReplaySplash?: () => void;
  onSimulateReminder?: () => void;
  currentUser?: SupabaseUser | null;
  onOpenSupabaseModal?: () => void;
  isSupabaseConfigured?: boolean;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  onOpenHelp?: () => void;
  onOpenFeedback?: () => void;
  onNavigateToDashboard?: () => void;
  onShowToast?: (msg: string) => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: (silent?: boolean) => void;
}

const DEFAULT_HERO_SUBTITLE = 'Bangun kebiasaan dan capai tujuan.';
const MAX_SUBTITLE_WORDS = 10;
const LEGACY_DEFAULT_SUBTITLES = new Set([
  'Kelola agenda, kebiasaan, dan keuangan Anda hari ini.',
  'Ayo lebih produktif lagi.',
  'Ayo lebih produktif lagi hari ini.',
  'Fokus hari ini: atur agenda & tuntaskan target harian Anda.',
  'Fokus hari ini: jaga konsistensi rutinitas & streak kebiasaan Anda.',
  'Fokus hari ini: pantau pemasukan, pengeluaran, dan target tabungan.',
]);

const resolveInitialHeroSubtitle = (raw?: string): string => {
  const trimmed = raw?.trim() || '';
  if (!trimmed || LEGACY_DEFAULT_SUBTITLES.has(trimmed)) {
    return DEFAULT_HERO_SUBTITLE;
  }
  return trimmed;
};

const countWords = (text: string): number => {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
};

const limitToMaxWords = (text: string, maxWords = MAX_SUBTITLE_WORDS): string => {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const words = trimmed.split(/\s+/);
  if (words.length <= maxWords) return text;
  return words.slice(0, maxWords).join(' ');
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  userProfile,
  onUpdateProfile,
  onExportData,
  onExportPDF,
  onImportData,
  onOpenSync,
  onReplaySplash,
  onSimulateReminder,
  currentUser,
  onOpenSupabaseModal,
  isSupabaseConfigured = false,
  onLogout,
  onOpenProfile,
  onOpenHelp,
  onOpenFeedback,
  onNavigateToDashboard,
  onShowToast,
  theme = 'light',
  onToggleTheme,
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  // Sistem Accordion: Semua bagian dalam keadaan TERLIPAT saat halaman dibuka (null)
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleSection = (id: string) => setOpenSection((prev) => (prev === id ? null : id));

  const [draftTheme, setDraftTheme] = useState<'dark' | 'light'>(theme);
  const draftIsLight = draftTheme === 'light';
  const [name, setName] = useState(userProfile.name);
  const [greetingSubtitle, setGreetingSubtitle] = useState(() =>
    limitToMaxWords(resolveInitialHeroSubtitle(userProfile.greetingSubtitle))
  );
  const [subtitleWordLimitError, setSubtitleWordLimitError] = useState(false);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(userProfile.monthIndex ?? 2);
  const [selectedYear, setSelectedYear] = useState(userProfile.year || 2026);
  const [currencySymbol, setCurrencySymbol] = useState(userProfile.currencySymbol);
  const [streakDays] = useState(userProfile.streakDays);
  const [showShortcutInfo, setShowShortcutInfo] = useState(false);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ key: number; message: string } | null>(null);
  const saveFeedbackTimerRef = useRef<number | null>(null);
  const { isInstallable, install } = usePWAInstall();

  // Preferensi Notifikasi & Izin Resmi Perangkat (disimpan hanya saat tombol Simpan ditekan)
  const [savedNotifSettings, setSavedNotifSettings] = useState<DeviceNotificationSettings>(() =>
    getNotificationSettings()
  );
  const [notifSettings, setNotifSettings] = useState<DeviceNotificationSettings>(() =>
    getNotificationSettings()
  );
  const savedNotifRef = useRef<DeviceNotificationSettings>(savedNotifSettings);
  savedNotifRef.current = savedNotifSettings;

  const [permissionStatus, setPermissionStatus] = useState(getNotificationPermissionStatus());
  const [isTestingNotif, setIsTestingNotif] = useState(false);
  const [isRequestingDevicePerm, setIsRequestingDevicePerm] = useState(false);
  const [showBlockedNotifModal, setShowBlockedNotifModal] = useState(false);
  const [devicePermFeedback, setDevicePermFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (saveFeedbackTimerRef.current !== null) {
        window.clearTimeout(saveFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setDraftTheme(theme);
  }, [theme]);

  useEffect(() => {
    setName(userProfile.name);
    setSelectedMonthIdx(userProfile.monthIndex ?? 2);
    setSelectedYear(userProfile.year || 2026);
    setCurrencySymbol(userProfile.currencySymbol);
  }, [userProfile.name, userProfile.monthIndex, userProfile.year, userProfile.currencySymbol]);

  useEffect(() => {
    const syncState = () => {
      const latest = getNotificationSettings();
      const prevSaved = savedNotifRef.current;
      setPermissionStatus(getNotificationPermissionStatus());
      setSavedNotifSettings(latest);
      setNotifSettings((prevDraft) => {
        const prevDraftAgenda = prevDraft.agendaReminders || prevDraft.agendaPreCutoffReminder;
        const prevSavedAgenda = prevSaved.agendaReminders || prevSaved.agendaPreCutoffReminder;
        const prevDraftCal = prevDraft.enabled && prevDraft.calendarReminders !== false;
        const prevSavedCal = prevSaved.enabled && prevSaved.calendarReminders !== false;
        const prevDraftHabit = prevDraft.enabled && prevDraft.habitReminders === true;
        const prevSavedHabit = prevSaved.enabled && prevSaved.habitReminders === true;
        const hasPendingToggle =
          prevDraftAgenda !== prevSavedAgenda ||
          prevDraftCal !== prevSavedCal ||
          prevDraftHabit !== prevSavedHabit;
        return hasPendingToggle ? prevDraft : latest;
      });
    };
    syncState();
    window.addEventListener('focus', syncState);
    window.addEventListener('ascend-notification-settings-updated', syncState);
    return () => {
      window.removeEventListener('focus', syncState);
      window.removeEventListener('ascend-notification-settings-updated', syncState);
    };
  }, []);

  useEffect(() => {
    setGreetingSubtitle(limitToMaxWords(resolveInitialHeroSubtitle(userProfile.greetingSubtitle)));
    setSubtitleWordLimitError(false);
  }, [userProfile.greetingSubtitle]);

  const handleGreetingSubtitleChange = (nextValue: string) => {
    const nextWords = countWords(nextValue);
    if (nextWords > MAX_SUBTITLE_WORDS) {
      setSubtitleWordLimitError(true);
      const currentWords = countWords(greetingSubtitle);
      // Jika sudah 10 kata dan pengguna mencoba mengetik kata ke-11, tahan input tetap di 10 kata.
      // Jika hasil tempel (paste) > 10 kata dari teks sebelumnya yang < 10 kata, pangkas ke 10 kata pertama.
      if (currentWords >= MAX_SUBTITLE_WORDS && nextValue.length - greetingSubtitle.length <= 2) {
        return;
      }
      setGreetingSubtitle(limitToMaxWords(nextValue, MAX_SUBTITLE_WORDS));
      return;
    }

    setSubtitleWordLimitError(false);
    setGreetingSubtitle(nextValue);
  };

  const isAgendaNotifActive = notifSettings.agendaReminders || notifSettings.agendaPreCutoffReminder;
  const isCalendarNotifActive = notifSettings.enabled && notifSettings.calendarReminders !== false;
  const isHabitNotifActive = notifSettings.enabled && notifSettings.habitReminders === true;

  const ensureBrowserPermissionOnToggle = async (enabling: boolean) => {
    if (!enabling) return;
    if (getNotificationPermissionStatus() === 'default') {
      const res = await requestNotificationPermission();
      setPermissionStatus(getNotificationPermissionStatus());
      if (res === 'denied') {
        setNotifFeedback('Izin notifikasi ditolak browser. Buka setelan situs peramban untuk mengizinkan.');
        setTimeout(() => setNotifFeedback(null), 4000);
      }
    }
  };

  const handleToggleAgendaNotification = () => {
    const nextVal = !isAgendaNotifActive;
    setNotifSettings((prev) => ({
      ...prev,
      agendaReminders: nextVal,
      agendaPreCutoffReminder: nextVal,
    }));
  };

  const handleToggleCalendarNotification = () => {
    const nextVal = !isCalendarNotifActive;
    setNotifSettings((prev) => ({
      ...prev,
      enabled: nextVal ? true : prev.enabled,
      calendarReminders: nextVal,
    }));
  };

  const handleToggleHabitNotification = () => {
    const nextVal = !isHabitNotifActive;
    setNotifSettings((prev) => ({
      ...prev,
      enabled: nextVal ? true : prev.enabled,
      habitReminders: nextVal,
    }));
  };

  const handleRequestPermission = async () => {
    if (isRequestingDevicePerm) return;
    if (!isWebNotificationSupported()) {
      const msg = isIOSNotStandalone()
        ? 'Tambahkan aplikasi ke Layar Utama untuk mengaktifkan notifikasi.'
        : 'Browser atau perangkat ini belum mendukung notifikasi.';
      setDevicePermFeedback({ type: 'warning', text: msg });
      setNotifFeedback(msg);
      setTimeout(() => setNotifFeedback(null), 5000);
      return;
    }

    const currentPerm = getNotificationPermissionStatus();
    if (currentPerm === 'denied') {
      setPermissionStatus('denied');
      setDevicePermFeedback({
        type: 'error',
        text: 'Izin diblokir browser. Ubah ke Izinkan melalui Setelan Situs.',
      });
      setNotifFeedback(NOTIFICATION_BLOCKED_GUIDE_MESSAGE);
      setShowBlockedNotifModal(true);
      return;
    }

    setIsRequestingDevicePerm(true);
    setNotifFeedback(null);
    setDevicePermFeedback(null);
    try {
      const res = await Notification.requestPermission().catch(() =>
        getNotificationPermissionStatus()
      );
      const latestPerm = getNotificationPermissionStatus();
      setPermissionStatus(latestPerm);

      if (res === 'granted' || latestPerm === 'granted') {
        const current = getNotificationSettings();
        const saved = saveNotificationSettings({
          ...current,
          enabled: true,
          calendarReminders: true,
          agendaReminders: true,
          agendaPreCutoffReminder: true,
        });
        setSavedNotifSettings(saved);
        setNotifSettings(saved);
        setDismissedPermissionPrompt(false);

        const pushRes = await subscribeToWebPush({ requestPermission: false });
        if (userProfile.reminderEnabled !== true || userProfile.notificationPermission !== 'granted') {
          onUpdateProfile({
            ...userProfile,
            reminderEnabled: true,
            notificationPermission: 'granted',
          });
        }
        const successMsg =
          pushRes.ok && pushRes.action === 'updated'
            ? 'Langganan notifikasi perangkat berhasil diperbarui.'
            : 'Izin notifikasi perangkat berhasil diaktifkan.';
        setDevicePermFeedback({
          type: pushRes.ok ? 'success' : 'warning',
          text: successMsg,
        });
        setNotifFeedback(successMsg);
        setTimeout(() => setNotifFeedback(null), 4500);
      } else if (res === 'denied' || latestPerm === 'denied') {
        setDevicePermFeedback({
          type: 'error',
          text: 'Izin diblokir browser. Ubah ke Izinkan melalui Setelan Situs.',
        });
        setNotifFeedback(NOTIFICATION_BLOCKED_GUIDE_MESSAGE);
        setShowBlockedNotifModal(true);
      } else {
        const defaultMsg =
          'Permintaan izin ditutup. Klik tombol ini kembali kapan saja.';
        setDevicePermFeedback({ type: 'warning', text: defaultMsg });
        setNotifFeedback(defaultMsg);
        setTimeout(() => setNotifFeedback(null), 4500);
      }
    } catch {
      const latestPerm = getNotificationPermissionStatus();
      setPermissionStatus(latestPerm);
      if (latestPerm === 'denied') {
        setDevicePermFeedback({
          type: 'error',
          text: 'Izin diblokir browser. Ubah ke Izinkan melalui Setelan Situs.',
        });
        setNotifFeedback(NOTIFICATION_BLOCKED_GUIDE_MESSAGE);
        setShowBlockedNotifModal(true);
      }
    } finally {
      setIsRequestingDevicePerm(false);
    }
  };

  const handleTestDeviceNotification = async () => {
    if (!isWebNotificationSupported()) {
      setNotifFeedback(
        isIOSNotStandalone()
          ? 'Tambahkan aplikasi ke Layar Utama iPhone/iPad agar notifikasi bisa dikirim.'
          : 'Browser ini belum mendukung Web Notification.'
      );
      setTimeout(() => setNotifFeedback(null), 5000);
      return;
    }

    setIsTestingNotif(true);
    setNotifFeedback(null);
    try {
      const ok = await sendTestNotification();
      const latestPerm = getNotificationPermissionStatus();
      setPermissionStatus(latestPerm);
      setNotifSettings(getNotificationSettings());
      if (ok) {
        setNotifFeedback('Notifikasi uji coba berhasil dikirim ke HP / Laptop Anda!');
      } else if (latestPerm === 'denied') {
        setNotifFeedback('Izin notifikasi diblokir browser. Buka Setelan Situs di browser Anda untuk mengizinkan.');
      } else {
        setNotifFeedback('Gagal mengirim notifikasi. Pastikan izin notifikasi perangkat telah disetujui.');
      }
    } catch (err: any) {
      setNotifFeedback(err?.message || 'Gagal mengirim notifikasi.');
    } finally {
      setIsTestingNotif(false);
      setTimeout(() => setNotifFeedback(null), 4500);
    }
  };

  const isAdmin = checkIsAdminUser(currentUser, userProfile);

  const committedName = (userProfile.name || '').trim();
  const committedSubtitle =
    limitToMaxWords(resolveInitialHeroSubtitle(userProfile.greetingSubtitle), MAX_SUBTITLE_WORDS).trim() ||
    DEFAULT_HERO_SUBTITLE;
  const committedMonthIdx = userProfile.monthIndex ?? 2;
  const committedYear = userProfile.year || 2026;
  const committedCurrency = userProfile.currencySymbol;

  const committedAgendaNotif =
    savedNotifSettings.agendaReminders || savedNotifSettings.agendaPreCutoffReminder;
  const committedCalendarNotif =
    savedNotifSettings.enabled && savedNotifSettings.calendarReminders !== false;
  const committedHabitNotif =
    savedNotifSettings.enabled && savedNotifSettings.habitReminders === true;

  const nextNormalizedName = name.trim();
  const nextNormalizedSubtitle =
    limitToMaxWords(greetingSubtitle, MAX_SUBTITLE_WORDS).trim() || DEFAULT_HERO_SUBTITLE;

  const hasThemeChange = draftTheme !== theme;
  const hasNameChange = nextNormalizedName !== committedName && (nextNormalizedName.length > 0 || committedName.length === 0);
  const hasSubtitleChange = nextNormalizedSubtitle !== committedSubtitle;
  const hasPeriodChange = selectedMonthIdx !== committedMonthIdx || selectedYear !== committedYear;
  const hasCurrencyChange = currencySymbol !== committedCurrency;
  const hasNotifChanges =
    isAgendaNotifActive !== committedAgendaNotif ||
    isCalendarNotifActive !== committedCalendarNotif ||
    isHabitNotifActive !== committedHabitNotif;

  const hasProfileOrPeriodChanges =
    hasNameChange || hasSubtitleChange || hasPeriodChange || hasCurrencyChange;

  const isNameInvalid = committedName.length > 0 && nextNormalizedName.length === 0;
  const hasChanges =
    !isNameInvalid &&
    (hasThemeChange || hasProfileOrPeriodChanges || hasNotifChanges);

  const showSaveFeedbackToast = (message: string) => {
    setSaveFeedback({ key: Date.now(), message });
    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
    }
    saveFeedbackTimerRef.current = window.setTimeout(() => {
      setSaveFeedback(null);
    }, 3000);
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!hasChanges) return;

    if (hasThemeChange && onToggleTheme) {
      onToggleTheme(true);
    }

    if (hasNotifChanges) {
      const savedNotif = saveNotificationSettings({
        ...getNotificationSettings(),
        enabled: notifSettings.enabled,
        agendaReminders: notifSettings.agendaReminders,
        agendaPreCutoffReminder: notifSettings.agendaPreCutoffReminder,
        calendarReminders: notifSettings.calendarReminders,
        habitReminders: notifSettings.habitReminders,
      });
      setSavedNotifSettings(savedNotif);
      setNotifSettings(savedNotif);

      const enablingCalendarOrHabit =
        (isCalendarNotifActive && !committedCalendarNotif) ||
        (isHabitNotifActive && !committedHabitNotif);
      if (enablingCalendarOrHabit) {
        void ensureBrowserPermissionOnToggle(true);
      }
    }

    if (hasProfileOrPeriodChanges) {
      const daysInM = getDaysInMonth(selectedYear, selectedMonthIdx);
      const mName = `${MONTH_NAMES_ID[selectedMonthIdx]} ${selectedYear}`;
      const cleanName = nextNormalizedName || userProfile.name || 'Pengguna';

      setName(cleanName);
      setGreetingSubtitle(nextNormalizedSubtitle);
      setSubtitleWordLimitError(false);

      onUpdateProfile({
        ...userProfile,
        name: cleanName,
        greetingTitle: `Selamat Datang, ${cleanName}`,
        greetingSubtitle: nextNormalizedSubtitle,
        monthIndex: selectedMonthIdx,
        year: selectedYear,
        monthName: mName,
        totalDaysInMonth: daysInM,
        currencySymbol,
        streakDays: Number(streakDays) || 0,
      });
    }

    showSaveFeedbackToast('Pengaturan berhasil disimpan!');
  };

  let riseStep = 0;
  const nextRiseClass = () =>
    prefersReducedMotion ? '' : `dashboard-rise-item dashboard-rise-${Math.min(riseStep++, 6)}`;

  return (
    <div className={`w-full min-h-[calc(100dvh-80px)] pb-[calc(96px+env(safe-area-inset-bottom,0px))] md:pb-16 ${
      isLight ? 'bg-slate-50/60 text-slate-800' : 'bg-[#080E21] text-slate-100'
    }`}>
      {/* 1. HEADER ATAS (KONSISTEN DENGAN GAYA BERANDA: MELENGKUNG + OVERLAY) */}
      <div className={`relative z-0 overflow-hidden mx-0 -mt-6 pt-[calc(24px+14px)] pb-3.5 md:-mt-[22px] md:pt-[calc(22px+16px)] md:pb-4 px-4 sm:px-6 rounded-none border-b transition-colors duration-200 text-white ${
        isLight
          ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_10px_26px_-10px_rgba(3,45,34,0.45)]'
          : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_10px_26px_-10px_rgba(0,0,0,0.7)]'
      }`}>
        <div className="relative z-10 max-w-2xl mx-auto text-center">
          <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
            {isAdmin ? 'Pengaturan Admin' : 'Pengaturan Pengguna'}
          </h1>
        </div>
      </div>

      {/* 2. DAFTAR KARTU PENGATURAN (MODEL KARTU RINGKAS, MAX-W-2XL) */}
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-3.5 pb-6">
        <form onSubmit={handleSave} className="space-y-2.5 sm:space-y-3">
          {/* 1. TEMA TAMPILAN APLIKASI */}
          <AccordionSection
            id="theme"
            isOpen={openSection === 'theme'}
            onToggle={() => toggleSection('theme')}
            title="Tema Tampilan Aplikasi"
            className={nextRiseClass()}
            badge={
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                draftIsLight
                  ? 'bg-amber-100 text-amber-700 border-amber-300'
                  : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
              }`}>
                {draftIsLight ? 'Mode Terang' : 'Mode Gelap'}
              </span>
            }
            isLight={isLight}
          >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDraftTheme('dark')}
              className={`p-4 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer ${
                !draftIsLight
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-md ring-1 ring-indigo-500/25'
                    : 'bg-indigo-500/25 border-indigo-400 text-white shadow-md'
                  : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                    : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center shrink-0">
                <Moon className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold">Mode Gelap</div>
                <div className="text-[10px] opacity-70">Standar malam hari & hemat baterai</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDraftTheme('light')}
              className={`p-4 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer ${
                draftIsLight
                  ? isLight
                    ? 'bg-amber-500/20 border-amber-400 text-slate-900 shadow-md font-bold'
                    : 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-md font-bold'
                  : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                    : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
                <Sun className="w-5 h-5 text-amber-500" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold">Mode Terang</div>
                <div className="text-[10px] opacity-70">Kenyamanan siang hari</div>
              </div>
            </button>
          </div>
        </AccordionSection>

        {/* 2. PREFERENSI PERSONAL & JURNAL */}
        <AccordionSection
          id="preferences"
          isOpen={openSection === 'preferences'}
          onToggle={() => toggleSection('preferences')}
          title="Preferensi Personal & Jurnal"
          className={nextRiseClass()}
          isLight={isLight}
        >
          <div className="space-y-4">
            {/* Nama Pengguna */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-white/70'}`}>
                Nama Panggilan / Display Name
              </label>
              <div className="relative">
                <UserIcon className={`w-4 h-4 absolute left-3.5 top-3.5 ${isLight ? 'text-slate-400' : 'text-white/40'}`} />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama Anda"
                  className={`w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl outline-hidden transition-all border ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white'
                      : 'bg-black/30 border-white/15 text-white placeholder-white/30 focus:border-indigo-400 focus:bg-white/5'
                  }`}
                />
              </div>
            </div>

            {/* Teks Motivasi / Subjudul Beranda */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="settings-greeting-subtitle"
                  className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-white/70'}`}
                >
                  Teks Motivasi Beranda
                </label>
                <span
                  className={`text-[11px] font-semibold ${
                    subtitleWordLimitError
                      ? isLight
                        ? 'text-rose-600'
                        : 'text-rose-400'
                      : isLight
                        ? 'text-slate-500'
                        : 'text-white/50'
                  }`}
                >
                  {countWords(greetingSubtitle)}/{MAX_SUBTITLE_WORDS} kata
                </span>
              </div>
              <div className="relative">
                <Quote className={`w-4 h-4 absolute left-3.5 top-3.5 ${isLight ? 'text-slate-400' : 'text-white/40'}`} />
                <input
                  id="settings-greeting-subtitle"
                  type="text"
                  value={greetingSubtitle}
                  onChange={(e) => handleGreetingSubtitleChange(e.target.value)}
                  placeholder={DEFAULT_HERO_SUBTITLE}
                  aria-invalid={subtitleWordLimitError}
                  className={`w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl outline-hidden transition-all border ${
                    subtitleWordLimitError
                      ? isLight
                        ? 'bg-rose-50/70 border-rose-500 text-slate-900 placeholder-slate-400 focus:border-rose-600'
                        : 'bg-rose-950/20 border-rose-500 text-white placeholder-white/30 focus:border-rose-400'
                      : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white'
                        : 'bg-black/30 border-white/15 text-white placeholder-white/30 focus:border-indigo-400 focus:bg-white/5'
                  }`}
                />
              </div>
              {subtitleWordLimitError ? (
                <p
                  role="alert"
                  className={`text-[11px] mt-1 font-semibold ${
                    isLight ? 'text-rose-600' : 'text-rose-400'
                  }`}
                >
                  Kata tidak boleh lebih dari 10 kata.
                </p>
              ) : (
                <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                  Ditampilkan di bawah nama Anda pada halaman Beranda (maks. 10 kata).
                </p>
              )}
            </div>

            {/* Mata Uang Jurnal */}
            <div className="pt-1">
              <label className={`block text-xs font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-white/70'}`}>
                Mata Uang Jurnal
              </label>
              <select
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className={`w-full text-sm px-3.5 py-2.5 rounded-xl outline-hidden cursor-pointer border ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-500'
                    : 'bg-[#141829] border-white/15 text-white focus:border-indigo-400'
                }`}
              >
                <option value="Rp">Rp (IDR - Rupiah)</option>
                <option value="$">$ (USD - Dolar)</option>
                <option value="€">€ (EUR - Euro)</option>
                <option value="£">£ (GBP - Pound)</option>
                <option value="¥">¥ (JPY - Yen)</option>
              </select>
            </div>
          </div>
        </AccordionSection>

        {/* 3. NAVIGASI PERIODE JURNAL */}
        <AccordionSection
          id="period"
          isOpen={openSection === 'period'}
          onToggle={() => toggleSection('period')}
          title="Navigasi Periode Jurnal"
          className={nextRiseClass()}
          badge={
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
              isLight ? 'bg-teal-100 text-teal-800 border-teal-300' : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
            }`}>
              {MONTH_NAMES_ID[selectedMonthIdx]} {selectedYear}
            </span>
          }
          isLight={isLight}
        >
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.025] border-white/10'
            }`}>
              <div>
                <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Pilih Bulan & Tahun Jurnal</h4>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-white/50'}`}>Pindah periode jurnal untuk melihat data bulan lainnya</p>
              </div>

              {/* Pemilih Tanggal & Bulan */}
              <div className="flex items-center gap-2">
                <div className={`flex items-center gap-1.5 rounded-xl p-1 shadow-inner ${
                  isLight ? 'bg-white border border-slate-200 shadow-xs' : 'bg-[#0B1522] border border-slate-700/60'
                }`}>
                  <button 
                    type="button"
                    onClick={() => {
                      setSelectedMonthIdx((prev) => {
                        if (prev === 0) {
                          setSelectedYear((y) => y - 1);
                          return 11;
                        }
                        return prev - 1;
                      });
                    }}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isLight 
                        ? 'hover:bg-slate-100 text-slate-700' 
                        : 'hover:bg-white/10 text-slate-200'
                    }`}
                    title="Bulan Sebelumnya"
                    aria-label="Bulan Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <span className={`text-xs font-bold px-2 min-w-[90px] text-center ${
                    isLight ? 'text-slate-800' : 'text-white'
                  }`}>
                    {MONTH_NAMES_ID[selectedMonthIdx]}
                  </span>

                  <button 
                    type="button"
                    onClick={() => {
                      setSelectedMonthIdx((prev) => {
                        if (prev === 11) {
                          setSelectedYear((y) => y + 1);
                          return 0;
                        }
                        return prev + 1;
                      });
                    }}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isLight 
                        ? 'hover:bg-slate-100 text-slate-700' 
                        : 'hover:bg-white/10 text-slate-200'
                    }`}
                    title="Bulan Berikutnya"
                    aria-label="Bulan Berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Tombol Hari Ini */}
                <button 
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setSelectedMonthIdx(now.getMonth());
                    setSelectedYear(now.getFullYear());
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 border ${
                    isLight
                      ? 'text-teal-800 bg-teal-50 hover:bg-teal-100 border-teal-300'
                      : 'text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/30 hover:text-white'
                  }`}
                  title="Setel ke Hari & Bulan Ini"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isLight ? 'text-teal-600' : 'text-sky-400'}`} />
                  <span>Hari Ini</span>
                </button>
              </div>
            </div>

            {/* Grid 12 Bulan Cepat */}
            <div>
              <label className={`block text-xs font-semibold mb-2 ${isLight ? 'text-slate-700' : 'text-white/70'}`}>
                Pilih Bulan Cepat
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {MONTH_NAMES_ID.map((monthName, idx) => (
                  <button
                    key={monthName}
                    type="button"
                    onClick={() => setSelectedMonthIdx(idx)}
                    className={`py-2 px-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                      selectedMonthIdx === idx
                        ? 'bg-teal-500 text-slate-950 font-bold border-teal-400 shadow-sm'
                        : isLight
                          ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/80'
                    }`}
                  >
                    {monthName.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            {/* Pemilih Tahun */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-white/70'}`}>
                Tahun Jurnal
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className={`w-full text-sm px-3.5 py-2.5 rounded-xl outline-hidden cursor-pointer border ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-500'
                    : 'bg-[#141829] border-white/15 text-white focus:border-indigo-400'
                }`}
              >
                {getYearOptions(userProfile.year || 2026).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </AccordionSection>

        {/* 4. LOGO & PINTASAN LAYAR (PWA) */}
        <AccordionSection
          id="pwa"
          isOpen={openSection === 'pwa'}
          onToggle={() => toggleSection('pwa')}
          title="Logo & Pintasan Layar (PWA)"
          className={nextRiseClass()}
          badge={
            <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
              isLight
                ? 'text-sky-700 bg-sky-100 border-sky-300'
                : 'text-sky-300 bg-sky-500/15 border-sky-500/30'
            }`}>
              HD
            </span>
          }
          isLight={isLight}
        >
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AppLogo size="lg" theme={theme} />
                <div>
                  <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Ascend Journal PWA
                  </h4>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                    Akses instan dari layar utama.
                  </p>
                </div>
              </div>
              
              {isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="w-full sm:w-auto text-xs font-bold px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-700/30 transition-all cursor-pointer"
                >
                  Pasang Sekarang
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowShortcutInfo(!showShortcutInfo)}
                  className={`w-full sm:w-auto text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-emerald-800 border-slate-300'
                      : 'bg-white/10 hover:bg-white/15 text-emerald-300 border-white/10'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{showShortcutInfo ? 'Sembunyikan' : 'Petunjuk Pemasangan'}</span>
                </button>
              )}
            </div>

            {showShortcutInfo && (
              <div className={`p-3 rounded-xl border text-xs ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-black/40 border-white/10 text-white/80'
              }`}>
                <p className={`font-medium leading-relaxed ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                  Buka menu browser (titik tiga ⋮ atau Bagikan), lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
                </p>
              </div>
            )}
          </div>
        </AccordionSection>

        {/* 5. NOTIFIKASI & PENGINGAT PERANGKAT */}
        <AccordionSection
          id="reminder"
          isOpen={openSection === 'reminder'}
          onToggle={() => toggleSection('reminder')}
          title="Notifikasi & Pengingat Perangkat"
          className={nextRiseClass()}
          badge={
            <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold ${
              permissionStatus === 'granted'
                ? (isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300')
                : permissionStatus === 'denied'
                ? (isLight ? 'bg-rose-100 border-rose-300 text-rose-800' : 'bg-rose-500/20 border-rose-500/30 text-rose-300')
                : (isLight ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-amber-500/20 border-amber-500/30 text-amber-300')
            }`}>
              {permissionStatus === 'granted' ? 'Izin Aktif' : permissionStatus === 'denied' ? 'Izin Diblokir' : 'Izin Belum Diberikan'}
            </span>
          }
          isLight={isLight}
        >
          <div className="space-y-4">
            {/* Status Izin & Akses Cepat Izin Notifikasi Perangkat */}
            <div
              className={`p-4 rounded-2xl border text-xs flex flex-col gap-3 ${
                permissionStatus === 'granted'
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  : permissionStatus === 'denied'
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                  : isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-sm">
                    {permissionStatus === 'granted'
                      ? 'Izin Notifikasi Perangkat Aktif'
                      : 'Izin Notifikasi Resmi Browser / HP'}
                  </h4>
                  <p className="mt-0.5 opacity-90">
                    {permissionStatus === 'granted'
                      ? 'Notifikasi dan pengingat perangkat telah aktif.'
                      : permissionStatus === 'denied'
                      ? 'Notifikasi diblokir. Aktifkan melalui ikon gembok di bilah URL.'
                      : 'Aktifkan izin notifikasi untuk menerima pengingat tepat waktu.'}
                  </p>
                </div>
                <button
                  id="btn-settings-device-notif-permission"
                  type="button"
                  disabled={isRequestingDevicePerm}
                  onClick={handleRequestPermission}
                  className={`px-4 py-2 rounded-xl font-bold text-xs shrink-0 transition-colors cursor-pointer shadow-xs disabled:opacity-60 whitespace-nowrap ${
                    permissionStatus === 'granted'
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  }`}
                >
                  {isRequestingDevicePerm ? 'Memproses...' : 'Izin Notifikasi Perangkat'}
                </button>
              </div>

              {devicePermFeedback && (
                <p
                  role="status"
                  className={`text-xs font-semibold pt-2 border-t leading-relaxed ${
                    devicePermFeedback.type === 'success'
                      ? isLight
                        ? 'border-emerald-200 text-emerald-800'
                        : 'border-emerald-500/25 text-emerald-300'
                      : devicePermFeedback.type === 'error'
                      ? isLight
                        ? 'border-rose-200 text-rose-800'
                        : 'border-rose-500/25 text-rose-200'
                      : isLight
                      ? 'border-amber-200 text-amber-900'
                      : 'border-amber-500/25 text-amber-200'
                  }`}
                >
                  {devicePermFeedback.text}
                </p>
              )}
            </div>

            {/* SAKELAR PENGINGAT AGENDA HARIAN (KHUSUS DALAM APP) */}
            <div className={`flex items-center justify-between gap-3 py-3 border-b ${
              isLight ? 'border-slate-100' : 'border-white/5'
            }`}>
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Pengingat Agenda &amp; Sebelum 22.00 (Khusus Dalam App)
                  </h4>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    isAgendaNotifActive
                      ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30'
                      : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                  }`}>
                    {isAgendaNotifActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleAgendaNotification}
                aria-label="Aktifkan pengingat agenda harian dalam aplikasi"
                className={`w-12 h-6 min-w-[48px] max-w-[48px] shrink-0 rounded-full transition-colors relative cursor-pointer focus:outline-none ${
                  isAgendaNotifActive ? 'bg-teal-500' : (isLight ? 'bg-slate-300' : 'bg-white/20')
                }`}
              >
                <span className={`w-5 h-5 rounded-full bg-white shadow-sm absolute top-0.5 left-0.5 transition-transform duration-200 ${
                  isAgendaNotifActive ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </div>

            {/* SAKELAR PENGINGAT AGENDA KALENDER (1 JAM SEBELUM JAM MULAI) */}
            <div className={`flex items-center justify-between gap-3 py-3 border-b ${
              isLight ? 'border-slate-100' : 'border-white/5'
            }`}>
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Pengingat Agenda Kalender (1 Jam Sebelum Mulai)
                  </h4>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    isCalendarNotifActive
                      ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30'
                      : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                  }`}>
                    {isCalendarNotifActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleCalendarNotification}
                aria-label="Aktifkan pengingat agenda kalender 1 jam sebelum dimulai"
                className={`w-12 h-6 min-w-[48px] max-w-[48px] shrink-0 rounded-full transition-colors relative cursor-pointer focus:outline-none ${
                  isCalendarNotifActive ? 'bg-teal-500' : (isLight ? 'bg-slate-300' : 'bg-white/20')
                }`}
              >
                <span className={`w-5 h-5 rounded-full bg-white shadow-sm absolute top-0.5 left-0.5 transition-transform duration-200 ${
                  isCalendarNotifActive ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </div>

            {/* SAKELAR PENGINGAT KEBIASAAN */}
            <div className={`flex items-center justify-between gap-3 py-3 border-b ${
              isLight ? 'border-slate-100' : 'border-white/5'
            }`}>
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex items-center gap-2">
                  <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Pengingat Kebiasaan &amp; Streak
                  </h4>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    isHabitNotifActive
                      ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30'
                      : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                  }`}>
                    {isHabitNotifActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleHabitNotification}
                aria-label="Aktifkan pengingat kebiasaan"
                className={`w-12 h-6 min-w-[48px] max-w-[48px] shrink-0 rounded-full transition-colors relative cursor-pointer focus:outline-none ${
                  isHabitNotifActive ? 'bg-teal-500' : (isLight ? 'bg-slate-300' : 'bg-white/20')
                }`}
              >
                <span className={`w-5 h-5 rounded-full bg-white shadow-sm absolute top-0.5 left-0.5 transition-transform duration-200 ${
                  isHabitNotifActive ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </div>

            {/* Tombol Uji Notifikasi & Status Feedback */}
            <div className="pt-2 flex flex-col gap-3">
              {notifFeedback && (
                <p className={`text-xs font-semibold ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                  {notifFeedback}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleTestDeviceNotification}
                  disabled={isTestingNotif}
                  className={`w-full sm:w-auto text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                      : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                  }`}
                >
                  {isTestingNotif ? 'Mengirim Uji Coba...' : 'Uji Notifikasi Perangkat'}
                </button>
              </div>
            </div>
          </div>
        </AccordionSection>

        {/* BINTANG & SARAN PENGALAMAN */}
        {onOpenFeedback && (
          <AccordionSection
            id="feedback"
            isOpen={openSection === 'feedback'}
            onToggle={() => toggleSection('feedback')}
            title="Bintang & Saran Pengalaman"
            className={nextRiseClass()}
            badge={
              userProfile.feedback?.rating ? (
                <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold ${
                  isLight ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-amber-500/20 border-amber-500/30 text-amber-300'
                }`}>
                  {userProfile.feedback.rating} / 5 Bintang
                </span>
              ) : undefined
            }
            isLight={isLight}
          >
            <div className="space-y-3 pt-1">
              <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
                {userProfile.feedback?.submittedAt
                  ? 'Terima kasih telah memberikan penilaian. Anda dapat memperbarui bintang atau saran pengalaman kapan saja di sini.'
                  : 'Bagikan penilaian bintang dan saran Anda untuk membantu meningkatkan kualitas Ascend Journal.'}
              </p>
              <button
                type="button"
                onClick={onOpenFeedback}
                className={`w-full text-xs p-3.5 rounded-2xl flex items-center justify-center gap-2 font-semibold cursor-pointer border transition-all ${
                  isLight
                    ? 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200'
                    : 'text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30'
                }`}
              >
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>
                  {userProfile.feedback?.submittedAt ? 'Ubah Bintang & Saran Pengalaman' : 'Beri Bintang & Saran Pengalaman'}
                </span>
              </button>
            </div>
          </AccordionSection>
        )}

        {/* PEMBERITAHUAN KEAMANAN KHUSUS */}
        <AccordionSection
          id="security-notice"
          isOpen={openSection === 'security-notice'}
          onToggle={() => toggleSection('security-notice')}
          icon={<ShieldAlert className="w-4 h-4" />}
          iconColorClass={isLight ? 'bg-red-100 text-red-600' : 'bg-red-500/20 text-red-400'}
          title="Pemberitahuan Keamanan"
          className={nextRiseClass()}
          badge={
            <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold ${
              isLight ? 'bg-red-100 border-red-300 text-red-700' : 'bg-red-500/20 border-red-500/35 text-red-300'
            }`}>
              Penting
            </span>
          }
          isLight={isLight}
        >
          <div className={`p-4 rounded-2xl border space-y-2 ${
            isLight
              ? 'bg-red-50/90 border-red-200 text-red-900'
              : 'bg-red-500/10 border-red-500/30 text-red-100'
          }`}>
            <div className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${
              isLight ? 'text-red-700' : 'text-red-300'
            }`}>
              <span>⚠️ Pemberitahuan Keamanan</span>
            </div>
            <p className={`text-xs leading-relaxed ${
              isLight ? 'text-red-900/90' : 'text-red-100/90'
            }`}>
              Aplikasi ini terikat secara eksklusif dengan akun pribadi Anda. Tautan atau link app dan masuk tidak untuk disebarluaskan akseskan. Jaga akun pribadi Anda demi kenyamanan akun Anda. akun anda akan diblokir apabila Anda menyebarluaskan link.
            </p>
          </div>
        </AccordionSection>

        {/* Tombol Simpan Utama Panjang di Bawah Halaman */}
        <div className={`pt-2 pb-6 ${nextRiseClass()}`}>
          <motion.button
            type="submit"
            disabled={!hasChanges}
            whileTap={prefersReducedMotion || !hasChanges ? undefined : { scale: 0.985 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
            }
            className={`w-full py-3.5 px-6 rounded-xl sm:rounded-2xl font-bold text-sm sm:text-base shadow-lg transition-colors cursor-pointer flex items-center justify-center gap-2.5 will-change-transform disabled:opacity-50 disabled:cursor-not-allowed ${
              isLight
                ? 'bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 enabled:hover:from-emerald-700 enabled:hover:to-teal-900 text-white shadow-emerald-900/20'
                : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 enabled:hover:from-emerald-500 enabled:hover:to-teal-600 text-white shadow-emerald-900/30'
            }`}
          >
            <Save className="w-5 h-5" />
            <span>Simpan Pengaturan</span>
          </motion.button>
        </div>

      </form>
    </div>

      {/* SECURITY AUDIT MODAL */}
      <SecurityAuditModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        isSupabaseConfigured={isSupabaseConfigured}
        userEmail={currentUser?.email}
        userName={userProfile.name}
      />

      <BlockedNotificationGuideModal
        isOpen={showBlockedNotifModal}
        onClose={() => setShowBlockedNotifModal(false)}
        theme={theme}
      />

      {/* Umpan Balik Tersimpan dari Bawah dengan Animasi Centang (Hilang setelah 3 detik) */}
      <AnimatePresence>
        {saveFeedback && (
          <div className="fixed bottom-24 md:bottom-8 inset-x-4 flex justify-center pointer-events-none z-[110]">
            <motion.div
              key={saveFeedback.key}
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
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-xl will-change-[transform,opacity] ${
                isLight
                  ? 'bg-white border-emerald-200 text-slate-900 shadow-[0_14px_34px_-8px_rgba(3,45,34,0.22)]'
                  : 'bg-[#101B33] border-emerald-400/35 text-white shadow-[0_16px_40px_-8px_rgba(0,0,0,0.72)]'
              }`}
            >
              <motion.span
                initial={prefersReducedMotion ? false : { scale: 0.55, opacity: 0 }}
                animate={{ scale: [0.55, 1.15, 1], opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                }
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 will-change-transform ${
                  isLight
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
              <span className="text-xs sm:text-sm font-bold tracking-tight">
                {saveFeedback.message}
              </span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
