import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  Edit3,
  MoreVertical,
  PauseCircle,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  TARGET_GOAL_CATEGORIES,
  TARGET_GOAL_STATUSES,
  TargetGoalCategory,
  TargetGoalStatus,
  TargetGoalType,
  TargetItem,
} from '../../types';
import { TargetCategoryIllustration, TargetIllustration } from '../TargetIllustration';
import { UnifiedPageHeader } from '../HeaderCurveOverlay';
import {
  getSavingsTargetProgress,
  getTargetDeadlineMeta,
  normalizeTargetItem,
} from '../../utils/targetUtils';
import { formatCurrency } from '../../utils/formatters';
import { RollingCurrency, RollingNumber } from '../RollingNumber';

interface TargetsViewProps {
  targets: TargetItem[];
  onAddTarget: (newTarget: {
    title: string;
    targetType: TargetGoalType;
    category: TargetGoalCategory;
    status: TargetGoalStatus;
    targetAmount?: number;
    deadlineDate?: string;
  }) => void;
  onUpdateTarget: (
    id: string,
    updates: {
      title: string;
      targetType: TargetGoalType;
      category: TargetGoalCategory;
      status: TargetGoalStatus;
      targetAmount?: number;
      deadlineDate?: string;
    }
  ) => void;
  onUpdateTargetStatus: (id: string, status: TargetGoalStatus) => void;
  onDeleteTarget: (id: string) => void;
  currencySymbol?: string;
  onNavigateToFinance?: () => void;
  theme?: 'dark' | 'light';
}

interface StatusStyleMeta {
  icon: React.ComponentType<{ className?: string }>;
  textClass: string;
  activeSegmentClass: string;
}

const MAX_TARGET_TITLE_WORDS = 6;
const MAX_TARGET_TITLE_CHARS = 45;

function countTitleWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function getStatusMeta(status: TargetGoalStatus, isLight: boolean): StatusStyleMeta {
  switch (status) {
    case 'Nonaktif':
      return {
        icon: PauseCircle,
        textClass: isLight ? 'text-slate-600' : 'text-slate-400',
        activeSegmentClass: isLight
          ? 'bg-slate-700 text-white border-slate-700 shadow-xs'
          : 'bg-slate-700 text-slate-200 border-slate-500',
      };
    case 'Aktif':
    default:
      return {
        icon: CheckCircle2,
        textClass: isLight ? 'text-emerald-700' : 'text-emerald-300',
        activeSegmentClass: isLight
          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
          : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
      };
  }
}

interface CardIllustrationTint {
  cardClass: string;
  dividerClass: string;
  menuButtonIdleClass: string;
  menuButtonOpenClass: string;
  progressTrackClass: string;
}

