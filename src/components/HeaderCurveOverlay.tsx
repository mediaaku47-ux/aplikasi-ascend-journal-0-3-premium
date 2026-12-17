import React from 'react';
import { motion, type Transition } from 'motion/react';

interface HeaderCurveOverlayProps {
  isLight: boolean;
  idPrefix: string;
  subtle?: boolean;
}

/**
 * Overlay kurva satin berlapis & garis lengkung halus untuk seluruh header aplikasi,
 * menjaga konsistensi visual dengan header Beranda pada Mode Terang maupun Mode Gelap (navy).
 */
export const HeaderCurveOverlay: React.FC<HeaderCurveOverlayProps> = ({
  isLight,
  idPrefix,
  subtle = false,
}) => {
  const ribbon1Id = `${idPrefix}-ribbon-1`;
  const ribbon2Id = `${idPrefix}-ribbon-2`;
  const strokeId = `${idPrefix}-stroke`;
  const glowId = `${idPrefix}-glow`;
  const opacityScale = subtle ? 0.55 : 1;

  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 400 84"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-0"
        style={subtle ? { opacity: 0.7 } : undefined}
      >
        <defs>
          <linearGradient id={ribbon1Id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isLight ? '#10B981' : '#2DD4BF'} stopOpacity="0" />
            <stop
              offset="45%"
              stopColor={isLight ? '#10B981' : '#2DD4BF'}
              stopOpacity={(isLight ? 0.14 : 0.1) * opacityScale}
            />
            <stop
              offset="100%"
              stopColor={isLight ? '#34D399' : '#38BDF8'}
              stopOpacity={(isLight ? 0.24 : 0.18) * opacityScale}
            />
          </linearGradient>
          <linearGradient id={ribbon2Id} x1="15%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={isLight ? '#059669' : '#0EA5E9'} stopOpacity="0.02" />
            <stop
              offset="60%"
              stopColor={isLight ? '#34D399' : '#2DD4BF'}
              stopOpacity={(isLight ? 0.18 : 0.13) * opacityScale}
            />
            <stop
              offset="100%"
              stopColor={isLight ? '#6EE7B7' : '#5EEAD4'}
              stopOpacity={(isLight ? 0.26 : 0.19) * opacityScale}
            />
          </linearGradient>
          <linearGradient id={strokeId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
            <stop
              offset="45%"
              stopColor={isLight ? '#6EE7B7' : '#5EEAD4'}
              stopOpacity={(isLight ? 0.38 : 0.3) * opacityScale}
            />
            <stop
              offset="100%"
              stopColor={isLight ? '#A7F3D0' : '#99F6E4'}
              stopOpacity={0.12 * opacityScale}
            />
          </linearGradient>
          <radialGradient id={glowId} cx="88%" cy="46%" r="36%">
            <stop
              offset="0%"
              stopColor={isLight ? '#10B981' : '#2DD4BF'}
              stopOpacity={(isLight ? 0.32 : 0.22) * opacityScale}
            />
            <stop
              offset="65%"
              stopColor={isLight ? '#059669' : '#0D9488'}
              stopOpacity={0.08 * opacityScale}
            />
            <stop offset="100%" stopColor="#032D22" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="400" height="84" fill={`url(#${glowId})`} />

        <path
          d="M128,84 C185,48 232,14 316,0 L400,0 L400,84 Z"
          fill={`url(#${ribbon1Id})`}
        />

        <path
          d="M196,84 C232,38 292,16 400,20 L400,84 Z"
          fill={`url(#${ribbon2Id})`}
        />

        <path
          d="M168,84 C216,42 284,12 400,14"
          fill="none"
          stroke={`url(#${strokeId})`}
          strokeWidth="1.15"
        />
        <path
          d="M228,84 C264,52 322,34 400,38"
          fill="none"
          stroke={`url(#${strokeId})`}
          strokeWidth="0.8"
          opacity="0.7"
        />
      </svg>

      {/* Highlight tipis di tepi bawah agar siluet lengkung terasa halus */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-6 bottom-0 h-px z-0 ${
          isLight
            ? 'bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent'
            : 'bg-gradient-to-r from-transparent via-teal-400/35 to-transparent'
        }`}
      />
    </>
  );
};

interface UnifiedPageHeaderProps {
  isLight: boolean;
  idPrefix: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  topMeta?: React.ReactNode;
  className?: string;
  containerLayoutId?: string;
  iconLayoutId?: string;
  layoutTransition?: Transition;
}

/**
 * Header halaman standar yang selaras dengan bahasa visual header Beranda:
 * sudut bawah melengkung lembut, gradasi emerald/navy halus, dan overlay kurva satin.
 */
export const UnifiedPageHeader: React.FC<UnifiedPageHeaderProps> = ({
  isLight,
  idPrefix,
  title,
  subtitle,
  icon,
  rightSlot,
  topMeta,
  className = '',
  containerLayoutId,
  iconLayoutId,
  layoutTransition,
}) => {
  const headerClassName = `relative overflow-hidden rounded-2xl rounded-b-[26px] px-4 py-3.5 sm:px-6 sm:py-4.5 border transition-colors duration-300 text-white ${
    isLight
      ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_10px_26px_-10px_rgba(3,45,34,0.42)]'
      : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_10px_26px_-10px_rgba(0,0,0,0.68)]'
  } ${className}`;

  const iconClassName = `w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 backdrop-blur-sm ${
    isLight
      ? 'bg-white/10 border-emerald-300/30 text-emerald-200 shadow-xs'
      : 'bg-white/[0.06] border-teal-400/25 text-teal-300 shadow-xs'
  }`;

  const content = (
    <>
      <HeaderCurveOverlay isLight={isLight} idPrefix={idPrefix} />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          {icon &&
            (iconLayoutId ? (
              <motion.div
                layoutId={iconLayoutId}
                transition={layoutTransition}
                className={iconClassName}
              >
                {icon}
              </motion.div>
            ) : (
              <div className={iconClassName}>{icon}</div>
            ))}

          <div className="min-w-0">
            {topMeta && <div className="mb-1">{topMeta}</div>}
            <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white leading-tight flex items-center gap-2 flex-wrap">
              {title}
            </h1>
            {subtitle && (
              <p
                className={`text-xs sm:text-sm mt-0.5 font-medium leading-relaxed ${
                  isLight ? 'text-emerald-100/80' : 'text-slate-300/85'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {rightSlot && (
          <div className="shrink-0 w-full sm:w-auto flex flex-wrap items-center gap-2 sm:justify-end">
            {rightSlot}
          </div>
        )}
      </div>
    </>
  );

  if (containerLayoutId) {
    return (
      <motion.header
        layoutId={containerLayoutId}
        transition={layoutTransition}
        className={headerClassName}
      >
        {content}
      </motion.header>
    );
  }

  return <header className={headerClassName}>{content}</header>;
};
