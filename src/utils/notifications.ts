// Utilitas Notifikasi Pengingat Perangkat (HP / Laptop Web Push Notification)
// Mematuhi izin resmi browser/OS, mendukung pengingat agenda sebelum 22.00 dan pengingat jurnal
import { CalendarEvent, Habit, Task } from '../types';
import { dbService } from '../lib/supabaseService';
import {
  subscribeToWebPush,
  unsubscribeFromWebPush,
  getActiveWebPushStatus,
  sendServerPushTestNotification,
  checkServerPushConnection,
  syncPushPreferencesToServer,
  broadcastAnnouncementWebPush,
  isWebPushSupported,
  registerPushServiceWorker,
} from './pushNotifications';

export {
  subscribeToWebPush,
  unsubscribeFromWebPush,
  getActiveWebPushStatus,
  sendServerPushTestNotification,
  checkServerPushConnection,
  syncPushPreferencesToServer,
  broadcastAnnouncementWebPush,
  isWebPushSupported,
  registerPushServiceWorker,
};

export interface JournalDeadlineStatus {
  isApproaching: boolean;       // 20 menit sebelum 22:30 (antara 22:10 sampai 22:30)
  remainingMinutes: number;     // Sisa menit sebelum 22:30
  remainingHours: number;       // Sisa jam sebelum 22:30
  isTimeLocked: boolean;        // Melebihi 22:30
  cutoffTimeStr: string;        // '22:30 WIB'
  reminderTimeStr: string;      // '22:10 WIB'
}

export interface DeviceNotificationSettings {
  enabled: boolean;                  // Master switch notifikasi perangkat
  agendaReminders: boolean;          // Pengingat agenda harian (khusus dalam app)
  agendaPreCutoffReminder: boolean;  // Pengingat selesaikan agenda sebelum pukul 22.00 (khusus dalam app)
  agendaReminderHour: number;        // Jam pengingat agenda sebelum 22.00 (default 21:00 WIB)
  calendarReminders: boolean;        // Pengingat agenda kalender 1 jam sebelum jam dimulai (perangkat & push)
  journalReminders: boolean;         // Pengingat pengisian jurnal harian
  journalWarningMinutes: number;     // Menit peringatan sebelum batas (default 20 menit)
  habitReminders: boolean;           // Pengingat rutinitas kebiasaan harian
  habitReminderHour: number;         // Jam pengingat kebiasaan (default 20:00 WIB)
}

const DEFAULT_NOTIFICATION_SETTINGS: DeviceNotificationSettings = {
  enabled: true,
  agendaReminders: true,
  agendaPreCutoffReminder: true,
  agendaReminderHour: 21, // Pukul 21:00 WIB (sebelum batas malam 22.00)
  calendarReminders: true, // Pengingat perangkat 1 jam sebelum jadwal kalender dimulai
  journalReminders: false, // Dinonaktifkan sesuai permintaan pengguna
  journalWarningMinutes: 20,
  habitReminders: false, // Dimatikan default untuk pengguna baru; diaktifkan oleh pengguna sendiri
  habitReminderHour: 20, // Pukul 20:00 WIB
};

const SETTINGS_STORAGE_KEY = 'ascend_device_notification_settings';
const PROMPT_DISMISSED_KEY = 'ascend_notification_prompt_dismissed';
const CUTOFF_HOUR = 22;
const CUTOFF_MINUTE = 30;

/**
 * Cek status izin notifikasi di peramban / HP pengguna
 */
export function getNotificationPermissionStatus(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Cek apakah Web Notification didukung di sistem / peramban
 */
export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/**
 * Cek apakah pengguna memakai Safari iPhone/iPad di luar mode PWA (Home Screen)
 */
export function isIOSNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true;
  return isIOS && !isStandalone;
}

/**
 * Cek apakah pengguna telah menutup / menolak penjelasan izin awal
 */
