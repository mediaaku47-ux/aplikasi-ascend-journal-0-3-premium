import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Habit, UserProfile, Task } from '../../types';
import { HabitTrackerCard } from '../HabitTrackerCard';
import { AddHabitModal } from '../AddHabitModal';
import { UnifiedPageHeader } from '../HeaderCurveOverlay';
import { TrendingUp, Plus } from 'lucide-react';

interface HabitsViewProps {
  habits: Habit[];
  tasks?: Task[];
  userProfile: UserProfile;
  streakDays: number;
  onUpdateHabits: (habits: Habit[]) => void;
  onUpdateStreak: (streak: number) => void;
  onOpenNewEntry: () => void;
  onAddHabit?: (habit: Habit) => void;
  theme?: 'dark' | 'light';
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  habits,
  tasks = [],
  userProfile,
  streakDays,
  onUpdateHabits,
  onUpdateStreak,
  onOpenNewEntry,
  onAddHabit,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const [isAddHabitModalOpen, setIsAddHabitModalOpen] = useState(false);
  const [isAddHabitPopping, setIsAddHabitPopping] = useState(false);
  const popResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
    };
  }, []);

  const handleOpenAddHabit = () => {
    if (!prefersReducedMotion) {
      setIsAddHabitPopping(true);
      if (popResetTimerRef.current !== null) {
        window.clearTimeout(popResetTimerRef.current);
      }
      popResetTimerRef.current = window.setTimeout(() => {
        setIsAddHabitPopping(false);
      }, 220);
    }
    setIsAddHabitModalOpen(true);
  };

  const handleHabitCreated = (newHabit: Habit) => {
    if (onAddHabit) {
      onAddHabit(newHabit);
    } else {
      onUpdateHabits([...habits, newHabit]);
    }
  };

  return (
    <div className="space-y-6">
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="habits-hdr"
        icon={<TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />}
        title="Pelacak Kebiasaan & Rutinitas"
        rightSlot={
          <motion.button
            type="button"
            onClick={handleOpenAddHabit}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
            }
            className={`w-full sm:w-auto justify-center text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-colors duration-150 cursor-pointer will-change-transform border ${
              isLight
                ? 'bg-white text-[#032D22] hover:bg-emerald-50 border-emerald-200/60'
                : 'bg-teal-400 hover:bg-teal-300 text-slate-950 border-teal-300/40'
            }`}
          >
            <motion.span
              aria-hidden="true"
              className="inline-flex items-center justify-center will-change-transform"
              animate={
                prefersReducedMotion
                  ? undefined
                  : isAddHabitPopping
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
            <span>Tambah Kebiasaan</span>
          </motion.button>
        }
      />

      {/* Main Habit Checklist & Progression Card */}
      <HabitTrackerCard
        habits={habits}
        streakDays={streakDays}
        onUpdateHabits={onUpdateHabits}
        onUpdateStreak={onUpdateStreak}
        onOpenNewHabitModal={() => setIsAddHabitModalOpen(true)}
        theme={theme}
      />

      {/* Modal Khusus Tambah Kebiasaan */}
      <AddHabitModal
        isOpen={isAddHabitModalOpen}
        onClose={() => setIsAddHabitModalOpen(false)}
        onAddHabit={handleHabitCreated}
        theme={theme}
      />
    </div>
  );
};