function getCardIllustrationTint(
  category: TargetGoalCategory,
  isSavings: boolean,
  isLight: boolean
): CardIllustrationTint {
  if (isSavings) {
    return {
      cardClass: isLight
        ? 'bg-gradient-to-br from-cyan-100/85 via-cyan-50/95 to-teal-100/75 border-cyan-300/90 hover:border-cyan-500 shadow-xs'
        : 'bg-gradient-to-br from-[#0E3342] via-[#102939] to-[#0D2E3B] border-cyan-400/40 hover:border-cyan-300/65 shadow-md',
      dividerClass: isLight ? 'border-cyan-300/75' : 'border-cyan-400/25',
      menuButtonIdleClass: isLight
        ? 'bg-white/80 hover:bg-cyan-100 text-cyan-900 border-cyan-300/80'
        : 'bg-cyan-950/70 hover:bg-cyan-900/70 text-cyan-100 border-cyan-400/35',
      menuButtonOpenClass: isLight
        ? 'bg-cyan-200 text-cyan-950 border-cyan-400'
        : 'bg-cyan-900/85 text-white border-cyan-300/50',
      progressTrackClass: isLight ? 'bg-cyan-200/75' : 'bg-cyan-950/85',
    };
  }

  switch (category) {
    case 'Spiritual':
    case 'Finansial':
      return {
        cardClass: isLight
          ? 'bg-gradient-to-br from-emerald-100/85 via-emerald-50/95 to-teal-100/70 border-emerald-300/90 hover:border-emerald-500 shadow-xs'
          : 'bg-gradient-to-br from-[#0C3328] via-[#0F2A24] to-[#0D3026] border-emerald-400/40 hover:border-emerald-300/65 shadow-md',
        dividerClass: isLight ? 'border-emerald-300/75' : 'border-emerald-400/25',
        menuButtonIdleClass: isLight
          ? 'bg-white/80 hover:bg-emerald-100 text-emerald-900 border-emerald-300/80'
          : 'bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-100 border-emerald-400/35',
        menuButtonOpenClass: isLight
          ? 'bg-emerald-200 text-emerald-950 border-emerald-400'
          : 'bg-emerald-900/85 text-white border-emerald-300/50',
        progressTrackClass: isLight ? 'bg-emerald-200/75' : 'bg-emerald-950/85',
      };
    case 'Pendidikan':
      return {
        cardClass: isLight
          ? 'bg-gradient-to-br from-blue-100/85 via-blue-50/95 to-indigo-100/75 border-blue-300/90 hover:border-blue-500 shadow-xs'
          : 'bg-gradient-to-br from-[#152B52] via-[#142342] to-[#172B4D] border-blue-400/40 hover:border-blue-300/65 shadow-md',
        dividerClass: isLight ? 'border-blue-300/75' : 'border-blue-400/25',
        menuButtonIdleClass: isLight
          ? 'bg-white/80 hover:bg-blue-100 text-blue-900 border-blue-300/80'
          : 'bg-blue-950/70 hover:bg-blue-900/70 text-blue-100 border-blue-400/35',
        menuButtonOpenClass: isLight
          ? 'bg-blue-200 text-blue-950 border-blue-400'
          : 'bg-blue-900/85 text-white border-blue-300/50',
        progressTrackClass: isLight ? 'bg-blue-200/75' : 'bg-blue-950/85',
      };
    case 'Karier':
      return {
        cardClass: isLight
          ? 'bg-gradient-to-br from-teal-100/85 via-teal-50/95 to-cyan-100/75 border-teal-300/90 hover:border-teal-500 shadow-xs'
          : 'bg-gradient-to-br from-[#0D3439] via-[#0F2A30] to-[#0D3236] border-teal-400/40 hover:border-teal-300/65 shadow-md',
        dividerClass: isLight ? 'border-teal-300/75' : 'border-teal-400/25',
        menuButtonIdleClass: isLight
          ? 'bg-white/80 hover:bg-teal-100 text-teal-900 border-teal-300/80'
          : 'bg-teal-950/70 hover:bg-teal-900/70 text-teal-100 border-teal-400/35',
        menuButtonOpenClass: isLight
          ? 'bg-teal-200 text-teal-950 border-teal-400'
          : 'bg-teal-900/85 text-white border-teal-300/50',
        progressTrackClass: isLight ? 'bg-teal-200/75' : 'bg-teal-950/85',
      };
    case 'Pengembangan Diri':
      return {
        cardClass: isLight
          ? 'bg-gradient-to-br from-violet-100/85 via-violet-50/95 to-purple-100/75 border-violet-300/90 hover:border-violet-500 shadow-xs'
          : 'bg-gradient-to-br from-[#271C4A] via-[#1E1A3B] to-[#291C4D] border-violet-400/40 hover:border-violet-300/65 shadow-md',
        dividerClass: isLight ? 'border-violet-300/75' : 'border-violet-400/25',
        menuButtonIdleClass: isLight
          ? 'bg-white/80 hover:bg-violet-100 text-violet-900 border-violet-300/80'
          : 'bg-violet-950/70 hover:bg-violet-900/70 text-violet-100 border-violet-400/35',
        menuButtonOpenClass: isLight
          ? 'bg-violet-200 text-violet-950 border-violet-400'
          : 'bg-violet-900/85 text-white border-violet-300/50',
        progressTrackClass: isLight ? 'bg-violet-200/75' : 'bg-violet-950/85',
      };
    case 'Pribadi':
    default:
      return {
        cardClass: isLight
          ? 'bg-gradient-to-br from-rose-100/85 via-rose-50/95 to-pink-100/75 border-rose-300/90 hover:border-rose-500 shadow-xs'
          : 'bg-gradient-to-br from-[#3B172B] via-[#2B1626] to-[#361628] border-rose-400/40 hover:border-rose-300/65 shadow-md',
        dividerClass: isLight ? 'border-rose-300/75' : 'border-rose-400/25',
        menuButtonIdleClass: isLight
          ? 'bg-white/80 hover:bg-rose-100 text-rose-900 border-rose-300/80'
          : 'bg-rose-950/70 hover:bg-rose-900/70 text-rose-100 border-rose-400/35',
        menuButtonOpenClass: isLight
          ? 'bg-rose-200 text-rose-950 border-rose-400'
          : 'bg-rose-900/85 text-white border-rose-300/50',
        progressTrackClass: isLight ? 'bg-rose-200/75' : 'bg-rose-950/85',
      };
  }
}

