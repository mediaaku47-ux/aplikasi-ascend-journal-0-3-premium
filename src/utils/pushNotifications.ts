// Integrasi Web Push Notification (VAPID) Frontend React
// Mendaftarkan Service Worker (/sw.js), meminta izin notifikasi, melakukan subscribe
// dengan VITE_VAPID_PUBLIC_KEY, menyinkronkan ke Supabase, dan mengirim uji coba via server.

import { dbService } from '../lib/supabaseService';

const PUSH_ENDPOINT_STORAGE_KEY = 'ascend_web_push_endpoint';
const PUSH_VAPID_KEY_STORAGE_KEY = 'ascend_web_push_vapid_key';
const NOTIF_SETTINGS_STORAGE_KEY = 'ascend_device_notification_settings';
const CLOSED_MONTHS_STORAGE_KEY = 'ascend_closed_month_keys';

export function getBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim() ? tz.trim() : 'Asia/Jakarta';
  } catch {
    return 'Asia/Jakarta';
  }
}

function readClosedMonthKeys(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CLOSED_MONTHS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item))
      .slice(-24);
  } catch {
    return [];
  }
}

function readStoredNotificationPrefs(): Record<string, any> {
  const closedMonthKeys = readClosedMonthKeys();
  if (typeof window === 'undefined') return { closedMonthKeys };
  try {
    const raw = localStorage.getItem(NOTIF_SETTINGS_STORAGE_KEY);
    if (!raw) return { closedMonthKeys };
    const parsed = JSON.parse(raw);
    const base = parsed && typeof parsed === 'object' ? parsed : {};
    return { ...base, closedMonthKeys };
  } catch {
    return { closedMonthKeys };
  }
}

export interface WebPushSubscribeResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  action?: 'created' | 'updated';
  reassigned?: boolean;
  syncedToSupabase?: boolean;
  syncedToServer?: boolean;
  endpoint?: string;
  reason?:
    | 'unsupported'
    | 'permission-denied'
    | 'permission-default'
    | 'missing-vapid-key'
    | 'sw-failed'
    | 'subscribe-failed';
  message?: string;
}

export interface SerializedPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/**
 * Cek apakah browser mendukung Web Push API (ServiceWorker + PushManager + Notification)
 */
export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Bersihkan kunci VAPID dari spasi, baris baru, tanda kutip, dan normalisasi ke format Base64URL
 */
export function sanitizeVapidPublicKey(rawKey: unknown): string {
  if (typeof rawKey !== 'string') return '';
  const stripped = rawKey
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\s+/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return stripped;
}

/**
 * Konversi VAPID Public Key (Base64URL) menjadi Uint8Array untuk PushManager.subscribe
 * Aman menangani spasi, baris baru, tanda kutip, maupun padding Base64/Base64URL.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = sanitizeVapidPublicKey(base64String);
  if (!cleaned || !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
    throw new Error('Format VAPID public key tidak valid (harus berupa string Base64URL).');
  }
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArrayToUrlBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Ambil VAPID Public Key dari VITE_VAPID_PUBLIC_KEY (atau fallback dari endpoint publik server)
 */
export async function resolveVapidPublicKey(): Promise<{ key: string; source: 'env' | 'server' | 'none' }> {
  const envKey = sanitizeVapidPublicKey(
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_VAPID_PUBLIC_KEY : ''
  );

  if (envKey && envKey.length >= 32) {
    return { key: envKey, source: 'env' };
  }

  try {
    const resp = await fetch('/api/push/vapid-public-key', { method: 'GET' });
    if (resp.ok) {
      const data = await resp.json();
      const serverKey = sanitizeVapidPublicKey(data?.publicKey);
      if (serverKey && serverKey.length >= 32) {
        return { key: serverKey, source: 'server' };
      }
    }
  } catch {
    // ignore network fallback failure
  }

  return { key: '', source: 'none' };
}

/**
 * Daftarkan Service Worker `/sw.js` dan tunggu hingga aktif/siap
 */
export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    } else {
      existing.update().catch(() => {});
    }

    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);

    return readyReg || existing || null;
  } catch (err) {
    console.warn('Gagal mendaftarkan Service Worker untuk Push Notification:', err);
    return null;
  }
}