export function hasDismissedPermissionPrompt(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Simpan status penolakan penjelasan izin
 */
export function setDismissedPermissionPrompt(dismissed: boolean = true): void {
  if (typeof window === 'undefined') return;
  try {
    if (dismissed) {
      localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
    } else {
      localStorage.removeItem(PROMPT_DISMISSED_KEY);
    }
  } catch {}
}

/**
 * Ambil preferensi notifikasi dari LocalStorage
 */
export function getNotificationSettings(): DeviceNotificationSettings {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

/**
 * Simpan preferensi notifikasi ke LocalStorage & sinkronkan ke server untuk penjadwal push background
 */
export function saveNotificationSettings(settings: Partial<DeviceNotificationSettings>): DeviceNotificationSettings {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const current = getNotificationSettings();
    const updated = { ...current, ...settings };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('ascend-notification-settings-updated'));
    void syncPushPreferencesToServer(updated);
    return updated;
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export const NOTIFICATION_BLOCKED_GUIDE_MESSAGE =
  "Notifikasi saat ini diblokir oleh browser. Silakan buka Setelan Situs di ikon gembok bilah alamat URL Anda, ubah Notifikasi menjadi 'Izinkan', lalu coba klik tombol ini kembali.";

/**
 * Meminta izin Web Notification dari pengguna secara resmi (Notification.requestPermission())
 * Selalu dipanggil hanya setelah pengguna memilih "Izinkan"
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isWebNotificationSupported()) return 'denied';
  try {
    if (Notification.permission === 'denied') {
      return 'denied';
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setDismissedPermissionPrompt(false);
      const current = getNotificationSettings();
      // Pastikan master switch & pengingat kalender aktif kembali jika pengguna sebelumnya melewati onboarding
      if (!current.enabled || current.calendarReminders === false) {
        saveNotificationSettings({
          enabled: true,
          calendarReminders: true,
          agendaReminders: true,
          agendaPreCutoffReminder: true,
        });
      }
      // Otomatis daftarkan/perbarui langganan Web Push ke Service Worker & Supabase
      void subscribeToWebPush({ requestPermission: false });
    }
    return permission;
  } catch (e) {
    console.warn('Gagal meminta izin notifikasi peramban:', e);
    return getNotificationPermissionStatus() === 'granted' ? 'granted' : 'denied';
  }
}

/**
 * Kirim notifikasi ke perangkat pengguna (HP / Laptop) melalui Web Push / Service Worker
 * Mengikuti aturan keamanan: jangan mengirim jika pengguna belum memberikan izin 'granted'
 */
export async function sendDeviceNotification(
  title: string,
  options?: NotificationOptions & { onClickUrl?: string }
): Promise<boolean> {
  if (!isWebNotificationSupported()) return false;
  // Keamanan: Jangan mengirim notifikasi jika pengguna belum memberikan izin
  if (Notification.permission !== 'granted') return false;

  const settings = getNotificationSettings();
  if (!settings.enabled) return false;

  const notificationOptions: any = {
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    vibrate: [300, 100, 300],
    renotify: true,
    tag: options?.tag || `ascend-notif-${Date.now()}`,
    data: {
      url: options?.onClickUrl || '/',
      timestamp: Date.now()
    },
    ...options,
  };

  // 1. Coba Service Worker aktif apabila sudah siap & terpasang di origin
  if ('serviceWorker' in navigator) {
    try {
      let reg: ServiceWorkerRegistration | null = (await navigator.serviceWorker.getRegistration()) || null;
      if (!reg) {
        reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
      }

      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notificationOptions);
        return true;
      }
    } catch (swErr) {
      console.warn('SW showNotification notice, fallback ke window.Notification:', swErr);
    }
  }

  // 2. Fallback ke window.Notification langsung (Laptop / Desktop / Preview iframe)
  try {
    const onClickUrl = options?.onClickUrl || '/';
    const notif = new Notification(title, notificationOptions);
    notif.onclick = () => {
      try {
        window.focus();
        if (onClickUrl.includes('open=close-month')) {
          window.dispatchEvent(new CustomEvent('ascend-notification-open-close-month'));
        } else if (onClickUrl.includes('open=calendar')) {
          window.dispatchEvent(new CustomEvent('ascend-notification-open-calendar'));
        }
        notif.close();
      } catch {}
    };
    return true;
  } catch (err) {
    console.warn('Desktop window.Notification error:', err);
    return false;
  }
}

/**
 * Kirim notifikasi uji coba seketika ke HP / Laptop untuk memverifikasi izin resmi
 */
export async function sendTestNotification(): Promise<boolean> {
  if (!isWebNotificationSupported()) return false;
  const perm = getNotificationPermissionStatus();
  if (perm !== 'granted') {
    const requested = await requestNotificationPermission();
    if (requested !== 'granted') return false;
  }

  const current = getNotificationSettings();
  if (!current.enabled) {
    saveNotificationSettings({ enabled: true });
  }

  return sendDeviceNotification('🔔 Notifikasi ASCEND Terhubung!', {
    body: 'Notifikasi perangkat Anda aktif. Anda akan menerima pengingat kebiasaan, batas target, dan tutup bulan langsung di perangkat.',
    tag: `ascend-test-notification-${Date.now()}`,
  });
}

/**
 * Memeriksa status batas waktu pengisian jurnal harian (22:30 WIB)
 */
export function checkJournalDeadlineStatus(date: Date = new Date()): JournalDeadlineStatus {
  const settings = getNotificationSettings();
  const warningMinutes = settings.journalWarningMinutes ?? 20;

  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  const cutoffMinutes = CUTOFF_HOUR * 60 + CUTOFF_MINUTE; // 1350 menit (22:30)
  const warningStartMinutes = cutoffMinutes - warningMinutes;

  const isTimeLocked = currentMinutes > cutoffMinutes;
  const remainingMinutesTotal = Math.max(0, cutoffMinutes - currentMinutes);
  const remainingHours = Math.floor(remainingMinutesTotal / 60);

  // Sedang dalam rentang peringatan sebelum batas waktu
  const isApproaching = !isTimeLocked && currentMinutes >= warningStartMinutes && currentMinutes <= cutoffMinutes;

  const reminderH = Math.floor(warningStartMinutes / 60);
  const reminderM = warningStartMinutes % 60;
  const reminderTimeStr = `${String(reminderH).padStart(2, '0')}:${String(reminderM).padStart(2, '0')} WIB`;

  return {
    isApproaching,
    remainingMinutes: remainingMinutesTotal,
    remainingHours,
    isTimeLocked,
    cutoffTimeStr: '22:30 WIB',
    reminderTimeStr,
  };
}

const STORAGE_REMINDER_JOURNAL_KEY = 'ascend_journal_20min_reminded_date';
const STORAGE_REMINDER_PRE22_KEY = 'ascend_agenda_pre22_reminded_date';
const STORAGE_REMINDER_AGENDA_KEY = 'ascend_agenda_reminded_date';
const STORAGE_REMINDER_HABIT_KEY = 'ascend_habit_reminded_date';

export function getTodayDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Cek apakah sebuah agenda berasal/dibuat pada tanggal targetIso (YYYY-MM-DD).
 * Saat berganti hari pukul 00:00 malam, agenda hari sebelumnya otomatis tidak lagi dianggap hari ini.
 */
