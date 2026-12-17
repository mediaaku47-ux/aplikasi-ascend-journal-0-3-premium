import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { 
  Eye, 
  EyeClosed, 
  AlertCircle, 
  CheckCircle2, 
  X,
  KeyRound, 
  Check, 
  ShieldCheck,
  User as UserIcon,
  HelpCircle,
  Mail,
  Lock,
  ArrowLeft,
  Leaf,
  Sparkles,
  Clock
} from 'lucide-react';
import { authService, getReadableAuthError, dbService } from '../lib/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { UserProfile } from '../types';
import { SecurityAuditModal } from './SecurityAuditModal';
import { AppLogo } from './AppLogo';
import { PreLoginOnboardingSlides } from './PreLoginOnboardingSlides';
import {
  LoginRateLimitState,
  getLocalLoginRateLimit,
  recordLocalFailedLoginAttempt,
  resetLocalLoginRateLimit,
  syncServerLoginRateLimit,
  reportLoginAttemptToServer,
  getMaxAttemptsForStage,
  getNextLockoutDurationMs,
  getLockoutDurationLabel,
  formatLockoutCountdown,
} from '../utils/loginRateLimit';

const LOGIN_COACH_MARK_STORAGE_KEY = 'ascend_login_new_user_coach_mark_dismissed';
const ONBOARDING_COMPLETED_STORAGE_KEY = 'ascend_onboarding_completed';
const FIRST_VISIT_DONE_STORAGE_KEY = 'ascend_first_visit_done';

interface AuthFieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
}

