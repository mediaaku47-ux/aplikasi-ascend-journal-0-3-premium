import React, { useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import onboardingWomanImg from '../assets/images/onboarding_woman_journal_1796988654340.jpg';

interface PreLoginOnboardingSlidesProps {
  onFinish: () => void;
}

interface SlideContent {
  id: number;
  titleLines: { text: string; accent?: boolean }[];
  subtitle: string;
}

const SLIDES: SlideContent[] = [
  {
    id: 0,
    titleLines: [
      { text: 'Selamat Datang di' },
      { text: 'ASCEND JOURNAL', accent: true },
    ],
    subtitle: 'Mulai perjalananmu menuju hidup yang lebih baik.',
  },
  {
    id: 1,
    titleLines: [
      { text: 'Satu Aplikasi,' },
      { text: 'Banyak Kemudahan' },
    ],
    subtitle: 'Kelola keuangan, jadwal, dan kebiasaan.',
  },
  {
    id: 2,
    titleLines: [
      { text: 'Siap Menjadi' },
      { text: 'Lebih Produktif' },
      { text: 'Setiap Hari?' },
    ],
    subtitle: 'Wujudkan tujuanmu bersama ASCEND JOURNAL.',
  },
];

interface OrbitFeatureIcon {
  id: string;
  label: string;
  src: string;
  fallbackSrc?: string;
  positionClass: string;
  floatDuration: number;
  floatDelay: number;
  floatDistance: number;
}

const SLIDE_2_FEATURE_ORBIT: OrbitFeatureIcon[] = [
  {
    id: 'agenda',
    label: 'Agenda',
    src: '/icons/agenda.svg',
    fallbackSrc: '/icons/agenda.jpg',
    positionClass: 'left-[7%] top-[35%] md:left-[26%] md:top-[10%]',
    floatDuration: 4.2,
    floatDelay: 0.1,
    floatDistance: 5,
  },
  {
    id: 'calendar',
    label: 'Kalender',
    src: '/assets/aistudio/calendar-clock-icon_34472_41d92f8e.png',
    positionClass: 'right-[21%] top-[25%] md:left-[54%] md:right-auto md:top-[7%]',
    floatDuration: 4.6,
    floatDelay: 0.25,
    floatDistance: 6,
  },
  {
    id: 'target',
    label: 'Target',
    src: '/icons/target.svg',
    fallbackSrc: '/icons/target.jpg',
    positionClass: 'right-[4%] top-[34%] md:right-[7%] md:top-[16%]',
    floatDuration: 4.4,
    floatDelay: 0.4,
    floatDistance: 5,
  },
  {
    id: 'finance',
    label: 'Keuangan',
    src: '/icons/finance.svg',
    fallbackSrc: '/icons/finance.jpg',
    positionClass: 'left-[21%] top-[44%] md:left-[10%] md:top-[27%]',
    floatDuration: 4.8,
    floatDelay: 0.15,
    floatDistance: 6,
  },
  {
    id: 'habits',
    label: 'Kebiasaan',
    src: '/icons/habits.svg',
    fallbackSrc: '/icons/habits.jpg',
    positionClass: 'left-[4%] top-[54%] md:left-[6%] md:top-[49%]',
    floatDuration: 4.3,
    floatDelay: 0.35,
    floatDistance: 5,
  },
  {
    id: 'notes',
    label: 'Catatan',
    src: '/icons/notes.svg',
    fallbackSrc: '/icons/notes.jpg',
    positionClass: 'left-[11%] top-[68%] md:left-[14%] md:top-[69%]',
    floatDuration: 4.5,
    floatDelay: 0.2,
    floatDistance: 6,
  },
  {
    id: 'progress',
    label: 'Perkembangan',
    src: '/icons/progress.svg',
    fallbackSrc: '/icons/progress.jpg',
    positionClass: 'right-[5%] top-[64%] md:right-[5%] md:top-[62%]',
    floatDuration: 4.7,
    floatDelay: 0.3,
    floatDistance: 5,
  },
  {
    id: 'archive',
    label: 'Arsip',
    src: '/icons/archive.svg',
    fallbackSrc: '/icons/archive.jpg',
    positionClass: 'left-[29%] top-[76%] md:left-[33%] md:top-[80%]',
    floatDuration: 4.4,
    floatDelay: 0.45,
    floatDistance: 4,
  },
];

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 48 : -48,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -48 : 48,
    opacity: 0,
  }),
};