export function isTaskForDate(task: Task, targetIso: string = getTodayDateString()): boolean {
  if (!task?.createdAt || typeof task.createdAt !== 'string') return false;
  const raw = task.createdAt.trim();
  if (!raw) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw === targetIso;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return getTodayDateString(parsed) === targetIso;
}

/**
 * Cek apakah agenda aktif pada tanggal targetIso (dibuat pada hari ini atau hari sebelumnya dalam daftar agenda aktif).
 */
export function isTaskActiveUpToDate(task: Task, targetIso: string = getTodayDateString()): boolean {
  if (!task?.createdAt || typeof task.createdAt !== 'string') return true;
  const raw = task.createdAt.trim();
  if (!raw) return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw <= targetIso;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return true;
  return getTodayDateString(parsed) <= targetIso;
}

/**
 * Periksa apakah notifikasi jurnal batas 22:30 sudah dikirim hari ini
 */
export function hasBeenRemindedToday(date: Date = new Date()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_REMINDER_JOURNAL_KEY) === getTodayDateString(date);
  } catch {
    return false;
  }
}

/**
 * Tandai bahwa notifikasi jurnal batas 22:30 sudah dikirim hari ini
 */
export function markRemindedToday(date: Date = new Date()): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_REMINDER_JOURNAL_KEY, getTodayDateString(date));
  } catch {}
}

/**
 * Kirim Web Notification pengingat jurnal (Telah dinonaktifkan sesuai permintaan pengguna)
 */
export function triggerSystemJournalReminder(_remainingMinutes?: number): boolean {
  return false;
}

export interface InAppAgendaReminder {
  type: 'daily' | 'pre22';
  title: string;
  body: string;
  message: string;
  pendingCount: number;
}

/**
 * Pengingat Agenda Sebelum Pukul 22.00 (Hanya di dalam aplikasi, tidak dikirim ke layar HP/OS)
 */
export function triggerPre22AgendaReminder(pendingCount: number, taskSample?: string): InAppAgendaReminder | null {
  const settings = getNotificationSettings();
  if (!settings.agendaPreCutoffReminder) return null;

  const todayStr = getTodayDateString();
  try {
    if (localStorage.getItem(STORAGE_REMINDER_PRE22_KEY) === todayStr) return null;

    const title = '📋 Selesaikan Agenda Sebelum 22.00!';
    const body = taskSample
      ? `Masih ada ${pendingCount} agenda belum selesai (misal: "${taskSample}"). Selesaikan sebelum pukul 22.00 dan siapkan evaluasi jurnal Anda.`
      : `Anda memiliki ${pendingCount} agenda harian yang belum selesai hari ini. Selesaikan sebelum pukul 22.00 dan pantau perkembangan jurnal Anda!`;

    localStorage.setItem(STORAGE_REMINDER_PRE22_KEY, todayStr);
    return {
      type: 'pre22',
      title,
      body,
      message: `${title} ${body}`,
      pendingCount,
    };
  } catch (err) {
    console.warn('Gagal memicu pengingat Agenda Pre-22 di aplikasi:', err);
    return null;
  }
}

/**
 * Pengingat Agenda Harian (10.00 - 20.59, hanya di dalam aplikasi, tidak dikirim ke layar HP/OS)
 */
export function triggerAgendaReminder(pendingCount: number, taskSample?: string): InAppAgendaReminder | null {
  const settings = getNotificationSettings();
  if (!settings.agendaReminders) return null;

  const todayStr = getTodayDateString();
  try {
    if (localStorage.getItem(STORAGE_REMINDER_AGENDA_KEY) === todayStr) return null;

    const title = `📋 Pengingat Agenda: ${pendingCount} Tugas Belum Selesai`;
    const body = taskSample
      ? `Agenda hari ini: "${taskSample}" dan tugas lainnya menanti diselesaikan.`
      : `Anda memiliki ${pendingCount} agenda harian yang belum ditandai selesai hari ini.`;

    localStorage.setItem(STORAGE_REMINDER_AGENDA_KEY, todayStr);
    return {
      type: 'daily',
      title,
      body,
      message: `${title} — ${body}`,
      pendingCount,
    };
  } catch {
    return null;
  }
}

/**
 * Pemeriksaan Global Agenda Harian (Khusus di dalam aplikasi, tidak dikirim ke layar HP)
 * Memicu pengingat 1x/hari antara pukul 10.00 - 20.59 serta pengingat malam 1x/hari pukul 21.00 - 21.59
 */
export function checkAllAgendasForReminders(tasks: Task[], targetDay?: number): InAppAgendaReminder | null {
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return null;
  const settings = getNotificationSettings();
  if (!settings.agendaReminders && !settings.agendaPreCutoffReminder) return null;

  const now = new Date();
  const todayStr = getTodayDateString(now);
  const dayNum = typeof targetDay === 'number' && targetDay >= 1 ? targetDay : now.getDate();
  const todayTasks = tasks.filter((task) => isTaskActiveUpToDate(task, todayStr));
  const pendingTasks = todayTasks.filter((task) => task.days?.[dayNum] !== 'done');
  if (pendingTasks.length === 0) return null;

  const hour = now.getHours();
  const sampleTitle = pendingTasks[0]?.title;
  const preCutoffHour = settings.agendaReminderHour ?? 21;

  if (hour === preCutoffHour && settings.agendaPreCutoffReminder) {
    return triggerPre22AgendaReminder(pendingTasks.length, sampleTitle);
  }

  if (hour >= 10 && hour < preCutoffHour && settings.agendaReminders) {
    return triggerAgendaReminder(pendingTasks.length, sampleTitle);
  }

  return null;
}

