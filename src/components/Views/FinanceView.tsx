import React, { useMemo, useRef, useState } from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import {
  Transaction,
  UserProfile,
  TransactionType,
  TargetItem,
  TargetSavingsFundingSource,
} from '../../types';
import { FinancialSummaryCard } from '../FinancialSummaryCard';
import { WalletIllustration } from '../WalletIllustration';
import {
  Wallet,
  PiggyBank,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  Calendar,
  Search,
  Layers,
  CheckCircle2,
  AlertCircle,
  X,
  SlidersHorizontal,
  Download,
  Camera,
  Target,
} from 'lucide-react';
import { ReceiptScannerModal } from '../ReceiptScannerModal';
import { UnifiedPageHeader } from '../HeaderCurveOverlay';
import { formatCurrency } from '../../utils/formatters';
import { RollingCurrency, RollingNumber } from '../RollingNumber';
import {
  getSavingsTargetProgress,
  isSavingsTarget,
  normalizeTargetItem,
} from '../../utils/targetUtils';
import {
  formatTransactionDisplayDate,
  toISODateString,
  MONTH_NAMES_SHORT_ID,
} from '../../utils/dateUtils';
import { triggerConfetti } from '../../utils/confetti';
import { generateTransactionReceiptPDF } from '../../utils/transactionReceiptPdf';

