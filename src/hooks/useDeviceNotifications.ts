import { useState, useEffect, useCallback } from 'react';
import { 
  getNotificationPermissionStatus, 
  requestNotificationPermission, 
  sendTestNotification,
  getNotificationSettings,
  saveNotificationSettings,
  DeviceNotificationSettings,
  isWebPushSupported,
  getActiveWebPushStatus,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  sendServerPushTestNotification,
} from '../utils/notifications';
import { Task, Habit, QuickNote } from '../types';

interface UseDeviceNotificationsProps {
  tasks?: Task[];
  habits?: Habit[];
  quickNotes?: QuickNote[];
}

export function useDeviceNotifications({
  tasks: _tasks = [],
  habits: _habits = [],
  quickNotes: _quickNotes = []
}: UseDeviceNotificationsProps = {}) {
  const [permissionStatus, setPermissionStatus] = useState<'granted' | 'denied' | 'default' | 'unsupported'>('default');
  const [settings, setSettings] = useState<DeviceNotificationSettings>(getNotificationSettings());
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [pushSupported, setPushSupported] = useState<boolean>(false);
  const [pushSubscribed, setPushSubscribed] = useState<boolean>(false);
  const [pushHasVapidKey, setPushHasVapidKey] = useState<boolean>(false);
  const [isSubscribingPush, setIsSubscribingPush] = useState<boolean>(false);

  const refreshPushStatus = useCallback(async () => {
    const status = await getActiveWebPushStatus();
    setPushSupported(status.supported);
    setPushSubscribed(status.subscribed);
    setPushHasVapidKey(status.hasVapidKey);
    setPermissionStatus(getNotificationPermissionStatus());
  }, []);

  // Periksa status izin & langganan Web Push saat inisialisasi
  useEffect(() => {
    setPermissionStatus(getNotificationPermissionStatus());
    setSettings(getNotificationSettings());
    setPushSupported(isWebPushSupported());
    void refreshPushStatus();

    const onUpdated = () => {
      void refreshPushStatus();
    };
    window.addEventListener('ascend-web-push-updated', onUpdated);
    return () => window.removeEventListener('ascend-web-push-updated', onUpdated);
  }, [refreshPushStatus]);

  // Meminta izin notifikasi browser secara resmi & subscribe VAPID Web Push
  const requestPermission = useCallback(async () => {
    const res = await requestNotificationPermission();
    setPermissionStatus(getNotificationPermissionStatus());
    await refreshPushStatus();
    return res;
  }, [refreshPushStatus]);

  const subscribePush = useCallback(async () => {
    setIsSubscribingPush(true);
    try {
      const res = await subscribeToWebPush({ requestPermission: true });
      await refreshPushStatus();
      return res;
    } finally {
      setIsSubscribingPush(false);
    }
  }, [refreshPushStatus]);

  const unsubscribePush = useCallback(async () => {
    setIsSubscribingPush(true);
    try {
      const ok = await unsubscribeFromWebPush();
      await refreshPushStatus();
      return ok;
    } finally {
      setIsSubscribingPush(false);
    }
  }, [refreshPushStatus]);

  // Perbarui pengaturan notifikasi
  const updateSettings = useCallback((newSettings: Partial<DeviceNotificationSettings>) => {
    const updated = saveNotificationSettings(newSettings);
    setSettings(updated);
  }, []);

  // Kirim notifikasi uji coba ke perangkat
  const testNotification = useCallback(async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const success = await sendTestNotification();
      if (success) {
        setTestResult('Notifikasi berhasil dikirim ke perangkat Anda!');
      } else {
        const currentPerm = getNotificationPermissionStatus();
        if (currentPerm === 'denied') {
          setTestResult('Izin notifikasi diblokir oleh peramban. Silakan buka izin di setelan browser.');
        } else {
          setTestResult('Gagal mengirim notifikasi. Pastikan izin telah diberikan pada perangkat.');
        }
      }
    } catch (err: any) {
      setTestResult(err?.message || 'Terjadi kesalahan saat menguji notifikasi.');
    } finally {
      setIsTesting(false);
      await refreshPushStatus();
    }
  }, [refreshPushStatus]);

  // Verifikasi kesiapan push server & jadwal otomatis (tampil di dalam aplikasi tanpa kirim push ke perangkat)
  const testServerPush = useCallback(async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await sendServerPushTestNotification();
      setTestResult(res.message);
      return res;
    } catch (err: any) {
      const msg = err?.message || 'Gagal memeriksa status push notification di server.';
      setTestResult(msg);
      return { ok: false, sent: 0, message: msg };
    } finally {
      setIsTesting(false);
      await refreshPushStatus();
    }
  }, [refreshPushStatus]);

  return {
    permissionStatus,
    settings,
    isTesting,
    testResult,
    pushSupported,
    pushSubscribed,
    pushHasVapidKey,
    isSubscribingPush,
    requestPermission,
    subscribePush,
    unsubscribePush,
    updateSettings,
    testNotification,
    testServerPush,
  };
}
