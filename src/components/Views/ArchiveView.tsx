import React from 'react';
import { Task, Habit, Transaction, QuickNote, UserProfile } from '../../types';
import { Archive } from 'lucide-react';
import { PdfArchiveView } from './PdfArchiveView';
import { UnifiedPageHeader } from '../HeaderCurveOverlay';

interface ArchiveViewProps {
  userId?: string;
  tasks: Task[];
  habits: Habit[];
  transactions: Transaction[];
  notes: QuickNote[];
  userProfile: UserProfile;
  totalBalance?: number;
  onExportData?: () => void;
  onExportPDF?: () => void;
  onOpenResetModal?: () => void;
  onOpenCloseMonthModal?: () => void;
  onShowToast?: (msg: string) => void;
  theme?: 'dark' | 'light';
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  userId,
  tasks,
  habits,
  transactions,
  notes,
  userProfile,
  totalBalance = 0,
  onOpenCloseMonthModal,
  onShowToast,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';

  return (
    <div className="space-y-6 pb-28 md:pb-12 animate-in fade-in duration-200">
      {/* HEADER UTAMA ARSIP */}
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="archive-hdr"
        icon={<Archive className="w-5 h-5 sm:w-6 sm:h-6" />}
        title="Arsip & Riwayat Laporan"
        subtitle="Arsip laporan PDF bulanan di cloud."
      />

      {/* KONTEN ARSIP PDF BULANAN SUPABASE STORAGE */}
      <PdfArchiveView
        userId={userId}
        userProfile={userProfile}
        tasks={tasks}
        habits={habits}
        transactions={transactions}
        notes={notes}
        totalBalance={totalBalance}
        onOpenCloseMonthModal={onOpenCloseMonthModal || (() => {})}
        onShowToast={onShowToast}
        theme={theme}
      />
    </div>
  );
};