interface FinanceViewProps {
  transactions: Transaction[];
  totalBalance: number;
  savingsBalance?: number;
  incomeToday: number;
  expenseToday: number;
  withdrawalToday?: number;
  userProfile: UserProfile;
  targets?: TargetItem[];
  onAddTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string, options?: { refundFunds?: boolean }) => void;
  onFundSavingsTarget?: (params: {
    targetId: string;
    amount: number;
    source: TargetSavingsFundingSource;
    note?: string;
    dateIso?: string;
  }) => { ok: boolean; error?: string; completedNow?: boolean };
  onOpenNewEntry: () => void;
  onUpdateSavingsBalance?: (newSavings: number) => void;
  onUpdateTotalBalance?: (newBal: number) => void;
  onNavigateToDashboard?: () => void;
  onNavigateToTargets?: () => void;
  theme?: 'dark' | 'light';
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  transactions,
  totalBalance,
  savingsBalance = 0,
  incomeToday,
  expenseToday,
  withdrawalToday = 0,
  userProfile,
  targets = [],
  onAddTransaction,
  onDeleteTransaction,
  onFundSavingsTarget,
  onOpenNewEntry,
  onUpdateSavingsBalance,
  onUpdateTotalBalance,
  onNavigateToDashboard,
  onNavigateToTargets,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const riseClass = (step: number) =>
    !prefersReducedMotion ? `dashboard-rise-item dashboard-rise-${Math.min(step, 6)}` : '';
  // Sub-navigasi tab di halaman keuangan
  const [activeSubTab, setActiveSubTab] = useState<'savings' | 'cashflow' | 'all'>('savings');

  // Filter & pencarian untuk tabel semua transaksi
  const [allTxFilter, setAllTxFilter] = useState<
    'all' | 'income' | 'expense' | 'savings_deposit' | 'target_savings_deposit' | 'savings_withdrawal'
  >('all');
  const [allTxSearch, setAllTxSearch] = useState('');
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);

  // State Modal Transaksi Tabungan (Isi / Tarik)
  const [isSavingsModalOpen, setIsSavingsModalOpen] = useState(false);
  const [savingsModalMode, setSavingsModalMode] = useState<'deposit' | 'withdrawal'>('deposit');
  const [savingsTitle, setSavingsTitle] = useState('');
  const [savingsAmount, setSavingsAmount] = useState('');
  const savingsAmountInputRef = useRef<HTMLInputElement>(null);
  const [savingsDate, setSavingsDate] = useState<string>(toISODateString(new Date()));
  const [affectsCash, setAffectsCash] = useState<boolean>(true);

  // State Modal Kalibrasi Saldo Tabungan
  const [isCalibrateModalOpen, setIsCalibrateModalOpen] = useState(false);
  const [calibratedSavingsInput, setCalibratedSavingsInput] = useState('');

  // State Modal Pindai Struk Belanja dengan AI
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);

  // State Modal Pindah Tabungan ke Saldo Belanja (Kas Terkini)
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('Pindah Tabungan ke Saldo Belanja');
  const [transferError, setTransferError] = useState<string | null>(null);

  // State Modal Isi / Pindah Dana ke Target Tabungan
  const [isTargetFundModalOpen, setIsTargetFundModalOpen] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [targetFundSource, setTargetFundSource] = useState<TargetSavingsFundingSource>('cash');
  const [targetFundAmount, setTargetFundAmount] = useState('');
  const [targetFundNote, setTargetFundNote] = useState('');
  const [targetFundDate, setTargetFundDate] = useState<string>(toISODateString(new Date()));
  const [targetFundError, setTargetFundError] = useState<string | null>(null);

  const savingsTargets = useMemo(
    () => targets.filter((t) => isSavingsTarget(t)).map((t) => normalizeTargetItem(t)),
    [targets]
  );

  const selectedTargetForModal = useMemo(
    () => savingsTargets.find((t) => t.id === selectedTargetId) || savingsTargets[0] || null,
    [savingsTargets, selectedTargetId]
  );

  const handleOpenTargetFundModal = (targetId?: string) => {
    const resolvedId = targetId || savingsTargets[0]?.id || '';
    setSelectedTargetId(resolvedId);
    setTargetFundSource(totalBalance > 0 ? 'cash' : savingsBalance > 0 ? 'savings' : 'external');
    setTargetFundAmount('');
    setTargetFundNote('');
    setTargetFundDate(toISODateString(new Date()));
    setTargetFundError(null);
    setIsTargetFundModalOpen(true);
  };

  const handleSubmitTargetFund = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onFundSavingsTarget || !selectedTargetForModal) return;
    const amount = parseFloat(targetFundAmount);
    if (isNaN(amount) || amount <= 0) {
      setTargetFundError('Masukkan nominal dana yang valid (lebih dari 0).');
      return;
    }

    const res = onFundSavingsTarget({
      targetId: selectedTargetForModal.id,
      amount,
      source: targetFundSource,
      note: targetFundNote,
      dateIso: targetFundDate,
    });

    if (!res.ok) {
      setTargetFundError(res.error || 'Gagal mengisi saldo target tabungan.');
      return;
    }

    setIsTargetFundModalOpen(false);
    setTargetFundAmount('');
    setTargetFundNote('');
    setTargetFundError(null);

    triggerConfetti({
      particleCount: res.completedNow ? 60 : 30,
      spread: res.completedNow ? 75 : 55,
      origin: { y: 0.6 },
      colors: ['#059669', '#10b981', '#2dd4bf'],
    });
  };

  // Handler Pindah Tabungan ke Saldo Belanja
  const handleTransferSavingsToCash = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(transferAmount);
    if (isNaN(amount) || amount <= 0) {
      setTransferError('Masukkan nominal yang valid (lebih dari 0).');
      return;
    }
    if (amount > (savingsBalance ?? 0)) {
      setTransferError('Nominal melebihi saldo tabungan yang tersedia.');
      return;
    }

    const todayIso = toISODateString(new Date());
    const selectedD = new Date(todayIso);
    const day = selectedD.getDate();
    const month = MONTH_NAMES_SHORT_ID[selectedD.getMonth()];
    const formattedDate = `${day} ${month}`;

    const newTx: Transaction = {
      id: `tx-transfer-${Date.now()}`,
      title: transferNote.trim() || 'Pindah Tabungan ke Saldo Belanja',
      amount: amount,
      type: 'savings_withdrawal',
      category: 'Pindah ke Kas Belanja',
      date: formattedDate,
      timestamp: Date.now(),
      affectsCash: true,
    };

    onAddTransaction(newTx);
    setIsTransferModalOpen(false);
    setTransferAmount('');
    setTransferError(null);

    triggerConfetti({
      particleCount: 35,
      spread: 60,
      origin: { y: 0.6 },
      colors: ['#059669', '#10b981', '#34d399'],
    });
  };

  // Unduh Bukti Transaksi Resmi PDF
  const handleDownloadReceipt = (tx: Transaction) => {
    const isTargetTabungan = tx.type === 'target_savings_deposit';
    const isTabungan =
      tx.type === 'savings_deposit' || tx.type === 'savings_withdrawal' || isTargetTabungan;
    let typeLabel = 'Transaksi Kas';
    if (tx.type === 'income') typeLabel = 'Pemasukan Kas';
    else if (tx.type === 'expense') typeLabel = 'Pengeluaran Kas';
    else if (tx.type === 'target_savings_deposit') typeLabel = tx.category || 'Isi Target Tabungan';
    else if (tx.type === 'savings_deposit') typeLabel = 'Isi Saldo Tabungan';
    else if (tx.type === 'savings_withdrawal') typeLabel = 'Tarik Saldo Tabungan';
    else if (tx.type === 'withdrawal') typeLabel = 'Penarikan Kas';

    const matchedTarget = isTargetTabungan && tx.targetId
      ? savingsTargets.find((tg) => tg.id === tx.targetId)
      : undefined;

    generateTransactionReceiptPDF({
      id: tx.id || `TX-${Date.now()}`,
      userName: userProfile.name || 'Pengguna ASCEND',
      category: isTargetTabungan ? 'Tabungan Target' : isTabungan ? 'Tabungan' : 'Kas',
      type: typeLabel,
      title: tx.title || (isTabungan ? 'Tabungan Simpanan' : 'Kas Utama'),
      amount: tx.amount,
      currencySymbol: userProfile.currencySymbol || 'Rp',
      dateTime: formatTransactionDisplayDate(tx),
      balanceBefore: 0,
      balanceAfter: matchedTarget
        ? getSavingsTargetProgress(matchedTarget).savedAmount
        : isTabungan
        ? (savingsBalance ?? 0)
        : totalBalance,
    });
  };

  // Perhitungan khusus Tabungan
  const savingsTransactions = transactions.filter(
    (t) =>
      t.type === 'savings_deposit' ||
      t.type === 'savings_withdrawal' ||
      t.type === 'withdrawal' ||
      t.type === 'target_savings_deposit'
  );

  const totalSavingsDeposits = transactions
    .filter((t) => t.type === 'savings_deposit')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalSavingsWithdrawals = transactions
    .filter((t) => t.type === 'savings_withdrawal' || t.type === 'withdrawal')
    .reduce((sum, t) => sum + t.amount, 0);

  // Transaksi Arus Kas Utama (Pemasukan & Pengeluaran)
  const cashflowTransactions = transactions.filter(
    (t) => t.type === 'income' || t.type === 'expense'
  );

  // Semua Transaksi
  const filteredAll = transactions
    .filter((t) => {
      const matchSearch =
        t.title.toLowerCase().includes(allTxSearch.toLowerCase()) ||
        (t.category && t.category.toLowerCase().includes(allTxSearch.toLowerCase())) ||
        (t.targetTitle && t.targetTitle.toLowerCase().includes(allTxSearch.toLowerCase()));
      let matchFilter = true;
      if (allTxFilter === 'all') {
        matchFilter = true;
      } else if (allTxFilter === 'savings_withdrawal') {
        matchFilter = t.type === 'savings_withdrawal' || t.type === 'withdrawal';
      } else {
        matchFilter = t.type === allTxFilter;
      }
      return matchSearch && matchFilter;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  // Handle pembukaan modal tabungan
  const handleOpenSavingsModal = (mode: 'deposit' | 'withdrawal') => {
    setSavingsModalMode(mode);
    setSavingsTitle(mode === 'deposit' ? 'Tabungan Bulanan' : 'Keperluan Mendesak');
    setSavingsAmount('');
    setSavingsDate(toISODateString(new Date()));
    setAffectsCash(false);
    setIsSavingsModalOpen(true);
  };

  const formatIdrDigits = (digits: string): string => {
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  const getCursorPosForDigitCount = (formatted: string, digitCount: number): number => {
    if (digitCount <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < formatted.length; i += 1) {
      if (/\d/.test(formatted[i])) {
        seen += 1;
        if (seen === digitCount) {
          return i + 1;
        }
      }
    }
    return formatted.length;
  };

  const handleSavingsAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const rawValue = inputEl.value;
    const selectionStart = inputEl.selectionStart ?? rawValue.length;
    const digitsBeforeCursor = rawValue.slice(0, selectionStart).replace(/\D/g, '').length;

    const normalized = rawValue.replace(/,\d{1,2}$/, '');
    const nextDigits = normalized.replace(/\D/g, '').replace(/^0+/, '');
    const formattedNext = formatIdrDigits(nextDigits);
    const nextCursorPos = getCursorPosForDigitCount(
      formattedNext,
      Math.min(digitsBeforeCursor, nextDigits.length)
    );

    setSavingsAmount(nextDigits);
    window.requestAnimationFrame(() => {
      const el = savingsAmountInputRef.current;
      if (el && document.activeElement === el) {
        el.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  const handleSavingsAmountKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Backspace') return;
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === null || start !== end || start <= 0 || el.value[start - 1] !== '.') {
      return;
    }

    e.preventDefault();
    const digitsBefore = el.value.slice(0, start).replace(/\D/g, '');
    const digitsAfter = el.value.slice(start).replace(/\D/g, '');
    const trimmedBefore = digitsBefore.slice(0, -1);
    const nextDigits = (trimmedBefore + digitsAfter).replace(/^0+/, '');
    const formattedNext = formatIdrDigits(nextDigits);
    const nextCursorPos = getCursorPosForDigitCount(
      formattedNext,
      Math.min(trimmedBefore.length, nextDigits.length)
    );

    setSavingsAmount(nextDigits);
    window.requestAnimationFrame(() => {
      const activeEl = savingsAmountInputRef.current;
      if (activeEl && document.activeElement === activeEl) {
        activeEl.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  // Handle submit transaksi tabungan
  const handleSubmitSavingsTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(savingsAmount);
    if (!savingsTitle.trim() || isNaN(amount) || amount <= 0) return;

    const isToday = savingsDate === toISODateString(new Date());
    const selectedD = new Date(savingsDate);
    const day = selectedD.getDate();
    const month = MONTH_NAMES_SHORT_ID[selectedD.getMonth()];
    const formattedDate = !isNaN(day) && month ? `${day} ${month}` : 'Hari ini';

    let timestamp = Date.now();
    if (!isToday) {
      const d = new Date(`${savingsDate}T12:00:00`);
      timestamp = !isNaN(d.getTime()) ? d.getTime() : Date.now();
    }

    const txType: TransactionType = savingsModalMode === 'deposit' ? 'savings_deposit' : 'savings_withdrawal';
    const category = savingsModalMode === 'deposit' ? 'Isi Tabungan' : 'Tarik Tunai';

    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      title: savingsTitle.trim(),
      amount: amount,
      type: txType,
      category: category,
      date: formattedDate,
      timestamp,
      affectsCash: affectsCash,
    };

    onAddTransaction(newTx);
    setIsSavingsModalOpen(false);

    triggerConfetti({
      particleCount: 25,
      spread: 50,
      origin: { y: 0.6 },
      colors: savingsModalMode === 'deposit' ? ['#059669', '#10b981', '#34d399'] : ['#f59e0b', '#d97706', '#fbbf24'],
    });
  };

  // Handle kalibrasi saldo tabungan awal
  const handleSaveCalibratedSavings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(calibratedSavingsInput);
    if (!isNaN(parsed) && parsed >= 0 && onUpdateSavingsBalance) {
      onUpdateSavingsBalance(parsed);
      setIsCalibrateModalOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Utama Keuangan & Tabungan */}
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="finance-hdr"
        icon={<Wallet className="w-5 h-5 sm:w-6 sm:h-6" />}
        title="Keuangan & Tabungan"
        subtitle="Kelola saldo belanja dan tabungan terpisah"
        rightSlot={
          <button
            type="button"
            onClick={() => setIsReceiptScannerOpen(true)}
            className={`w-full sm:w-auto text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-[transform,background-color,box-shadow] duration-150 cursor-pointer active:scale-[0.97] border ${
              isLight
                ? 'bg-white text-[#032D22] hover:bg-emerald-50 border-emerald-200/60'
                : 'bg-teal-400 hover:bg-teal-300 text-slate-950 border-teal-300/40'
            }`}
            title="Pindai Struk Belanja dengan Kamera HP atau Dokumen Foto"
          >
            <Camera className="w-4.5 h-4.5 stroke-[2.3]" />
            <span>Foto Struk (AI)</span>
          </button>
        }
      />

      {/* Sub-Navigation Switcher (Tabungan vs Kas vs Semua) */}
      <LayoutGroup id="finance-subtabs-layout">
        <div className={`flex items-center p-1 sm:p-1.5 border rounded-2xl gap-1 sm:gap-1.5 w-full min-w-0 overflow-x-auto no-scrollbar transition-colors duration-200 ${
          isLight ? 'bg-slate-100/95 border-slate-300 shadow-xs' : 'bg-[#111827] border-[#263449] shadow-md'
        }`}>
          <button
            onClick={() => setActiveSubTab('savings')}
            className={`flex-1 min-w-0 shrink-0 sm:shrink flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 sm:px-3.5 rounded-xl text-xs font-black transition-colors cursor-pointer relative select-none ${
              activeSubTab === 'savings'
                ? (isLight ? 'text-emerald-950 z-20' : 'text-emerald-300 z-20')
                : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-white/70 z-10' : 'text-white/60 hover:text-white hover:bg-white/5 z-10')
            }`}
          >
            {activeSubTab === 'savings' && (
              <motion.span
                layoutId="finance-subtab-active-pill"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 430, damping: 34 }
                }
                className={`absolute inset-0 rounded-xl border pointer-events-none ${
                  isLight
                    ? 'bg-white border-emerald-400 shadow-sm'
                    : 'bg-gradient-to-r from-emerald-500/20 to-teal-500/20 border-emerald-500/40 shadow-xs'
                }`}
              />
            )}
            <span className="relative z-10 truncate whitespace-nowrap min-w-0 font-bold">
              <span className="sm:hidden">Tabungan</span>
              <span className="hidden sm:inline">Tabungan &amp; Simpanan</span>
            </span>
            <span className={`relative z-10 shrink-0 ml-0.5 inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              isLight ? 'bg-emerald-100 text-emerald-900' : 'bg-emerald-500/20 text-emerald-300'
            }`}>
              {savingsTransactions.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('cashflow')}
            className={`flex-1 min-w-0 shrink-0 sm:shrink flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 sm:px-3.5 rounded-xl text-xs font-black transition-colors cursor-pointer relative select-none ${
              activeSubTab === 'cashflow'
                ? (isLight ? 'text-teal-950 z-20' : 'text-teal-300 z-20')
                : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-white/70 z-10' : 'text-white/60 hover:text-white hover:bg-white/5 z-10')
            }`}
          >
            {activeSubTab === 'cashflow' && (
              <motion.span
                layoutId="finance-subtab-active-pill"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 430, damping: 34 }
                }
                className={`absolute inset-0 rounded-xl border pointer-events-none ${
                  isLight
                    ? 'bg-white border-teal-400 shadow-sm'
                    : 'bg-gradient-to-r from-teal-500/20 to-emerald-500/20 border-teal-500/40 shadow-xs'
                }`}
              />
            )}
            <Wallet className="relative z-10 w-4 h-4 shrink-0" />
            <span className="relative z-10 truncate whitespace-nowrap min-w-0 font-bold">
              <span className="sm:hidden">Arus Kas</span>
              <span className="hidden sm:inline">Arus Kas Dompet</span>
            </span>
            <span className={`relative z-10 shrink-0 ml-0.5 inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              isLight ? 'bg-teal-100 text-teal-900' : 'bg-teal-500/20 text-teal-300'
            }`}>
              {cashflowTransactions.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('all')}
            className={`flex-1 min-w-0 shrink-0 sm:shrink flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2 sm:px-3.5 rounded-xl text-xs font-black transition-colors cursor-pointer relative select-none ${
              activeSubTab === 'all'
                ? (isLight ? 'text-purple-950 z-20' : 'text-purple-300 z-20')
                : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-white/70 z-10' : 'text-white/60 hover:text-white hover:bg-white/5 z-10')
            }`}
          >
            {activeSubTab === 'all' && (
              <motion.span
                layoutId="finance-subtab-active-pill"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 430, damping: 34 }
                }
                className={`absolute inset-0 rounded-xl border pointer-events-none ${
                  isLight
                    ? 'bg-white border-purple-400 shadow-sm'
                    : 'bg-gradient-to-r from-purple-500/25 to-pink-500/25 border-purple-500/40 shadow-xs'
                }`}
              />
            )}
            <Layers className="relative z-10 w-4 h-4 shrink-0" />
            <span className="relative z-10 truncate whitespace-nowrap min-w-0 font-bold">
              <span className="sm:hidden">Semua</span>
              <span className="hidden sm:inline">Semua Transaksi</span>
            </span>
            <span className={`relative z-10 shrink-0 ml-0.5 inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              isLight ? 'bg-purple-100 text-purple-900' : 'bg-purple-500/20 text-purple-300'
            }`}>
              {transactions.length}
            </span>
          </button>
        </div>
      </LayoutGroup>

      <div className="relative">
        {/* ========================================================================= */}
        {/* 1. TAMPILAN FITUR TABUNGAN & SIMPANAN                                     */}
        {/* ========================================================================= */}
        {activeSubTab === 'savings' && (
          <div key="finance-tab-savings" className="space-y-4 sm:space-y-6">
          {/* Card Hero Saldo Tabungan Utama */}
          <div 
            className={`${riseClass(0)} border rounded-[20px] p-5 sm:p-6 relative overflow-hidden group transition-[border-color,box-shadow] duration-200 ${
              isLight
                ? 'bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40 border-slate-200/90 text-slate-900 shadow-[0_6px_24px_-4px_rgba(0,0,0,0.06)] hover:shadow-lg'
                : 'bg-gradient-to-br from-[#0F172A] via-[#111A2E] to-[#0D1524] border-slate-800 text-white shadow-xl hover:border-slate-700/80'
            }`}
          >
            {/* Header Card Tabungan */}
            <div className={`flex justify-between items-center mb-4 relative z-10 pb-3 border-b ${isLight ? 'border-slate-200/70' : 'border-slate-800'} gap-2`}>
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${
                  isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                }`}>
                  <PiggyBank className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className={`font-black text-xs uppercase tracking-wider ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                    Dana Tabungan
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onUpdateSavingsBalance && (
                  <button
                    type="button"
                    onClick={() => {
                      setCalibratedSavingsInput(String(savingsBalance));
                      setIsCalibrateModalOpen(true);
                    }}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      isLight 
                        ? 'border-slate-200 text-slate-500 hover:text-emerald-800 hover:bg-slate-100' 
                        : 'border-slate-700 text-slate-400 hover:text-emerald-300 hover:bg-white/10'
                    }`}
                    title="Kalibrasi Saldo Tabungan"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Total Balance Display and Illustration */}
            <div className="mb-5 relative z-10 flex items-center justify-between gap-4">
              <div>
                <span className={`text-xs block mb-1 font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Total Saldo Tabungan
                </span>
                <div className={`text-3xl md:text-4xl font-black tracking-tight break-words font-mono ${isLight ? 'text-emerald-950' : 'text-emerald-300'}`}>
                  <RollingCurrency value={savingsBalance} currencySymbol={userProfile.currencySymbol} />
                </div>
              </div>
              <div className="shrink-0 hidden sm:flex items-center justify-end">
                <WalletIllustration 
                  theme={theme}
                  className="w-[110px] sm:w-[135px] md:w-[155px] max-h-[75px] sm:max-h-[95px]"
                />
              </div>
            </div>

            {/* Sub-stats: Total Masuk (Disimpan) & Total Ditarik */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative z-10 mb-4">
              {/* Total Setoran Card */}
              <div className={`rounded-xl p-3 border flex items-center justify-between ${
                isLight ? 'bg-emerald-50/70 border-emerald-200/80 text-slate-900' : 'bg-[#131D31] border-slate-700/60 text-white'
              }`}>
                <div>
                  <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
                    <ArrowDown className="w-3 h-3 stroke-[3]" />
                    <span>Total Dana Masuk</span>
                  </div>
                  <div className={`text-base font-black font-mono ${isLight ? 'text-emerald-950' : 'text-emerald-300'}`}>
                    <RollingCurrency value={totalSavingsDeposits} currencySymbol={userProfile.currencySymbol} prefix="+" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenSavingsModal('deposit')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors duration-150 cursor-pointer flex items-center gap-1 ${
                    isLight 
                      ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800 shadow-xs' 
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                  }`}
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>Isi</span>
                </button>
              </div>

              {/* Total Penarikan Card */}
              <div className={`rounded-xl p-3 border flex items-center justify-between ${
                isLight ? 'bg-amber-50/70 border-amber-200/80 text-slate-900' : 'bg-[#131D31] border-slate-700/60 text-white'
              }`}>
                <div>
                  <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                    <ArrowUp className="w-3 h-3 stroke-[3]" />
                    <span>Total Penarikan</span>
                  </div>
                  <div className={`text-base font-black font-mono ${isLight ? 'text-amber-950' : 'text-amber-300'}`}>
                    <RollingCurrency value={totalSavingsWithdrawals} currencySymbol={userProfile.currencySymbol} prefix="-" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenSavingsModal('withdrawal')}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors duration-150 cursor-pointer flex items-center gap-1 ${
                    isLight 
                      ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700 shadow-xs' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                  }`}
                >
                  <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                  <span>Tarik</span>
                </button>
              </div>
            </div>

            {/* Quick Action Bar: Pindah ke Saldo Belanja */}
            <div className={`pt-3 border-t flex flex-wrap items-center justify-end gap-2 ${
              isLight ? 'border-slate-200/70' : 'border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => {
                  setTransferAmount('');
                  setTransferError(null);
                  setIsTransferModalOpen(true);
                }}
                className={`text-xs font-bold px-3.5 py-2 rounded-xl transition-colors duration-150 cursor-pointer flex items-center gap-1.5 border shadow-xs ${
                  isLight
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25 hover:border-emerald-400/50'
                }`}
                title="Pindahkan saldo tabungan ke kas belanja harian"
              >
                <Wallet className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>Pindah ke Kas Belanja</span>
              </button>
            </div>
          </div>

          {/* Seksi Target Tabungan Tersinkronisasi dengan Halaman Target */}
          <section
            aria-label="Target Tabungan Tersinkronisasi"
            className="space-y-3.5 sm:space-y-4"
          >
            {/* Header & Ikon Terpisah dari Kartu */}
            <div className={`${riseClass(1)} flex items-center justify-between gap-3 px-0.5`}>
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  <Target className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h3
                    className={`font-black text-xl sm:text-2xl tracking-tight leading-none ${
                      isLight ? 'text-emerald-900' : 'text-emerald-300'
                    }`}
                  >
                    Target Tabungan
                  </h3>
                </div>
              </div>
            </div>

            {savingsTargets.length === 0 ? (
              <div
                className={`${riseClass(2)} border rounded-[10px] p-6 sm:p-8 text-center space-y-3 transition-colors ${
                  isLight
                    ? 'bg-emerald-50/45 border-emerald-200/90 text-slate-900 shadow-xs'
                    : 'bg-[#0D2124] border-emerald-500/25 text-white'
                }`}
              >
                <p className={`text-xs sm:text-sm max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Belum ada Target Tabungan. Buat Target Tabungan di halaman Target untuk mulai menabung dan memantau progresnya di sini.
                </p>
                {onNavigateToTargets && (
                  <button
                    type="button"
                    onClick={onNavigateToTargets}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-[#003B2F] hover:bg-[#025040] text-white'
                        : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Buat Target Tabungan</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 ${
                  savingsTargets.length > 1 ? 'lg:grid-cols-2' : ''
                } gap-3.5 sm:gap-4`}
              >
                {savingsTargets.map((target, targetIdx) => {
                  const progress = getSavingsTargetProgress(target);
                  return (
                    <article
                      key={target.id}
                      className={`${riseClass(2 + targetIdx)} border rounded-[10px] p-5 sm:p-6 flex flex-col gap-3.5 transition-colors ${
                        isLight
                          ? 'bg-emerald-50/55 border-emerald-300/80 text-slate-900 shadow-xs'
                          : 'bg-[#0C2124] border-emerald-500/30 text-white shadow-lg'
                      }`}
                    >
                      {/* 1. Nama Target Tabungan (Font Besar) & 2. Status + Persentase di Atas Bar */}
                      <div className="space-y-2">
                        <h4
                          className={`text-lg sm:text-xl font-black tracking-tight leading-snug break-words ${
                            isLight ? 'text-slate-950' : 'text-white'
                          }`}
                        >
                          {target.title}
                        </h4>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-bold ${
                                target.status === 'Nonaktif'
                                  ? isLight
                                    ? 'bg-slate-100 border-slate-300 text-slate-600'
                                    : 'bg-slate-800/90 border-slate-700 text-slate-400'
                                  : isLight
                                  ? 'bg-emerald-100/80 border-emerald-300 text-emerald-900'
                                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  target.status === 'Nonaktif' ? 'bg-slate-400' : 'bg-emerald-500'
                                }`}
                              />
                              <span>{target.status}</span>
                            </span>

                            <span className={`font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {target.category}
                            </span>
                          </div>

                          {/* Kapsul Persentase di Atas Bar */}
                          <div
                            className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-mono tabular-nums font-black ${
                              progress.isCompleted
                                ? isLight
                                  ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                : progress.percent > 0
                                ? isLight
                                  ? 'bg-white border-emerald-300 text-emerald-800'
                                  : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                                : isLight
                                ? 'bg-white border-slate-200 text-slate-600'
                                : 'bg-slate-900/80 border-slate-700 text-slate-300'
                            }`}
                          >
                            <RollingNumber value={progress.percent} suffix="%" />
                          </div>
                        </div>
                      </div>

                      {/* 3. Statistik Bar / Progress Bar */}
                      <div
                        className={`w-full h-3 rounded-full overflow-hidden ${
                          isLight ? 'bg-emerald-950/10' : 'bg-slate-900/80'
                        }`}
                        role="progressbar"
                        aria-valuenow={progress.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Progres tabungan ${target.title}`}
                      >
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${
                            progress.isCompleted
                              ? 'bg-emerald-500'
                              : isLight
                              ? 'bg-emerald-600'
                              : 'bg-emerald-400'
                          }`}
                          style={{ width: `${progress.barPercent}%` }}
                        />
                      </div>

                      {/* 4. Angka Terisi & Target Terpisah Berdampingan dalam Kapsul */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Kapsul Angka Terisi */}
                        <div
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs ${
                            progress.isCompleted
                              ? isLight
                                ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                                : 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200'
                              : isLight
                              ? 'bg-white border-emerald-300 text-emerald-950'
                              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                          }`}
                        >
                          <span className={`text-[11px] font-semibold ${isLight ? 'opacity-75' : 'opacity-80'}`}>
                            Terisi
                          </span>
                          <span className="font-mono tabular-nums font-black">
                            <RollingCurrency value={progress.savedAmount} currencySymbol={userProfile.currencySymbol} />
                          </span>
                        </div>

                        {/* Kapsul Target Nominal */}
                        <div
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs ${
                            isLight
                              ? 'bg-white border-slate-200 text-slate-800'
                              : 'bg-slate-900/90 border-slate-700 text-slate-200'
                          }`}
                        >
                          <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            Target
                          </span>
                          <span className="font-mono tabular-nums font-bold">
                            <RollingCurrency value={progress.targetAmount} currencySymbol={userProfile.currencySymbol} />
                          </span>
                        </div>
                      </div>

                      {/* 5. Di Bawahnya: Tombol Isi Target Tabungan */}
                      {onFundSavingsTarget && (
                        <div className="mt-auto pt-1">
                          <button
                            type="button"
                            onClick={() => handleOpenTargetFundModal(target.id)}
                            className={`w-full min-h-[42px] px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-xs'
                            }`}
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                            <span>Isi Target Tabungan</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. TAMPILAN ARUS KAS DOMPET UTAMA                                        */}
        {/* ========================================================================= */}
        {activeSubTab === 'cashflow' && (
          <div key="finance-tab-cashflow" className="space-y-4 sm:space-y-6">
            {/* Card Ringkasan Finansial Arus Kas */}
            <FinancialSummaryCard
              totalBalance={totalBalance}
              incomeToday={incomeToday}
              expenseToday={expenseToday}
              withdrawalToday={withdrawalToday}
              currencySymbol={userProfile.currencySymbol}
              transactions={transactions}
              onAddTransaction={onAddTransaction}
              theme={theme}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. TAMPILAN SEMUA TRANSAKSI                                               */}
        {/* ========================================================================= */}
        {activeSubTab === 'all' && (
          <div
            key="finance-tab-all"
            className={`space-y-4 sm:space-y-5 relative ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
          <div
            className={`${riseClass(0)} flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3.5 pb-3.5 border-b ${
              isLight ? 'border-slate-200/80' : 'border-slate-800/80'
            }`}
          >
            <div className="min-w-0">
              <h3 className={`text-base sm:text-lg font-black tracking-tight flex items-center gap-2 ${isLight ? 'text-slate-950' : 'text-white'}`}>
                <Layers className={`w-4.5 h-4.5 shrink-0 ${isLight ? 'text-purple-700' : 'text-purple-400'}`} />
                <span>Buku Besar Transaksi Lengkap</span>
              </h3>
              <p className={`text-xs mt-0.5 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Mutasi kas dan tabungan
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto min-w-0">
              <div className="relative flex-1 sm:w-52 shrink-0">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`} />
                <input
                  type="text"
                  placeholder="Cari transaksi..."
                  value={allTxSearch}
                  onChange={(e) => setAllTxSearch(e.target.value)}
                  className={`min-h-[42px] text-xs pl-8.5 pr-8 py-2 border rounded-xl w-full outline-hidden transition-colors ${
                    isLight
                      ? 'bg-white border-slate-300/90 text-slate-950 placeholder-slate-400 focus:border-purple-600 shadow-2xs'
                      : 'bg-[#111827] border-[#263449] text-white placeholder-slate-400 focus:border-purple-400'
                  }`}
                />
                {allTxSearch && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => setAllTxSearch('')}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${
                      isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className={`flex items-center gap-1.5 p-1 border rounded-xl overflow-x-auto no-scrollbar min-w-0 ${
                isLight ? 'bg-white border-slate-200/90 shadow-2xs' : 'bg-[#111827] border-[#263449]'
              }`}>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('all')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'all'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('income')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'income'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Pemasukan
                </button>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('expense')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'expense'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Pengeluaran
                </button>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('savings_deposit')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'savings_deposit'
                      ? 'bg-teal-700 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Isi Tabungan
                </button>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('target_savings_deposit')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'target_savings_deposit'
                      ? 'bg-cyan-700 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Target Tabungan
                </button>
                <button
                  type="button"
                  onClick={() => setAllTxFilter('savings_withdrawal')}
                  className={`min-h-[36px] text-xs px-3 py-1.5 rounded-lg font-bold transition-colors duration-150 whitespace-nowrap cursor-pointer flex-1 sm:flex-none text-center ${
                    allTxFilter === 'savings_withdrawal'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : (isLight ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/80' : 'text-slate-300 hover:text-white hover:bg-white/5')
                  }`}
                >
                  Tarik Tunai
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Card List View (< md): Anti-overlapping & touch friendly */}
          <div className="block md:hidden space-y-2.5">
            {filteredAll.length === 0 ? (
              <div className={`text-center py-10 px-4 rounded-2xl border space-y-2 ${
                isLight ? 'bg-white border-slate-200/90 text-slate-600 shadow-2xs' : 'bg-[#111827] border-[#263449] text-slate-400'
              }`}>
                <Layers className="w-8 h-8 mx-auto opacity-40" />
                <p className="text-xs font-semibold">Tidak ada transaksi yang cocok.</p>
              </div>
            ) : (
              filteredAll.map((tx, txIdx) => {
                const isInc = tx.type === 'income';
                const isSavDep = tx.type === 'savings_deposit';
                const isTargetSavDep = tx.type === 'target_savings_deposit';
                const isSavWith = tx.type === 'savings_withdrawal' || tx.type === 'withdrawal';
                const isConfirmingDel = confirmDeleteTxId === tx.id;

                return (
                  <div
                    key={tx.id}
                    className={`${txIdx < 5 ? riseClass(1 + txIdx) : ''} p-3.5 rounded-2xl border transition-[border-color] duration-150 space-y-2.5 ${
                      isLight
                        ? 'bg-white border-slate-200/90 hover:border-slate-300 shadow-2xs'
                        : 'bg-[#111827] border-[#263449] hover:border-slate-600/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center border ${
                          isInc
                            ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30')
                            : isSavDep || isTargetSavDep
                            ? (isLight ? 'bg-teal-100 text-teal-800 border-teal-300' : 'bg-teal-500/20 text-teal-400 border-teal-500/30')
                            : isSavWith
                            ? (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/30')
                            : (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-400 border-rose-500/30')
                        }`}>
                          {isInc ? <ArrowDown className="w-4 h-4" /> : isTargetSavDep ? <Target className="w-4 h-4" /> : isSavDep ? <ArrowUpRight className="w-4 h-4" /> : isSavWith ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className={`font-bold text-sm break-words ${isLight ? 'text-slate-950' : 'text-white'}`}>{tx.title}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className={`text-[11px] font-mono flex items-center gap-1 font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              <Calendar className="w-3 h-3 opacity-70" />
                              {formatTransactionDisplayDate(tx)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              isInc
                                ? (isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-900' : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300')
                                : isSavDep || isTargetSavDep
                                ? (isLight ? 'bg-teal-100 border-teal-300 text-teal-900' : 'bg-teal-500/15 border-teal-500/30 text-teal-300')
                                : isSavWith
                                ? (isLight ? 'bg-amber-100 border-amber-300 text-amber-900' : 'bg-amber-500/15 border-amber-500/30 text-amber-300')
                                : (isLight ? 'bg-rose-100 border-rose-300 text-rose-900' : 'bg-rose-500/15 border-rose-500/30 text-rose-300')
                            }`}>
                              {isTargetSavDep ? (tx.category || 'Target Tabungan') : isSavDep ? 'Isi Tabungan' : isSavWith ? 'Tarik Tunai' : tx.category}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadReceipt(tx)}
                          className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                            isLight ? 'text-slate-500 hover:text-teal-700 hover:bg-teal-50' : 'text-slate-400 hover:text-teal-300 hover:bg-white/10'
                          }`}
                          title="Unduh Bukti Transaksi (PDF)"
                          aria-label="Unduh Bukti Transaksi (PDF)"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTxId(isConfirmingDel ? null : tx.id)}
                          className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                            isConfirmingDel
                              ? (isLight ? 'text-rose-700 bg-rose-100' : 'text-rose-300 bg-rose-500/20')
                              : (isLight ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50' : 'text-slate-400 hover:text-rose-400 hover:bg-white/10')
                          }`}
                          title="Hapus Transaksi"
                          aria-label="Hapus Transaksi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className={`flex items-center justify-between pt-2 border-t ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                      <span className={`text-[11px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Nominal:</span>
                      <span className={`text-base font-black font-mono tabular-nums tracking-tight ${
                        isInc || isSavDep || isTargetSavDep
                          ? (isLight ? 'text-emerald-800' : 'text-emerald-400')
                          : isSavWith
                          ? (isLight ? 'text-amber-800' : 'text-amber-400')
                          : (isLight ? 'text-rose-800' : 'text-rose-400')
                      }`}>
                        {isInc || isSavDep || isTargetSavDep ? '+' : '-'}{formatCurrency(tx.amount, userProfile.currencySymbol)}
                      </span>
                    </div>

                    {isConfirmingDel && (
                      <div className={`flex flex-wrap items-center gap-1.5 pt-2.5 border-t ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(tx.id, { refundFunds: true });
                            setConfirmDeleteTxId(null);
                          }}
                          className={`flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          Hapus &amp; Kembalikan Dana
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(tx.id, { refundFunds: false });
                            setConfirmDeleteTxId(null);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300'
                          }`}
                        >
                          Hapus Total
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTxId(null)}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                              : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                          }`}
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className={`${riseClass(1)} hidden md:block overflow-x-auto`}>
            <table className="w-full text-left border-collapse min-w-[550px]">
              <thead>
                <tr className={`border-b text-xs font-bold uppercase tracking-wider ${
                  isLight ? 'border-slate-200/90 text-slate-700' : 'border-slate-800 text-slate-300'
                }`}>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Keterangan</th>
                  <th className="py-2.5 px-3">Tipe / Kategori</th>
                  <th className="py-2.5 px-3 text-right">Nominal</th>
                  <th className="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className={`divide-y text-xs ${isLight ? 'divide-slate-200/70' : 'divide-slate-800/80'}`}>
                {filteredAll.length === 0 ? (
                  <tr>
                    <td colSpan={5} className={`text-center py-8 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Tidak ada transaksi yang cocok.
                    </td>
                  </tr>
                ) : (
                  filteredAll.map((tx) => {
                    const isInc = tx.type === 'income';
                    const isSavDep = tx.type === 'savings_deposit';
                    const isTargetSavDep = tx.type === 'target_savings_deposit';
                    const isSavWith = tx.type === 'savings_withdrawal' || tx.type === 'withdrawal';
                    const isConfirmingDel = confirmDeleteTxId === tx.id;

                    return (
                      <tr key={tx.id} className={`transition-colors ${
                        isLight ? 'hover:bg-white/90' : 'hover:bg-[#111827]/75'
                      }`}>
                        <td className={`py-3 px-3 font-mono whitespace-nowrap text-[11px] font-bold ${
                          isLight ? 'text-slate-700' : 'text-slate-300'
                        }`}>
                          {formatTransactionDisplayDate(tx)}
                        </td>
                        <td className={`py-3 px-3 font-bold ${isLight ? 'text-slate-950' : 'text-white'}`}>{tx.title}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border font-bold text-[10px] ${
                              isInc
                                ? (isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-900' : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300')
                                : isSavDep || isTargetSavDep
                                ? (isLight ? 'bg-teal-100 border-teal-300 text-teal-900' : 'bg-teal-500/15 border-teal-500/30 text-teal-300')
                                : isSavWith
                                ? (isLight ? 'bg-amber-100 border-amber-300 text-amber-900' : 'bg-amber-500/15 border-amber-500/30 text-amber-300')
                                : (isLight ? 'bg-rose-100 border-rose-300 text-rose-900' : 'bg-rose-500/15 border-rose-500/30 text-rose-300')
                            }`}
                          >
                            {isTargetSavDep ? (tx.category || 'Target Tabungan') : isSavDep ? 'Isi Tabungan' : isSavWith ? 'Tarik Tunai' : tx.category}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-black font-mono tabular-nums">
                          <span
                            className={
                              isInc || isSavDep || isTargetSavDep
                                ? (isLight ? 'text-emerald-800' : 'text-emerald-400')
                                : isSavWith
                                ? (isLight ? 'text-amber-800' : 'text-amber-400')
                                : (isLight ? 'text-rose-800' : 'text-rose-400')
                            }
                          >
                            {isInc || isSavDep || isTargetSavDep ? '+' : '-'}
                            {formatCurrency(tx.amount, userProfile.currencySymbol)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {!isConfirmingDel ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDownloadReceipt(tx)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isLight ? 'text-slate-500 hover:text-teal-700 hover:bg-teal-50' : 'text-slate-400 hover:text-teal-300 hover:bg-white/10'
                                }`}
                                title="Unduh Bukti Transaksi (PDF)"
                                aria-label="Unduh Bukti Transaksi (PDF)"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTxId(tx.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isLight ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50' : 'text-slate-400 hover:text-rose-400 hover:bg-white/10'
                                }`}
                                title="Hapus Transaksi"
                                aria-label="Hapus Transaksi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTransaction(tx.id, { refundFunds: true });
                                  setConfirmDeleteTxId(null);
                                }}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300'
                                }`}
                              >
                                Kembalikan Dana
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTransaction(tx.id, { refundFunds: false });
                                  setConfirmDeleteTxId(null);
                                }}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                                  isLight
                                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                    : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300'
                                }`}
                              >
                                Hapus Total
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTxId(null)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                                  isLight ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                                }`}
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL TRANSAKSI TABUNGAN (ISI / TARIK TUNAI)                               */}
      {/* ========================================================================= */}
      {isSavingsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
          <div
            id="modal-transaksi-tabungan"
            className={`rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col p-5 sm:p-6 border relative animate-in fade-in zoom-in-95 duration-150 my-auto ${
              isLight
                ? 'bg-white text-slate-950 border-slate-300 shadow-2xl'
                : 'bg-[#121218]/95 backdrop-blur-3xl border-white/15 text-white'
            }`}
          >
            {/* Header Modal */}
            <div className={`flex justify-between items-center pb-3 sm:pb-4 border-b shrink-0 ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 border ${
                    savingsModalMode === 'deposit'
                      ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30')
                      : (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/30')
                  }`}
                >
                  {savingsModalMode === 'deposit' ? <PiggyBank className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <h3 className={`text-base sm:text-lg font-black tracking-tight truncate ${isLight ? 'text-slate-950' : 'text-white'}`}>
                    {savingsModalMode === 'deposit' ? 'Isi / Tambah Tabungan' : 'Tarik Tunai Tabungan'}
                  </h3>
                  <p className={`text-[11px] sm:text-xs truncate font-medium ${isLight ? 'text-slate-600' : 'text-white/50'}`}>
                    {savingsModalMode === 'deposit'
                      ? 'Setor dana ke tabungan simpanan'
                      : 'Cairkan uang tunai dari tabungan simpanan'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSavingsModalOpen(false)}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 ml-2 ${
                  isLight ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100' : 'text-white/40 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Indicator inside modal */}
            <div className={`p-1.5 border rounded-2xl my-3 sm:my-4 shrink-0 ${
              isLight ? 'bg-slate-100 border-slate-300' : 'bg-white/5 border-white/10'
            }`}>
              <button
                type="button"
                className={`w-full py-2 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 text-center text-white shadow-md ${
                  savingsModalMode === 'deposit'
                    ? 'bg-emerald-600 shadow-emerald-700/20'
                    : 'bg-amber-600 shadow-amber-700/20'
                }`}
              >
                {savingsModalMode === 'deposit' ? (
                  <>
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">+ Isi Tabungan</span>
                  </>
                ) : (
                  <>
                    <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">- Tarik Tunai</span>
                  </>
                )}
              </button>
            </div>

            {/* Form with scrollable body */}
            <form onSubmit={handleSubmitSavingsTx} className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* Keterangan */}
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  {savingsModalMode === 'deposit' ? 'Tujuan / Keterangan Tabungan' : 'Keperluan Tarik Tunai'}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder={
                    savingsModalMode === 'deposit'
                      ? 'cth: Tabungan Darurat, Beli Rumah, Investasi'
                      : 'cth: Tarik tunai ATM, Kebutuhan mendesak'
                  }
                  value={savingsTitle}
                  onChange={(e) => setSavingsTitle(e.target.value)}
                  className={`w-full text-sm p-3 border rounded-xl outline-hidden transition-all font-medium ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
                      : 'bg-white/5 border-white/15 text-white placeholder-white/30 focus:border-emerald-400 focus:bg-white/10'
                  }`}
                />
              </div>

              {/* Nominal Input */}
              <div>
                <label className={`block text-xs font-bold mb-1.5 flex justify-between items-center ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  <span>Jumlah Nominal ({userProfile.currencySymbol})</span>
                  {savingsModalMode === 'withdrawal' && (
                    <span className={`text-[11px] font-mono font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                      Maksimal: {formatCurrency(savingsBalance, userProfile.currencySymbol)}
                    </span>
                  )}
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black font-mono pointer-events-none select-none ${
                      isLight ? 'text-slate-600' : 'text-white/60'
                    }`}
                  >
                    {userProfile.currencySymbol}
                  </span>
                  <input
                    ref={savingsAmountInputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    placeholder="0"
                    value={formatIdrDigits(savingsAmount)}
                    onChange={handleSavingsAmountChange}
                    onKeyDown={handleSavingsAmountKeyDown}
                    className={`w-full text-base font-black font-mono pl-11 pr-3 py-3 border rounded-xl outline-hidden transition-colors tabular-nums ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
                        : 'bg-white/5 border-white/15 text-white placeholder-white/30 focus:border-emerald-400 focus:bg-white/10'
                    }`}
                  />
                </div>

                {/* Warning if withdrawal exceeds savings balance */}
                {savingsModalMode === 'withdrawal' &&
                  parseFloat(savingsAmount) > savingsBalance && (
                    <p className={`text-[11px] mt-1.5 flex items-center gap-1 font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Nominal melebihi saldo tabungan ({formatCurrency(savingsBalance, userProfile.currencySymbol)}). Saldo akan jadi Rp 0.</span>
                    </p>
                  )}
              </div>

              {/* Tanggal Transaksi */}
              <div>
                <label className={`block text-xs font-bold mb-1.5 flex items-center justify-between ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  <span>Tanggal Transaksi</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSavingsDate(toISODateString(new Date()))}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition-colors cursor-pointer ${
                        isLight ? 'bg-slate-200 text-slate-800 hover:bg-slate-300' : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      Hari Ini
                    </button>
                  </div>
                </label>
                <div className="relative">
                  <Calendar className={`w-4 h-4 absolute left-3 top-3.5 pointer-events-none ${isLight ? 'text-slate-500' : 'text-white/40'}`} />
                  <input
                    type="date"
                    required
                    value={savingsDate}
                    onChange={(e) => setSavingsDate(e.target.value)}
                    className={`w-full text-sm pl-10 pr-3 py-2.5 border rounded-xl font-medium outline-hidden transition-all ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 focus:border-emerald-600 [color-scheme:light]'
                        : 'bg-white/5 border-white/15 text-white focus:border-emerald-400 [color-scheme:dark]'
                    }`}
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-2.5 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsSavingsModalOpen(false)}
                  className={`flex-1 py-3 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'border-white/15 bg-white/5 hover:bg-white/10 text-white/80'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-3 px-4 rounded-xl text-white text-xs font-bold shadow-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    savingsModalMode === 'deposit'
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-700/25'
                      : 'bg-amber-600 hover:bg-amber-500 shadow-amber-700/25'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {savingsModalMode === 'deposit' ? 'Simpan Setoran' : 'Konfirmasi Tarik'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL KALIBRASI SALDO TABUNGAN AWAL                                       */}
      {/* ========================================================================= */}
      {isCalibrateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
          <div className={`rounded-3xl shadow-2xl w-full max-w-sm max-h-[92vh] overflow-y-auto p-5 sm:p-6 border relative animate-in fade-in zoom-in-95 duration-150 my-auto ${
            isLight
              ? 'bg-white text-slate-950 border-slate-300 shadow-2xl'
              : 'bg-[#121218]/95 backdrop-blur-3xl border-white/15 text-white'
          }`}>
            <div className={`flex justify-between items-center pb-3 border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <h3 className={`text-base font-black flex items-center gap-2 ${isLight ? 'text-slate-950' : 'text-white'}`}>
                <SlidersHorizontal className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                Kalibrasi Saldo Tabungan
              </h3>
              <button
                onClick={() => setIsCalibrateModalOpen(false)}
                className={`p-1 rounded-lg cursor-pointer ${
                  isLight ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100' : 'text-white/40 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCalibratedSavings} className="space-y-4 mt-4">
              <p className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                Atur saldo awal tabungan Anda.
              </p>

              <div>
                <label className={`block text-xs font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  Saldo Tabungan ({userProfile.currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={calibratedSavingsInput}
                  onChange={(e) => setCalibratedSavingsInput(e.target.value)}
                  className={`w-full text-base font-mono font-black p-3 border rounded-xl outline-hidden ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-950 focus:border-emerald-600'
                      : 'bg-white/5 border-white/15 text-white focus:border-emerald-400'
                  }`}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCalibrateModalOpen(false)}
                  className={`flex-1 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                      : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer shadow-md"
                >
                  Simpan Saldo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL PINDAH TABUNGAN KE SALDO BELANJA (KAS TERKINI)                     */}
      {/* ========================================================================= */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
          <div className={`rounded-3xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-5 sm:p-6 border relative animate-in fade-in zoom-in-95 duration-150 my-auto ${
            isLight
              ? 'bg-white text-slate-950 border-slate-300 shadow-2xl'
              : 'bg-[#121218]/95 backdrop-blur-3xl border-white/15 text-white'
          }`}>
            <div className={`flex justify-between items-start pb-3 border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                  isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}>
                  <ArrowDownLeft className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className={`text-base font-black tracking-tight ${isLight ? 'text-slate-950' : 'text-white'}`}>
                    Pindah ke Saldo Belanja
                  </h3>
                  <p className={`text-[11px] font-medium ${isLight ? 'text-slate-600' : 'text-white/50'}`}>
                    Cairkan tabungan ke saldo kas belanja aktif
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTransferModalOpen(false)}
                className={`p-1.5 rounded-xl cursor-pointer ${
                  isLight ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100' : 'text-white/40 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info Saldo Tabungan vs Saldo Kas Saat Ini */}
            <div className="grid grid-cols-2 gap-2 my-4">
              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-emerald-50/70 border-emerald-200' : 'bg-emerald-500/10 border-emerald-500/25'
              }`}>
                <span className={`text-[10px] font-bold block uppercase tracking-wider ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
                  Tabungan Tersedia
                </span>
                <span className={`text-sm font-black font-mono block mt-0.5 ${isLight ? 'text-emerald-950' : 'text-emerald-200'}`}>
                  <RollingCurrency value={savingsBalance} currencySymbol={userProfile.currencySymbol} />
                </span>
              </div>
              <div className={`p-3 rounded-xl border ${
                isLight ? 'bg-teal-50/70 border-teal-200' : 'bg-teal-500/10 border-teal-500/25'
              }`}>
                <span className={`text-[10px] font-bold block uppercase tracking-wider ${isLight ? 'text-teal-800' : 'text-teal-400'}`}>
                  Saldo Kas Belanja
                </span>
                <span className={`text-sm font-black font-mono block mt-0.5 ${isLight ? 'text-teal-950' : 'text-teal-200'}`}>
                  <RollingCurrency value={totalBalance} currencySymbol={userProfile.currencySymbol} />
                </span>
              </div>
            </div>

            <form onSubmit={handleTransferSavingsToCash} className="space-y-4">
              {/* Nominal Input */}
              <div>
                <label className={`block text-xs font-bold mb-1.5 flex justify-between items-center ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  <span>Nominal yang Ingin Dipindah</span>
                  <span className={`text-[11px] font-mono font-bold ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
                    Maks: <RollingCurrency value={savingsBalance} currencySymbol={userProfile.currencySymbol} />
                  </span>
                </label>
                <div className="relative">
                  <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black font-mono ${isLight ? 'text-slate-500' : 'text-white/40'}`}>
                    {userProfile.currencySymbol}
                  </span>
                  <input
                    type="number"
                    required
                    min={1}
                    max={savingsBalance}
                    step="any"
                    placeholder="0"
                    autoFocus
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className={`w-full text-base font-black font-mono pl-12 pr-3 py-3 border rounded-xl outline-hidden transition-all ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
                        : 'bg-white/5 border-white/15 text-white placeholder-white/30 focus:border-emerald-400 focus:bg-white/10'
                    }`}
                  />
                </div>

                {/* Quick percentage buttons */}
                {savingsBalance > 0 && (
                  <div className="grid grid-cols-4 gap-1.5 mt-2">
                    {[0.25, 0.5, 0.75, 1].map((pct) => {
                      const calculated = Math.round(savingsBalance * pct);
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTransferAmount(String(calculated))}
                          className={`text-[10px] py-1.5 px-1 border rounded-lg font-mono font-bold text-center transition-all cursor-pointer ${
                            isLight
                              ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70 hover:text-white'
                          }`}
                        >
                          {pct === 1 ? 'Semua (100%)' : `${pct * 100}%`}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Catatan / Keterangan */}
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${isLight ? 'text-slate-800' : 'text-white/70'}`}>
                  Catatan / Keterangan
                </label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="cth: Pindah Tabungan untuk Belanja Bulanan"
                  className={`w-full text-sm p-3 border rounded-xl outline-hidden transition-all font-medium ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
                      : 'bg-white/5 border-white/15 text-white placeholder-white/30 focus:border-emerald-400 focus:bg-white/10'
                  }`}
                />
              </div>

              {/* Simulasi Saldo Setelah Transfer */}
              {parseFloat(transferAmount) > 0 && (
                <div className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
                }`}>
                  <div className="flex justify-between items-center">
                    <span className={isLight ? 'text-slate-600' : 'text-white/60'}>Sisa Tabungan Nanti:</span>
                    <span className="font-mono font-bold text-emerald-500">
                      <RollingCurrency value={Math.max(0, savingsBalance - parseFloat(transferAmount))} currencySymbol={userProfile.currencySymbol} rollFromZeroOnMount={false} />
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className={isLight ? 'text-slate-600' : 'text-white/60'}>Saldo Belanja Baru:</span>
                    <span className="font-mono font-bold text-teal-500 dark:text-teal-400">
                      <RollingCurrency value={totalBalance + parseFloat(transferAmount)} currencySymbol={userProfile.currencySymbol} rollFromZeroOnMount={false} />
                    </span>
                  </div>
                </div>
              )}

              {transferError && (
                <p className="text-xs font-semibold text-rose-500">{transferError}</p>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className={`flex-1 py-3 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'border-white/15 bg-white/5 hover:bg-white/10 text-white/80'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!transferAmount || parseFloat(transferAmount) <= 0 || parseFloat(transferAmount) > savingsBalance}
                  className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-lg shadow-emerald-700/25 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Pindahkan Sekarang</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL ISI / PINDAH DANA KE TARGET TABUNGAN                                */}
      {/* ========================================================================= */}
      {isTargetFundModalOpen && selectedTargetForModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="target-fund-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTargetFundModalOpen(false);
          }}
        >
          <div
            className={`rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 border relative animate-in fade-in zoom-in-95 duration-150 my-auto ${
              isLight
                ? 'bg-white text-slate-950 border-slate-300 shadow-2xl'
                : 'bg-[#0F172A] border-slate-700 text-white'
            }`}
          >
            <div
              className={`flex justify-between items-start pb-3 border-b ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                  }`}
                >
                  <Target className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="target-fund-modal-title"
                    className={`text-base font-black tracking-tight ${isLight ? 'text-slate-950' : 'text-white'}`}
                  >
                    Isi / Pindah Dana Target
                  </h3>
                  <p className={`text-[11px] font-medium truncate ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Saldo terhubung langsung ke Target Tabungan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTargetFundModalOpen(false)}
                aria-label="Tutup modal"
                className={`p-1.5 rounded-xl cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTargetFund} className="space-y-4 mt-4">
              {/* Pilih Target Tabungan */}
              <div className="space-y-1.5">
                <label
                  htmlFor="target-fund-select"
                  className={`block text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}
                >
                  Target Tabungan Tujuan
                </label>
                <select
                  id="target-fund-select"
                  value={selectedTargetForModal.id}
                  onChange={(e) => {
                    setSelectedTargetId(e.target.value);
                    setTargetFundError(null);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl border text-sm font-semibold outline-hidden ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-950 focus:border-emerald-600'
                      : 'bg-slate-900 border-slate-700 text-white focus:border-teal-400'
                  }`}
                >
                  {savingsTargets.map((tg) => {
                    const p = getSavingsTargetProgress(tg);
                    return (
                      <option key={tg.id} value={tg.id}>
                        {tg.title} ({p.percent}% · {formatCurrency(p.savedAmount, userProfile.currencySymbol)} / {formatCurrency(p.targetAmount, userProfile.currencySymbol)})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Progres Target Terpilih */}
              {(() => {
                const currentProg = getSavingsTargetProgress(selectedTargetForModal);
                return (
                  <div
                    className={`p-3 rounded-xl border space-y-1.5 ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-mono tabular-nums font-bold inline-flex items-center gap-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                        <RollingCurrency value={currentProg.savedAmount} currencySymbol={userProfile.currencySymbol} />
                        <span>/</span>
                        <RollingCurrency value={currentProg.targetAmount} currencySymbol={userProfile.currencySymbol} />
                      </span>
                      <span className={`font-mono tabular-nums font-black ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                        <RollingNumber value={currentProg.percent} suffix="%" />
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          currentProg.isCompleted ? 'bg-emerald-500' : isLight ? 'bg-teal-600' : 'bg-teal-400'
                        }`}
                        style={{ width: `${currentProg.barPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Sumber Dana */}
              <div className="space-y-1.5">
                <span className={`block text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                  Sumber / Cara Pengisian Dana
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetFundSource('cash');
                      setTargetFundError(null);
                    }}
                    aria-pressed={targetFundSource === 'cash'}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      targetFundSource === 'cash'
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                          : 'bg-teal-500/15 border-teal-400 text-teal-200'
                        : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="block text-xs font-bold">Dari Kas Belanja</span>
                    <span className="block text-[11px] font-mono tabular-nums opacity-80 mt-0.5">
                      <RollingCurrency value={totalBalance} currencySymbol={userProfile.currencySymbol} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTargetFundSource('savings');
                      setTargetFundError(null);
                    }}
                    aria-pressed={targetFundSource === 'savings'}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      targetFundSource === 'savings'
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                          : 'bg-teal-500/15 border-teal-400 text-teal-200'
                        : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="block text-xs font-bold">Dari Tabungan Biasa</span>
                    <span className="block text-[11px] font-mono tabular-nums opacity-80 mt-0.5">
                      <RollingCurrency value={savingsBalance} currencySymbol={userProfile.currencySymbol} />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTargetFundSource('external');
                      setTargetFundError(null);
                    }}
                    aria-pressed={targetFundSource === 'external'}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      targetFundSource === 'external'
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                          : 'bg-teal-500/15 border-teal-400 text-teal-200'
                        : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="block text-xs font-bold">Input Dana Baru</span>
                    <span className="block text-[11px] opacity-80 mt-0.5">Setoran langsung</span>
                  </button>
                </div>
              </div>

              {/* Nominal Dana */}
              <div>
                <div className="flex justify-between items-center mb-1.5 gap-2">
                  <label
                    htmlFor="target-fund-amount"
                    className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}
                  >
                    Nominal ({userProfile.currencySymbol})
                  </label>
                  {targetFundSource !== 'external' && (
                    <span className={`text-[11px] font-mono tabular-nums font-bold inline-flex items-center gap-1 ${isLight ? 'text-emerald-800' : 'text-teal-300'}`}>
                      <span>Tersedia:</span>
                      <RollingCurrency value={targetFundSource === 'cash' ? totalBalance : savingsBalance} currencySymbol={userProfile.currencySymbol} />
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span
                    className={`absolute left-3 top-1/2 -translate-y-1/2 text-sm font-black font-mono ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {userProfile.currencySymbol}
                  </span>
                  <input
                    id="target-fund-amount"
                    type="number"
                    required
                    min={1}
                    step="any"
                    autoFocus
                    placeholder="0"
                    value={targetFundAmount}
                    onChange={(e) => {
                      setTargetFundAmount(e.target.value);
                      if (targetFundError) setTargetFundError(null);
                    }}
                    className={`w-full text-base font-black font-mono tabular-nums pl-11 pr-3 py-3 border rounded-xl outline-hidden transition-all ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
                        : 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-teal-400'
                    }`}
                  />
                </div>

                {/* Tombol Cepat Persentase / Sisa Target */}
                {(() => {
                  const sourceAvail =
                    targetFundSource === 'cash'
                      ? totalBalance
                      : targetFundSource === 'savings'
                      ? savingsBalance
                      : 0;
                  const rem = getSavingsTargetProgress(selectedTargetForModal).remainingAmount;
                  const canFullRem =
                    rem > 0 && (targetFundSource === 'external' || rem <= sourceAvail);

                  if (sourceAvail <= 0 && !canFullRem) return null;
                  return (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {sourceAvail > 0 &&
                        [0.25, 0.5, 1].map((pct) => {
                          const val = Math.round(sourceAvail * pct);
                          if (val <= 0) return null;
                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                setTargetFundAmount(String(val));
                                setTargetFundError(null);
                              }}
                              className={`text-[11px] py-1.5 px-2.5 border rounded-lg font-mono font-bold transition-colors cursor-pointer ${
                                isLight
                                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                              }`}
                            >
                              {pct === 1 ? '100% Saldo' : `${pct * 100}%`}
                            </button>
                          );
                        })}
                      {canFullRem && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetFundAmount(String(rem));
                            setTargetFundError(null);
                          }}
                          className={`text-[11px] py-1.5 px-2.5 border rounded-lg font-bold transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                              : 'bg-teal-500/15 hover:bg-teal-500/25 border-teal-500/40 text-teal-300'
                          }`}
                        >
                          Penuhi Sisa Target
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Simulasi Progres Setelah Pengisian */}
              {(() => {
                const amt = parseFloat(targetFundAmount);
                if (isNaN(amt) || amt <= 0) return null;
                const currentProg = getSavingsTargetProgress(selectedTargetForModal);
                const nextSaved = currentProg.savedAmount + Math.round(amt);
                const nextProg = getSavingsTargetProgress({
                  savedAmount: nextSaved,
                  targetAmount: currentProg.targetAmount,
                });
                const sourceAvail =
                  targetFundSource === 'cash' ? totalBalance : savingsBalance;

                return (
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-slate-800'
                    }`}
                  >
                    {targetFundSource !== 'external' && (
                      <div className="flex justify-between items-center gap-2">
                        <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                          {targetFundSource === 'cash' ? 'Sisa Kas Belanja:' : 'Sisa Tabungan Biasa:'}
                        </span>
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            amt > sourceAvail
                              ? 'text-rose-500'
                              : isLight
                              ? 'text-slate-900'
                              : 'text-white'
                          }`}
                        >
                          <RollingCurrency value={Math.max(0, sourceAvail - Math.round(amt))} currencySymbol={userProfile.currencySymbol} rollFromZeroOnMount={false} />
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center gap-2">
                      <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                        Progres Target Baru:
                      </span>
                      <span className={`font-mono tabular-nums font-bold inline-flex items-center gap-1 flex-wrap justify-end ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                        <RollingCurrency value={nextProg.savedAmount} currencySymbol={userProfile.currencySymbol} rollFromZeroOnMount={false} />
                        <span>/</span>
                        <RollingCurrency value={nextProg.targetAmount} currencySymbol={userProfile.currencySymbol} rollFromZeroOnMount={false} />
                        <span>(<RollingNumber value={nextProg.percent} suffix="%" rollFromZeroOnMount={false} />)</span>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Tanggal & Catatan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="target-fund-date"
                    className={`block text-xs font-bold mb-1.5 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}
                  >
                    Tanggal
                  </label>
                  <input
                    id="target-fund-date"
                    type="date"
                    required
                    value={targetFundDate}
                    onChange={(e) => setTargetFundDate(e.target.value)}
                    className={`w-full text-sm px-3 py-2.5 border rounded-xl font-medium outline-hidden ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 focus:border-emerald-600 [color-scheme:light]'
                        : 'bg-slate-900 border-slate-700 text-white focus:border-teal-400 [color-scheme:dark]'
                    }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="target-fund-note"
                    className={`block text-xs font-bold mb-1.5 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}
                  >
                    Catatan (opsional)
                  </label>
                  <input
                    id="target-fund-note"
                    type="text"
                    value={targetFundNote}
                    onChange={(e) => setTargetFundNote(e.target.value)}
                    placeholder="cth: Sisihan gaji bulan ini"
                    className={`w-full text-sm px-3 py-2.5 border rounded-xl font-medium outline-hidden ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder-slate-400 focus:border-emerald-600'
                        : 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-teal-400'
                    }`}
                  />
                </div>
              </div>

              {targetFundError && (
                <p className="text-xs font-semibold text-rose-500 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{targetFundError}</span>
                </p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTargetFundModalOpen(false)}
                  className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-bold shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    isLight
                      ? 'bg-[#003B2F] hover:bg-[#025040] text-white'
                      : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Simpan ke Target</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pindai Struk Belanja dengan AI Gemini OCR */}
      <ReceiptScannerModal
        isOpen={isReceiptScannerOpen}
        onClose={() => setIsReceiptScannerOpen(false)}
        onSaveTransaction={onAddTransaction}
        currencySymbol={userProfile.currencySymbol}
        theme={theme}
      />
    </div>
  );
};