/**
 * Kirim Web Notification pengingat kebiasaan (habits)
 */
export function triggerHabitReminder(pendingCount: number): boolean {
  const settings = getNotificationSettings();
  if (!settings.enabled || !settings.habitReminders) return false;
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') return false;

  const todayStr = getTodayDateString();
  if (localStorage.getItem(STORAGE_REMINDER_HABIT_KEY) === todayStr) return false;

  try {
    const title = `🔥 Pertahankan Streak Kebiasaan Anda!`;
    const body = `Ada ${pendingCount} rutinitas kebiasaan harian yang belum Anda selesaikan hari ini.`;

    sendDeviceNotification(title, {
      body,
      tag: `ascend-habit-daily-${todayStr}`,
    });

    localStorage.setItem(STORAGE_REMINDER_HABIT_KEY, todayStr);
    return true;
  } catch {
    return false;
  }
}

/**
 * Perhitungan hitung mundur presisi menuju jam 12 malam (24:00 pergantian hari)
 */
export function calculateMidnightCountdown(now: Date = new Date()) {
  const midnightToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0, 0, 0, 0
  );
  const remainingMs = Math.max(0, midnightToday.getTime() - now.getTime());
  const totalRemainingSec = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalRemainingSec / 3600);
  const minutes = Math.floor((totalRemainingSec % 3600) / 60);
  const seconds = totalRemainingSec % 60;

  const countdownHours = String(hours).padStart(2, '0');
  const countdownMinutes = String(minutes).padStart(2, '0');
  const countdownSeconds = String(seconds).padStart(2, '0');

  const countdownStr = `${countdownHours}:${countdownMinutes}:${countdownSeconds}`;
  const countdownDetailed = `${countdownHours}j ${countdownMinutes}m ${countdownSeconds}d`;
  const remainingHoursTotal = remainingMs / (1000 * 3600);

  return {
    remainingMs,
    remainingHoursTotal,
    countdownStr,
    countdownDetailed,
    hours,
    minutes,
    seconds
  };
}

/**
 * Notifikasi Perangkat Kebiasaan: 5 Jam & 3 Jam Sebelum Jam 12 Malam
 * Memunculkan notifikasi perangkat asli ke HP / Laptop pengguna:
 * - Notif 1: Tepat saat sisa waktu <= 5 jam menuju jam 12 malam
 * - Notif 2: Tepat saat sisa waktu <= 3 jam menuju jam 12 malam
 * Muncul cuma 2 kali per kebiasaan per hari (jika belum diselesaikan).
 * Format isi: "Ayo lakukan kebiasaan [Nama Kebiasaan], masih ada waktu!"
 */
export function checkAndTriggerHabitDeadlineNotification(
  habitId: string,
  habitTitle: string,
  remainingHoursTotalParam?: number,
  countdownDetailedParam?: string,
  todayStr: string = getTodayDateString()
): { triggered: boolean; type: '5h' | '3h' | null } {
  const settings = getNotificationSettings();
  if (!settings.enabled || !settings.habitReminders) {
    return { triggered: false, type: null };
  }
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') {
    return { triggered: false, type: null };
  }

  const { remainingHoursTotal, countdownDetailed } =
    remainingHoursTotalParam !== undefined && countdownDetailedParam !== undefined
      ? { remainingHoursTotal: remainingHoursTotalParam, countdownDetailed: countdownDetailedParam }
      : calculateMidnightCountdown();

  // 1. Notifikasi 3 Jam Sebelum Jam 12 Malam (Sisa <= 3 jam dan > 0 jam)
  if (remainingHoursTotal <= 3 && remainingHoursTotal > 0) {
    const key3h = `ascend_habit_notif_3h_${habitId}_${todayStr}`;
    if (localStorage.getItem(key3h) !== 'true') {
      const title = `⏰ Pengingat: ${habitTitle}`;
      const body = `Ayo lakukan kebiasaan ${habitTitle}, masih ada waktu! (Tersisa ${countdownDetailed} menuju jam 12 malam)`;
      sendDeviceNotification(title, {
        body,
        tag: `habit-deadline-3h-${habitId}-${todayStr}`,
      });
      localStorage.setItem(key3h, 'true');
      return { triggered: true, type: '3h' };
    }
    return { triggered: false, type: null };
  }

  // 2. Notifikasi 5 Jam Sebelum Jam 12 Malam (Sisa <= 5 jam dan > 3 jam)
  if (remainingHoursTotal <= 5 && remainingHoursTotal > 3) {
    const key5h = `ascend_habit_notif_5h_${habitId}_${todayStr}`;
    if (localStorage.getItem(key5h) !== 'true') {
      const title = `⏰ Pengingat: ${habitTitle}`;
      const body = `Ayo lakukan kebiasaan ${habitTitle}, masih ada waktu! (Tersisa ${countdownDetailed} menuju jam 12 malam)`;
      sendDeviceNotification(title, {
        body,
        tag: `habit-deadline-5h-${habitId}-${todayStr}`,
      });
      localStorage.setItem(key5h, 'true');
      return { triggered: true, type: '5h' };
    }
    return { triggered: false, type: null };
  }

  return { triggered: false, type: null };
}

/**
 * Pemeriksaan Global Seluruh Kebiasaan
 * Berjalan di latar belakang (background) bahkan saat pengguna tidak membuka halaman kebiasaan
 */
