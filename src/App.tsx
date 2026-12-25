import { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { MainDashboard } from './components/MainDashboard';
import { AppEntryChoiceModal } from './components/AppEntryChoiceModal';
import { AppSplashScreen } from './components/AppSplashScreen';
import { TypeformOnboarding, OnboardingResult } from './components/TypeformOnboarding';
import { authService, dbService, isValidSupabaseUserId } from './lib/supabaseService';
import { isSupabaseConfigured } from './lib/supabase';
import { sanitizeCachedProfile, sanitizeCachedUser } from './utils/admin';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { OnboardingFocus, UserProfile } from './types';
import { initialUserProfile } from './data/initialData';
import { getRealToday } from './utils/dateUtils';
import { CheckCircle2, Hand } from 'lucide-react';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  clearDevicePermissionsOnboardingPassed,
  markDevicePermissionsOnboardingPassed,
} from './utils/notifications';

const ONBOARDING_DONE_KEY = 'ascend_typeform_onboarding_done';
const AUTH_LOGGED_OUT_KEY = 'ascend_logged_out';

const hasExplicitlyLoggedOut = (): boolean => {
  try {
    return localStorage.getItem(AUTH_LOGGED_OUT_KEY) === 'true';
  } catch {
    return false;
  }
};

const getOnboardingStorageKey = (userId?: string): string => {
  if (userId && userId !== 'local-default-user') {
    return `${ONBOARDING_DONE_KEY}_${userId}`;
  }
  return ONBOARDING_DONE_KEY;
};

const getFocusGreetingSubtitle = (_focus?: OnboardingFocus): string => {
  return 'Bangun kebiasaan dan capai tujuan.';
};

const hasCompletedOnboardingForUser = (
  user?: SupabaseUser | null,
  profile?: UserProfile | null
): boolean => {
  if (user?.user_metadata?.onboarding_completed === true) return true;
  if (profile?.onboardingCompleted === true) return true;

  try {
    const key = getOnboardingStorageKey(user?.id);
    if (localStorage.getItem(key) === 'true') return true;
  } catch {
    // ignore storage errors
  }

  return false;
};

const getFallbackDefaultUser = (): SupabaseUser => {
  let createdAt = '';
  try {
    createdAt = localStorage.getItem('ascend_account_created_at') || '';
    if (!createdAt || createdAt === '2026-01-01T00:00:00.000Z') {
      createdAt = new Date().toISOString();
      localStorage.setItem('ascend_account_created_at', createdAt);
    }
  } catch {
    createdAt = new Date().toISOString();
  }

  return {
    id: 'local-default-user',
    app_metadata: {},
    user_metadata: { full_name: 'Pengguna Ascend' },
    aud: 'authenticated',
    created_at: createdAt,
  } as SupabaseUser;
};