export const PreLoginOnboardingSlides: React.FC<PreLoginOnboardingSlidesProps> = ({
  onFinish,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const activeSlide = SLIDES[currentIndex];
  const isLastSlide = currentIndex === SLIDES.length - 1;

  const goToSlide = (targetIndex: number) => {
    if (targetIndex === currentIndex || targetIndex < 0 || targetIndex >= SLIDES.length) return;
    setDirection(targetIndex > currentIndex ? 1 : -1);
    setCurrentIndex(targetIndex);
  };

  const handleNext = () => {
    if (isLastSlide) {
      onFinish();
      return;
    }
    setDirection(1);
    setCurrentIndex((prev) => Math.min(prev + 1, SLIDES.length - 1));
  };

  const handlePrev = () => {
    if (currentIndex === 0) return;
    setDirection(-1);
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  return (
    <div
      className="min-h-[100dvh] w-full flex items-center justify-center relative overflow-hidden md:p-6 lg:p-10"
      style={{
        background:
          'radial-gradient(ellipse at 50% 25%, #054D3D 0%, #003629 45%, #00221A 85%, #001812 100%)',
      }}
    >
      {/* Subtle Organic Backdrop Ornaments for Desktop Framing */}
      <div className="hidden md:block absolute inset-0 pointer-events-none overflow-hidden opacity-25">
        <svg
          className="absolute -top-20 -right-16 w-[440px] h-[440px] text-emerald-400/20 fill-current"
          viewBox="0 0 200 200"
        >
          <path
            d="M45,-76.4C58.3,-69.3,69,-56.9,76.6,-42.6C84.2,-28.3,88.7,-12.1,86.5,3.3C84.3,18.7,75.4,33.3,64.8,45.8C54.2,58.3,41.9,68.7,27.7,74.7C13.5,80.7,-2.6,82.3,-18.2,78.7C-33.8,75.1,-48.9,66.3,-60.7,54.2C-72.5,42.1,-81,26.7,-83.4,10.2C-85.8,-6.3,-82.1,-23.9,-73.2,-38.3C-64.3,-52.7,-50.2,-63.9,-35.6,-70.3C-21,-76.7,-5.9,-78.3,9,-79.8C23.9,-81.3,31.7,-83.5,45,-76.4Z"
            transform="translate(100 100)"
          />
        </svg>
        <svg
          className="absolute -bottom-24 -left-24 w-[420px] h-[420px] text-teal-300/15 fill-current"
          viewBox="0 0 200 200"
        >
          <path
            d="M41.7,-70.9C53.1,-64.7,60.9,-51.7,67.8,-38.4C74.7,-25.1,80.7,-11.5,80.2,1.8C79.7,15.1,72.7,28.1,64,39.7C55.3,51.3,44.9,61.5,32.7,68.2C20.5,74.9,6.5,78.1,-7.2,77.2C-20.9,76.3,-34.3,71.3,-45.7,63.1C-57.1,54.9,-66.5,43.5,-72.6,30.3C-78.7,17.1,-81.5,2.1,-79.4,-12.1C-77.3,-26.3,-70.3,-39.7,-60,-48.7C-49.7,-57.7,-36.1,-62.3,-23.4,-67.7C-10.7,-73.1,1.1,-79.3,15.2,-79.7C29.3,-80.1,30.3,-77.1,41.7,-70.9Z"
            transform="translate(100 100)"
          />
        </svg>
      </div>

      {/* Main Responsive Slide Stage: Fullscreen on Mobile, Spacious 2-Column Showcase on Desktop */}
      <section
        aria-label="Pengenalan ASCEND JOURNAL"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative z-10 w-full h-[100dvh] md:min-h-[600px] md:h-[min(86dvh,700px)] md:max-w-5xl bg-gradient-to-b from-[#F4FAF8] via-[#EEF7F4] to-[#E9F4F0] md:rounded-[32px] md:shadow-[0_32px_90px_rgba(0,0,0,0.42)] md:border md:border-white/25 overflow-hidden flex flex-col justify-between text-slate-900"
      >
        {/* Top Row: Step Indicator */}
        <header className="relative z-30 w-full min-h-[44px] flex items-center justify-start px-5 sm:px-8 pt-[max(env(safe-area-inset-top),0.9rem)] md:pt-6">
          <span className="text-xs font-semibold tracking-wider uppercase text-[#047857]/85 font-['Plus_Jakarta_Sans',sans-serif] py-2">
            0{currentIndex + 1} / 0{SLIDES.length}
          </span>
        </header>

        {/* Slide Content Area */}
        <div className="relative z-20 flex-1 flex flex-col md:grid md:grid-cols-12 md:items-center overflow-hidden -mt-12 md:mt-0">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={activeSlide.id}
              custom={direction}
              variants={prefersReducedMotion ? undefined : slideVariants}
              initial={prefersReducedMotion ? { opacity: 0 } : 'enter'}
              animate={prefersReducedMotion ? { opacity: 1 } : 'center'}
              exit={prefersReducedMotion ? { opacity: 0 } : 'exit'}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="relative flex-1 h-full flex flex-col md:col-span-12 md:grid md:grid-cols-12 md:items-center"
            >
              {/* Copy Block: For Slide 1 positioned on right (desktop) / top-right (mobile) so the pointing subject gestures directly toward the welcome text */}
              <div
                className={`relative z-20 px-6 sm:px-8 pb-4 md:py-8 md:col-span-5 flex flex-col justify-center ${
                  currentIndex === 0
                    ? 'pt-12 sm:pt-14 items-end text-right md:order-2 md:items-start md:text-left md:pl-4 md:pr-12'
                    : 'pt-14 sm:pt-16 items-start text-left md:pl-12 md:pr-6'
                }`}
              >
                <h1 className="text-[27px] sm:text-[32px] lg:text-[36px] leading-[1.24] text-[#065F46]">
                  {activeSlide.titleLines.map((line, idx) => (
                    <span
                      key={idx}
                      className={`block ${
                        line.accent
                          ? "mt-1 font-['Poppins',sans-serif] font-semibold tracking-[0.04em] text-[22px] sm:text-[26px] lg:text-[29px] text-[#047857]"
                          : "font-['Playfair_Display',Georgia,serif] font-semibold tracking-normal text-[#065F46]"
                      }`}
                    >
                      {line.text}
                    </span>
                  ))}
                </h1>

                <p
                  className={`mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-700 font-normal font-['Poppins','Plus_Jakarta_Sans',sans-serif] ${
                    currentIndex === 0 ? 'max-w-[260px] sm:max-w-sm' : 'max-w-xs sm:max-w-sm'
                  }`}
                >
                  {activeSlide.subtitle}
                </p>

                {/* Thin Emerald Accent Line */}
                <div
                  aria-hidden="true"
                  className="mt-3.5 w-9 h-[3px] rounded-full bg-[#047857]"
                />
              </div>

              {/* Visual Area */}
              <div
                className={`absolute inset-0 z-10 md:relative md:inset-auto md:h-full md:col-span-7 overflow-hidden ${
                  currentIndex === 0 ? 'md:order-1' : ''
                }`}
              >
                {currentIndex === 0 && (
                  <>
                    {/* Latar studio arsitektural lembut agar area sekeliling subjek kaya kedalaman & tidak kosong */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-br from-[#E6F4EE] via-[#F4FAF8] to-[#DCEEE6] pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute -top-10 -right-8 w-72 h-72 rounded-full bg-[#A7F3D0]/35 blur-3xl pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute bottom-[16%] -left-10 w-64 h-64 rounded-full bg-[#FDE68A]/25 blur-3xl pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute left-[4%] right-[18%] top-[23%] bottom-[6%] md:left-[7%] md:right-[14%] md:top-[8%] md:bottom-[8%] rounded-t-full bg-gradient-to-b from-[#CCE7DB]/65 via-[#EDF7F3]/75 to-[#F4FAF8]/40 border border-[#047857]/12 pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute left-[10%] top-[29%] w-56 h-56 sm:w-64 sm:h-64 md:left-[15%] md:top-[16%] md:w-72 md:h-72 rounded-full border border-dashed border-[#047857]/14 pointer-events-none"
                    />
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 400 400"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
                    >
                      <path
                        d="M-20,120 Q140,40 310,130 T440,95"
                        fill="none"
                        stroke="#047857"
                        strokeOpacity="0.14"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M-10,250 Q160,175 340,255 T430,220"
                        fill="none"
                        stroke="#059669"
                        strokeOpacity="0.1"
                        strokeWidth="1.2"
                      />
                    </svg>

                    {/* Foto subjek diposisikan di bawah blok teks agar rambut 100% bebas dari overlay */}
                    <div className="absolute top-[25%] bottom-0 inset-x-0 md:top-5 md:bottom-0 md:inset-x-0 overflow-hidden pointer-events-none">
                      <img
                        src="/assets/aistudio/image_449661be.png"
                        alt="Pria berkacamata tersenyum sambil menunjuk ke arah teks selamat datang ASCEND JOURNAL"
                        referrerPolicy="no-referrer"
                        style={{
                          maskImage: 'linear-gradient(to bottom, transparent 0%, black 12px, black 100%)',
                          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 12px, black 100%)',
                        }}
                        className="w-full h-full object-cover object-[14%_0%] md:object-[24%_0%] mix-blend-multiply select-none pointer-events-none"
                      />
                    </div>

                    {/* Feather lembut hanya di tepi samping desktop agar menyatu ke kolom teks */}
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#EEF7F4] via-[#EEF7F4]/60 to-transparent pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#EBF6F1]/60 to-transparent pointer-events-none"
                    />
                  </>
                )}

                {currentIndex === 1 && (
                  <>
                    {/* Latar Studio Hangat & Arsitektural Lembut agar Area Dinding Polos Terisi Harmonis */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-br from-[#EDF6F2] via-[#FAF3EC] to-[#F3E6DC] pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute top-10 left-8 w-[64%] h-[82%] rounded-t-full bg-gradient-to-b from-[#D5ECE2]/70 via-[#E7F4EE]/45 to-transparent border border-[#047857]/10 pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute -top-8 right-6 w-72 h-72 rounded-full bg-[#FDE8DC]/60 blur-3xl pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute top-[22%] left-4 w-48 h-48 rounded-full bg-[#D1FAE5]/45 blur-2xl pointer-events-none"
                    />

                    {/* Lingkaran Orbit Halus Pengikat Komposisi Ikon Fitur */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[12%] right-[-10%] top-[27%] bottom-[12%] md:left-[12%] md:right-[3%] md:top-[10%] md:bottom-[10%] rounded-full border border-dashed border-[#047857]/12"
                    />

                    {/* Foto Subjek Menyatu Alami ke Latar Studio */}
                    <div className="absolute top-[20%] bottom-0 inset-x-0 md:inset-0 overflow-hidden pointer-events-none">
                      <img
                        src="/assets/aistudio/image_73f05071.png"
                        alt="Pengguna Ascend Journal tersenyum gembira sambil memegang ponsel"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-[72%_14%] md:object-[76%_24%] mix-blend-multiply select-none pointer-events-none"
                      />
                    </div>

                    {/* Deretan Ikon Fitur Mengelilingi Subjek Secara Harmonis */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 z-20 pointer-events-none"
                    >
                      {SLIDE_2_FEATURE_ORBIT.map((item, idx) => (
                        <motion.div
                          key={item.id}
                          initial={
                            prefersReducedMotion
                              ? { opacity: 1, scale: 1 }
                              : { opacity: 0, scale: 0.72, y: 10 }
                          }
                          animate={
                            prefersReducedMotion
                              ? { opacity: 1, scale: 1 }
                              : {
                                  opacity: 1,
                                  scale: 1,
                                  y: [0, -item.floatDistance, 0],
                                }
                          }
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  opacity: { duration: 0.3, delay: 0.08 + idx * 0.045 },
                                  scale: { duration: 0.35, delay: 0.08 + idx * 0.045, ease: [0.16, 1, 0.3, 1] },
                                  y: {
                                    duration: item.floatDuration,
                                    delay: 0.45 + item.floatDelay,
                                    repeat: Infinity,
                                    ease: 'easeInOut',
                                  },
                                }
                          }
                          className={`absolute ${item.positionClass}`}
                        >
                          <div className="w-11 h-11 sm:w-12 sm:h-12 md:w-[54px] md:h-[54px] rounded-full bg-white/92 backdrop-blur-md border border-[#047857]/12 shadow-[0_10px_24px_rgba(6,95,70,0.14)] p-1.5 flex items-center justify-center">
                            <img
                              src={item.src}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                if (item.fallbackSrc && e.currentTarget.src !== item.fallbackSrc) {
                                  e.currentTarget.src = item.fallbackSrc;
                                }
                              }}
                              className="w-full h-full object-contain rounded-full select-none"
                            />
                          </div>
                        </motion.div>
                      ))}
                    </div>

                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[36%] md:h-20 bg-gradient-to-b from-[#F4FAF8] via-[#F4FAF8]/88 via-55% to-transparent md:from-[#EFF8F5]/75 md:via-transparent pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#EFF8F5] via-[#EFF8F5]/55 to-transparent pointer-events-none"
                    />
                  </>
                )}

                {currentIndex === 2 && (
                  <>
                    <img
                      src={onboardingWomanImg}
                      alt="Pengguna Ascend Journal menulis refleksi di buku jurnal dengan tenang"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover object-[center_55%] md:object-[center_65%] select-none pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[44%] md:h-20 bg-gradient-to-b from-[#F4FAF8] via-[#F4FAF8]/85 via-55% to-transparent md:from-[#EFF8F5]/75 md:via-transparent pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden md:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#EFF8F5] via-[#EFF8F5]/45 to-transparent pointer-events-none"
                    />
                  </>
                )}

                {/* Layered Organic Emerald Waves at Bottom (compact height so torso & journal remain visible) */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 1440 320"
                  preserveAspectRatio="none"
                  className="absolute bottom-0 inset-x-0 w-full h-24 sm:h-28 md:h-24 pointer-events-none z-10"
                >
                  <defs>
                    <linearGradient id="wave-back-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#059669" stopOpacity="0.6" />
                      <stop offset="55%" stopColor="#047857" stopOpacity="0.72" />
                      <stop offset="100%" stopColor="#065F46" stopOpacity="0.68" />
                    </linearGradient>
                    <linearGradient id="wave-front-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#047857" stopOpacity="0.88" />
                      <stop offset="60%" stopColor="#10B981" stopOpacity="0.52" />
                      <stop offset="100%" stopColor="#E9F4F0" stopOpacity="0.98" />
                    </linearGradient>
                  </defs>
                  <path
                    fill="url(#wave-back-grad)"
                    d="M0,128 C280,220 560,64 880,150 C1140,220 1320,120 1440,144 L1440,320 L0,320 Z"
                  />
                  <path
                    fill="url(#wave-front-grad)"
                    d="M0,180 C340,110 660,260 1020,175 C1240,124 1370,165 1440,192 L1440,320 L0,320 Z"
                  />
                </svg>
                {/* Soft bottom mint-white mist fade so bottom controls have crisp contrast */}
                <div
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0 h-16 sm:h-20 bg-gradient-to-t from-[#E9F4F0] via-[#E9F4F0]/80 to-transparent z-10 pointer-events-none"
                />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Navigation Bar: Back Arrow (Slides 2-3), 3-Dot Indicator, Next/Start Button */}
        <footer className="relative z-30 w-full bg-[#E9F4F0] px-5 sm:px-8 pt-1.5 pb-[max(env(safe-area-inset-bottom),1rem)] md:pb-5 flex items-center justify-between gap-3">
          {/* Left slot: Back button on slides 2 & 3, balanced spacer on slide 1 */}
          <div className="w-24 flex items-center justify-start">
            {currentIndex > 0 && (
              <button
                type="button"
                id="btn-onboarding-prev"
                onClick={handlePrev}
                aria-label="Slide sebelumnya"
                className="min-h-[44px] min-w-[44px] px-3 rounded-full text-[#065F46] hover:bg-emerald-900/10 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1 text-xs font-semibold font-['Plus_Jakarta_Sans',sans-serif]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Kembali</span>
              </button>
            )}
          </div>

          {/* Center slot: 3-Dot Indicator */}
          <div
            className="flex items-center justify-center gap-1"
            role="tablist"
            aria-label="Navigasi slide pengenalan"
          >
            {SLIDES.map((slide, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1} dari ${SLIDES.length}`}
                  onClick={() => goToSlide(idx)}
                  className="min-h-[44px] min-w-[28px] flex items-center justify-center cursor-pointer focus:outline-none"
                >
                  <span
                    className={`block h-2.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-5 bg-[#047857] shadow-xs'
                        : 'w-2.5 bg-[#047857]/25 hover:bg-[#047857]/45'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Right slot: Next / Finish CTA */}
          <div className="w-24 sm:w-28 flex items-center justify-end">
            <button
              type="button"
              id="btn-onboarding-next"
              onClick={handleNext}
              className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#047857] hover:bg-[#065F46] active:scale-[0.97] text-white font-semibold text-xs sm:text-sm shadow-[0_8px_20px_rgba(4,120,87,0.28)] transition-all cursor-pointer select-none flex items-center justify-center gap-1 whitespace-nowrap font-['Plus_Jakarta_Sans',sans-serif]"
            >
              <span>{isLastSlide ? 'Mulai' : 'Lanjut'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};
