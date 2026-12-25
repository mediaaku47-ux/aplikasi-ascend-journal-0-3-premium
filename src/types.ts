export type TaskDayStatus = 'done' | 'missed' | null;

export interface Task {
  id: string;
  title: string;
  flagged?: boolean;
  days: Record<number, TaskDayStatus>;
  category?: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  completedDays: number;
  totalDays: number;
  color?: string;
  completedToday?: boolean;
  lastCompletedDate?: string;
  completedDayIndices?: number[];
  completedDates?: string[];
  createdAt?: string;
}

export type TargetSavingsFundingSource = 'cash' | 'savings' | 'external';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'withdrawal'
  | 'savings_deposit'
  | 'savings_withdrawal'
  | 'target_savings_deposit';

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  timestamp?: number;
  affectsCash?: boolean;
  targetId?: string;
  targetTitle?: string;
  fundingSource?: TargetSavingsFundingSource;
}

export type NoteFontFamily = 'sans' | 'serif' | 'mono';
export type NoteFontSize = 'sm' | 'base' | 'lg' | '12' | '14' | '16' | '18' | '20' | '24';

export interface RichNoteSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  highlight?: string;
  fontSize?: NoteFontSize;
  fontFamily?: NoteFontFamily;
}

export interface QuickNote {
  id: string;
  title?: string;
  text: string;
  richContent?: RichNoteSegment[][];
  fontFamily?: NoteFontFamily;
  fontSize?: NoteFontSize;
  createdAt: string;
  date?: string;
  timestamp?: number;
  tags?: string[];
  noteNumber?: number;
  audioUrl?: string; // Data URL atau URL audio rekaman suara
  audioDuration?: number; // Durasi audio dalam detik
  isVoiceNote?: boolean; // Penanda catatan suara instan
}

export interface AppFeedback {
  rating: number; // 1 to 5 bintang
  suggestions: string; // Saran / masukan dari pengguna
  submittedAt?: string; // Tanggal ISO pengiriman ulasan
  updatedAt?: string;
  tags?: string[];
}

export type OnboardingFocus = 'productivity' | 'habits' | 'finance' | 'all';

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  name: string;
  email?: string;
  role?: UserRole;
  avatarUrl?: string;
  greetingTitle: string;
  greetingSubtitle: string;
  streakDays: number;
  lastStreakDate?: string; // Format YYYY-MM-DD tanggal terakhir streak dihitung
  monthName: string;
  monthIndex?: number;
  year: number;
  selectedDay?: number;
  totalDaysInMonth: number;
  currencySymbol: string;
  firstAppOpenAt?: string; // Waktu pertama kali membuka / masuk aplikasi (ISO)
  accountCreatedAt?: string; // Waktu akun pertama kali dibuat (ISO)
  feedback?: AppFeedback; // Data rating bintang dan saran pengguna
  primaryFocus?: OnboardingFocus;
  reminderEnabled?: boolean;
  notificationPermission?: 'granted' | 'denied' | 'default' | 'unsupported';
  onboardingCompleted?: boolean;
  onboardingCompletedAt?: string;
}

export const TARGET_GOAL_CATEGORIES = [
  'Spiritual',
  'Pendidikan',
  'Karier',
  'Pengembangan Diri',
  'Pribadi',
  'Finansial',
] as const;

export type TargetGoalCategory = (typeof TARGET_GOAL_CATEGORIES)[number];

export const TARGET_GOAL_STATUSES = [
  'Aktif',
  'Nonaktif',
] as const;

export type TargetGoalStatus = (typeof TARGET_GOAL_STATUSES)[number];

export const TARGET_GOAL_TYPES = ['life', 'savings'] as const;

export type TargetGoalType = (typeof TARGET_GOAL_TYPES)[number];

export type TargetPeriod = 'long_term' | 'savings' | 'daily' | 'monthly' | 'weekly';

export interface TargetItem {
  id: string;
  title: string;
  targetType?: TargetGoalType;
  category: TargetGoalCategory;
  status: TargetGoalStatus;
  targetAmount?: number;
  savedAmount?: number;
  deadlineDate?: string; // Format YYYY-MM-DD tenggat waktu pencapaian target
  completed?: boolean;
  period?: TargetPeriod;
  targetCount?: number;
  currentCount?: number;
  unit?: string;
  isManual?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type AnnouncementType = 'info' | 'update' | 'warning' | 'event';

export interface AppAnnouncement {
  id: string;
  title: string;
  message: string;
  type: AnnouncementType;
  isActive: boolean;
  isPinned?: boolean;
  authorName?: string;
  authorEmail?: string;
  actionUrl?: string;
  actionLabel?: string;
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string;
}

export type CalendarEventCategory = 'webinar' | 'deadline' | 'pribadi' | 'kerja' | 'lainnya' | (string & {});

export interface CalendarEvent {
  id: string;
  userId?: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  category: CalendarEventCategory;
  completed: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type NavTab = 'dashboard' | 'progress' | 'agenda' | 'calendar' | 'habits' | 'targets' | 'finance' | 'notes' | 'archive' | 'settings' | 'help' | 'profile' | 'admin-feedback' | 'notifications' | 'admin-portal';

export type PdfReportStatus = 'Tersedia' | 'Kedaluwarsa' | 'Sedang Diproses' | 'Gagal';

export interface PdfReportItem {
  id: string;
  userId: string;
  periodYear: number;
  periodMonth: number; // 1-12
  monthName: string;
  fileName: string;
  storagePath: string;
  fileSize?: number;
  status: PdfReportStatus;
  expiresAt?: string | null;
  errorLog?: string | null;
  createdAt: string;
  downloadUrl?: string;
  summaryData?: {
    totalTasks?: number;
    consistencyRate?: number;
    totalIncome?: number;
    totalExpense?: number;
    totalHabits?: number;
  };
}
