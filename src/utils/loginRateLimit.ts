export interface LoginRateLimitState {
  stage: number;
  failedAttempts: number;
  lockedUntil: number;
  lastUpdatedAt: number;
}

export const INITIAL_MAX_ATTEMPTS = 10;
export const SUBSEQUENT_MAX_ATTEMPTS = 5;
export const LOCKOUT_DURATIONS_MS = [60_000, 3_600_000, 86_400_000] as const;

const STORAGE_KEY = 'ascend_login_rate_limit_v1';
const DEFAULT_BUCKET = '__default__';

export const createEmptyRateLimitState = (): LoginRateLimitState => ({
  stage: 0,
  failedAttempts: 0,
  lockedUntil: 0,
  lastUpdatedAt: Date.now(),
});

export const getMaxAttemptsForStage = (stage: number): number =>
  stage <= 0 ? INITIAL_MAX_ATTEMPTS : SUBSEQUENT_MAX_ATTEMPTS;

export const getNextLockoutDurationMs = (stage: number): number => {
  const index = Math.min(Math.max(0, stage), LOCKOUT_DURATIONS_MS.length - 1);
  return LOCKOUT_DURATIONS_MS[index];
};

export const getLockoutDurationLabel = (durationMs: number): string => {
  if (durationMs >= 86_400_000) return '24 jam';
  if (durationMs >= 3_600_000) {
    const hours = Math.round(durationMs / 3_600_000);
    return `${hours} jam`;
  }
  if (durationMs >= 60_000) {
    const mins = Math.round(durationMs / 60_000);
    return `${mins} menit`;
  }
  const secs = Math.max(1, Math.ceil(durationMs / 1000));
  return `${secs} detik`;
};

export const formatLockoutCountdown = (remainingMs: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const normalizeRateLimitEmail = (email?: string): string => {
  const cleaned = (email || '').trim().toLowerCase();
  return cleaned || DEFAULT_BUCKET;
};

const readStorageMap = (): Record<string, LoginRateLimitState> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, LoginRateLimitState>;
  } catch {
    return {};
  }
};

const writeStorageMap = (map: Record<string, LoginRateLimitState>): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan error penyimpanan browser
  }
};

const sanitizeState = (raw?: Partial<LoginRateLimitState> | null): LoginRateLimitState => {
  if (!raw || typeof raw !== 'object') return createEmptyRateLimitState();
  return {
    stage: typeof raw.stage === 'number' && Number.isFinite(raw.stage) && raw.stage >= 0 ? Math.floor(raw.stage) : 0,
    failedAttempts:
      typeof raw.failedAttempts === 'number' && Number.isFinite(raw.failedAttempts) && raw.failedAttempts >= 0
        ? Math.floor(raw.failedAttempts)
        : 0,
    lockedUntil:
      typeof raw.lockedUntil === 'number' && Number.isFinite(raw.lockedUntil) && raw.lockedUntil > 0
        ? raw.lockedUntil
        : 0,
    lastUpdatedAt:
      typeof raw.lastUpdatedAt === 'number' && Number.isFinite(raw.lastUpdatedAt)
        ? raw.lastUpdatedAt
        : Date.now(),
  };
};

export const pickStricterRateLimitState = (
  a: LoginRateLimitState,
  b: LoginRateLimitState,
  now = Date.now()
): LoginRateLimitState => {
  const aLocked = a.lockedUntil > now ? a.lockedUntil : 0;
  const bLocked = b.lockedUntil > now ? b.lockedUntil : 0;
  if (aLocked !== bLocked) {
    return aLocked > bLocked ? a : b;
  }
  if (a.stage !== b.stage) {
    return a.stage > b.stage ? a : b;
  }
  return a.failedAttempts >= b.failedAttempts ? a : b;
};

export const getLocalLoginRateLimit = (email?: string, now = Date.now()): LoginRateLimitState => {
  const map = readStorageMap();
  const key = normalizeRateLimitEmail(email);
  const emailState = sanitizeState(map[key]);
  const defaultState = key !== DEFAULT_BUCKET ? sanitizeState(map[DEFAULT_BUCKET]) : createEmptyRateLimitState();
  const combined = pickStricterRateLimitState(emailState, defaultState, now);

  // Jika jeda kunci baru saja berakhir, bersihkan lockedUntil agar siap untuk tahap 5x percobaan berikutnya
  if (combined.lockedUntil > 0 && combined.lockedUntil <= now) {
    const unlocked: LoginRateLimitState = {
      stage: combined.stage,
      failedAttempts: 0,
      lockedUntil: 0,
      lastUpdatedAt: now,
    };
    saveLocalLoginRateLimit(email, unlocked);
    return unlocked;
  }

  return combined;
};