function normalizePushSubscriptionJson(sub: PushSubscription): SerializedPushSubscription | null {
  const json = sub.toJSON();
  const endpoint = typeof json.endpoint === 'string' ? json.endpoint : sub.endpoint;
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  if (!endpoint || !p256dh || !auth) return null;
  return {
    endpoint,
    expirationTime: json.expirationTime ?? null,
    keys: { p256dh, auth },
  };
}

/**
 * Simpan atau perbarui subscription, zona waktu, & preferensi pengingat ke Supabase/server
 * Memprioritaskan endpoint server (service_role) agar kepemilikan endpoint lama dapat diperbarui pada baris yang sama tanpa duplikasi.
 */
async function persistPushSubscription(
  serialized: SerializedPushSubscription,
  vapidKey: string
): Promise<{
  syncedToSupabase: boolean;
  syncedToServer: boolean;
  action: 'created' | 'updated';
  reassigned?: boolean;
}> {
  const previousEndpoint = (() => {
    try {
      return localStorage.getItem(PUSH_ENDPOINT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  })();

  try {
    localStorage.setItem(PUSH_ENDPOINT_STORAGE_KEY, serialized.endpoint);
    localStorage.setItem(PUSH_VAPID_KEY_STORAGE_KEY, vapidKey);
  } catch {}

  const timezone = getBrowserTimeZone();
  const notificationPrefs = readStoredNotificationPrefs();

  const token = await dbService.getSupabaseAccessToken(true).catch(() => null);
  let syncedToServer = false;
  let syncedToSupabase = false;
  let action: 'created' | 'updated' =
    previousEndpoint && previousEndpoint === serialized.endpoint ? 'updated' : 'created';
  let reassigned = false;

  if (token) {
    try {
      const resp = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subscription: serialized,
          timezone,
          notificationPrefs,
        }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        syncedToServer = true;
        syncedToSupabase = true;
        if (data?.action === 'updated' || data?.action === 'created') {
          action = data.action;
        }
        reassigned = Boolean(data?.reassigned);
      }
    } catch {
      syncedToServer = false;
    }
  }

  // Fallback langsung ke Supabase client jika endpoint server tidak tersedia/gagal
  if (!syncedToServer) {
    const supabaseRes = await dbService
      .savePushSubscription({
        ...serialized,
        timezone,
        notificationPrefs,
      })
      .catch(() => ({ success: false as const }));
    syncedToSupabase = Boolean(supabaseRes?.success);
    if ('action' in supabaseRes && (supabaseRes.action === 'updated' || supabaseRes.action === 'created')) {
      action = supabaseRes.action;
    }
    if ('reassigned' in supabaseRes && supabaseRes.reassigned) {
      reassigned = true;
    }
  }

  window.dispatchEvent(new Event('ascend-web-push-updated'));
  return {
    syncedToSupabase,
    syncedToServer,
    action,
    reassigned,
  };
}

/**
 * Sinkronkan pembaruan toggle pengingat & zona waktu ke server agar penjadwal latar belakang selalu akurat
 */
export async function syncPushPreferencesToServer(
  notificationPrefs?: Record<string, any>
): Promise<boolean> {
  const closedMonthKeys = readClosedMonthKeys();
  const prefs = {
    ...(notificationPrefs || readStoredNotificationPrefs()),
    closedMonthKeys,
  };
  const timezone = getBrowserTimeZone();

  try {
    const [sbRes, token] = await Promise.all([
      dbService.updatePushNotificationPrefs(prefs, timezone).catch(() => ({ success: false })),
      dbService.getSupabaseAccessToken(false).catch(() => null),
    ]);

    if (!token) {
      return Boolean(sbRes?.success);
    }

    const resp = await fetch('/api/push/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ timezone, notificationPrefs: prefs }),
    }).catch(() => null);

    return Boolean(resp?.ok || sbRes?.success);
  } catch {
    return false;
  }
}

/**
 * Meminta izin notifikasi (opsional) dan mendaftarkan langganan Push VAPID ke Service Worker & Supabase
 */