export const TargetsView: React.FC<TargetsViewProps> = ({
  targets,
  onAddTarget,
  onUpdateTarget,
  onUpdateTargetStatus,
  onDeleteTarget,
  currencySymbol = 'Rp',
  onNavigateToFinance,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const enableSharedLayout = !prefersReducedMotion;
  const sharedSpring = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.85 };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTargetId, setEditingTargetId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formTargetAmount, setFormTargetAmount] = useState('');
  const [formDeadlineDate, setFormDeadlineDate] = useState('');
  const [formCategory, setFormCategory] = useState<TargetGoalCategory>('Pribadi');
  const [formStatus, setFormStatus] = useState<TargetGoalStatus>('Aktif');
  const [formError, setFormError] = useState<string | null>(null);
  const isFinancialCategory = formCategory === 'Finansial';
  const titleWordCount = useMemo(() => countTitleWords(formTitle), [formTitle]);
  const formDeadlinePreview = useMemo(
    () => getTargetDeadlineMeta(formDeadlineDate),
    [formDeadlineDate]
  );

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [isAddButtonPopping, setIsAddButtonPopping] = useState(false);
  const popResetTimerRef = useRef<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuId]);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
        setFormError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const normalizedTargets = useMemo(
    () => targets.map((t) => normalizeTargetItem(t)),
    [targets]
  );

  const editingTarget = useMemo(
    () => (editingTargetId ? normalizedTargets.find((t) => t.id === editingTargetId) : undefined),
    [editingTargetId, normalizedTargets]
  );

  const openAddModal = () => {
    if (!prefersReducedMotion) {
      setIsAddButtonPopping(true);
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
      popResetTimerRef.current = window.setTimeout(() => {
        setIsAddButtonPopping(false);
      }, 220);
    }
    setEditingTargetId(null);
    setFormTitle('');
    setFormTargetAmount('');
    setFormDeadlineDate('');
    setFormCategory('Pribadi');
    setFormStatus('Aktif');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (target: TargetItem) => {
    const normalized = normalizeTargetItem(target);
    const editCategory: TargetGoalCategory =
      normalized.targetType === 'savings' ? 'Finansial' : normalized.category;
    setEditingTargetId(normalized.id);
    setFormTitle(normalized.title);
    setFormCategory(editCategory);
    setFormTargetAmount(
      editCategory === 'Finansial' && normalized.targetAmount
        ? String(normalized.targetAmount)
        : ''
    );
    setFormDeadlineDate(normalized.deadlineDate || '');
    setFormStatus(normalized.status);
    setFormError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingTargetId(null);
    setFormError(null);
  };

  const parsedTargetAmount = useMemo(() => {
    const num = Number(formTargetAmount);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  }, [formTargetAmount]);

  const hasTargetChanges = useMemo(() => {
    if (!editingTargetId || !editingTarget) return true;
    const initialCategory: TargetGoalCategory =
      editingTarget.targetType === 'savings' ? 'Finansial' : editingTarget.category;
    const initialTitle = editingTarget.title.trim();
    const initialAmount =
      initialCategory === 'Finansial' && editingTarget.targetAmount
        ? Math.round(editingTarget.targetAmount)
        : 0;
    const initialDeadline = (editingTarget.deadlineDate || '').trim();
    const initialStatus = editingTarget.status;
    const currentAmount = isFinancialCategory ? parsedTargetAmount : 0;

    return (
      formTitle.trim() !== initialTitle ||
      formCategory !== initialCategory ||
      currentAmount !== initialAmount ||
      formDeadlineDate.trim() !== initialDeadline ||
      formStatus !== initialStatus
    );
  }, [
    editingTargetId,
    editingTarget,
    formTitle,
    formCategory,
    isFinancialCategory,
    parsedTargetAmount,
    formDeadlineDate,
    formStatus,
  ]);

  const canSubmitTarget = useMemo(() => {
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) return false;
    if (countTitleWords(cleanTitle) > MAX_TARGET_TITLE_WORDS) return false;
    if (cleanTitle.length > MAX_TARGET_TITLE_CHARS) return false;
    if (isFinancialCategory && parsedTargetAmount <= 0) return false;
    if (editingTargetId && !hasTargetChanges) return false;
    return true;
  }, [formTitle, isFinancialCategory, parsedTargetAmount, editingTargetId, hasTargetChanges]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTargetId && !hasTargetChanges) return;
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      setFormError(
        isFinancialCategory
          ? 'Masukkan nama target finansial Anda terlebih dahulu.'
          : 'Masukkan nama target atau cita-cita Anda terlebih dahulu.'
      );
      return;
    }

    if (countTitleWords(cleanTitle) > MAX_TARGET_TITLE_WORDS) {
      setFormError(`Judul target maksimal ${MAX_TARGET_TITLE_WORDS} kata agar pas di kartu.`);
      return;
    }

    if (cleanTitle.length > MAX_TARGET_TITLE_CHARS) {
      setFormError(`Judul target maksimal ${MAX_TARGET_TITLE_CHARS} huruf agar pas di kartu.`);
      return;
    }

    if (isFinancialCategory && parsedTargetAmount <= 0) {
      setFormError('Masukkan nominal target dana yang lebih dari Rp 0.');
      return;
    }

    const effectiveType: TargetGoalType = isFinancialCategory ? 'savings' : 'life';
    const cleanDeadlineDate = formDeadlineDate.trim() || undefined;

    if (editingTargetId) {
      onUpdateTarget(editingTargetId, {
        title: cleanTitle,
        targetType: effectiveType,
        category: formCategory,
        status: formStatus,
        targetAmount: isFinancialCategory ? parsedTargetAmount : undefined,
        deadlineDate: cleanDeadlineDate,
      });
    } else {
      onAddTarget({
        title: cleanTitle,
        targetType: effectiveType,
        category: formCategory,
        status: formStatus,
        targetAmount: isFinancialCategory ? parsedTargetAmount : undefined,
        deadlineDate: cleanDeadlineDate,
      });
    }

    closeModal();
  };

  const handleStatusChange = (target: TargetItem, nextStatus: TargetGoalStatus) => {
    if (target.status === nextStatus) return;
    onUpdateTargetStatus(target.id, nextStatus);
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-8">
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="targets-hdr"
        icon={<Target className="w-6 h-6" />}
        title="Target & Cita-Cita"
        subtitle="Pantau impian dan target tabunganmu."
        rightSlot={
          <motion.button
            type="button"
            layoutId={enableSharedLayout ? 'shared-targets-action' : undefined}
            transition={sharedSpring}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            onClick={openAddModal}
            className={`w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border shadow-sm transition-colors cursor-pointer will-change-transform ${
              isLight
                ? 'bg-white hover:bg-emerald-50 text-[#022C22] border-emerald-200/70 shadow-[0_4px_14px_rgba(2,44,34,0.18)]'
                : 'bg-teal-400 hover:bg-teal-300 text-slate-950 border-teal-300/50 shadow-[0_4px_14px_rgba(45,212,191,0.2)]'
            }`}
          >
            <motion.span
              aria-hidden="true"
              className="inline-flex items-center justify-center will-change-transform"
              animate={
                prefersReducedMotion
                  ? undefined
                  : isAddButtonPopping
                  ? { scale: [1, 1.3, 1], rotate: [0, 90, 90] }
                  : { scale: 1, rotate: 0 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </motion.span>
            <span>Tambah Target</span>
          </motion.button>
        }
      />

      {/* Daftar Target Jangka Panjang & Tabungan */}
      {normalizedTargets.length === 0 ? (
        <motion.div
          layoutId={enableSharedLayout ? 'shared-targets-empty' : undefined}
          transition={sharedSpring}
          className={`p-6 sm:p-10 rounded-2xl border flex flex-col items-center text-center gap-4 ${
            isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#111827] border-slate-800'
          }`}
        >
          <TargetIllustration theme={theme} className="w-32 h-32 sm:w-36 sm:h-36" />
          <div className="max-w-md space-y-1.5">
            <h3 className={`text-base sm:text-lg font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Belum ada target yang dicatat
            </h3>
            <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Catat target kehidupan jangka panjang maupun target tabungan dana yang otomatis tersinkronisasi ke halaman Finansial.
            </p>
          </div>
          <motion.button
            type="button"
            onClick={openAddModal}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
            }
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer will-change-transform ${
              isLight
                ? 'bg-[#003B2F] hover:bg-[#025040] text-white'
                : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
            }`}
          >
            <motion.span
              aria-hidden="true"
              className="inline-flex items-center justify-center will-change-transform"
              animate={
                prefersReducedMotion
                  ? undefined
                  : isAddButtonPopping
                  ? { scale: [1, 1.3, 1], rotate: [0, 90, 90] }
                  : { scale: 1, rotate: 0 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </motion.span>
            <span>Tambah Target Pertama</span>
          </motion.button>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {normalizedTargets.map((target) => {
            const meta = getStatusMeta(target.status, isLight);
            const StatusIcon = meta.icon;
            const isMenuOpen = openMenuId === target.id;
            const isConfirmingDelete = confirmDeleteId === target.id;
            const isSavings = target.targetType === 'savings';
            const savingsProgress = isSavings ? getSavingsTargetProgress(target) : null;
            const deadlineMeta = getTargetDeadlineMeta(target.deadlineDate);
            const cardTint = getCardIllustrationTint(target.category, isSavings, isLight);

            return (
              <motion.article
                key={target.id}
                layoutId={enableSharedLayout ? `shared-target-card-${target.id}` : undefined}
                transition={sharedSpring}
                className={`relative p-3.5 sm:p-4 rounded-[10px] border transition-colors ${
                  isMenuOpen ? 'z-30' : 'z-0'
                } ${cardTint.cardClass}`}
              >
                <div className="flex items-start sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    {isSavings ? (
                      <div
                        className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                          isLight
                            ? 'bg-cyan-50/80 border-cyan-200/90'
                            : 'bg-cyan-950/60 border-cyan-500/30'
                        }`}
                      >
                        <img
                          src="/assets/aistudio/image_ceb80250.png"
                          alt="Ikon Target Tabungan"
                          className="w-7 h-7 object-contain select-none"
                          loading="lazy"
                        />
                      </div>
                    ) : (
                      <TargetCategoryIllustration
                        category={target.category}
                        theme={theme}
                        className="w-10 h-10 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0 font-['Poppins',sans-serif]">
                        <h3
                          className={`min-w-0 max-w-full text-[15px] sm:text-[17px] font-bold tracking-[-0.01em] leading-[1.35] [overflow-wrap:anywhere] break-words ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {target.title}
                        </h3>
                        {isSavings && savingsProgress && (
                          <div
                            className={`inline-flex items-baseline gap-1.5 px-2.5 py-0.5 rounded-md border-l-2 whitespace-nowrap shrink-0 ${
                              isLight
                                ? 'bg-emerald-50/85 border-l-emerald-600 text-emerald-950'
                                : 'bg-teal-500/10 border-l-teal-400 text-teal-200'
                            }`}
                          >
                            <span className={`text-[11px] font-medium ${isLight ? 'text-emerald-700' : 'text-teal-300/80'}`}>
                              Target
                            </span>
                            <span className="text-xs sm:text-[13px] font-semibold tabular-nums">
                              <RollingCurrency value={savingsProgress.targetAmount} currencySymbol={currencySymbol} />
                            </span>
                          </div>
                        )}
                      </div>
                      {deadlineMeta && (
                        <div
                          className={`mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium ${
                            savingsProgress?.isCompleted
                              ? isLight
                                ? 'text-emerald-700'
                                : 'text-emerald-300'
                              : deadlineMeta.urgency === 'overdue'
                              ? isLight
                                ? 'text-rose-700'
                                : 'text-rose-300'
                              : deadlineMeta.urgency === 'today' || deadlineMeta.urgency === 'soon'
                              ? isLight
                                ? 'text-amber-800'
                                : 'text-amber-300'
                              : isLight
                              ? 'text-slate-600'
                              : 'text-slate-300/85'
                          }`}
                        >
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>Tenggat: {deadlineMeta.formattedDate}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold">{deadlineMeta.countdownLabel}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    ref={isMenuOpen ? menuContainerRef : null}
                    className="relative shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setOpenMenuId((prev) => (prev === target.id ? null : target.id));
                      }}
                      aria-label={`Opsi untuk target ${target.title}`}
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      className={`min-h-[40px] min-w-[40px] rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
                        isMenuOpen
                          ? cardTint.menuButtonOpenClass
                          : cardTint.menuButtonIdleClass
                      }`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        aria-label={`Menu opsi ${target.title}`}
                        className={`absolute right-0 mt-1.5 w-56 rounded-2xl border p-1.5 shadow-xl z-40 ${
                          isLight
                            ? 'bg-white border-slate-200 text-slate-800'
                            : 'bg-[#0F172A] border-slate-700 text-slate-100'
                        }`}
                      >
                        <div className="px-2.5 py-1.5">
                          <span
                            className={`text-[11px] font-bold uppercase tracking-wider ${
                              isLight ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            Ubah Status
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {TARGET_GOAL_STATUSES.map((st) => {
                            const stMeta = getStatusMeta(st, isLight);
                            const StIcon = stMeta.icon;
                            const isActive = target.status === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  handleStatusChange(target, st);
                                  setOpenMenuId(null);
                                  setConfirmDeleteId(null);
                                }}
                                className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isActive
                                    ? isLight
                                      ? 'bg-slate-100 text-slate-900'
                                      : 'bg-white/10 text-white'
                                    : isLight
                                      ? 'hover:bg-slate-50 text-slate-700'
                                      : 'hover:bg-white/5 text-slate-300'
                                }`}
                              >
                                <span className={`inline-flex items-center gap-2 ${stMeta.textClass}`}>
                                  <StIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span>{st}</span>
                                </span>
                                {isActive && (
                                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          className={`my-1.5 border-t ${
                            isLight ? 'border-slate-100' : 'border-slate-800'
                          }`}
                        />

                        {isSavings && onNavigateToFinance && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmDeleteId(null);
                              onNavigateToFinance();
                            }}
                            className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                              isLight
                                ? 'hover:bg-emerald-50 text-emerald-700'
                                : 'hover:bg-teal-500/15 text-teal-300'
                            }`}
                          >
                            <Coins className="w-3.5 h-3.5 shrink-0" />
                            <span>Isi Dana di Finansial</span>
                          </button>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            setConfirmDeleteId(null);
                            openEditModal(target);
                          }}
                          className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                            isLight
                              ? 'hover:bg-slate-50 text-slate-700'
                              : 'hover:bg-white/5 text-slate-200'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5 shrink-0" />
                          <span>Edit Target</span>
                        </button>

                        {!isConfirmingDelete ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setConfirmDeleteId(target.id)}
                            className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                              isLight
                                ? 'hover:bg-rose-50 text-rose-600'
                                : 'hover:bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Hapus Target</span>
                          </button>
                        ) : (
                          <div
                            className={`mt-1 p-2 rounded-xl border space-y-2 ${
                              isLight
                                ? 'bg-rose-50/70 border-rose-200'
                                : 'bg-rose-500/10 border-rose-500/30'
                            }`}
                          >
                            <p
                              className={`text-[11px] font-semibold ${
                                isLight ? 'text-rose-800' : 'text-rose-200'
                              }`}
                            >
                              Hapus target ini?
                            </p>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTarget(target.id);
                                  setConfirmDeleteId(null);
                                  setOpenMenuId(null);
                                }}
                                className="flex-1 min-h-[34px] px-2.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className={`flex-1 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                }`}
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bar Statistik & Capaian Nominal Khusus Target Tabungan */}
                {isSavings && savingsProgress ? (
                  <div
                    className={`mt-3 pt-3 border-t space-y-2 ${cardTint.dividerClass}`}
                  >
                    {/* Baris Atas Statistik Bar: Sisa di Kiri & Persen di Ujung Kanan */}
                    <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
                      {/* Sisa / Kurang */}
                      {!savingsProgress.isCompleted ? (
                        <div
                          className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full border whitespace-nowrap shrink-0 ${
                            isLight
                              ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                              : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                          }`}
                        >
                          <span className="font-semibold opacity-80">Kurang</span>
                          <span className="font-mono tabular-nums font-bold">
                            <RollingCurrency value={savingsProgress.remainingAmount} currencySymbol={currencySymbol} />
                          </span>
                        </div>
                      ) : (
                        <div
                          className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full border font-semibold whitespace-nowrap shrink-0 ${
                            isLight
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          }`}
                        >
                          Terpenuhi
                        </div>
                      )}

                      {/* Persentase di Atas Bar Bagian Ujung Kanan */}
                      <div
                        className={`ml-auto inline-flex items-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full border font-mono tabular-nums font-black whitespace-nowrap shrink-0 ${
                          savingsProgress.isCompleted
                            ? isLight
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                              : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                            : savingsProgress.percent > 0
                            ? isLight
                              ? 'bg-cyan-50 border-cyan-200 text-cyan-900'
                              : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                            : isLight
                            ? 'bg-slate-100 border-slate-200 text-slate-600'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <RollingNumber value={savingsProgress.percent} suffix="%" />
                      </div>
                    </div>

                    <div
                      className={`w-full h-2 rounded-full overflow-hidden ${cardTint.progressTrackClass}`}
                      role="progressbar"
                      aria-valuenow={savingsProgress.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Progres tabungan ${target.title}`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          savingsProgress.isCompleted
                            ? 'bg-emerald-500'
                            : isLight
                            ? 'bg-teal-600'
                            : 'bg-teal-400'
                        }`}
                        style={{ width: `${savingsProgress.barPercent}%` }}
                      />
                    </div>

                    {/* Di Bawah Statistik Bar: Status (Aktif / Nonaktif) & Aksi Finansial */}
                    <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{target.status}</span>
                      </span>

                      {onNavigateToFinance && (
                        <button
                          type="button"
                          onClick={onNavigateToFinance}
                          className={`inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer ${
                            isLight
                              ? 'text-teal-700 hover:text-teal-900'
                              : 'text-teal-300 hover:text-teal-200'
                          }`}
                        >
                          <span>Isi di Finansial</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${cardTint.dividerClass}`}
                  >
                    <span className={`font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {target.category}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                      <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{target.status}</span>
                    </span>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Target */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            key="target-modal-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 overflow-y-auto will-change-[opacity]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="target-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal();
            }}
          >
            <motion.div
              key="target-modal-dialog"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.93, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? undefined
                  : { opacity: 0, scale: 0.96, y: -5, transition: { duration: 0.13, ease: 'easeIn' } }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
              className={`w-full max-w-lg rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-5 my-auto max-h-[92vh] overflow-y-auto will-change-[transform,opacity] ${
                !editingTargetId ? 'origin-top sm:origin-top-right' : 'origin-center'
              } ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-[#111827] border-slate-700 text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <motion.div
                    initial={prefersReducedMotion ? false : { scale: 0.78, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                    }
                    className={`w-9 h-9 rounded-xl flex items-center justify-center will-change-transform ${
                      isLight ? 'bg-emerald-50 text-emerald-700' : 'bg-teal-500/15 text-teal-300'
                    }`}
                  >
                    {isFinancialCategory ? <Coins className="w-5 h-5" /> : <Target className="w-5 h-5" />}
                  </motion.div>
                  <div>
                    <h2 id="target-modal-title" className="text-base sm:text-lg font-bold">
                      {editingTargetId ? 'Ubah Target' : 'Tambah Target Baru'}
                    </h2>
                  </div>
                </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup modal"
                className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  isLight
                    ? 'hover:bg-slate-100 text-slate-500'
                    : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              {/* 1. Nama Target */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="target-name-input"
                    className={`block text-xs font-bold uppercase tracking-wider ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {isFinancialCategory ? 'Nama Target Finansial' : 'Nama Target / Cita-Cita'}
                  </label>
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      titleWordCount >= MAX_TARGET_TITLE_WORDS || formTitle.length >= MAX_TARGET_TITLE_CHARS
                        ? 'text-amber-500'
                        : isLight
                        ? 'text-slate-500'
                        : 'text-slate-400'
                    }`}
                  >
                    {titleWordCount}/{MAX_TARGET_TITLE_WORDS} kata · {formTitle.length}/{MAX_TARGET_TITLE_CHARS} huruf
                  </span>
                </div>
                <input
                  id="target-name-input"
                  type="text"
                  autoFocus
                  maxLength={MAX_TARGET_TITLE_CHARS}
                  value={formTitle}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const prevWords = countTitleWords(formTitle);
                    const nextWordsArr = nextVal.trim().split(/\s+/).filter(Boolean);

                    if (nextWordsArr.length > MAX_TARGET_TITLE_WORDS) {
                      if (nextWordsArr.length <= prevWords) {
                        setFormTitle(nextVal);
                      } else {
                        const limited = nextWordsArr
                          .slice(0, MAX_TARGET_TITLE_WORDS)
                          .join(' ')
                          .slice(0, MAX_TARGET_TITLE_CHARS);
                        setFormTitle(limited);
                      }
                    } else if (
                      nextWordsArr.length === MAX_TARGET_TITLE_WORDS &&
                      /\s$/.test(nextVal) &&
                      nextVal.length > formTitle.length
                    ) {
                      setFormTitle(nextVal.trimEnd());
                    } else {
                      setFormTitle(nextVal);
                    }

                    if (formError) setFormError(null);
                  }}
                  placeholder={
                    isFinancialCategory
                      ? 'Contoh: Dana darurat atau Laptop kerja'
                      : 'Contoh: Lulus kuliah tepat waktu'
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm font-medium outline-none transition-colors ${
                    isLight
                      ? 'bg-slate-50 focus:bg-white border-slate-300 focus:border-emerald-600 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-900 border-slate-700 focus:border-teal-400 text-white placeholder:text-slate-500'
                  }`}
                />
              </div>

              {/* 2. Kategori */}
              <div className="space-y-2">
                <span
                  className={`block text-xs font-bold uppercase tracking-wider ${
                    isLight ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Kategori
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {TARGET_GOAL_CATEGORIES.map((cat) => {
                    const selected = formCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setFormCategory(cat);
                          if (formError) setFormError(null);
                        }}
                        aria-pressed={selected}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center gap-2.5 text-left text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          selected
                            ? isLight
                              ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                              : 'bg-teal-500/15 border-teal-400 text-teal-200'
                            : isLight
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                        }`}
                      >
                        <TargetCategoryIllustration category={cat} theme={theme} className="w-7 h-7" />
                        <span className="truncate">{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2B. Nominal Target Dana (otomatis muncul saat memilih kategori Finansial) */}
              {isFinancialCategory && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="target-amount-input"
                    className={`block text-xs font-bold uppercase tracking-wider ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Nominal Target ({currencySymbol})
                  </label>
                  <div className="relative">
                    <span
                      className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-bold ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      {currencySymbol}
                    </span>
                    <input
                      id="target-amount-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step="any"
                      value={formTargetAmount}
                      onChange={(e) => {
                        setFormTargetAmount(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="10000000"
                      className={`w-full min-h-[44px] pl-11 pr-3.5 py-2.5 rounded-xl border text-sm font-mono font-bold tabular-nums outline-none transition-colors ${
                        isLight
                          ? 'bg-slate-50 focus:bg-white border-slate-300 focus:border-emerald-600 text-slate-900 placeholder:text-slate-400'
                          : 'bg-slate-900 border-slate-700 focus:border-teal-400 text-white placeholder:text-slate-500'
                      }`}
                    />
                  </div>
                  {editingTarget && editingTarget.targetType === 'savings' && (
                    <div className="flex items-center justify-end gap-2 text-[11px]">
                      <span className={`font-mono tabular-nums font-semibold ${isLight ? 'text-emerald-700' : 'text-teal-300'}`}>
                        Terkumpul: {formatCurrency(editingTarget.savedAmount ?? 0, currencySymbol)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 2C. Tenggat Waktu Pencapaian */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="target-deadline-input"
                    className={`block text-xs font-bold uppercase tracking-wider ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Tenggat Waktu Pencapaian
                  </label>
                  <span
                    className={`text-[11px] font-medium ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Opsional
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Calendar
                      className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    />
                    <input
                      id="target-deadline-input"
                      type="date"
                      value={formDeadlineDate}
                      onChange={(e) => setFormDeadlineDate(e.target.value)}
                      className={`w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border text-sm font-medium outline-none transition-colors ${
                        isLight
                          ? 'bg-slate-50 focus:bg-white border-slate-300 focus:border-emerald-600 text-slate-900'
                          : 'bg-slate-900 border-slate-700 focus:border-teal-400 text-white [color-scheme:dark]'
                      }`}
                    />
                  </div>
                  {formDeadlineDate && (
                    <button
                      type="button"
                      onClick={() => setFormDeadlineDate('')}
                      aria-label="Hapus tenggat waktu"
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      Hapus
                    </button>
                  )}
                </div>
                {formDeadlinePreview && (
                  <p
                    className={`text-[11px] font-medium ${
                      formDeadlinePreview.urgency === 'overdue'
                        ? 'text-rose-500'
                        : isLight
                        ? 'text-emerald-700'
                        : 'text-teal-300'
                    }`}
                  >
                    Target tercapai paling lambat {formDeadlinePreview.formattedDate} ({formDeadlinePreview.countdownLabel})
                  </p>
                )}
              </div>

              {formError && (
                <p className="text-xs font-semibold text-rose-500">{formError}</p>
              )}

              {/* 3. Status */}
              <div className="space-y-2">
                <span
                  className={`block text-xs font-bold uppercase tracking-wider ${
                    isLight ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Status
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {TARGET_GOAL_STATUSES.map((st) => {
                    const stMeta = getStatusMeta(st, isLight);
                    const StIcon = stMeta.icon;
                    const selected = formStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setFormStatus(st)}
                        aria-pressed={selected}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center gap-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          selected
                            ? stMeta.activeSegmentClass
                            : isLight
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                        }`}
                      >
                        <StIcon className="w-4 h-4 shrink-0" />
                        <span>{st}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer Modal */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!canSubmitTarget}
                  className={`min-h-[44px] px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isLight
                      ? 'bg-[#003B2F] hover:bg-[#025040] text-white'
                      : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                  }`}
                >
                  {editingTargetId ? 'Simpan Perubahan' : 'Simpan Target'}
                </button>
              </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