export default function App() {
  const { isInstalled } = usePWAInstall();
  const prefersReducedMotion = useReducedMotion();
  const [showSplash, setShowSplash] = useState<boolean>(true);

  useEffect(() => {
    const splashDurationMs = prefersReducedMotion ? 280 : 1050;
    const timer = window.setTimeout(() => {
      setShowSplash(false);
    }, splashDurationMs);
    return () => window.clearTimeout(timer);
  }, [prefersReducedMotion]);

  const [currentUser, setCurrentUser] = useState<SupabaseUser>(() => {
    if (hasExplicitlyLoggedOut()) {
      return getFallbackDefaultUser();
    }
    try {
      const cached = localStorage.getItem('journalstream_current_user');
      if (cached) {
        return sanitizeCachedUser(JSON.parse(cached)) || getFallbackDefaultUser();
      }
    } catch {
      // ignore
    }
    return getFallbackDefaultUser();
  });

  const [currentProfile, setCurrentProfile] = useState<UserProfile | null>(() => {
    if (hasExplicitlyLoggedOut()) {
      return null;
    }
    try {
      const cached = localStorage.getItem('journalstream_user_profile');
      return cached ? sanitizeCachedProfile(JSON.parse(cached)) : null;
    } catch {
      return null;
    }
  });

  const [isAuthFlowOpen, setIsAuthFlowOpen] = useState<boolean>(() => {
    try {
      if (hasExplicitlyLoggedOut()) return true;
      const hasCompleted = localStorage.getItem('journalstream_has_completed_welcome') === 'true';
      return !hasCompleted;
    } catch {
      return true;
    }
  });

  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(() => {
    try {
      if (hasExplicitlyLoggedOut()) return false;
      const hasCompletedWelcome =
        localStorage.getItem('journalstream_has_completed_welcome') === 'true';
      if (!hasCompletedWelcome) return false;

      const cachedUserRaw = localStorage.getItem('journalstream_current_user');
      const cachedProfileRaw = localStorage.getItem('journalstream_user_profile');
      const parsedUser = cachedUserRaw ? sanitizeCachedUser(JSON.parse(cachedUserRaw) as SupabaseUser) : null;
      const parsedProfile = cachedProfileRaw ? sanitizeCachedProfile(JSON.parse(cachedProfileRaw) as UserProfile) : null;
      return !hasCompletedOnboardingForUser(parsedUser, parsedProfile);
    } catch {
      return false;
    }
  });

  const [pendingForceOnboarding, setPendingForceOnboarding] = useState<boolean>(false);

  const [openedViaInstallAction] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('action') === 'install';
    } catch {
      return false;
    }
  });

  const [showEntryChoiceModal, setShowEntryChoiceModal] = useState<boolean>(openedViaInstallAction);

  const [pendingWelcomeToast, setPendingWelcomeToast] = useState<string | null>(null);
  const [welcomeGreeting, setWelcomeGreeting] = useState<{ text: string; key: number } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const welcomeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (welcomeTimerRef.current !== null) {
        window.clearTimeout(welcomeTimerRef.current);
      }
    };
  }, []);

  const showWelcomeGreeting = useCallback((msg: string) => {
    if (welcomeTimerRef.current !== null) {
      window.clearTimeout(welcomeTimerRef.current);
      welcomeTimerRef.current = null;
    }
    setWelcomeGreeting({ text: msg, key: Date.now() });
    welcomeTimerRef.current = window.setTimeout(() => {
      setWelcomeGreeting(null);
      welcomeTimerRef.current = null;
    }, 3400);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  }, []);

  // Bersihkan query parameter ?action=install dari URL setelah dibaca, atau tutup otomatis jika sudah standalone
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'install') {
        window.history.replaceState({}, '', window.location.pathname);
        if (isInstalled) {
          setShowEntryChoiceModal(false);
        }
      }
    } catch {
      // ignore
    }
  }, [isInstalled]);

  // Pengecekan sesi Supabase berjalan murni secara asynchronous di latar belakang tanpa menahan render
  useEffect(() => {
    let isMounted = true;

    const syncSessionInBackground = async () => {
      try {
        if (!isSupabaseConfigured() || hasExplicitlyLoggedOut()) return;

        const session = await authService.getSession().catch(() => null);
        if (!isMounted || !session?.user || hasExplicitlyLoggedOut()) return;

        setCurrentUser(session.user);
        try {
          localStorage.setItem('journalstream_current_user', JSON.stringify(sanitizeCachedUser(session.user)));
        } catch {}

        const profile = await dbService.ensureUserProfileInitialized(
          session.user.id,
          session.user.email,
          session.user.user_metadata?.full_name || session.user.user_metadata?.name
        ).catch(() => null);

        if (isMounted && profile && !hasExplicitlyLoggedOut()) {
          let mergedProfile: UserProfile = profile;
          setCurrentProfile((prev) => {
            mergedProfile = {
              ...profile,
              primaryFocus: prev?.primaryFocus ?? session.user.user_metadata?.primary_focus,
              reminderEnabled:
                prev?.reminderEnabled ?? session.user.user_metadata?.reminder_enabled,
              notificationPermission:
                prev?.notificationPermission ??
                session.user.user_metadata?.notification_permission,
              onboardingCompleted:
                prev?.onboardingCompleted ??
                Boolean(session.user.user_metadata?.onboarding_completed),
            };
            return mergedProfile;
          });
          try {
            localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(mergedProfile)));
          } catch {}
        }
      } catch (err) {
        console.warn('Background session sync notice:', err);
      }
    };

    syncSessionInBackground();

    let unsubscribe = () => {};
    try {
      unsubscribe = authService.onAuthStateChange(async (user) => {
        if (!isMounted) return;
        if (user && !hasExplicitlyLoggedOut()) {
          setCurrentUser(user);
          try {
            localStorage.setItem('journalstream_current_user', JSON.stringify(sanitizeCachedUser(user)));
          } catch {}

          const hasCompletedPreviously = (() => {
            try {
              return (
                !hasExplicitlyLoggedOut() &&
                localStorage.getItem('journalstream_has_completed_welcome') === 'true'
              );
            } catch {
              return false;
            }
          })();

          if (hasCompletedPreviously) {
            setIsAuthFlowOpen(false);
          }

          try {
            const profile = await dbService.ensureUserProfileInitialized(
              user.id,
              user.email,
              user.user_metadata?.full_name || user.user_metadata?.name
            );
            if (isMounted && profile) {
              const mergedProfile: UserProfile = {
                ...profile,
                primaryFocus: profile.primaryFocus ?? user.user_metadata?.primary_focus,
                reminderEnabled:
                  profile.reminderEnabled ?? user.user_metadata?.reminder_enabled,
                notificationPermission:
                  profile.notificationPermission ??
                  user.user_metadata?.notification_permission,
                onboardingCompleted:
                  profile.onboardingCompleted ??
                  Boolean(user.user_metadata?.onboarding_completed),
              };
              setCurrentProfile(mergedProfile);
              try {
                localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(mergedProfile)));
              } catch {}
              if (hasCompletedPreviously && !hasCompletedOnboardingForUser(user, mergedProfile)) {
                setNeedsOnboarding(true);
              }
            }
          } catch (e) {
            console.warn('Gagal menyinkronkan profil saat auth berubah:', e);
          }
        }
      });
    } catch (e) {
      console.warn('onAuthStateChange notice:', e);
    }

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const completeEntryAndOpenDashboard = useCallback(
    (
      welcomeText?: string,
      forceOnboarding = false,
      overrideUser?: SupabaseUser | null,
      overrideProfile?: UserProfile | null
    ) => {
      setShowEntryChoiceModal(false);

      const hasAuthenticatedSession = (() => {
        if (welcomeText || pendingWelcomeToast || overrideUser) return true;
        try {
          return (
            Boolean(localStorage.getItem('journalstream_current_user')) ||
            localStorage.getItem('journalstream_has_completed_welcome') === 'true'
          );
        } catch {
          return false;
        }
      })();

      if (hasAuthenticatedSession) {
        const targetUser = overrideUser ?? currentUser;
        const targetProfile = overrideProfile ?? currentProfile;
        const shouldRunOnboarding =
          forceOnboarding ||
          pendingForceOnboarding ||
          !hasCompletedOnboardingForUser(targetUser, targetProfile);

        setPendingForceOnboarding(false);
        setNeedsOnboarding(shouldRunOnboarding);
        setIsAuthFlowOpen(false);
        try {
          localStorage.removeItem(AUTH_LOGGED_OUT_KEY);
          localStorage.setItem('journalstream_has_completed_welcome', 'true');
        } catch {}

        const msg = welcomeText || pendingWelcomeToast;
        if (msg) {
          setPendingWelcomeToast(null);
          showWelcomeGreeting(msg);
        }
      }
    },
    [currentProfile, currentUser, pendingForceOnboarding, pendingWelcomeToast, showWelcomeGreeting]
  );

  // Callback setelah pengguna berhasil Login atau Daftar akun dari form
  const handleAuthSuccess = (
    user: SupabaseUser,
    initialProf?: UserProfile,
    meta?: { isNewUser?: boolean }
  ) => {
    setCurrentUser(user);
    try {
      localStorage.removeItem(AUTH_LOGGED_OUT_KEY);
      localStorage.setItem('journalstream_current_user', JSON.stringify(sanitizeCachedUser(user)));
    } catch {}
    if (initialProf) {
      setCurrentProfile(initialProf);
      try {
        localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(initialProf)));
      } catch {}
    }

    const displayName = user.user_metadata?.full_name || user.email || 'Pengguna';
    const welcomeMsg = `Selamat datang, ${displayName}!`;
    const isNewUser = Boolean(meta?.isNewUser);

    if (showEntryChoiceModal) {
      setPendingForceOnboarding(isNewUser);
      setPendingWelcomeToast(welcomeMsg);
      return;
    }

    completeEntryAndOpenDashboard(welcomeMsg, isNewUser, user, initialProf ?? null);
  };

  const handleContinueAsGuest = () => {
    try {
      localStorage.removeItem(AUTH_LOGGED_OUT_KEY);
      localStorage.setItem('journalstream_current_user', JSON.stringify(currentUser));
      let createdAt = localStorage.getItem('ascend_account_created_at');
      if (!createdAt || createdAt === '2026-01-01T00:00:00.000Z') {
        localStorage.setItem('ascend_account_created_at', new Date().toISOString());
      }
      if (!localStorage.getItem('ascend_theme')) {
        localStorage.setItem('ascend_theme', 'light');
      }
    } catch {}

    const welcomeMsg = 'Selamat datang di Ascend Journal! (Mode Tamu)';
    const shouldOnboardGuest = !hasCompletedOnboardingForUser(currentUser, currentProfile);

    if (showEntryChoiceModal) {
      setPendingForceOnboarding(shouldOnboardGuest);
      setPendingWelcomeToast(welcomeMsg);
      return;
    }

    completeEntryAndOpenDashboard(welcomeMsg, shouldOnboardGuest, currentUser, currentProfile);
  };

  const handleOnboardingComplete = useCallback(
    (result: OnboardingResult) => {
      const completedAt = new Date().toISOString();
      const realToday = getRealToday();
      const baseProfile: UserProfile = currentProfile ?? {
        ...initialUserProfile,
        monthIndex: realToday.monthIndex,
        monthName: realToday.monthName,
        year: realToday.year,
        selectedDay: realToday.day,
        totalDaysInMonth: realToday.totalDaysInMonth,
        firstAppOpenAt: completedAt,
      };

      const updatedProfile: UserProfile = {
        ...baseProfile,
        name: result.nickname || baseProfile.name,
        greetingSubtitle: getFocusGreetingSubtitle(result.primaryFocus),
        primaryFocus: result.primaryFocus,
        reminderEnabled: result.reminderEnabled,
        notificationPermission: result.notificationPermission,
        onboardingCompleted: true,
        onboardingCompletedAt: completedAt,
      };

      const updatedUser: SupabaseUser = {
        ...currentUser,
        user_metadata: {
          ...currentUser.user_metadata,
          full_name: updatedProfile.name,
          name: updatedProfile.name,
          primary_focus: result.primaryFocus,
          reminder_enabled: result.reminderEnabled,
          notification_permission: result.notificationPermission,
          onboarding_completed: true,
          onboarding_completed_at: completedAt,
        },
      };

      setCurrentUser(updatedUser);
      setCurrentProfile(updatedProfile);
      setNeedsOnboarding(false);
      setPendingForceOnboarding(false);

      try {
        localStorage.setItem(getOnboardingStorageKey(currentUser?.id), 'true');
        markDevicePermissionsOnboardingPassed();
        localStorage.setItem('journalstream_current_user', JSON.stringify(sanitizeCachedUser(updatedUser)));
        localStorage.setItem('journalstream_user_profile', JSON.stringify(sanitizeCachedProfile(updatedProfile)));
      } catch {
        // ignore storage errors
      }

      if (isValidSupabaseUserId(currentUser?.id)) {
        dbService.syncOnboardingPreferences(currentUser.id, updatedProfile).catch(() => {});
      }

      showToast(`Profil ${updatedProfile.name || 'Anda'} siap! Selamat beraktivitas.`);
    },
    [currentProfile, currentUser, showToast]
  );

  const handleUserChange = useCallback((user: SupabaseUser | null) => {
    if (user) {
      setCurrentUser(user);
      try {
        localStorage.setItem('journalstream_current_user', JSON.stringify(sanitizeCachedUser(user)));
      } catch {}
    } else {
      setCurrentUser(getFallbackDefaultUser());
      try {
        localStorage.removeItem('journalstream_current_user');
      } catch {}
    }
  }, []);

  // Keluar dari akun (Logout)
  const handleLogout = async () => {
    try {
      localStorage.setItem(AUTH_LOGGED_OUT_KEY, 'true');
      localStorage.removeItem('journalstream_current_user');
      localStorage.removeItem('journalstream_user_profile');
      localStorage.removeItem('journalstream_has_completed_welcome');
      localStorage.removeItem(ONBOARDING_DONE_KEY);
      clearDevicePermissionsOnboardingPassed();
    } catch {}

    setCurrentUser(getFallbackDefaultUser());
    setCurrentProfile(null);
    setShowEntryChoiceModal(false);
    setPendingWelcomeToast(null);
    setPendingForceOnboarding(false);
    setNeedsOnboarding(false);
    setIsAuthFlowOpen(true);

    try {
      await authService.signOut();
    } catch (err) {
      console.warn('Sign out error:', err);
    } finally {
      try {
        localStorage.setItem(AUTH_LOGGED_OUT_KEY, 'true');
      } catch {}
      showToast('Berhasil keluar dari akun. Sampai jumpa kembali!');
    }
  };

  return (
    <>
      <AnimatePresence>
        {showSplash && <AppSplashScreen key="ascend-splash" />}
      </AnimatePresence>

      {/* 1. Layar Sambutan & Auth Flow (Welcome Splash -> Login / Register) */}
      {isAuthFlowOpen ? (
        <AuthScreen
          onAuthSuccess={handleAuthSuccess}
          showToast={showToast}
          onContinueAsGuest={handleContinueAsGuest}
        />
      ) : needsOnboarding ? (
        /* 2. Alur Pertanyaan Onboarding Pengguna Baru tepat sebelum masuk ke Beranda */
        <TypeformOnboarding
          initialName={
            currentProfile?.name ||
            currentUser?.user_metadata?.full_name ||
            currentUser?.user_metadata?.name ||
            ''
          }
          onComplete={handleOnboardingComplete}
        />
      ) : (
        /* 3. Halaman Beranda / Dasbor Utama */
        <MainDashboard
          currentUser={currentUser}
          initialProfile={currentProfile}
          onLogout={handleLogout}
          onUserChange={handleUserChange}
        />
      )}

      {/* Modal 2 Opsi setelah pengguna mengklik Masuk: Download Aplikasi atau Lanjutkan di Chrome */}
      <AppEntryChoiceModal
        isOpen={showEntryChoiceModal}
        onContinueInChrome={() => completeEntryAndOpenDashboard()}
        onClose={() => completeEntryAndOpenDashboard()}
        autoPromptInstall={openedViaInstallAction}
      />

      {/* Ucapan Selamat Datang: muncul dari bawah, ikon tangan menyapa, lalu turun menghilang */}
      <AnimatePresence>
        {welcomeGreeting && (
          <div className="fixed bottom-[calc(86px+env(safe-area-inset-bottom,0px))] md:bottom-7 inset-x-4 flex justify-center pointer-events-none z-[120]">
            <motion.div
              key={welcomeGreeting.key}
              role="status"
              aria-live="polite"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 56, scale: 0.96 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 64, scale: 0.96 }}
              transition={{
                duration: prefersReducedMotion ? 0.16 : 0.42,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="will-change-transform bg-[#0F1B2E] border border-amber-400/35 text-white px-4 py-3 rounded-2xl shadow-[0_14px_36px_-10px_rgba(0,0,0,0.68),0_0_20px_-8px_rgba(251,191,36,0.35)] flex items-center gap-3 max-w-sm"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
                <motion.span
                  className="inline-flex items-center justify-center origin-[70%_80%] will-change-transform"
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { rotate: [0, 20, -14, 20, -10, 14, 0] }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 1.35, ease: 'easeInOut', repeat: 1, delay: 0.18 }
                  }
                >
                  <Hand className="w-5 h-5 stroke-[2.2]" />
                </motion.span>
              </div>
              <span className="text-sm font-bold text-slate-50 leading-snug break-words">
                {welcomeGreeting.text}
              </span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Global Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 animate-in fade-in slide-in-from-bottom-5 duration-200 pointer-events-none">
          <div className="bg-slate-900/95 border border-emerald-500/40 text-white px-4 py-3 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center gap-3">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-slate-100">{toastMessage}</span>
          </div>
        </div>
      )}
    </>
  );
}