export async function subscribeToWebPush(options?: {
  requestPermission?: boolean;
}): Promise<WebPushSubscribeResult> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribed: false,
      reason: 'unsupported',
      message: 'Browser atau perangkat ini belum mendukung Web Push Notification.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission !== 'granted' && options?.requestPermission !== false) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission === 'denied') {
    return {
      ok: false,
      permission,
      subscribed: false,
      reason: 'permission-denied',
      message: 'Izin notifikasi ditolak browser. Buka setelan situs peramban untuk mengaktifkan.',
    };
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribed: false,
      reason: 'permission-default',
      message: 'Izin notifikasi belum diberikan.',
    };
  }

  const registration = await registerPushServiceWorker();
  if (!registration || !registration.pushManager) {
    return {
      ok: false,
      permission,
      subscribed: false,
      reason: 'sw-failed',
      message: 'Service Worker belum siap untuk Push Notification.',
    };
  }

  const { key: vapidPublicKey } = await resolveVapidPublicKey();
  if (!vapidPublicKey) {
    return {
      ok: false,
      permission,
      subscribed: false,
      reason: 'missing-vapid-key',
      message: 'VITE_VAPID_PUBLIC_KEY belum dikonfigurasi pada environment aplikasi.',
    };
  }

  try {
    let subscription = await registration.pushManager.getSubscription();

    // Jika VAPID key berubah, lakukan re-subscribe agar sinkron dengan server
    if (subscription && subscription.options?.applicationServerKey) {
      const existingKeyStr = uint8ArrayToUrlBase64(subscription.options.applicationServerKey);
      if (existingKeyStr !== vapidPublicKey) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const serialized = normalizePushSubscriptionJson(subscription);
    if (!serialized) {
      return {
        ok: false,
        permission,
        subscribed: false,
        reason: 'subscribe-failed',
        message: 'Gagal membaca kredensial PushSubscription dari browser.',
      };
    }

    const syncStatus = await persistPushSubscription(serialized, vapidPublicKey);

    const statusMessage =
      syncStatus.action === 'updated'
        ? 'Langganan notifikasi perangkat berhasil diperbarui tanpa duplikasi data.'
        : 'Notifikasi perangkat berhasil diaktifkan.';

    return {
      ok: true,
      permission,
      subscribed: true,
      action: syncStatus.action,
      reassigned: syncStatus.reassigned,
      endpoint: serialized.endpoint,
      syncedToSupabase: syncStatus.syncedToSupabase,
      syncedToServer: syncStatus.syncedToServer,
      message: statusMessage,
    };
  } catch (err: any) {
    return {
      ok: false,
      permission,
      subscribed: false,
      reason: 'subscribe-failed',
      message: err?.message || 'Gagal berlangganan Push Notification browser.',
    };
  }
}

/**
 * Periksa apakah browser saat ini sudah memiliki PushSubscription aktif
 */
export async function getActiveWebPushStatus(): Promise<{
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  hasVapidKey: boolean;
  endpoint: string | null;
}> {
  if (!isWebPushSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      hasVapidKey: false,
      endpoint: null,
    };
  }

  const permission = Notification.permission;
  const { key } = await resolveVapidPublicKey();
  const hasVapidKey = Boolean(key);

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const sub = registration?.pushManager ? await registration.pushManager.getSubscription() : null;
    return {
      supported: true,
      permission,
      subscribed: Boolean(sub),
      hasVapidKey,
      endpoint: sub?.endpoint || null,
    };
  } catch {
    return {
      supported: true,
      permission,
      subscribed: false,
      hasVapidKey,
      endpoint: null,
    };
  }
}

/**
 * Batalkan langganan Push Notification pada browser dan hapus dari Supabase
 */