export const saveLocalLoginRateLimit = (email: string | undefined, state: LoginRateLimitState): void => {
  const map = readStorageMap();
  const key = normalizeRateLimitEmail(email);
  map[key] = state;
  if (key !== DEFAULT_BUCKET) {
    map[DEFAULT_BUCKET] = state;
  }
  writeStorageMap(map);
};

export const recordLocalFailedLoginAttempt = (email?: string, now = Date.now()): LoginRateLimitState => {
  const current = getLocalLoginRateLimit(email, now);
  if (current.lockedUntil > now) {
    return current;
  }

  const maxAttempts = getMaxAttemptsForStage(current.stage);
  const nextFailed = current.failedAttempts + 1;

  let nextState: LoginRateLimitState;
  if (nextFailed >= maxAttempts) {
    const lockoutMs = getNextLockoutDurationMs(current.stage);
    nextState = {
      stage: current.stage + 1,
      failedAttempts: 0,
      lockedUntil: now + lockoutMs,
      lastUpdatedAt: now,
    };
  } else {
    nextState = {
      stage: current.stage,
      failedAttempts: nextFailed,
      lockedUntil: 0,
      lastUpdatedAt: now,
    };
  }

  saveLocalLoginRateLimit(email, nextState);
  return nextState;
};

export const resetLocalLoginRateLimit = (email?: string): LoginRateLimitState => {
  const fresh = createEmptyRateLimitState();
  const map = readStorageMap();
  const key = normalizeRateLimitEmail(email);
  delete map[key];
  delete map[DEFAULT_BUCKET];
  writeStorageMap(map);
  return fresh;
};

export const syncServerLoginRateLimit = async (email?: string): Promise<LoginRateLimitState | null> => {
  try {
    const cleanEmail = (email || '').trim().toLowerCase();
    const res = await fetch(`/api/auth/login-limit?email=${encodeURIComponent(cleanEmail)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.success) return null;

    const now = Date.now();
    const remainingMs = typeof data.remainingMs === 'number' ? Math.max(0, data.remainingMs) : 0;
    const serverState: LoginRateLimitState = {
      stage: typeof data.stage === 'number' ? data.stage : 0,
      failedAttempts: typeof data.failedAttempts === 'number' ? data.failedAttempts : 0,
      lockedUntil: remainingMs > 0 ? now + remainingMs : 0,
      lastUpdatedAt: now,
    };

    const localState = getLocalLoginRateLimit(email, now);
    const merged = pickStricterRateLimitState(serverState, localState, now);
    saveLocalLoginRateLimit(email, merged);
    return merged;
  } catch {
    return null;
  }
};

export const reportLoginAttemptToServer = async (
  email: string,
  outcome: 'failure' | 'success',
  accessToken?: string | null
): Promise<LoginRateLimitState | null> => {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (outcome === 'success' && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch('/api/auth/login-attempt', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        outcome,
      }),
    });
    if (!res.ok && res.status !== 429) return null;
    const data = await res.json();
    if (!data?.success) return null;

    const now = Date.now();
    const remainingMs = typeof data.remainingMs === 'number' ? Math.max(0, data.remainingMs) : 0;
    const serverState: LoginRateLimitState = {
      stage: typeof data.stage === 'number' ? data.stage : 0,
      failedAttempts: typeof data.failedAttempts === 'number' ? data.failedAttempts : 0,
      lockedUntil: remainingMs > 0 ? now + remainingMs : 0,
      lastUpdatedAt: now,
    };
    if (outcome === 'success') {
      resetLocalLoginRateLimit(email);
    } else {
      const localState = getLocalLoginRateLimit(email, now);
      const merged = pickStricterRateLimitState(serverState, localState, now);
      saveLocalLoginRateLimit(email, merged);
      return merged;
    }
    return serverState;
  } catch {
    return null;
  }
};
