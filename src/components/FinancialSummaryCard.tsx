import React, { useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Transaction } from '../types';
import { ArrowDown, ArrowUp, Plus, Wallet, Calendar, X, ArrowDownLeft } from 'lucide-react';
import { toISODateString, MONTH_NAMES_SHORT_ID } from '../utils/dateUtils';
import { triggerConfetti } from '../utils/confetti';
import { WalletIllustration } from './WalletIllustration';
import { RollingCurrency } from './RollingNumber';
import { BottomSheetModal } from './BottomSheetModal';

interface FinancialSummaryCardProps {
  totalBalance: number;
  incomeToday: number;
  expenseToday: number;
  withdrawalToday?: number;
  currencySymbol?: string;
  transactions?: Transaction[];
  onAddTransaction: (tx: Transaction) => void;
  onUpdateBalance?: (newBalance: number) => void;
  theme?: 'dark' | 'light';
}

export const FinancialSummaryCard: React.FC<FinancialSummaryCardProps> = ({
  totalBalance,
  incomeToday,
  expenseToday,
  withdrawalToday = 0,
  currencySymbol = 'Rp',
  transactions = [],
  onAddTransaction,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const riseClass = (step: number) =>
    !prefersReducedMotion ? `dashboard-rise-item dashboard-rise-${Math.min(step, 6)}` : '';
  const [showQuickTxModal, setShowQuickTxModal] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense' | 'withdrawal'>('income');
  const [txTitle, setTxTitle] = useState('');
  const [txCategory, setTxCategory] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState<string>(toISODateString(new Date()));

  const handleSubmitTx = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(txAmount);
    if (!txTitle.trim() || isNaN(parsedAmount) || parsedAmount <= 0) return;

    let defaultCat = txCategory.trim();
    if (!defaultCat) {
      if (txType === 'income') defaultCat = 'Pemasukan';
      else if (txType === 'expense') defaultCat = 'Pengeluaran';
      else defaultCat = 'Penarikan Tunai';
    }

    const isToday = txDate === toISODateString(new Date());
    const selectedD = new Date(txDate);
    const day = selectedD.getDate();
    const month = MONTH_NAMES_SHORT_ID[selectedD.getMonth()];
    const formattedDate = !isNaN(day) && month ? `${day} ${month}` : 'Hari ini';

    let timestamp = Date.now();
    if (!isToday) {
      const d = new Date(`${txDate}T12:00:00`);
      timestamp = !isNaN(d.getTime()) ? d.getTime() : Date.now();
    }

    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      title: txTitle.trim(),
      amount: parsedAmount,
      type: txType,
      category: defaultCat,
      date: formattedDate,
      timestamp,
    };

    onAddTransaction(newTx);
    setTxTitle('');
    setTxCategory('');
    setTxAmount('');
    setTxDate(toISODateString(new Date()));
    setShowQuickTxModal(false);

    if (txType === 'income') {
      triggerConfetti({
        particleCount: 20,
        spread: 45,
        origin: { y: 0.7 },
        colors: ['#006c49', '#6cf8bb', '#2170e4']
      });
    }
  };

  return (
    <div 
      id="ringkasan-finansial-card"
      className={`${
        isLight
          ? 'bg-white border-slate-200/90 text-slate-900 shadow-[0_6px_24px_-4px_rgba(0,0,0,0.06)] hover:shadow-lg'
          : 'bg-[#0F172A] border-slate-800 text-white shadow-xl hover:border-slate-700/80'
      } ${riseClass(0)} border rounded-[20px] sm:rounded-[22px] p-4 sm:p-5 md:p-6 relative group transition-[border-color,box-shadow] duration-200 w-full max-w-full box-border`}
    >
      {/* Header */}
      <div className={`flex items-center justify-between mb-4 relative z-10 pb-3 border-b ${isLight ? 'border-slate-100' : 'border-slate-800'} gap-2 sm:gap-3 w-full min-w-0`}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${
            isLight ? 'bg-teal-50 border-teal-200/80 text-teal-800' : 'bg-[#131D31] border-slate-700/70 text-teal-400'
          }`}>
            <Wallet className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h3 className={`font-bold text-xs uppercase tracking-wider min-w-0 truncate ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
            Ringkasan Finansial
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowQuickTxModal(true)}
          className={`text-xs px-3 sm:px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer border shrink-0 whitespace-nowrap shadow-xs ${
            isLight
              ? 'bg-[#003B2F] hover:bg-[#002e24] text-white border-[#003B2F]'
              : 'text-teal-300 hover:text-white bg-[#131D31] hover:bg-[#1A2640] border-slate-700/80'
          }`}
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
          <span>Catat Transaksi</span>
        </button>
      </div>

      {/* Total Balance Display and Visual Element */}
      <div className={`${riseClass(1)} mb-5 relative z-10 flex items-center justify-between gap-3 sm:gap-4 min-w-0`}>
        <div className="min-w-0 flex-1">
          <span className={`text-xs block mb-1 font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Saldo Terkini</span>
          <div className={`text-2xl xs:text-3xl sm:text-4xl font-black tracking-tight break-words font-mono ${isLight ? 'text-slate-950' : 'text-white'}`}>
            <RollingCurrency value={totalBalance} currencySymbol={currencySymbol} />
          </div>
        </div>
        <div className="shrink-0 hidden xs:flex items-center justify-end">
          <WalletIllustration 
            theme={theme}
            className="w-[95px] sm:w-[130px] md:w-[150px] max-h-[70px] sm:max-h-[90px]"
          />
        </div>
      </div>

      {/* Income & Expense Two-Column Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 relative z-10">
        {/* Income Card */}
        <div 
          onClick={() => {
            setTxType('income');
            setTxTitle('');
            setTxCategory('');
            setShowQuickTxModal(true);
          }}
          className={`${
            isLight
              ? 'bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-200/90 text-slate-900 shadow-2xs'
              : 'bg-[#131D31] hover:bg-[#18253D] border-slate-700/60 hover:border-emerald-500/40 text-white'
          } ${riseClass(2)} rounded-xl sm:rounded-2xl p-3 sm:p-3.5 border transition-[background-color,border-color] duration-200 cursor-pointer group/income flex flex-col justify-between relative overflow-hidden`}
          title="Klik untuk catat pemasukan baru"
        >
          <div className={`flex items-center space-x-1.5 mb-1.5 relative z-10 ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
            <ArrowDown className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span className="text-[11px] font-bold tracking-wider uppercase">Pemasukan Hari Ini</span>
          </div>
          <div className={`text-base md:text-lg font-black font-mono break-words relative z-10 ${isLight ? 'text-emerald-950' : 'text-emerald-300'}`}>
            <RollingCurrency value={incomeToday} currencySymbol={currencySymbol} prefix="+" />
          </div>
        </div>

        {/* Expense Card */}
        <div 
          onClick={() => {
            setTxType('expense');
            setTxTitle('');
            setTxCategory('');
            setShowQuickTxModal(true);
          }}
          className={`${
            isLight
              ? 'bg-rose-50/70 hover:bg-rose-100/80 border-rose-200/90 text-slate-900 shadow-2xs'
              : 'bg-[#131D31] hover:bg-[#18253D] border-slate-700/60 hover:border-rose-500/40 text-white'
          } ${riseClass(3)} rounded-xl sm:rounded-2xl p-3 sm:p-3.5 border transition-[background-color,border-color] duration-200 cursor-pointer group/expense flex flex-col justify-between relative overflow-hidden`}
          title="Klik untuk catat pengeluaran baru"
        >
          <div className={`flex items-center space-x-1.5 mb-1.5 relative z-10 ${isLight ? 'text-rose-800' : 'text-rose-400'}`}>
            <ArrowUp className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span className="text-[11px] font-bold tracking-wider uppercase">Pengeluaran Hari Ini</span>
          </div>
          <div className={`text-base md:text-lg font-black font-mono break-words relative z-10 ${isLight ? 'text-rose-950' : 'text-rose-300'}`}>
            <RollingCurrency value={expenseToday} currencySymbol={currencySymbol} prefix="-" />
          </div>
        </div>
      </div>

      {/* Quick Add Transaction Modal / Bottom Sheet */}
      <BottomSheetModal
        isOpen={showQuickTxModal}
        onClose={() => setShowQuickTxModal(false)}
        isLight={isLight}
        id="quick-tx-modal"
        ariaLabelledBy="quick-tx-modal-title"
      >
        {/* Pinned Header */}
        <div className={`flex justify-between items-start gap-2.5 px-4 sm:px-6 pt-2.5 sm:pt-5 pb-3 border-b ${isLight ? 'bg-white border-slate-200' : 'bg-[#0F172A] border-slate-800'} shrink-0`}>
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${
                        txType === 'income'
                          ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/35')
                          : txType === 'expense'
                          ? (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-400 border-rose-500/35')
                          : (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/35')
                      }`}>
                        {txType === 'income' ? <ArrowDown className="w-4 h-4 stroke-[2.5]" /> : txType === 'expense' ? <ArrowUp className="w-4 h-4 stroke-[2.5]" /> : <ArrowDownLeft className="w-4 h-4 stroke-[2.5]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4
                          id="quick-tx-modal-title"
                          className={`text-[15px] sm:text-lg font-bold tracking-tight leading-snug ${isLight ? 'text-slate-950' : 'text-white'}`}
                        >
                          Catat Transaksi Finansial
                        </h4>
                        <p className={`text-[11px] leading-snug mt-0.5 ${isLight ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>
                          {txType === 'income' ? 'Pemasukan kas operasional' : txType === 'expense' ? 'Pengeluaran kas operasional' : 'Penarikan dana tunai'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowQuickTxModal(false)}
                      className={`p-2 -mr-1 rounded-xl transition-colors cursor-pointer shrink-0 ${
                        isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                      aria-label="Tutup form"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Form with Scrollable Middle Body & Pinned Footer */}
                  <form onSubmit={handleSubmitTx} className={`flex flex-col flex-1 min-h-0 overflow-hidden ${isLight ? 'bg-white' : 'bg-[#0F172A]'}`}>
                    <div className={`flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 overscroll-contain ${isLight ? 'bg-white' : 'bg-[#0F172A]'}`}>
                {/* Type toggle: 3 clear options readable on narrow phones */}
                <div className={`grid grid-cols-3 gap-1 sm:gap-1.5 p-1 rounded-2xl border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#131D31] border-slate-700/70'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('income');
                      setTxTitle('');
                      setTxCategory('');
                    }}
                    className={`min-h-[46px] sm:min-h-[40px] py-2 px-1 sm:px-2 text-[10.5px] sm:text-xs font-bold leading-tight text-center rounded-xl transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border ${
                      txType === 'income'
                        ? (isLight ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs' : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-xs')
                        : (isLight ? 'border-transparent text-slate-600 hover:text-slate-950' : 'border-transparent text-slate-400 hover:text-white')
                    }`}
                  >
                    <ArrowDown className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                    <span>Pemasukan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('expense');
                      setTxTitle('');
                      setTxCategory('');
                    }}
                    className={`min-h-[46px] sm:min-h-[40px] py-2 px-1 sm:px-2 text-[10.5px] sm:text-xs font-bold leading-tight text-center rounded-xl transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border ${
                      txType === 'expense'
                        ? (isLight ? 'bg-rose-600 border-rose-600 text-white shadow-xs' : 'bg-rose-500/20 border-rose-500/50 text-rose-300 shadow-xs')
                        : (isLight ? 'border-transparent text-slate-600 hover:text-slate-950' : 'border-transparent text-slate-400 hover:text-white')
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                    <span>Pengeluaran</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('withdrawal');
                      setTxTitle('');
                      setTxCategory('');
                    }}
                    className={`min-h-[46px] sm:min-h-[40px] py-2 px-1 sm:px-2 text-[10.5px] sm:text-xs font-bold leading-tight text-center rounded-xl transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border ${
                      txType === 'withdrawal'
                        ? (isLight ? 'bg-amber-600 border-amber-600 text-white shadow-xs' : 'bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-xs')
                        : (isLight ? 'border-transparent text-slate-600 hover:text-slate-950' : 'border-transparent text-slate-400 hover:text-white')
                    }`}
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                    <span>Penarikan</span>
                  </button>
                </div>

                {/* Title Input */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center gap-2">
                    <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                      Keterangan Transaksi
                    </label>
                    <span className={`text-[10px] shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Wajib diisi</span>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder={
                      txType === 'income'
                        ? 'cth: Gaji bulanan, Freelance project'
                        : txType === 'expense'
                        ? 'cth: Makan siang, Kopi, Belanja dapur'
                        : 'cth: Tarik tunai ATM, Belanja kebutuhan'
                    }
                    value={txTitle}
                    onChange={(e) => setTxTitle(e.target.value)}
                    className={`w-full text-sm p-3 rounded-xl outline-hidden transition-colors font-semibold ${
                      isLight
                        ? 'bg-slate-50 border border-slate-300 text-slate-950 placeholder-slate-400 focus:border-teal-600 focus:bg-white'
                        : 'bg-[#131D31] border border-slate-700/80 text-white placeholder-slate-500 focus:border-teal-400 focus:bg-[#17233B]'
                    }`}
                  />
                </div>

                {/* Date input with Presets */}
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold flex items-center justify-between gap-2 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    <span className="flex items-center gap-1.5">
                      <Calendar className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                      <span>Tanggal Transaksi</span>
                    </span>
                    <span className={`text-[10px] font-mono shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Tgl &amp; Waktu</span>
                  </label>

                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className={`w-full text-xs sm:text-sm p-2.5 rounded-xl outline-hidden transition-colors font-mono font-bold ${
                      isLight
                        ? 'bg-slate-50 border border-slate-300 text-slate-950 focus:border-teal-600 focus:bg-white'
                        : 'bg-[#131D31] border border-slate-700/80 text-white focus:border-teal-400 focus:bg-[#17233B] [color-scheme:dark]'
                    }`}
                  />

                  <div className="flex gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setTxDate(toISODateString(new Date()))}
                      className={`flex-1 text-[11px] py-2 px-2 rounded-lg border font-bold text-center transition-colors cursor-pointer ${
                        txDate === toISODateString(new Date())
                          ? (isLight ? 'bg-teal-100 border-teal-400 text-teal-900' : 'bg-teal-500/20 border-teal-500/50 text-teal-300')
                          : (isLight ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200' : 'bg-[#131D31] border-slate-700/70 text-slate-300 hover:text-white')
                      }`}
                    >
                      Hari Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const y = new Date();
                        y.setDate(y.getDate() - 1);
                        setTxDate(toISODateString(y));
                      }}
                      className={`flex-1 text-[11px] py-2 px-2 rounded-lg border font-bold text-center transition-colors cursor-pointer ${
                        (() => {
                          const y = new Date();
                          y.setDate(y.getDate() - 1);
                          return txDate === toISODateString(y);
                        })()
                          ? (isLight ? 'bg-sky-100 border-sky-400 text-sky-900' : 'bg-sky-500/20 border-sky-500/50 text-sky-300')
                          : (isLight ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200' : 'bg-[#131D31] border-slate-700/70 text-slate-300 hover:text-white')
                      }`}
                    >
                      Kemarin
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const y = new Date();
                        y.setDate(y.getDate() - 2);
                        setTxDate(toISODateString(y));
                      }}
                      className={`flex-1 text-[11px] py-2 px-2 rounded-lg border font-bold text-center transition-colors cursor-pointer ${
                        (() => {
                          const y = new Date();
                          y.setDate(y.getDate() - 2);
                          return txDate === toISODateString(y);
                        })()
                          ? (isLight ? 'bg-purple-100 border-purple-400 text-purple-900' : 'bg-purple-500/20 border-purple-500/50 text-purple-300')
                          : (isLight ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200' : 'bg-[#131D31] border-slate-700/70 text-slate-300 hover:text-white')
                      }`}
                    >
                      2 Hari Lalu
                    </button>
                  </div>
                </div>

                {/* Amount input */}
                <div className="space-y-1.5">
                  <label className={`block text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    Jumlah Nominal
                  </label>
                  <div className="relative">
                    <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black font-mono ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      step="any"
                      required
                      min="1"
                      placeholder="0"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      className={`w-full text-base font-black font-mono pl-11 pr-4 py-3 rounded-xl outline-hidden transition-colors ${
                        isLight
                          ? 'bg-slate-50 border border-slate-300 text-slate-950 placeholder-slate-400 focus:border-teal-600 focus:bg-white'
                          : 'bg-[#131D31] border border-slate-700/80 text-white placeholder-slate-500 focus:border-teal-400 focus:bg-[#17233B]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Pinned Footer with Safe Area Bottom Padding */}
              <div className={`shrink-0 flex gap-2.5 px-4 sm:px-6 pt-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))] sm:pb-5 border-t ${isLight ? 'bg-white border-slate-200' : 'bg-[#0F172A] border-slate-800'}`}>
                <button
                  type="button"
                  onClick={() => setShowQuickTxModal(false)}
                  className={`flex-1 py-3 px-4 text-xs font-bold rounded-xl transition-colors cursor-pointer text-center ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700'
                      : 'text-slate-300 hover:text-white bg-[#131D31] hover:bg-[#1A2640] border border-slate-700/80'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-3 px-4 text-xs font-black text-white rounded-xl shadow-md transition-[background-color,transform] duration-150 cursor-pointer text-center whitespace-nowrap ${
                    isLight ? 'bg-[#003B2F] hover:bg-[#002e24]' : 'bg-teal-600 hover:bg-teal-500'
                  } ${!prefersReducedMotion ? 'active:scale-[0.98]' : ''}`}
                >
                  Simpan Transaksi
                </button>
              </div>
        </form>
      </BottomSheetModal>
    </div>
  );
};