export async function unsubscribeFromWebPush(): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const sub = registration?.pushManager ? await registration.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint || localStorage.getItem(PUSH_ENDPOINT_STORAGE_KEY) || '';

    if (sub) {
      await sub.unsubscribe();
    }

    if (endpoint) {
      await dbService.deletePushSubscription(endpoint).catch(() => {});
      const token = await dbService.getSupabaseAccessToken(false).catch(() => null);
      if (token) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
      }
    }

    localStorage.removeItem(PUSH_ENDPOINT_STORAGE_KEY);
    localStorage.removeItem(PUSH_VAPID_KEY_STORAGE_KEY);
    window.dispatchEvent(new Event('ascend-web-push-updated'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Verifikasi kesiapan Server Push & jadwal pengingat otomatis dari server (khusus tampil di dalam aplikasi,
 * TIDAK memunculkan notifikasi uji coba di perangkat pengguna).
 */
export async function checkServerPushConnection(): Promise<{
  ok: boolean;
  sent: number;
  message: string;
  vapidConfigured?: boolean;
  supabaseAdminConfigured?: boolean;
  schedulerActive?: boolean;
  activeSubscriptions?: number;
}> {
  const subResult = await subscribeToWebPush({ requestPermission: true });
  if (!subResult.ok) {
    return {
      ok: false,
      sent: 0,
      message: subResult.message || 'Gagal mengaktifkan langganan Push Notification.',
    };
  }

  const token = await dbService.getSupabaseAccessToken(true).catch(() => null);
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const resp = await fetch('/api/push/status', {
      method: 'GET',
      headers,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return {
        ok: false,
        sent: 0,
        message: data?.error || 'Gagal memeriksa status server Push Notification.',
      };
    }

    const vapidConfigured = Boolean(data.vapidConfigured);
    const supabaseAdminConfigured = Boolean(data.supabaseAdminConfigured);
    const schedulerActive = Boolean(data.schedulerActive);
    const activeSubscriptions = Number(data.activeSubscriptions || 0);

    if (!vapidConfigured) {
      return {
        ok: false,
        sent: 0,
        vapidConfigured,
        supabaseAdminConfigured,
        schedulerActive,
        activeSubscriptions,
        message: 'Server push belum memiliki kunci VAPID lengkap di environment server.',
      };
    }

    if (!supabaseAdminConfigured) {
      return {
        ok: true,
        sent: 0,
        vapidConfigured,
        supabaseAdminConfigured,
        schedulerActive,
        activeSubscriptions,
        message:
          'Perangkat terdaftar & kunci VAPID aktif. Tambahkan SUPABASE_SERVICE_ROLE_KEY di server agar jadwal otomatis berjalan penuh saat aplikasi ditutup.',
      };
    }

    return {
      ok: true,
      sent: 0,
      vapidConfigured,
      supabaseAdminConfigured,
      schedulerActive,
      activeSubscriptions,
      message:
        'Server Push VAPID & penjadwal otomatis aktif (Kalender Acara, Kebiasaan, Target, Akhir Bulan). Cek tampil di dalam aplikasi tanpa mengganggu layar perangkat.',
    };
  } catch (err: any) {
    return {
      ok: false,
      sent: 0,
      message: err?.message || 'Gagal menghubungi server untuk memeriksa status Push VAPID.',
    };
  }
}

export async function sendServerPushTestNotification(_customPayload?: {
  title?: string;
  body?: string;
  url?: string;
}): Promise<{ ok: boolean; sent: number; message: string }> {
  const res = await checkServerPushConnection();
  return {
    ok: res.ok,
    sent: 0,
    message: res.message,
  };
}

/**
 * Broadcast Push Notification ke seluruh perangkat terdaftar di Supabase (Khusus Admin)
 */
export async function broadcastAnnouncementWebPush(payload: {
  title: string;
  message: string;
  url?: string;
  tag?: string;
}): Promise<{ ok: boolean; sent: number; failed: number; error?: string }> {
  try {
    const token = await dbService.getSupabaseAccessToken(false);
    if (!token) {
      return { ok: false, sent: 0, failed: 0, error: 'Sesi admin tidak ditemukan.' };
    }

    const resp = await fetch('/api/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: payload.title,
        body: payload.message,
        url: payload.url || '/',
        tag: payload.tag || `ascend-announcement-${Date.now()}`,
        broadcast: true,
      }),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.success) {
      return {
        ok: false,
        sent: 0,
        failed: 0,
        error: data?.error || 'Gagal menyiarkan push notification.',
      };
    }

    return {
      ok: true,
      sent: Number(data.sent || 0),
      failed: Number(data.failed || 0),
    };
  } catch (err: any) {
    return {
      ok: false,
      sent: 0,
      failed: 0,
      error: err?.message || 'Gagal menghubungi server push notification.',
    };
  }
}

/**
 * Dengarkan pesan `PUSH_SUBSCRIPTION_CHANGED` dari Service Worker untuk menyinkronkan ulang ke Supabase
 */
export function initServiceWorkerPushMessageListener(): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === 'PUSH_SUBSCRIPTION_CHANGED' && event.data?.subscription) {
      const sub = event.data.subscription as SerializedPushSubscription;
      if (sub.endpoint && sub.keys?.p256dh && sub.keys?.auth) {
        void resolveVapidPublicKey().then(({ key }) => {
          void persistPushSubscription(sub, key);
        });
      }
    }
  };

  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => {
    navigator.serviceWorker.removeEventListener('message', onMessage);
  };
}
