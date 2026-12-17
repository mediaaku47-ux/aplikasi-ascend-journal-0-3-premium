import {
  TARGET_GOAL_CATEGORIES,
  TARGET_GOAL_STATUSES,
  TargetGoalCategory,
  TargetGoalStatus,
  TargetGoalType,
  TargetItem,
} from '../types';

export interface SavingsTargetProgress {
  savedAmount: number;
  targetAmount: number;
  remainingAmount: number;
  percent: number;
  barPercent: number;
  isCompleted: boolean;
}

export interface TargetDeadlineMeta {
  isoDate: string;
  formattedDate: string;
  shortDate: string;
  diffDays: number;
  countdownLabel: string;
  urgency: 'overdue' | 'today' | 'soon' | 'normal';
}

export function normalizeTargetDeadlineDate(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const isoCandidate = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoCandidate)) return undefined;
  const [y, m, d] = isoCandidate.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return undefined;
  }
  return isoCandidate;
}

export function getTargetDeadlineMeta(rawDate?: string): TargetDeadlineMeta | null {
  const isoDate = normalizeTargetDeadlineDate(rawDate);
  if (!isoDate) return null;

  const [y, m, d] = isoDate.split('-').map(Number);
  const targetLocal = new Date(y, m - 1, d);
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetLocal.getTime() - todayLocal.getTime()) / (1000 * 60 * 60 * 24));

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(targetLocal);

  const shortDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(targetLocal);

  if (diffDays < 0) {
    return {
      isoDate,
      formattedDate,
      shortDate,
      diffDays,
      countdownLabel: `Terlewat ${Math.abs(diffDays)} hari`,
      urgency: 'overdue',
    };
  }
  if (diffDays === 0) {
    return {
      isoDate,
      formattedDate,
      shortDate,
      diffDays,
      countdownLabel: 'Hari ini',
      urgency: 'today',
    };
  }
  if (diffDays <= 7) {
    return {
      isoDate,
      formattedDate,
      shortDate,
      diffDays,
      countdownLabel: `Sisa ${diffDays} hari`,
      urgency: 'soon',
    };
  }
  return {
    isoDate,
    formattedDate,
    shortDate,
    diffDays,
    countdownLabel: `${diffDays} hari lagi`,
    urgency: 'normal',
  };
}

export function normalizeTargetCategory(raw?: unknown): TargetGoalCategory {
  if (typeof raw !== 'string') return 'Pribadi';
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 'Pribadi';

  const exactMatch = TARGET_GOAL_CATEGORIES.find(
    (cat) => cat.toLowerCase() === trimmed
  );
  if (exactMatch) return exactMatch;

  if (
    trimmed.includes('spiritual') ||
    trimmed.includes('ibadah') ||
    trimmed.includes('agama') ||
    trimmed.includes('iman')
  ) {
    return 'Spiritual';
  }
  if (
    trimmed.includes('pendidikan') ||
    trimmed.includes('kuliah') ||
    trimmed.includes('sekolah') ||
    trimmed.includes('studi') ||
    trimmed.includes('akademik')
  ) {
    return 'Pendidikan';
  }
  if (
    trimmed.includes('finansial') ||
    trimmed.includes('keuangan') ||
    trimmed.includes('tabungan') ||
    trimmed.includes('dana') ||
    trimmed.includes('uang') ||
    trimmed.includes('investasi')
  ) {
    return 'Finansial';
  }
  if (
    trimmed.includes('karier') ||
    trimmed.includes('karir') ||
    trimmed.includes('kerja') ||
    trimmed.includes('bisnis') ||
    trimmed.includes('produktif')
  ) {
    return 'Karier';
  }
  if (
    trimmed.includes('pengembangan') ||
    trimmed.includes('skill') ||
    trimmed.includes('belajar') ||
    trimmed.includes('growth') ||
    trimmed.includes('kebiasaan')
  ) {
    return 'Pengembangan Diri';
  }

  return 'Pribadi';
}

export function normalizeTargetStatus(
  rawStatus?: unknown,
  _completedFallback?: boolean
): TargetGoalStatus {
  if (typeof rawStatus === 'string') {
    const trimmed = rawStatus.trim().toLowerCase();
    if (trimmed === 'nonaktif' || trimmed === 'ditunda' || trimmed === 'inactive') {
      return 'Nonaktif';
    }
    if (
      trimmed === 'aktif' ||
      trimmed === 'active' ||
      trimmed === 'berjalan' ||
      trimmed === 'belum dimulai' ||
      trimmed === 'tercapai'
    ) {
      return 'Aktif';
    }
  }

  return 'Aktif';
}

export function normalizeTargetType(rawType?: unknown, rawPeriod?: unknown): TargetGoalType {
  if (rawType === 'savings' || rawPeriod === 'savings') {
    return 'savings';
  }
  return 'life';
}