export function checkAllHabitsForDeadlineReminders(habits: Habit[]): void {
  if (!habits || !Array.isArray(habits) || habits.length === 0) return;
  const settings = getNotificationSettings();
  if (!settings.enabled || !settings.habitReminders) return;
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') return;

  const now = new Date();
  const todayStr = getTodayDateString(now);
  const countdown = calculateMidnightCountdown(now);

  // Notifikasi hanya berlaku dalam rentang 5 jam sebelum jam 12 malam (antara pukul 19:00 sampai 23:59:59)
  if (countdown.remainingHoursTotal > 5 || countdown.remainingHoursTotal <= 0) {
    return;
  }

  habits.forEach((habit) => {
    // Periksa apakah kebiasaan ini sudah diselesaikan hari ini
    const isDone = habit.completedToday ||
      habit.lastCompletedDate === todayStr ||
      (Array.isArray(habit.completedDates) && habit.completedDates.includes(todayStr));

    if (!isDone) {
      checkAndTriggerHabitDeadlineNotification(
        habit.id,
        habit.title,
        countdown.remainingHoursTotal,
        countdown.countdownDetailed,
        todayStr
      );
    }
  });
}

/**
 * Uji coba notifikasi perangkat kebiasaan seketika ke HP / Laptop pengguna
 */
export async function sendHabitTestNotification(habitTitle: string, countdownDetailed: string): Promise<boolean> {
  if (!isWebNotificationSupported()) return false;
  const perm = getNotificationPermissionStatus();
  if (perm !== 'granted') {
    const requested = await requestNotificationPermission();
    if (requested !== 'granted') return false;
  }

  const settings = getNotificationSettings();
  if (!settings.enabled) {
    saveNotificationSettings({ enabled: true });
  }

  const title = `⏰ Pengingat: ${habitTitle}`;
  const body = `Ayo lakukan kebiasaan ${habitTitle}, masih ada waktu! (Tersisa ${countdownDetailed} menuju jam 12 malam)`;
  return sendDeviceNotification(title, {
    body,
    tag: `habit-test-${Date.now()}`,
  });
}

export const CLOSED_MONTHS_STORAGE_KEY = 'ascend_closed_month_keys';

export function getMonthPeriodKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function getClosedMonthKeys(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CLOSED_MONTHS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is string => typeof item === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item)
    );
    return Array.from(new Set(valid)).slice(-24);
  } catch {
    return [];
  }
}

export function isMonthAlreadyClosed(year: number, monthIndex: number): boolean {
  const key = getMonthPeriodKey(year, monthIndex);
  return getClosedMonthKeys().includes(key);
}

export function markMonthAsClosed(year: number, monthIndex: number): string[] {
  if (typeof window === 'undefined') return [];
  const nextKeys = getClosedMonthKeys();
  const closedKey = getMonthPeriodKey(year, monthIndex);
  if (!nextKeys.includes(closedKey)) {
    nextKeys.push(closedKey);
  }

  const trimmed = nextKeys.slice(-24);
  try {
    localStorage.setItem(CLOSED_MONTHS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}

  try {
    window.dispatchEvent(new Event('ascend-month-closed-updated'));
  } catch {}

  void syncPushPreferencesToServer();
  return trimmed;
}

export function isCalendarEventFromEndedOrClosedMonth(
  eventDate?: string,
  closedMonthKeys: string[] = getClosedMonthKeys(),
  now: Date = new Date()
): boolean {
  const monthKey = (eventDate || '').trim().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    return false;
  }
  const currentMonthKey = getMonthPeriodKey(now.getFullYear(), now.getMonth());
  if (monthKey < currentMonthKey) {
    return true;
  }
  return closedMonthKeys.includes(monthKey);
}

export function splitExpiredAndActiveCalendarEvents<T extends { date?: string }>(
  events: T[],
  closedMonthKeys: string[] = getClosedMonthKeys(),
  now: Date = new Date()
): { activeEvents: T[]; removedEvents: T[] } {
  const activeEvents: T[] = [];
  const removedEvents: T[] = [];

  for (const ev of events) {
    if (isCalendarEventFromEndedOrClosedMonth(ev?.date, closedMonthKeys, now)) {
      removedEvents.push(ev);
    } else {
      activeEvents.push(ev);
    }
  }

  return { activeEvents, removedEvents };
}

