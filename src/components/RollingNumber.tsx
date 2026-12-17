import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { formatCurrency } from '../utils/formatters';

const REEL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

type RollDirection = 'up' | 'down' | 'none';

interface RollingDigitProps {
  digit: number;
  direction: RollDirection;
  changeSeq: number;
  placeIndex: number;
  reducedMotion: boolean;
  shouldMountRoll: boolean;
  mountSign: 1 | -1 | 0;
}

const RollingDigit: React.FC<RollingDigitProps> = ({
  digit,
  direction,
  changeSeq,
  placeIndex,
  reducedMotion,
  shouldMountRoll,
  mountSign,
}) => {
  const isMountRollActive = shouldMountRoll && changeSeq === 0 && mountSign !== 0 && !reducedMotion;
  const initialStart = isMountRollActive
    ? mountSign > 0
      ? 0
      : 10
    : changeSeq > 0 && direction === 'up' && !reducedMotion && digit > 0
    ? 0
    : digit;

  const rowMv = useMotionValue<number>(initialStart);
  const y = useTransform(rowMv, (val) => `${-val * 5}%`);

  const hasCompletedTargetRef = useRef<boolean>(
    !isMountRollActive && !(changeSeq > 0 && direction === 'up' && !reducedMotion && digit > 0)
  );
  const prevDigitRef = useRef<number>(initialStart);
  const prevSeqRef = useRef<number>(changeSeq === 0 && !isMountRollActive ? 0 : -1);

  useEffect(() => {
    if (reducedMotion) {
      rowMv.set(digit);
      prevDigitRef.current = digit;
      prevSeqRef.current = changeSeq;
      hasCompletedTargetRef.current = true;
      return;
    }

    // Mount roll-from-zero animation
    if (changeSeq === 0) {
      if (!isMountRollActive) {
        rowMv.set(digit);
        prevDigitRef.current = digit;
        prevSeqRef.current = 0;
        hasCompletedTargetRef.current = true;
        return;
      }

      if (hasCompletedTargetRef.current && prevDigitRef.current === digit && prevSeqRef.current === 0) {
        return;
      }

      const startPos = mountSign > 0 ? 0 : 10;
      const targetRow = mountSign > 0 ? 10 + digit : digit;
      rowMv.set(startPos);
      prevDigitRef.current = digit;
      prevSeqRef.current = 0;
      hasCompletedTargetRef.current = false;

      const delaySec = Math.min(placeIndex, 6) * 0.024;
      const distance = Math.abs(targetRow - startPos);
      const durationSec = Math.min(0.86, 0.5 + distance * 0.018);
      let isCancelled = false;

      const controls = animate(rowMv, targetRow, {
        duration: durationSec,
        delay: delaySec,
        ease: [0.22, 1, 0.36, 1],
        onComplete: () => {
          if (!isCancelled) {
            hasCompletedTargetRef.current = true;
            rowMv.set(digit);
          }
        },
      });

      return () => {
        isCancelled = true;
        controls.stop();
      };
    }

    if (direction === 'none') {
      rowMv.set(digit);
      prevDigitRef.current = digit;
      prevSeqRef.current = changeSeq;
      hasCompletedTargetRef.current = true;
      return;
    }

    if (
      hasCompletedTargetRef.current &&
      prevDigitRef.current === digit &&
      prevSeqRef.current === changeSeq
    ) {
      return;
    }

    const rawCur = rowMv.get();
    const curNorm = ((rawCur % 10) + 10) % 10;

    if (
      hasCompletedTargetRef.current &&
      prevDigitRef.current === digit &&
      Math.abs(curNorm - digit) < 0.001
    ) {
      prevSeqRef.current = changeSeq;
      return;
    }

    prevDigitRef.current = digit;
    prevSeqRef.current = changeSeq;
    hasCompletedTargetRef.current = false;

    let targetRow = digit;

    if (direction === 'up') {
      rowMv.set(curNorm);
      targetRow = digit >= curNorm - 0.001 ? digit : 10 + digit;
    } else if (direction === 'down') {
      if (digit <= curNorm + 0.001) {
        rowMv.set(curNorm);
        targetRow = digit;
      } else {
        rowMv.set(10 + curNorm);
        targetRow = digit;
      }
    }

    const delaySec = Math.min(placeIndex, 6) * 0.018;
    const distance = Math.abs(targetRow - rowMv.get());
    const durationSec = Math.min(0.62, 0.36 + distance * 0.032);
    let isCancelled = false;

    const controls = animate(rowMv, targetRow, {
      duration: durationSec,
      delay: delaySec,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        if (!isCancelled) {
          hasCompletedTargetRef.current = true;
          rowMv.set(digit);
        }
      },
    });

    return () => {
      isCancelled = true;
      controls.stop();
    };
  }, [
    digit,
    direction,
    changeSeq,
    placeIndex,
    reducedMotion,
    isMountRollActive,
    mountSign,
    rowMv,
  ]);

  if (reducedMotion) {
    return <span className="inline-block tabular-nums">{digit}</span>;
  }

  return (
    <span
      aria-hidden="true"
      className="relative inline-block overflow-hidden h-[1.18em] leading-[1.18em] align-middle tabular-nums select-none"
    >
      <span className="invisible pointer-events-none select-none">0</span>
      <motion.span
        className="absolute left-0 top-0 w-full flex flex-col items-center will-change-transform"
        style={{ y }}
      >
        {REEL_DIGITS.map((d, idx) => (
          <span
            key={idx}
            className="h-[1.18em] leading-[1.18em] flex items-center justify-center shrink-0"
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
};

interface ParsedToken {
  key: string;
  type: 'digit' | 'sep';
  char: string;
  placeIndex?: number;
}

function splitFormattedNumber(formatted: string): {
  leadingText: string;
  trailingText: string;
  tokens: ParsedToken[];
} {
  const firstDigitIdx = formatted.search(/\d/);
  if (firstDigitIdx === -1) {
    return { leadingText: formatted, trailingText: '', tokens: [] };
  }

  let lastDigitIdx = firstDigitIdx;
  for (let i = formatted.length - 1; i >= firstDigitIdx; i--) {
    if (/\d/.test(formatted[i])) {
      lastDigitIdx = i;
      break;
    }
  }

  const leadingText = formatted.slice(0, firstDigitIdx);
  const numericCore = formatted.slice(firstDigitIdx, lastDigitIdx + 1);
  const trailingText = formatted.slice(lastDigitIdx + 1);

  const tokens: ParsedToken[] = [];
  let digitCountFromRight = 0;
  let sepCountFromRight = 0;

  for (let i = numericCore.length - 1; i >= 0; i--) {
    const ch = numericCore[i];
    if (/\d/.test(ch)) {
      const placeIndex = digitCountFromRight;
      tokens.unshift({
        key: `d-${placeIndex}`,
        type: 'digit',
        char: ch,
        placeIndex,
      });
      digitCountFromRight += 1;
    } else {
      const sepIndex = sepCountFromRight;
      tokens.unshift({
        key: `s-${sepIndex}-${ch}`,
        type: 'sep',
        char: ch,
      });
      sepCountFromRight += 1;
    }
  }

  return { leadingText, trailingText, tokens };
}

export interface RollingNumberProps {
  value: number;
  formatValue?: (val: number) => string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  rollFromZeroOnMount?: boolean;
}

export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  formatValue,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  rollFromZeroOnMount = true,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const safeValue = Number.isFinite(value) ? value : 0;

  const initialMountSignRef = useRef<1 | -1 | 0>(
    safeValue > 0 ? 1 : safeValue < 0 ? -1 : 0
  );
  const prevCommittedRef = useRef<number>(safeValue);
  const lastChangeRef = useRef<{
    seq: number;
    dir: RollDirection;
    forValue: number;
  }>({
    seq: 0,
    dir: 'none',
    forValue: safeValue,
  });

  if (safeValue !== lastChangeRef.current.forValue) {
    const dir: RollDirection =
      safeValue > prevCommittedRef.current
        ? 'up'
        : safeValue < prevCommittedRef.current
        ? 'down'
        : 'none';
    lastChangeRef.current = {
      seq: lastChangeRef.current.seq + (dir === 'none' ? 0 : 1),
      dir,
      forValue: safeValue,
    };
  }

  useEffect(() => {
    prevCommittedRef.current = safeValue;
  }, [safeValue]);

  const formattedCore = useMemo(() => {
    if (formatValue) return formatValue(safeValue);
    if (decimals > 0) {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(safeValue);
    }
    return new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0,
    }).format(Math.round(safeValue));
  }, [safeValue, formatValue, decimals]);

  const fullLabel = `${prefix}${formattedCore}${suffix}`;

  const { leadingText, trailingText, tokens } = useMemo(
    () => splitFormattedNumber(formattedCore),
    [formattedCore]
  );

  const { seq, dir } = lastChangeRef.current;

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap tabular-nums ${className}`}
      aria-label={fullLabel}
    >
      <span className="sr-only">{fullLabel}</span>
      {prefix && (
        <span aria-hidden="true" className="whitespace-pre leading-[1.18em]">
          {prefix}
        </span>
      )}
      {leadingText && (
        <span aria-hidden="true" className="whitespace-pre leading-[1.18em]">
          {leadingText}
        </span>
      )}
      {tokens.map((token) =>
        token.type === 'digit' ? (
          <RollingDigit
            key={token.key}
            digit={Number(token.char)}
            direction={dir}
            changeSeq={seq}
            placeIndex={token.placeIndex ?? 0}
            reducedMotion={prefersReducedMotion}
            shouldMountRoll={rollFromZeroOnMount}
            mountSign={initialMountSignRef.current}
          />
        ) : (
          <span
            key={token.key}
            aria-hidden="true"
            className="inline-block leading-[1.18em] whitespace-pre select-none"
          >
            {token.char}
          </span>
        )
      )}
      {trailingText && (
        <span aria-hidden="true" className="whitespace-pre leading-[1.18em]">
          {trailingText}
        </span>
      )}
      {suffix && (
        <span aria-hidden="true" className="whitespace-pre leading-[1.18em]">
          {suffix}
        </span>
      )}
    </span>
  );
};

export interface RollingCurrencyProps {
  value: number;
  currencySymbol?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
  rollFromZeroOnMount?: boolean;
}

export const RollingCurrency: React.FC<RollingCurrencyProps> = ({
  value,
  currencySymbol = 'Rp',
  prefix = '',
  suffix = '',
  className = '',
  rollFromZeroOnMount = true,
}) => {
  const formatFn = useCallback(
    (val: number) => formatCurrency(val, currencySymbol),
    [currencySymbol]
  );

  return (
    <RollingNumber
      value={value}
      formatValue={formatFn}
      prefix={prefix}
      suffix={suffix}
      className={className}
      rollFromZeroOnMount={rollFromZeroOnMount}
    />
  );
};