export function isSavingsTarget(target: Pick<TargetItem, 'targetType' | 'period'>): boolean {
  return normalizeTargetType(target.targetType, target.period) === 'savings';
}

export function isTargetAchieved(
  target: Pick<TargetItem, 'status' | 'completed' | 'targetType' | 'period' | 'savedAmount' | 'targetAmount' | 'currentCount' | 'targetCount'>
): boolean {
  if (isSavingsTarget(target)) {
    const saved = Number(target.savedAmount ?? target.currentCount ?? 0);
    const goal = Number(target.targetAmount ?? target.targetCount ?? 0);
    return (goal > 0 && saved >= goal) || Boolean(target.completed);
  }
  return Boolean(target.completed);
}

export function getSavingsTargetProgress(
  target: Pick<TargetItem, 'savedAmount' | 'targetAmount' | 'currentCount' | 'targetCount'>
): SavingsTargetProgress {
  const rawTarget = Number(target.targetAmount ?? target.targetCount ?? 0);
  const targetAmount = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 1;
  const rawSaved = Number(target.savedAmount ?? target.currentCount ?? 0);
  const savedAmount = Number.isFinite(rawSaved) && rawSaved > 0 ? rawSaved : 0;
  const remainingAmount = Math.max(0, targetAmount - savedAmount);
  const rawPercent = targetAmount > 0 ? (savedAmount / targetAmount) * 100 : 0;
  const isCompleted = savedAmount >= targetAmount && targetAmount > 0;

  let percent = 0;
  if (isCompleted) {
    percent = 100;
  } else if (rawPercent > 0 && rawPercent < 1) {
    percent = Number(rawPercent.toFixed(1));
  } else if (rawPercent > 0) {
    percent = Math.min(99, Math.round(rawPercent));
  }

  return {
    savedAmount,
    targetAmount,
    remainingAmount,
    percent,
    barPercent: Math.min(100, Math.max(0, rawPercent)),
    isCompleted,
  };
}

export function computeSavingsTargetStatus(
  _savedAmount: number,
  _targetAmount: number,
  currentStatus?: TargetGoalStatus
): TargetGoalStatus {
  if (currentStatus === 'Nonaktif') {
    return 'Nonaktif';
  }
  return 'Aktif';
}

export function normalizeTargetItem(raw: Partial<TargetItem> & Record<string, any>): TargetItem {
  const category = normalizeTargetCategory(raw.category);
  const targetType =
    category === 'Finansial'
      ? 'savings'
      : normalizeTargetType(raw.targetType, raw.period);
  const createdAt =
    typeof raw.createdAt === 'string' && raw.createdAt
      ? raw.createdAt
      : typeof raw.created_at === 'string' && raw.created_at
      ? raw.created_at
      : new Date().toISOString();
  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt
      ? raw.updatedAt
      : typeof raw.updated_at === 'string' && raw.updated_at
      ? raw.updated_at
      : undefined;
  const deadlineDate = normalizeTargetDeadlineDate(raw.deadlineDate ?? raw.deadline_date);

  if (targetType === 'savings') {
    const rawTarget = Number(raw.targetAmount ?? raw.target_amount ?? raw.targetCount ?? 0);
    const targetAmount = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.round(rawTarget) : 1;
    const rawSaved = Number(raw.savedAmount ?? raw.current_amount ?? raw.currentCount ?? 0);
    const savedAmount = Number.isFinite(rawSaved) && rawSaved > 0 ? Math.round(rawSaved) : 0;

    const status = normalizeTargetStatus(raw.status ?? raw.unit, Boolean(raw.completed));
    const achieved = savedAmount >= targetAmount && targetAmount > 0;

    return {
      id: String(raw.id || `target_${Date.now()}`),
      title: String(raw.title || '').trim() || 'Target Tabungan',
      targetType: 'savings',
      category,
      status,
      targetAmount,
      savedAmount,
      deadlineDate,
      completed: achieved,
      period: 'savings',
      targetCount: targetAmount,
      currentCount: savedAmount,
      unit: status,
      isManual: true,
      createdAt,
      updatedAt,
    };
  }

  const status = normalizeTargetStatus(raw.status ?? raw.unit, Boolean(raw.completed));
  const achieved = Boolean(raw.completed);

  return {
    id: String(raw.id || `target_${Date.now()}`),
    title: String(raw.title || '').trim() || 'Target Tanpa Judul',
    targetType: 'life',
    category,
    status,
    deadlineDate,
    completed: achieved,
    period: 'long_term',
    targetCount: 1,
    currentCount: achieved ? 1 : 0,
    unit: status,
    isManual: true,
    createdAt,
    updatedAt,
  };
}