export interface MonthClosingStatus {
  isEndOfMonth: boolean;
  isPastDue: boolean;
  isLastDay: boolean;
  isMonthFull: boolean;
  isCurrentActiveMonth: boolean;
  isClosed: boolean;
  scheduledSlot: 'day1' | 'day2' | null;
  daysRemaining: number;
  totalDaysInMonth: number;
  monthName: string;
  monthIndex: number;
  year: number;
  title: string;
  body: string;
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

/**
 * Periksa status tutup bulan:
 * - Pengingat otomatis perangkat/push hanya muncul 2 kali pada 2 hari terakhir bulan berjalan:
 *   1) Hari Pertama (daysRemaining === 1) pukul 12.00 siang
 *   2) Hari Kedua (daysRemaining === 0 / hari terakhir) pukul 19.00 malam
 * - Berhenti otomatis jika pengguna sudah menutup bulan (Tutup Bulan).
 */
export function getMonthClosingStatus(
  monthName?: string,
  monthIndex?: number,
  year?: number,
  tasks: Task[] = [],
  now: Date = new Date(),
  isClosedOverride?: boolean
): MonthClosingStatus {
  const activeMonthIndex = typeof monthIndex === 'number' ? monthIndex : now.getMonth();
  const activeYear = typeof year === 'number' ? year : now.getFullYear();
  const activeMonthName = monthName || MONTH_NAMES_ID[activeMonthIndex] || 'Bulan Ini';
  const totalDaysInMonth = new Date(activeYear, activeMonthIndex + 1, 0).getDate();

  const realYear = now.getFullYear();
  const realMonth = now.getMonth();
  const realDay = now.getDate();
  const realHour = now.getHours();

  const isFutureActiveMonth =
    activeYear > realYear ||
    (activeYear === realYear && activeMonthIndex > realMonth);

  const isClosed =
    Boolean(isClosedOverride) ||
    isFutureActiveMonth ||
    isMonthAlreadyClosed(activeYear, activeMonthIndex);

  const isPastDue =
    !isClosed &&
    (activeYear < realYear ||
      (activeYear === realYear && activeMonthIndex < realMonth));

  const isCurrentActiveMonth =
    !isClosed && activeYear === realYear && activeMonthIndex === realMonth;

  const daysRemaining = isPastDue
    ? 0
    : isCurrentActiveMonth
    ? Math.max(0, totalDaysInMonth - realDay)
    : totalDaysInMonth;

  const isLastDay = isCurrentActiveMonth && daysRemaining === 0;

  const isMonthFull =
    !isClosed &&
    tasks.length > 0 &&
    tasks.every((task) => {
      for (let d = 1; d <= totalDaysInMonth; d++) {
        const st = task.days?.[d];
        if (st !== 'done' && st !== 'missed') return false;
      }
      return true;
    });

  let scheduledSlot: 'day1' | 'day2' | null = null;
  if (!isClosed && isCurrentActiveMonth) {
    if (daysRemaining === 1 && realHour >= 12) {
      scheduledSlot = 'day1';
    } else if (daysRemaining === 0 && realHour >= 19) {
      scheduledSlot = 'day2';
    }
  }

  const isEndOfMonth =
    !isClosed && (isPastDue || (isCurrentActiveMonth && daysRemaining <= 1) || isMonthFull);

  let title = `📅 Pengingat Tutup Bulan ${activeMonthName} ${activeYear}`;
  let body = `Bulan ${activeMonthName} ${activeYear} akan segera berakhir. Ketuk untuk membuka halaman Tutup Bulan & Arsip PDF.`;

  if (isPastDue) {
    title = `⚠️ Bulan ${activeMonthName} ${activeYear} Belum Ditutup!`;
    body = `Bulan ${activeMonthName} ${activeYear} telah berakhir. Ketuk untuk segera melakukan Tutup Bulan & Arsip PDF.`;
  } else if (scheduledSlot === 'day2' || isLastDay) {
    title = `⏳ Pengingat Terakhir Tutup Bulan ${activeMonthName} (2/2)`;
    body = `Hari terakhir bulan ${activeMonthName} ${activeYear} pukul 19.00. Ketuk notifikasi ini untuk langsung masuk ke halaman Tutup Bulan & Arsip PDF.`;
  } else if (scheduledSlot === 'day1' || (isCurrentActiveMonth && daysRemaining === 1)) {
    title = `📅 Pengingat Tutup Bulan ${activeMonthName} (1/2)`;
    body = `2 hari sebelum bulan ${activeMonthName} ${activeYear} berakhir! Ketuk notifikasi ini untuk langsung masuk ke halaman Tutup Bulan & Arsip PDF.`;
  } else if (isMonthFull) {
    title = `✅ Agenda Bulan ${activeMonthName} Sudah Penuh!`;
    body = `Seluruh hari bulan ${activeMonthName} ${activeYear} telah terisi. Lakukan Tutup Bulan & Arsip PDF untuk memulai bulan berikutnya.`;
  }

  return {
    isEndOfMonth,
    isPastDue,
    isLastDay,
    isMonthFull,
    isCurrentActiveMonth,
    isClosed,
    scheduledSlot,
    daysRemaining,
    totalDaysInMonth,
    monthName: activeMonthName,
    monthIndex: activeMonthIndex,
    year: activeYear,
    title,
    body,
  };
}

/**
 * Mengirim notifikasi perangkat langsung ke HP / OS pengguna saat akhir bulan (maksimal 2x):
 * 1. Hari Pertama (2 hari sebelum bulan berakhir / H-1) pukul 12.00 siang
 * 2. Hari Kedua (hari terakhir bulan) pukul 19.00 malam
 * Tidak akan muncul lagi apabila pengguna sudah menutup bulan (Tutup Bulan).
 * Mengklik notifikasi akan langsung mengarahkan ke halaman Tutup Bulan.
 */
export async function checkAndTriggerMonthClosingDeviceNotification(
  monthName?: string,
  monthIndex?: number,
  year?: number,
  tasks: Task[] = [],
  forceSend: boolean = false
): Promise<boolean> {
  const settings = getNotificationSettings();
  if (!settings.enabled) return false;
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const now = new Date();
  const status = getMonthClosingStatus(monthName, monthIndex, year, tasks, now);

  if (status.isClosed) return false;

  if (!forceSend) {
    if (!status.scheduledSlot) return false;
  } else if (!status.isEndOfMonth) {
    return false;
  }

  const slotKey = status.scheduledSlot || `manual_${getTodayDateString(now)}`;
  const storageKey = `ascend_month_closing_notif_${status.year}_${status.monthIndex}_${slotKey}`;

  if (!forceSend) {
    try {
      if (localStorage.getItem(storageKey) === 'true') {
        return false;
      }
    } catch {
      // ignore storage read error
    }
  }

  const sent = await sendDeviceNotification(status.title, {
    body: status.body,
    tag: `ascend-month-closing-${status.year}-${status.monthIndex}-${slotKey}`,
    onClickUrl: '/?open=close-month',
  });

  if (sent && status.scheduledSlot) {
    try {
      localStorage.setItem(storageKey, 'true');
    } catch {
      // ignore storage write error
    }
  }

  return sent;
}

export function parseCalendarEventTime(rawTime?: string): { hour: number; minute: number; formatted: string } | null {
  if (!rawTime || typeof rawTime !== 'string') return null;
  const match = rawTime.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return {
    hour,
    minute,
    formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export function getCalendarEvent1hStorageKey(eventId: string, dateStr: string, formattedTime: string): string {
  return `ascend_calendar_event_1h_${eventId}_${dateStr}_${formattedTime}`;
}

export function applySentPushDedupKeyLocally(dedupKey: string): void {
  if (typeof window === 'undefined' || !dedupKey) return;
  try {
    if (dedupKey.startsWith('calendar_event_1h:')) {
      const rest = dedupKey.slice('calendar_event_1h:'.length);
      const lastColon = rest.lastIndexOf(':');
      const prevColon = lastColon > 0 ? rest.lastIndexOf(':', lastColon - 1) : -1;
      const dateColon = prevColon > 0 ? rest.lastIndexOf(':', prevColon - 1) : -1;
      // Format: calendar_event_1h:<eventId>:<YYYY-MM-DD>:<HH:MM>
      if (dateColon > 0) {
        const eventId = rest.slice(0, dateColon);
        const dateStr = rest.slice(dateColon + 1, prevColon);
        const timeStr = rest.slice(prevColon + 1);
        if (eventId && dateStr && timeStr) {
          localStorage.setItem(getCalendarEvent1hStorageKey(eventId, dateStr, timeStr), 'true');
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

export async function syncSentPushDedupKeysFromServer(): Promise<void> {
  const keys = await dbService.getSentPushDedupKeys().catch(() => []);
  for (const k of keys) {
    applySentPushDedupKeyLocally(k);
  }
}

/**
 * Pengingat Perangkat Agenda Kalender:
 * Muncul TEPAT 1 kali di perangkat pengguna dalam rentang 1 jam sebelum jam agenda dimulai,
 * sesuai tanggal dan jam yang diatur pada setiap agenda kalender.
 */
export function checkAllCalendarEventsForReminders(events: CalendarEvent[]): void {
  if (!events || !Array.isArray(events) || events.length === 0) return;
  const settings = getNotificationSettings();
  if (!settings.enabled || settings.calendarReminders === false) return;
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') return;

  const now = new Date();
  const nowMs = now.getTime();

  for (const event of events) {
    if (!event || event.completed) continue;
    const dateStr = (event.date || '').slice(0, 10);
    const dateMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) continue;

    const timeInfo = parseCalendarEventTime(event.time);
    if (!timeInfo) continue;

    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;

    const eventStart = new Date(year, month - 1, day, timeInfo.hour, timeInfo.minute, 0, 0);
    const eventStartMs = eventStart.getTime();
    if (Number.isNaN(eventStartMs)) continue;

    const remindStartMs = eventStartMs - 60 * 60 * 1000;
    if (nowMs >= remindStartMs && nowMs < eventStartMs) {
      const storageKey = getCalendarEvent1hStorageKey(event.id, dateStr, timeInfo.formatted);
      try {
        if (localStorage.getItem(storageKey) === 'true') {
          continue;
        }
        // Tandai lebih dulu agar tidak terpanggil dua kali oleh interval 10 detik
        localStorage.setItem(storageKey, 'true');
      } catch {
        continue;
      }

      const title = `📅 Pengingat Jadwal: ${event.title}`;
      const body = `Hari ini kamu memiliki jadwal "${event.title}" pada jam ${timeInfo.formatted}, apakah kamu sudah siap untuk melaksanakan jadwal tersebut?`;
      const dedupKey = `calendar_event_1h:${event.id}:${dateStr}:${timeInfo.formatted}`;

      void sendDeviceNotification(title, {
        body,
        tag: `ascend-calendar-1h-${event.id}-${dateStr}-${timeInfo.formatted}`,
        onClickUrl: '/?open=calendar',
      });
      void dbService.recordSentPushDedupKey(dedupKey, 'calendar_event_1h');
    }
  }
}

const INITIAL_PERMISSIONS_PROMPTED_KEY = 'ascend_initial_permissions_prompted';
const DEVICE_PERMISSIONS_STEP_DONE_KEY = 'ascend_device_permissions_step_done';
let isRequestingInitialPermissions = false;

export function hasPassedDevicePermissionsOnboarding(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      localStorage.getItem(DEVICE_PERMISSIONS_STEP_DONE_KEY) === 'true' ||
      localStorage.getItem(INITIAL_PERMISSIONS_PROMPTED_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function markDevicePermissionsOnboardingPassed(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DEVICE_PERMISSIONS_STEP_DONE_KEY, 'true');
    localStorage.setItem(INITIAL_PERMISSIONS_PROMPTED_KEY, 'true');
  } catch {}
}

export function clearDevicePermissionsOnboardingPassed(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DEVICE_PERMISSIONS_STEP_DONE_KEY);
    localStorage.removeItem(INITIAL_PERMISSIONS_PROMPTED_KEY);
  } catch {}
}

const stopMediaTracksSafe = (stream: MediaStream | null | undefined) => {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {}
    });
  } catch {}
};

export type MediaPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const queryMediaPermissionState = async (
  name: 'microphone' | 'camera'
): Promise<MediaPermissionState> => {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    }
  } catch {}
  return 'prompt';
};

