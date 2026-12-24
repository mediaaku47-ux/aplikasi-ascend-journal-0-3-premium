import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useKeyboardInset } from '../utils/useKeyboardInset';

interface BottomSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  id?: string;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  children: React.ReactNode;
}

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  isOpen,
  onClose,
  isLight,
  id,
  ariaLabelledBy,
  maxWidthClass = 'max-w-lg',
  zIndexClass = 'z-[90]',
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { keyboardInset, viewportHeight, isKeyboardOpen } = useKeyboardInset(isOpen);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !isKeyboardOpen) return;
    const sheetEl = sheetRef.current;
    if (!sheetEl) return;

    const timer = window.setTimeout(() => {
      const active = document.activeElement as HTMLElement | null;
      if (active && sheetEl.contains(active) && typeof active.scrollIntoView === 'function') {
        active.scrollIntoView({
          block: 'nearest',
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [isOpen, isKeyboardOpen, prefersReducedMotion]);

  if (typeof document === 'undefined') return null;

  const backdropStyle: React.CSSProperties | undefined = isKeyboardOpen
    ? { paddingBottom: `${keyboardInset}px` }
    : undefined;

  const sheetStyle: React.CSSProperties | undefined = isKeyboardOpen
    ? { maxHeight: `${Math.max(220, viewportHeight - 16)}px` }
    : undefined;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key={id ? `${id}-backdrop` : 'bottom-sheet-backdrop'}
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0 } }
              : { opacity: 0, transition: { duration: 0.24, ease: [0.32, 0, 0.67, 0] } }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.2, ease: 'easeOut' }
          }
          style={backdropStyle}
          className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 isolate overscroll-none transition-[padding-bottom] duration-150 ease-out`}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
        >
          <motion.div
            ref={sheetRef}
            id={id}
            key={id ? `${id}-sheet` : 'bottom-sheet-panel'}
            initial={prefersReducedMotion ? false : { y: '105%' }}
            animate={{ y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { y: '105%', transition: { duration: 0.24, ease: [0.32, 0, 0.67, 0] } }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
            }
            style={sheetStyle}
            onClick={(e) => e.stopPropagation()}
            className={`${
              isLight
                ? 'bg-white border-slate-200 text-slate-950 shadow-[0_-12px_40px_rgba(2,6,23,0.28)] sm:shadow-[0_24px_60px_rgba(2,6,23,0.35)]'
                : 'bg-[#0F172A] border-slate-700 text-white shadow-[0_-12px_44px_rgba(0,0,0,0.65)] sm:shadow-[0_24px_64px_rgba(0,0,0,0.75)]'
            } opacity-100 isolate rounded-t-[24px] sm:rounded-3xl w-full ${maxWidthClass} max-h-[88vh] max-h-[88dvh] flex flex-col overflow-hidden border-t border-x sm:border relative will-change-transform overscroll-contain`}
          >
            {/* Mobile Grab Handle */}
            <div
              className={`sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 ${
                isLight ? 'bg-white' : 'bg-[#0F172A]'
              }`}
              aria-hidden="true"
            >
              <div
                className={`w-10 h-1 rounded-full ${
                  isLight ? 'bg-slate-300' : 'bg-slate-600'
                }`}
              />
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