const isValidEmailFormat = (value: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const hasCompletedPreLoginOnboarding = (): boolean => {
  try {
    if (
      localStorage.getItem(ONBOARDING_COMPLETED_STORAGE_KEY) === 'true' ||
      localStorage.getItem(FIRST_VISIT_DONE_STORAGE_KEY) === 'true' ||
      localStorage.getItem('journalstream_has_completed_welcome') === 'true' ||
      localStorage.getItem('ascend_typeform_onboarding_done') === 'true'
    ) {
      return true;
    }
    const cachedUser = localStorage.getItem('journalstream_current_user');
    if (cachedUser) {
      return true;
    }
  } catch {
    // Ignore storage errors
  }
  return false;
};

const markPreLoginOnboardingCompleted = (): void => {
  try {
    localStorage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, 'true');
    localStorage.setItem(FIRST_VISIT_DONE_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
};

interface AuthScreenProps {
  onAuthSuccess: (
    user: SupabaseUser,
    initialProfile?: UserProfile,
    meta?: { isNewUser?: boolean }
  ) => void;
  showToast: (msg: string) => void;
  initialMode?: 'welcome' | 'onboarding' | 'login' | 'register';
  onContinueAsGuest?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthSuccess,
  showToast,
  initialMode = 'welcome',
  onContinueAsGuest,
}) => {
  const [mode, setMode] = useState<'welcome' | 'onboarding' | 'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem('journalstream_remembered_email') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [rememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authMorphSuccess, setAuthMorphSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isMountedRef = useRef(true);

  // Modals
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean>(() => isSupabaseConfigured());
  const [showRegisterCoachMark, setShowRegisterCoachMark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOGIN_COACH_MARK_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [rateLimit, setRateLimit] = useState<LoginRateLimitState>(() =>
    getLocalLoginRateLimit(email)
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const isLockedOut = mode === 'login' && rateLimit.lockedUntil > nowMs;
  const remainingLockoutMs = isLockedOut ? Math.max(0, rateLimit.lockedUntil - nowMs) : 0;
  const currentMaxAttempts = getMaxAttemptsForStage(rateLimit.stage);
  const remainingAttempts = Math.max(0, currentMaxAttempts - rateLimit.failedAttempts);
  const nextLockoutLabel = getLockoutDurationLabel(getNextLockoutDurationMs(rateLimit.stage));
  const activeLockoutLabel = getLockoutDurationLabel(
    getNextLockoutDurationMs(Math.max(0, rateLimit.stage - 1))
  );

  const dismissRegisterCoachMark = () => {
    setShowRegisterCoachMark(false);
    try {
      localStorage.setItem(LOGIN_COACH_MARK_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    setIsConfigured(isSupabaseConfigured());
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Sinkronkan status batas percobaan login secara persisten saat halaman dibuka atau email berubah
  useEffect(() => {
    if (mode !== 'login') return;
    const localState = getLocalLoginRateLimit(email, Date.now());
    setRateLimit(localState);
    setNowMs(Date.now());

    const timer = window.setTimeout(() => {
      void syncServerLoginRateLimit(email).then((merged) => {
        if (merged && isMountedRef.current) {
          setRateLimit(merged);
          setNowMs(Date.now());
        }
      });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [email, mode]);

  // Perbarui hitung mundur sisa jeda tiap detik dan buka kunci otomatis ketika jeda selesai
  useEffect(() => {
    if (mode !== 'login' || rateLimit.lockedUntil <= 0) return;

    const intervalId = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (currentNow >= rateLimit.lockedUntil) {
        const unlocked = getLocalLoginRateLimit(email, currentNow);
        setRateLimit(unlocked);
        void syncServerLoginRateLimit(email).then((merged) => {
          if (merged && isMountedRef.current) {
            setRateLimit(merged);
          }
        });
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [email, mode, rateLimit.lockedUntil]);

  const clearFieldError = (field: keyof AuthFieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateForm = (): boolean => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const nextErrors: AuthFieldErrors = {};
    const emailTrimmed = email.trim();

    if (mode === 'register' && !fullName.trim()) {
      nextErrors.fullName = 'Nama lengkap wajib diisi.';
    }

    if (!emailTrimmed) {
      nextErrors.email = 'Alamat email wajib diisi.';
    } else if (!isValidEmailFormat(emailTrimmed)) {
      nextErrors.email = 'Format email tidak valid (contoh: nama@domain.com).';
    }

    if (!password) {
      nextErrors.password = 'Kata sandi wajib diisi.';
    } else if (password.length < 6) {
      nextErrors.password = 'Kata sandi minimal 6 karakter.';
    }

    if (mode === 'register') {
      if (!confirmPassword) {
        nextErrors.confirmPassword = 'Konfirmasi kata sandi wajib diisi.';
      } else if (password !== confirmPassword) {
        nextErrors.confirmPassword = 'Konfirmasi kata sandi tidak cocok.';
      }

      if (!agreedToTerms) {
        nextErrors.terms = 'Centang persetujuan keamanan akun terlebih dahulu.';
      }
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const recordLoginFailure = async () => {
    const localUpdated = recordLocalFailedLoginAttempt(email, Date.now());
    if (isMountedRef.current) {
      setRateLimit(localUpdated);
      setNowMs(Date.now());
    }
    const serverMerged = await reportLoginAttemptToServer(email, 'failure');
    if (serverMerged && isMountedRef.current) {
      setRateLimit(serverMerged);
      setNowMs(Date.now());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'login') {
      const currentNow = Date.now();
      const localCheck = getLocalLoginRateLimit(email, currentNow);
      if (localCheck.lockedUntil > currentNow) {
        setRateLimit(localCheck);
        setNowMs(currentNow);
        return;
      }
    }

    if (!validateForm()) return;

    setLoading(true);
    setAuthMorphSuccess(false);
    setErrorMessage(null);
    setFieldErrors({});
    setSuccessMessage(null);

    try {
      if (mode === 'login') {
        const serverCheck = await syncServerLoginRateLimit(email);
        const nowAfterSync = Date.now();
        if (serverCheck && serverCheck.lockedUntil > nowAfterSync) {
          if (isMountedRef.current) {
            setRateLimit(serverCheck);
            setNowMs(nowAfterSync);
          }
          setLoading(false);
          return;
        }
      }

      if (rememberMe && email.trim()) {
        localStorage.setItem('journalstream_remembered_email', email.trim());
      } else if (!rememberMe) {
        localStorage.removeItem('journalstream_remembered_email');
      }

      if (mode === 'login') {
        const res = await authService.signIn(email, password);
        if (res.user) {
          const freshReset = resetLocalLoginRateLimit(email);
          if (isMountedRef.current) {
            setRateLimit(freshReset);
          }
          void reportLoginAttemptToServer(email, 'success', res.session?.access_token);

          markPreLoginOnboardingCompleted();
          const profile = await dbService.ensureUserProfileInitialized(
            res.user.id, 
            res.user.email, 
            res.user.user_metadata?.full_name
          );
          if (!isMountedRef.current) return;
          setAuthMorphSuccess(true);
          await new Promise((resolve) =>
            setTimeout(resolve, prefersReducedMotion ? 350 : 880)
          );
          if (!isMountedRef.current) return;
          onAuthSuccess(res.user, profile, { isNewUser: false });
        } else {
          await recordLoginFailure();
          setFieldErrors({
            email: 'Periksa kembali email Anda.',
            password: 'Kata sandi atau email tidak cocok. Silakan periksa kembali.',
          });
        }
      } else if (mode === 'register') {
        const res = await authService.signUp(email, password, fullName);
        if (res.user) {
          markPreLoginOnboardingCompleted();
          const registeredTime = new Date().toISOString();
          try {
            localStorage.setItem('ascend_account_created_at', registeredTime);
            localStorage.setItem('ascend_theme', 'light');
          } catch {}

          if (res.session) {
            const profile = await dbService.ensureUserProfileInitialized(
              res.user.id,
              res.user.email,
              fullName
            );
            if (profile) {
              profile.accountCreatedAt = registeredTime;
            }
            if (!isMountedRef.current) return;
            setAuthMorphSuccess(true);
            await new Promise((resolve) =>
              setTimeout(resolve, prefersReducedMotion ? 350 : 880)
            );
            if (!isMountedRef.current) return;
            showToast(`Akun berhasil dibuat! Selamat datang, ${fullName || res.user.email}.`);
            onAuthSuccess(res.user, profile, { isNewUser: true });
          } else {
            if (!isMountedRef.current) return;
            setAuthMorphSuccess(true);
            await new Promise((resolve) =>
              setTimeout(resolve, prefersReducedMotion ? 350 : 850)
            );
            if (!isMountedRef.current) return;
            setAuthMorphSuccess(false);
            setSuccessMessage('Pendaftaran berhasil! Silakan masuk dengan email dan kata sandi Anda.');
            showToast('Pendaftaran akun berhasil! Silakan masuk.');
            setMode('login');
          }
        }
      }
    } catch (err: any) {
      setAuthMorphSuccess(false);
      const rawMsg = String(err?.message || err || '');
      const rawLower = rawMsg.toLowerCase();
      console.warn('Auth Notice:', rawMsg);
      const isAlreadyRegistered =
        rawLower.includes('already registered') ||
        rawLower.includes('user already exists');

      if (mode === 'register' && isAlreadyRegistered) {
        setMode('login');
        setAgreedToTerms(false);
        setSuccessMessage(null);
        setErrorMessage(null);
        setFieldErrors({
          email: 'Email ini sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
        });
        showToast('Email sudah terdaftar. Silakan masuk ke akun Anda.');
        return;
      }

      if (mode === 'login' && err?.code !== 'SUPABASE_NOT_CONFIGURED') {
        await recordLoginFailure();
      }

      let friendlyMsg = getReadableAuthError(err);
      friendlyMsg = friendlyMsg
        .replace(/supabase\s*auth/gi, 'sistem akun')
        .replace(/supabase\s*dashboard/gi, 'sistem')
        .replace(/supabase/gi, 'server pusat');
      const friendlyLower = friendlyMsg.toLowerCase();

      if (
        rawLower.includes('invalid login credentials') ||
        rawLower.includes('invalid_grant') ||
        friendlyLower.includes('tidak cocok')
      ) {
        setFieldErrors({
          email: 'Periksa kembali email yang digunakan.',
          password: 'Kata sandi salah atau tidak cocok dengan email tersebut.',
        });
      } else if (
        rawLower.includes('password') ||
        friendlyLower.includes('kata sandi') ||
        friendlyLower.includes('6 karakter')
      ) {
        setFieldErrors({ password: friendlyMsg });
      } else if (
        rawLower.includes('email') ||
        rawLower.includes('user not found') ||
        friendlyLower.includes('email')
      ) {
        setFieldErrors({ email: friendlyMsg });
      } else {
        setErrorMessage(friendlyMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      setForgotError('Alamat email wajib diisi.');
      return;
    }
    if (!isValidEmailFormat(forgotEmail)) {
      setForgotError('Format email tidak valid (contoh: nama@domain.com).');
      return;
    }
    setForgotError(null);
    setForgotSuccess(true);
    showToast('Tautan pemulihan kata sandi telah dikirim ke email Anda.');
    setTimeout(() => {
      setShowForgotModal(false);
      setForgotSuccess(false);
      setForgotEmail('');
      setForgotError(null);
    }, 2800);
  };

  const handleGuestEntry = () => {
    markPreLoginOnboardingCompleted();
    const guestCreatedAt = new Date().toISOString();
    try {
      localStorage.setItem('ascend_account_created_at', guestCreatedAt);
      if (!localStorage.getItem('ascend_theme')) {
        localStorage.setItem('ascend_theme', 'light');
      }
    } catch {}
    if (onContinueAsGuest) {
      onContinueAsGuest();
    } else {
      const guestUser: SupabaseUser = {
        id: 'guest-' + Date.now(),
        app_metadata: {},
        user_metadata: { full_name: 'Tamu Ascend' },
        aud: 'authenticated',
        created_at: guestCreatedAt,
      } as SupabaseUser;
      onAuthSuccess(guestUser, undefined, { isNewUser: true });
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#00271E] text-white flex flex-col justify-between selection:bg-[#2DD4BF] selection:text-[#00271E] relative overflow-x-hidden font-sans">
      
      {/* ========================================================================= */}
      {/* 1. HALAMAN SAMBUTAN / PEMBUKA (SPLASH / WELCOME SCREEN)                   */}
      {/* ========================================================================= */}
      <AnimatePresence mode="wait">
        {mode === 'welcome' && (
          <motion.div
            key="welcome-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.35, ease: 'easeInOut' }}
            className="flex-1 flex flex-col justify-between min-h-screen relative w-full overflow-hidden"
            style={{
              background: 'radial-gradient(ellipse at 50% 25%, #054D3D 0%, #003629 45%, #00221A 85%, #001812 100%)',
            }}
          >
            {/* Subtle Organic Leaf Silhouettes Vector Accent */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25">
              <svg 
                className="absolute -top-12 -right-12 w-96 h-96 text-emerald-400/20 fill-current" 
                viewBox="0 0 200 200"
              >
                <path d="M45,-76.4C58.3,-69.3,69,-56.9,76.6,-42.6C84.2,-28.3,88.7,-12.1,86.5,3.3C84.3,18.7,75.4,33.3,64.8,45.8C54.2,58.3,41.9,68.7,27.7,74.7C13.5,80.7,-2.6,82.3,-18.2,78.7C-33.8,75.1,-48.9,66.3,-60.7,54.2C-72.5,42.1,-81,26.7,-83.4,10.2C-85.8,-6.3,-82.1,-23.9,-73.2,-38.3C-64.3,-52.7,-50.2,-63.9,-35.6,-70.3C-21,-76.7,-5.9,-78.3,9,-79.8C23.9,-81.3,31.7,-83.5,45,-76.4Z" transform="translate(100 100)" />
              </svg>
              <svg 
                className="absolute -bottom-20 -left-20 w-80 h-80 text-teal-300/15 fill-current" 
                viewBox="0 0 200 200"
              >
                <path d="M41.7,-70.9C53.1,-64.7,60.9,-51.7,67.8,-38.4C74.7,-25.1,80.7,-11.5,80.2,1.8C79.7,15.1,72.7,28.1,64,39.7C55.3,51.3,44.9,61.5,32.7,68.2C20.5,74.9,6.5,78.1,-7.2,77.2C-20.9,76.3,-34.3,71.3,-45.7,63.1C-57.1,54.9,-66.5,43.5,-72.6,30.3C-78.7,17.1,-81.5,2.1,-79.4,-12.1C-77.3,-26.3,-70.3,-39.7,-60,-48.7C-49.7,-57.7,-36.1,-62.3,-23.4,-67.7C-10.7,-73.1,1.1,-79.3,15.2,-79.7C29.3,-80.1,30.3,-77.1,41.7,-70.9Z" transform="translate(100 100)" />
              </svg>
              {/* Natural botanical leaf branch silhouette */}
              <svg 
                className="absolute top-1/4 -left-10 w-48 h-48 text-emerald-300/10 pointer-events-none rotate-45"
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="1.2"
              >
                <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
              </svg>
              <svg 
                className="absolute bottom-1/3 -right-8 w-44 h-44 text-teal-300/10 pointer-events-none -rotate-12"
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="1.2"
              >
                <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
              </svg>
            </div>

            {/* Center Hero Content (Aesthetic & Minimalist per user reference) */}
            <main className="relative z-20 w-full max-w-xl mx-auto px-6 py-8 flex-1 flex flex-col items-center justify-center text-center">
              {/* App Emblem Icon (Inline SVG Logo) */}
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] sm:rounded-[32px] p-3 bg-gradient-to-tr from-[#04362A]/90 via-[#022A21]/90 to-[#084D3D]/90 border border-emerald-400/35 shadow-[0_16px_45px_rgba(0,0,0,0.45),0_0_30px_rgba(45,212,191,0.2)] flex items-center justify-center mb-4 backdrop-blur-sm"
              >
                <AppLogo size="2xl" theme="dark" />
              </motion.div>

              <motion.span
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12 }}
                className="inline-flex flex-col items-center leading-tight select-none"
              >
                <span className="font-['Montserrat',sans-serif] font-extrabold text-2xl sm:text-3xl tracking-[0.14em] uppercase leading-none bg-clip-text text-transparent bg-gradient-to-b from-[#FBBF24] to-[#F59E0B]">
                  ASCEND
                </span>
                <span className="font-['Montserrat',sans-serif] font-semibold text-xs sm:text-sm tracking-[0.34em] uppercase block mt-1.5 text-[#5EEAD4]">
                  JOURNAL
                </span>
              </motion.span>
            </main>

            {/* Bottom Action: Compact Sleek Button */}
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.25 }}
              className="relative z-20 w-full flex justify-center pb-10 sm:pb-14 px-6"
            >
              <button
                type="button"
                id="btn-welcome-signin"
                onClick={() => {
                  setErrorMessage(null);
                  setFieldErrors({});
                  setSuccessMessage(null);
                  if (hasCompletedPreLoginOnboarding()) {
                    setMode('login');
                  } else {
                    setMode('onboarding');
                  }
                }}
                className="min-h-[48px] px-8 py-3 rounded-full bg-gradient-to-r from-[#10B981] via-[#059669] to-[#047857] hover:brightness-110 active:scale-[0.98] text-white font-bold text-xs sm:text-sm tracking-wide uppercase transition-all shadow-[0_10px_25px_rgba(16,185,129,0.35),0_0_15px_rgba(16,185,129,0.2)] border border-emerald-400/40 flex items-center justify-center gap-2 cursor-pointer select-none font-['Plus_Jakarta_Sans',sans-serif]"
              >
                <span>Masuk</span>
                <span className="text-base font-bold">→</span>
              </button>
            </motion.div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* 1B. 3 SLIDE ONBOARDING PENGGUNA BARU                                      */}
        {/* ========================================================================= */}
        {mode === 'onboarding' && (
          <motion.div
            key="prelogin-onboarding-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeInOut' }}
            className="flex-1 min-h-screen w-full"
          >
            <PreLoginOnboardingSlides
              onFinish={() => {
                markPreLoginOnboardingCompleted();
                setErrorMessage(null);
                setFieldErrors({});
                setSuccessMessage(null);
                setMode('login');
              }}
            />
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* 2. HALAMAN MASUK (LOGIN) & HALAMAN DAFTAR (REGISTER)                      */}
        {/* ========================================================================= */}
        {(mode === 'login' || mode === 'register') && (
          <motion.div
            key="auth-form-screen"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex-1 flex flex-col justify-between min-h-screen relative w-full bg-[#F7FAF9] text-slate-800"
          >
            {/* Top Organic Wave Banner in Rich Emerald Green */}
            <div 
              className="w-full relative text-white pt-8 sm:pt-10 px-6 pb-20 sm:pb-24 overflow-hidden border-none"
              style={{
                background: 'linear-gradient(135deg, #002D23 0%, #004435 45%, #055C48 85%, #0A725B 100%)',
              }}
            >
              {/* Organic Botanical Leaf Elements Accenting Top Wave */}
              <div className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden">
                <svg 
                  className="absolute -top-10 right-4 w-72 h-72 text-emerald-200 fill-current" 
                  viewBox="0 0 200 200"
                >
                  <path d="M45,-76.4C58.3,-69.3,69,-56.9,76.6,-42.6C84.2,-28.3,88.7,-12.1,86.5,3.3C84.3,18.7,75.4,33.3,64.8,45.8C54.2,58.3,41.9,68.7,27.7,74.7C13.5,80.7,-2.6,82.3,-18.2,78.7C-33.8,75.1,-48.9,66.3,-60.7,54.2C-72.5,42.1,-81,26.7,-83.4,10.2C-85.8,-6.3,-82.1,-23.9,-73.2,-38.3C-64.3,-52.7,-50.2,-63.9,-35.6,-70.3C-21,-76.7,-5.9,-78.3,9,-79.8C23.9,-81.3,31.7,-83.5,45,-76.4Z" transform="translate(100 100)" />
                </svg>
              </div>

              {/* Natural Leaf Icon Stems floating subtly */}
              <div className="absolute top-5 right-20 pointer-events-none opacity-30 text-emerald-200">
                <Leaf className="w-16 h-16 rotate-12" />
              </div>
              <div className="absolute top-12 left-10 pointer-events-none opacity-20 text-teal-200">
                <Leaf className="w-10 h-10 -rotate-45" />
              </div>

              <div className="max-w-md mx-auto w-full relative z-10">
                {/* Back & Onboarding Preview buttons */}
                <div className="flex items-center justify-between gap-3 mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setFieldErrors({});
                      setSuccessMessage(null);
                      setMode('welcome');
                    }}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-100 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full transition-all cursor-pointer backdrop-blur-sm"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali</span>
                  </button>

                  <button
                    type="button"
                    id="btn-replay-onboarding"
                    onClick={() => {
                      setErrorMessage(null);
                      setFieldErrors({});
                      setSuccessMessage(null);
                      setMode('onboarding');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100 hover:text-white bg-white/10 hover:bg-white/15 px-3.5 py-1.5 rounded-full transition-all cursor-pointer backdrop-blur-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Lihat Pengenalan</span>
                  </button>
                </div>

                {/* Header Title with Organic Warmth */}
                <h2 
                  className="text-2xl sm:text-3xl font-semibold text-white tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {mode === 'login' ? 'Selamat Datang Kembali' : 'Mulai Perjalanan Anda'}
                </h2>
              </div>

              {/* Organic Curve Divider SVG at Bottom of Emerald Banner */}
              <div className="absolute -bottom-[2px] left-0 right-0 w-full overflow-hidden leading-none pointer-events-none z-10">
                <svg 
                  className="relative block w-full h-14 sm:h-20 text-[#F7FAF9] fill-current" 
                  viewBox="0 0 1440 180" 
                  preserveAspectRatio="none"
                >
                  <path d="M 0,40 C 380,140 860,10 1440,70 L 1440,180 L 0,180 Z" />
                </svg>
              </div>
            </div>

            {/* Main Clean White Form Canvas with Soft Rounded Corners */}
            <div className="w-full max-w-md mx-auto px-5 -mt-8 sm:-mt-12 relative z-20 flex-1 flex flex-col justify-center items-center my-auto pb-10 sm:pb-16">
              <div className="w-full bg-white rounded-[24px] sm:rounded-[28px] p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,43,32,0.09)] border border-slate-200/90 ring-1 ring-slate-900/[0.04]">
                
                {/* Form Mode Title inside Card */}
                <div className="mb-6 text-center pb-4 border-b border-slate-100">
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-['Plus_Jakarta_Sans',sans-serif]">
                    {mode === 'login' ? 'Masuk ke Akun' : 'Daftar Akun Baru'}
                  </h3>
                </div>

                {/* Alerts */}
                <AnimatePresence>
                  {errorMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span className="flex-1 leading-snug">{errorMessage}</span>
                      <button
                        type="button"
                        onClick={() => setErrorMessage(null)}
                        className="text-red-400 hover:text-red-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}
                  {successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 0 }}
                      className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="flex-1 leading-snug">{successMessage}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {/* Register: Nama Lengkap */}
                  {mode === 'register' && (
                    <div>
                      <label
                        htmlFor="input-fullname"
                        className="block text-xs font-semibold text-slate-700 mb-1.5 font-['Plus_Jakarta_Sans',sans-serif] tracking-tight"
                      >
                        Nama Lengkap
                      </label>
                      <div
                        className={`rounded-2xl px-3.5 py-3 flex items-center gap-2.5 transition-all border ${
                          fieldErrors.fullName
                            ? 'bg-red-50/60 border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20'
                            : 'bg-[#F2F7F5] border-slate-200/80 focus-within:border-[#003B2F] focus-within:ring-2 focus-within:ring-[#003B2F]/20'
                        }`}
                      >
                        <UserIcon
                          className={`w-4 h-4 shrink-0 ${
                            fieldErrors.fullName ? 'text-red-500' : 'text-[#003B2F]'
                          }`}
                        />
                        <input
                          type="text"
                          id="input-fullname"
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          aria-describedby={fieldErrors.fullName ? 'error-fullname' : undefined}
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            clearFieldError('fullName');
                          }}
                          placeholder="Nama Pengguna"
                          className="w-full bg-transparent text-slate-800 text-xs sm:text-sm placeholder:text-slate-400 outline-none font-['Plus_Jakarta_Sans',sans-serif]"
                        />
                      </div>
                      {fieldErrors.fullName && (
                        <p
                          id="error-fullname"
                          role="alert"
                          className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                          <span>{fieldErrors.fullName}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Email atau Username */}
                  <div>
                    <label
                      htmlFor="input-email"
                      className="block text-xs font-semibold text-slate-700 mb-1.5 font-['Plus_Jakarta_Sans',sans-serif] tracking-tight"
                    >
                      Alamat Email
                    </label>
                    <div
                      className={`rounded-2xl px-3.5 py-3 flex items-center gap-2.5 transition-all border ${
                        fieldErrors.email
                          ? 'bg-red-50/60 border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20'
                          : 'bg-[#F2F7F5] border-slate-200/80 focus-within:border-[#003B2F] focus-within:ring-2 focus-within:ring-[#003B2F]/20'
                      }`}
                    >
                      <Mail
                        className={`w-4 h-4 shrink-0 ${
                          fieldErrors.email ? 'text-red-500' : 'text-[#003B2F]'
                        }`}
                      />
                      <input
                        type="email"
                        id="input-email"
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'error-email' : undefined}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearFieldError('email');
                        }}
                        placeholder="nama@domain.com"
                        autoComplete="email"
                        className="w-full bg-transparent text-slate-800 text-xs sm:text-sm placeholder:text-slate-400 outline-none font-['Plus_Jakarta_Sans',sans-serif]"
                      />
                    </div>
                    {fieldErrors.email && (
                      <p
                        id="error-email"
                        role="alert"
                        className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                        <span>{fieldErrors.email}</span>
                      </p>
                    )}
                  </div>

                  {/* Kata Sandi */}
                  <div>
                    <label
                      htmlFor="input-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5 font-['Plus_Jakarta_Sans',sans-serif] tracking-tight"
                    >
                      Kata Sandi
                    </label>
                    <div
                      className={`rounded-2xl px-3.5 py-3 flex items-center gap-2.5 transition-all border ${
                        fieldErrors.password
                          ? 'bg-red-50/60 border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20'
                          : 'bg-[#F2F7F5] border-slate-200/80 focus-within:border-[#003B2F] focus-within:ring-2 focus-within:ring-[#003B2F]/20'
                      }`}
                    >
                      <Lock
                        className={`w-4 h-4 shrink-0 ${
                          fieldErrors.password ? 'text-red-500' : 'text-[#003B2F]'
                        }`}
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="input-password"
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password ? 'error-password' : undefined}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError('password');
                        }}
                        placeholder="••••••••••••"
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        className="w-full bg-transparent text-slate-800 text-xs sm:text-sm placeholder:text-slate-400 outline-none tracking-wider font-['Plus_Jakarta_Sans',sans-serif]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5"
                        title={showPassword ? 'Sembunyikan' : 'Tampilkan'}
                      >
                        {showPassword ? (
                          <Eye className="w-4 h-4 text-[#003B2F]" />
                        ) : (
                          <EyeClosed className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p
                      id="helper-password"
                      className="mt-1.5 px-1 text-[11.5px] font-medium text-slate-500 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                    >
                      {mode === 'register'
                        ? 'Buat sandi yang aman dan mudah diingat.'
                        : 'Jaga keamanan akun Anda.'}
                    </p>
                    {fieldErrors.password && (
                      <p
                        id="error-password"
                        role="alert"
                        className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                        <span>{fieldErrors.password}</span>
                      </p>
                    )}

                    {/* Pembatasan Percobaan Kata Sandi Bertingkat (Hanya pada Mode Masuk) */}
                    {mode === 'login' && isLockedOut && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mt-2.5 p-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-900 dark:bg-[#101B33] dark:border-rose-400/40 dark:text-rose-100 flex items-start gap-2.5"
                      >
                        <Clock className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
                        <div className="min-w-0 flex-1 text-[11.5px] leading-relaxed font-['Plus_Jakarta_Sans',sans-serif]">
                          <p className="font-bold text-rose-800 dark:text-rose-200">
                            Akses masuk dijeda sementara ({activeLockoutLabel})
                          </p>
                          <p className="mt-0.5 text-rose-700/95 dark:text-rose-200/90">
                            Demi keamanan akun Anda setelah terlalu banyak percobaan salah, silakan coba lagi dalam{' '}
                            <span className="font-mono font-bold tabular-nums text-rose-900 dark:text-white">
                              {formatLockoutCountdown(remainingLockoutMs)}
                            </span>
                            .
                          </p>
                        </div>
                      </div>
                    )}

                    {mode === 'login' && !isLockedOut && rateLimit.failedAttempts > 0 && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mt-2.5 p-2.5 px-3 rounded-2xl border bg-amber-50 border-amber-200 text-amber-900 dark:bg-[#101B33] dark:border-amber-400/40 dark:text-amber-100 flex items-start gap-2"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                        <p className="text-[11.5px] font-medium leading-snug font-['Plus_Jakarta_Sans',sans-serif]">
                          Percobaan salah{' '}
                          <span className="font-mono font-bold tabular-nums">
                            {rateLimit.failedAttempts}/{currentMaxAttempts}
                          </span>
                          . Sisa{' '}
                          <span className="font-mono font-bold tabular-nums">{remainingAttempts}</span>{' '}
                          kesempatan sebelum jeda {nextLockoutLabel}.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Register: Konfirmasi Kata Sandi */}
                  {mode === 'register' && (
                    <div>
                      <label
                        htmlFor="input-confirm-password"
                        className="block text-xs font-semibold text-slate-700 mb-1.5 font-['Plus_Jakarta_Sans',sans-serif] tracking-tight"
                      >
                        Konfirmasi Kata Sandi
                      </label>
                      <div
                        className={`rounded-2xl px-3.5 py-3 flex items-center gap-2.5 transition-all border ${
                          fieldErrors.confirmPassword
                            ? 'bg-red-50/60 border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20'
                            : 'bg-[#F2F7F5] border-slate-200/80 focus-within:border-[#003B2F] focus-within:ring-2 focus-within:ring-[#003B2F]/20'
                        }`}
                      >
                        <Lock
                          className={`w-4 h-4 shrink-0 ${
                            fieldErrors.confirmPassword ? 'text-red-500' : 'text-[#003B2F]'
                          }`}
                        />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          id="input-confirm-password"
                          aria-invalid={Boolean(fieldErrors.confirmPassword)}
                          aria-describedby={fieldErrors.confirmPassword ? 'error-confirm-password' : undefined}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            clearFieldError('confirmPassword');
                          }}
                          placeholder="••••••••••••"
                          autoComplete="new-password"
                          className="w-full bg-transparent text-slate-800 text-xs sm:text-sm placeholder:text-slate-400 outline-none tracking-wider font-['Plus_Jakarta_Sans',sans-serif]"
                        />
                      </div>
                      {fieldErrors.confirmPassword && (
                        <p
                          id="error-confirm-password"
                          role="alert"
                          className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                          <span>{fieldErrors.confirmPassword}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Register: Persetujuan & Peringatan Anti-Berbagi Akun */}
                  {mode === 'register' && (
                    <div className="pt-1">
                      <label
                        htmlFor="checkbox-register-agreement"
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                          fieldErrors.terms
                            ? 'bg-red-50 border-red-400 ring-2 ring-red-500/20'
                            : agreedToTerms
                              ? 'bg-red-50/95 border-red-300 ring-1 ring-red-500/15'
                              : 'bg-red-50/85 border-red-200/90 hover:border-red-300'
                        }`}
                      >
                        <div className="relative flex items-center justify-center mt-0.5 shrink-0">
                          <input
                            id="checkbox-register-agreement"
                            type="checkbox"
                            checked={agreedToTerms}
                            onChange={(e) => {
                              setAgreedToTerms(e.target.checked);
                              if (e.target.checked) {
                                clearFieldError('terms');
                                if (errorMessage?.includes('persetujuan')) {
                                  setErrorMessage(null);
                                }
                              }
                            }}
                            className="peer sr-only"
                          />
                          <div
                            className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-red-500/40 ${
                              agreedToTerms
                                ? 'bg-red-600 border-red-600 text-white shadow-xs'
                                : 'bg-white border-red-400/90 text-transparent hover:border-red-600/70'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        </div>
                        <span className="text-[11.5px] sm:text-xs leading-relaxed text-red-900/90 font-['Plus_Jakarta_Sans',sans-serif]">
                          <span className="block font-bold text-red-700 mb-0.5">
                            ⚠️ Pemberitahuan Keamanan
                          </span>
                          Aplikasi ini terikat secara eksklusif dengan akun pribadi Anda. Tautan atau link app dan akses masuk tidak untuk disebarluaskan. Jaga kerahasiaan akun Anda demi kenyamanan akun anda.
                        </span>
                      </label>
                      {fieldErrors.terms && (
                        <p
                          id="error-terms"
                          role="alert"
                          className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                          <span>{fieldErrors.terms}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Primary Solid Emerald CTA Button with Success Morph Animation */}
                  <div className="mt-5 flex justify-center w-full">
                    <motion.button
                      type="submit"
                      id="btn-auth-submit"
                      disabled={loading || authMorphSuccess || isLockedOut}
                      aria-label={
                        authMorphSuccess
                          ? mode === 'login'
                            ? 'Berhasil masuk'
                            : 'Akun berhasil dibuat'
                          : isLockedOut
                            ? `Akses masuk dijeda selama ${formatLockoutCountdown(remainingLockoutMs)}`
                            : undefined
                      }
                      initial={false}
                      animate={
                        authMorphSuccess
                          ? {
                              width: 52,
                              height: 52,
                              borderRadius: 9999,
                              backgroundColor: '#059669',
                              boxShadow: '0 10px 28px rgba(16, 185, 129, 0.45)',
                              scale: prefersReducedMotion ? 1 : [1, 1.07, 1],
                            }
                          : {
                              width: '100%',
                              height: 48,
                              borderRadius: 16,
                              backgroundColor: isLockedOut ? '#64748B' : '#003B2F',
                              boxShadow:
                                loading || isLockedOut
                                  ? '0 0 0 rgba(0, 0, 0, 0)'
                                  : '0 8px 24px rgba(0, 59, 47, 0.28)',
                              scale: 1,
                            }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.05 }
                          : {
                              width: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                              height: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                              borderRadius: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                              backgroundColor: { duration: 0.24 },
                              scale: { duration: 0.42, times: [0, 0.55, 1] },
                            }
                      }
                      className={`relative overflow-visible text-white font-bold text-xs sm:text-sm tracking-wide uppercase flex items-center justify-center select-none ${
                        authMorphSuccess
                          ? 'cursor-default'
                          : isLockedOut
                            ? 'opacity-80 cursor-not-allowed'
                            : loading
                              ? 'opacity-70 cursor-not-allowed'
                              : 'hover:bg-[#004D3D] active:scale-[0.98] hover:shadow-[0_12px_28px_rgba(0,59,47,0.38)] cursor-pointer transition-colors'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {authMorphSuccess ? (
                          <motion.span
                            key="morph-success"
                            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.65 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: prefersReducedMotion ? 0.05 : 0.2 }}
                            className="relative flex items-center justify-center w-6 h-6"
                          >
                            {!prefersReducedMotion && (
                              <motion.span
                                aria-hidden="true"
                                initial={{ scale: 0.8, opacity: 0.75 }}
                                animate={{ scale: 1.85, opacity: 0 }}
                                transition={{ duration: 0.65, ease: 'easeOut' }}
                                className="absolute -inset-2 rounded-full border-2 border-emerald-300/80 pointer-events-none"
                              />
                            )}
                            <svg
                              viewBox="0 0 24 24"
                              className="w-6 h-6 text-white"
                              aria-hidden="true"
                            >
                              <motion.path
                                d="M5 13l4 4L19 7"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                initial={
                                  prefersReducedMotion
                                    ? { pathLength: 1, opacity: 1 }
                                    : { pathLength: 0, opacity: 0 }
                                }
                                animate={{ pathLength: 1, opacity: 1 }}
                                transition={{
                                  duration: prefersReducedMotion ? 0.01 : 0.34,
                                  delay: prefersReducedMotion ? 0 : 0.14,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                              />
                            </svg>
                          </motion.span>
                        ) : isLockedOut ? (
                          <motion.span
                            key="morph-locked"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="flex items-center justify-center gap-2 whitespace-nowrap px-6"
                          >
                            <Clock className="w-4 h-4 shrink-0" />
                            <span className="font-['Plus_Jakarta_Sans',sans-serif] font-bold tracking-wider tabular-nums">
                              TUNGGU {formatLockoutCountdown(remainingLockoutMs)}
                            </span>
                          </motion.span>
                        ) : loading ? (
                          <motion.span
                            key="morph-loading"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="flex items-center justify-center gap-2 whitespace-nowrap px-6"
                          >
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                            <span className="font-['Plus_Jakarta_Sans',sans-serif]">MEMPROSES...</span>
                          </motion.span>
                        ) : (
                          <motion.span
                            key="morph-idle"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                            className="flex items-center justify-center gap-2 whitespace-nowrap px-6"
                          >
                            <span className="font-['Plus_Jakarta_Sans',sans-serif] font-bold tracking-wider">
                              {mode === 'login' ? 'MASUK SEKARANG' : 'DAFTAR AKUN BARU'}
                            </span>
                            <span className="text-base font-bold">→</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  </div>
                </form>

                {/* Dedicated Switcher Button with Onboarding Coach Mark for New Users */}
                <div className="pt-3 relative">
                  <div className="relative">
                    {mode === 'login' && showRegisterCoachMark && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ opacity: 0.45, scale: 0.99 }}
                        animate={{
                          opacity: [0.35, 0.7, 0.35],
                          scale: [1, 1.02, 1],
                        }}
                        transition={{
                          duration: 2.2,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute -inset-1 rounded-[18px] bg-[#26A69A]/25 blur-[2px]"
                      />
                    )}
                    <button
                      type="button"
                      id="btn-switch-auth-mode"
                      disabled={loading || authMorphSuccess}
                      onClick={() => {
                        if (mode === 'login' && showRegisterCoachMark) {
                          dismissRegisterCoachMark();
                        }
                        setMode(mode === 'login' ? 'register' : 'login');
                        setAgreedToTerms(false);
                        setAuthMorphSuccess(false);
                        setErrorMessage(null);
                        setFieldErrors({});
                        setSuccessMessage(null);
                      }}
                      className={`relative z-10 w-full py-3 px-5 rounded-2xl border font-semibold text-xs sm:text-sm tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 select-none active:scale-[0.99] ${
                        mode === 'login' && showRegisterCoachMark
                          ? 'border-[#26A69A] bg-[#ECF7F4] hover:bg-[#E0F2EE] text-[#003B2F] ring-2 ring-[#26A69A]/40 shadow-[0_0_22px_rgba(38,166,154,0.28)]'
                          : 'border-slate-200/90 hover:border-[#003B2F]/40 bg-slate-50/90 hover:bg-slate-100/90 text-slate-700 hover:text-[#003B2F] shadow-xs'
                      }`}
                    >
                      <span className="font-['Plus_Jakarta_Sans',sans-serif] font-semibold tracking-tight">
                        {mode === 'login' ? 'Belum punya akun? Buat Akun Baru' : 'Sudah punya akun? Masuk ke Akun'}
                      </span>
                      <span className="font-bold">→</span>
                    </button>
                  </div>

                  <AnimatePresence>
                    {mode === 'login' && showRegisterCoachMark && (
                      <motion.div
                        id="register-coach-mark-tooltip"
                        role="status"
                        aria-live="polite"
                        initial={{ opacity: 0, y: -6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.24, ease: 'easeOut' }}
                        className="relative mt-3 z-20"
                      >
                        {/* Upward Arrow Pointer directing straight to "Belum punya akun? Buat Akun Baru" */}
                        <div
                          aria-hidden="true"
                          className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-[#04362A] border-t border-l border-[#26A69A]/55"
                        />
                        <div className="relative rounded-2xl bg-gradient-to-br from-[#04362A] to-[#00221A] text-white border border-[#26A69A]/45 p-3.5 sm:p-4 shadow-[0_14px_34px_rgba(0,43,32,0.34)]">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 w-6 h-6 rounded-lg bg-[#26A69A]/20 border border-[#26A69A]/40 text-[#5EEAD4] flex items-center justify-center shrink-0">
                              <Sparkles className="w-3.5 h-3.5" />
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-[12.5px] leading-relaxed text-emerald-50/95 font-['Plus_Jakarta_Sans',sans-serif]">
                                Baru pertama kali di sini? Ketuk tombol ini untuk mendaftar dan mulai mengatur jurnalmu.
                              </p>
                              <div className="mt-2.5 flex justify-end">
                                <button
                                  type="button"
                                  id="btn-dismiss-register-coachmark"
                                  onClick={dismissRegisterCoachMark}
                                  className="px-3.5 py-1.5 rounded-lg bg-[#26A69A] hover:bg-[#2DD4BF] active:scale-[0.97] text-[#00221A] font-bold text-[11.5px] tracking-wide transition-all cursor-pointer shadow-xs font-['Plus_Jakarta_Sans',sans-serif]"
                                >
                                  Mengerti
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODALS: BANTUAN & PEMULIHAN KATA SANDI                                    */}
      {/* ========================================================================= */}
      {/* Modal Bantuan */}
      <AnimatePresence>
        {isHelpOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[28px] max-w-md w-full p-6 text-slate-800 space-y-4 shadow-2xl relative max-h-[85vh] overflow-y-auto border border-slate-100"
            >
              <button
                onClick={() => setIsHelpOpen(false)}
                className="absolute top-5 right-5 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2.5 text-[#003B2F] font-bold text-base">
                <div className="w-8 h-8 rounded-full bg-[#E8F5F1] flex items-center justify-center">
                  <HelpCircle className="w-4 h-4 text-[#003B2F]" />
                </div>
                <span>Bantuan &amp; Panduan Akun</span>
              </div>

              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <div className="font-semibold text-[#003B2F]">Masuk &amp; Pendaftaran</div>
                  <p className="text-slate-600">
                    Gunakan alamat email aktif dan kata sandi minimal 6 karakter. Jika belum memiliki akun, klik <strong>Buat Akun Baru</strong>.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F0FAF7] border border-emerald-100 space-y-1">
                  <div className="font-semibold text-emerald-800">Mode Tamu (Offline)</div>
                  <p className="text-slate-600">
                    Anda juga dapat langsung menggunakan aplikasi dalam Mode Tamu tanpa registrasi. Data Anda tetap tersimpan di peramban ini.
                  </p>
                  <button
                    type="button"
                    onClick={handleGuestEntry}
                    className="mt-2 text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline block cursor-pointer"
                  >
                    Lanjutkan Sebagai Tamu &rarr;
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsHelpOpen(false);
                    setShowSecurityModal(true);
                  }}
                  className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#003B2F]" />
                  <span>Audit Keamanan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="flex-1 py-2.5 rounded-full bg-[#003B2F] text-white font-bold text-xs uppercase tracking-wider cursor-pointer shadow-md"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Lupa Kata Sandi */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[28px] max-w-sm w-full p-6 text-slate-800 space-y-4 shadow-2xl relative border border-slate-100"
            >
              <button
                onClick={() => setShowForgotModal(false)}
                className="absolute top-5 right-5 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2.5 text-[#003B2F] font-bold text-base">
                <div className="w-8 h-8 rounded-full bg-[#E8F5F1] flex items-center justify-center">
                  <KeyRound className="w-4 h-4 text-[#003B2F]" />
                </div>
                <span>Pemulihan Kata Sandi</span>
              </div>

              <p className="text-xs text-slate-600">
                Masukkan alamat email akun Anda untuk menerima tautan pemulihan kata sandi.
              </p>

              {forgotSuccess ? (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Tautan pemulihan telah dikirim ke email Anda!</span>
                </div>
              ) : (
                <form onSubmit={handleForgotPasswordSubmit} noValidate className="space-y-3 pt-1">
                  <div>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        if (forgotError) setForgotError(null);
                      }}
                      placeholder="nama@domain.com"
                      className={`w-full rounded-2xl px-4 py-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none border transition-all ${
                        forgotError
                          ? 'bg-red-50/60 border-red-400 focus:border-red-500'
                          : 'bg-[#F2F7F5] border-slate-200 focus:border-[#003B2F]'
                      }`}
                    />
                    {forgotError && (
                      <p
                        role="alert"
                        className="mt-1.5 px-1 text-[11.5px] font-medium text-red-600 flex items-center gap-1.5 leading-snug font-['Plus_Jakarta_Sans',sans-serif]"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                        <span>{forgotError}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotModal(false);
                        setForgotError(null);
                      }}
                      className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-full bg-[#003B2F] text-white text-xs font-bold uppercase tracking-wider cursor-pointer shadow-md hover:bg-[#004D3D]"
                    >
                      Kirim Tautan
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Audit & Pusat Keamanan Akun */}
      <SecurityAuditModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        isSupabaseConfigured={isConfigured}
        userEmail={email}
        userName={fullName}
      />
    </div>
  );
};
