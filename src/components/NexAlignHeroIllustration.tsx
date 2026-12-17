import React from 'react';

interface NexAlignHeroIllustrationProps {
  isLight?: boolean;
  className?: string;
}

/**
 * ASCEND Dashboard Hero Illustration
 * Menggunakan objek ilustrasi asli Manajemen Waktu (Time Management Illustration)
 * tanpa background putih, mempertahankan bentuk, karakter, warna, dan proporsi asli.
 */
export const NexAlignHeroIllustration: React.FC<NexAlignHeroIllustrationProps> = ({
  isLight = true,
  className = '',
}) => {
  return (
    <div
      className={`relative pointer-events-none select-none flex items-center justify-center shrink-0 transition-all duration-300 ${className}`}
    >
      <img
        src="/planner-hero-clean.png"
        alt="Ilustrasi Manajemen Waktu & Produktivitas ASCEND"
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="async"
        className={`w-full h-auto max-h-full object-contain select-none pointer-events-none transition-transform duration-300 ${
          isLight
            ? 'drop-shadow-sm'
            : 'drop-shadow-[0_6px_18px_rgba(16,185,129,0.18)] brightness-[0.98] contrast-[1.03]'
        }`}
      />
    </div>
  );
};

// Alias export for clarity
export const TimeManagementHeroIllustration = NexAlignHeroIllustration;
