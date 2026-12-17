import React, { useEffect } from 'react';
import {
  hasPassedDevicePermissionsOnboarding,
  isWebNotificationSupported,
  requestInitialDevicePermissions,
  subscribeToWebPush,
} from '../utils/notifications';
import { initServiceWorkerPushMessageListener } from '../utils/pushNotifications';

interface DeviceNotificationPermissionPromptProps {
  onPermissionChanged?: (status: 'granted' | 'denied' | 'default') => void;
  isLight?: boolean;
}

export const DeviceNotificationPermissionPrompt: React.FC<DeviceNotificationPermissionPromptProps> = ({
  onPermissionChanged,
}) => {
  useEffect(() => {
    let cancelled = false;
    const alreadyTriggered = hasPassedDevicePermissionsOnboarding();
    const stopPushMsgListener = initServiceWorkerPushMessageListener();

    // Jika izin notifikasi sudah granted sebelumnya, pastikan PushSubscription VAPID tetap tersinkron ke Supabase
    if (isWebNotificationSupported() && Notification.permission === 'granted') {
      void subscribeToWebPush({ requestPermission: false });
    }

    const runPermissionRequests = () => {
      if (cancelled) return;
      void requestInitialDevicePermissions().then(() => {
        if (!cancelled && onPermissionChanged && isWebNotificationSupported()) {
          onPermissionChanged(Notification.permission);
        }
      });
    };

    // Jika belum pernah diminta pada klik masuk, picu langsung pada sentuhan/klik pertama di aplikasi
    // agar kartu izin resmi dari Google/Chrome muncul (Chrome memblokir popup izin yang dipanggil tanpa klik).
    if (!alreadyTriggered) {
      window.addEventListener('pointerdown', runPermissionRequests, { once: true, capture: true });
      window.addEventListener('keydown', runPermissionRequests, { once: true, capture: true });
    }

    return () => {
      cancelled = true;
      stopPushMsgListener();
      window.removeEventListener('pointerdown', runPermissionRequests, { capture: true });
      window.removeEventListener('keydown', runPermissionRequests, { capture: true });
    };
  }, [onPermissionChanged]);

  return null;
};