/**
 * Memeriksa status izin mikrofon dan kamera saat ini tanpa memicu pop-up.
 */
export async function getMicrophoneAndCameraPermissionStatus(): Promise<{
  microphone: boolean;
  camera: boolean;
  microphoneState: MediaPermissionState;
  cameraState: MediaPermissionState;
}> {
  const [microphoneState, cameraState] = await Promise.all([
    queryMediaPermissionState('microphone'),
    queryMediaPermissionState('camera'),
  ]);
  return {
    microphone: microphoneState === 'granted',
    camera: cameraState === 'granted',
    microphoneState,
    cameraState,
  };
}

/**
 * Meminta izin resmi browser untuk Mikrofon ({ audio: true }) dan Kamera ({ video: true }),
 * lalu segera menghentikan seluruh track media setelah izin diberikan agar hardware tidak menyala terus.
 */
export async function requestMicrophoneAndCameraPermissions(): Promise<{
  microphone: boolean;
  camera: boolean;
  microphoneState: MediaPermissionState;
  cameraState: MediaPermissionState;
  blockedByPolicy: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      microphone: false,
      camera: false,
      microphoneState: 'unsupported',
      cameraState: 'unsupported',
      blockedByPolicy: false,
    };
  }

  let micGranted = false;
  let camGranted = false;
  let micDenied = false;
  let camDenied = false;
  let micNotFound = false;
  let camNotFound = false;
  let blockedByPolicy = false;

  // Coba minta mikrofon dan kamera bersamaan dalam satu gestur klik pengguna
  let combinedStream: MediaStream | null = null;
  try {
    combinedStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    micGranted = combinedStream.getAudioTracks().length > 0;
    camGranted = combinedStream.getVideoTracks().length > 0;
  } catch (err: any) {
    const rawMsg = String(err?.message || '').toLowerCase();
    if (rawMsg.includes('permissions policy') || rawMsg.includes('feature policy')) {
      blockedByPolicy = true;
    } else {
      // Fallback terpisah apabila salah satu perangkat tidak tersedia atau ditolak
      let audioStream: MediaStream | null = null;
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micGranted = true;
      } catch (audioErr: any) {
        const audioMsg = String(audioErr?.message || '').toLowerCase();
        const audioName = String(audioErr?.name || '');
        if (audioMsg.includes('permissions policy') || audioMsg.includes('feature policy')) {
          blockedByPolicy = true;
        } else if (audioName === 'NotFoundError' || audioName === 'DevicesNotFoundError') {
          micNotFound = true;
        } else if (audioName === 'NotAllowedError' || audioName === 'PermissionDeniedError') {
          micDenied = true;
        }
      } finally {
        stopMediaTracksSafe(audioStream);
        audioStream = null;
      }

      let videoStream: MediaStream | null = null;
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        camGranted = true;
      } catch (videoErr: any) {
        const videoMsg = String(videoErr?.message || '').toLowerCase();
        const videoName = String(videoErr?.name || '');
        if (videoMsg.includes('permissions policy') || videoMsg.includes('feature policy')) {
          blockedByPolicy = true;
        } else if (videoName === 'NotFoundError' || videoName === 'DevicesNotFoundError') {
          camNotFound = true;
        } else if (videoName === 'NotAllowedError' || videoName === 'PermissionDeniedError') {
          camDenied = true;
        }
      } finally {
        stopMediaTracksSafe(videoStream);
        videoStream = null;
      }
    }
  } finally {
    stopMediaTracksSafe(combinedStream);
    combinedStream = null;
  }

  const [queriedMic, queriedCam] = await Promise.all([
    queryMediaPermissionState('microphone'),
    queryMediaPermissionState('camera'),
  ]);

  const microphoneState: MediaPermissionState = micGranted
    ? 'granted'
    : micNotFound
      ? 'unsupported'
      : blockedByPolicy || micDenied || queriedMic === 'denied'
        ? 'denied'
        : queriedMic;

  const cameraState: MediaPermissionState = camGranted
    ? 'granted'
    : camNotFound
      ? 'unsupported'
      : blockedByPolicy || camDenied || queriedCam === 'denied'
        ? 'denied'
        : queriedCam;

  const finalMic = microphoneState === 'granted';
  const finalCam = cameraState === 'granted';

  try {
    localStorage.setItem(
      'ascend_device_media_permissions',
      JSON.stringify({ microphone: finalMic, camera: finalCam })
    );
  } catch {}

  return {
    microphone: finalMic,
    camera: finalCam,
    microphoneState,
    cameraState,
    blockedByPolicy,
  };
}

/**
 * Hanya memicu izin Notifikasi apabila langkah izin perangkat onboarding belum dilalui.
 * Izin Mikrofon dan Kamera tidak pernah dipicu secara global di halaman lain, melainkan secara
 * kontekstual hanya di fitur Catatan Suara dan Pindai Struk.
 */
export async function requestInitialDevicePermissions(): Promise<void> {
  if (typeof window === 'undefined' || isRequestingInitialPermissions) return;
  if (hasPassedDevicePermissionsOnboarding()) return;

  isRequestingInitialPermissions = true;

  try {
    if (isWebNotificationSupported() && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          void subscribeToWebPush({ requestPermission: false });
        }
      } catch {}
    } else if (isWebNotificationSupported() && Notification.permission === 'granted') {
      void subscribeToWebPush({ requestPermission: false });
    }

    markDevicePermissionsOnboardingPassed();
  } finally {
    isRequestingInitialPermissions = false;
  }
}




