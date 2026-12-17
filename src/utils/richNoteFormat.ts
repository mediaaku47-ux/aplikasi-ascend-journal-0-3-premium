import { NoteFontFamily, NoteFontSize, QuickNote, RichNoteSegment } from '../types';

export type NoteInkColorId = 'default' | 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo';

export interface NoteInkColorOption {
  id: NoteInkColorId;
  label: string;
  lightHex: string;
  darkHex: string;
  swatchClass: string;
}

export const NOTE_INK_COLORS: NoteInkColorOption[] = [
  {
    id: 'default',
    label: 'Bawaan',
    lightHex: '#1E293B',
    darkHex: '#E2E8F0',
    swatchClass: 'bg-slate-700 dark:bg-slate-200',
  },
  {
    id: 'sky',
    label: 'Biru',
    lightHex: '#0369A1',
    darkHex: '#38BDF8',
    swatchClass: 'bg-sky-600',
  },
  {
    id: 'emerald',
    label: 'Hijau',
    lightHex: '#047857',
    darkHex: '#34D399',
    swatchClass: 'bg-emerald-600',
  },
  {
    id: 'amber',
    label: 'Emas',
    lightHex: '#B45309',
    darkHex: '#FBBF24',
    swatchClass: 'bg-amber-600',
  },
  {
    id: 'rose',
    label: 'Merah',
    lightHex: '#BE123C',
    darkHex: '#FB7185',
    swatchClass: 'bg-rose-600',
  },
  {
    id: 'indigo',
    label: 'Ungu',
    lightHex: '#4338CA',
    darkHex: '#A78BFA',
    swatchClass: 'bg-indigo-600',
  },
];

export const NOTE_FONT_FAMILIES: { id: NoteFontFamily; label: string; className: string }[] = [
  { id: 'sans', label: 'Sans', className: 'font-sans' },
  { id: 'serif', label: 'Serif', className: 'font-serif' },
  { id: 'mono', label: 'Mono', className: 'font-mono' },
];

export const NOTE_FONT_SIZES: {
  id: NoteFontSize;
  label: string;
  editorClass: string;
  cardClass: string;
}[] = [
  { id: '12', label: '12', editorClass: 'text-[12px] leading-[24px]', cardClass: 'text-[11.5px] leading-[24px]' },
  { id: '14', label: '14', editorClass: 'text-[14px] leading-[26px]', cardClass: 'text-[12.5px] leading-[26px]' },
  { id: '16', label: '16', editorClass: 'text-[16px] leading-[28px]', cardClass: 'text-[13.5px] leading-[28px]' },
  { id: '18', label: '18', editorClass: 'text-[18px] leading-[30px]', cardClass: 'text-[15px] leading-[29px]' },
  { id: '20', label: '20', editorClass: 'text-[20px] leading-[32px]', cardClass: 'text-[16.5px] leading-[30px]' },
  { id: '24', label: '24', editorClass: 'text-[24px] leading-[36px]', cardClass: 'text-[18px] leading-[32px]' },
];

const LEGACY_SIZE_MAP: Record<string, NoteFontSize> = {
  sm: '14',
  base: '16',
  lg: '18',
};

export function normalizeFontSize(size?: NoteFontSize): NoteFontSize {
  if (!size) return '16';
  return LEGACY_SIZE_MAP[size] || size;
}

export function getFontFamilyClass(family?: NoteFontFamily): string {
  return NOTE_FONT_FAMILIES.find((f) => f.id === family)?.className || 'font-sans';
}

export function getFontSizeClass(size?: NoteFontSize, mode: 'editor' | 'card' = 'card'): string {
  const normalized = normalizeFontSize(size);
  const entry = NOTE_FONT_SIZES.find((s) => s.id === normalized) || NOTE_FONT_SIZES[2];
  return mode === 'editor' ? entry.editorClass : entry.cardClass;
}

function normalizeColorString(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

function hexToRgbNormalized(hex: string): string {
  const clean = hex.replace('#', '').toLowerCase();
  if (clean.length !== 6) return '';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgb(${r},${g},${b})`;
}

export function resolveInkColorId(rawColor?: string | null): NoteInkColorId | undefined {
  if (!rawColor) return undefined;
  const normalized = normalizeColorString(rawColor);

  for (const option of NOTE_INK_COLORS) {
    if (option.id === normalized) {
      return option.id === 'default' ? undefined : option.id;
    }
    const lightHexNorm = option.lightHex.toLowerCase();
    const darkHexNorm = option.darkHex.toLowerCase();
    if (
      normalized === lightHexNorm ||
      normalized === darkHexNorm ||
      normalized === hexToRgbNormalized(lightHexNorm) ||
      normalized === hexToRgbNormalized(darkHexNorm)
    ) {
      return option.id === 'default' ? undefined : option.id;
    }
  }
  return undefined;
}

export function getInkColorHex(colorId: string | undefined, isLight: boolean): string | undefined {
  if (!colorId || colorId === 'default') return undefined;
  const option = NOTE_INK_COLORS.find((c) => c.id === colorId);
  if (!option) return undefined;
  return isLight ? option.lightHex : option.darkHex;
}

interface InheritedStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color?: NoteInkColorId;
}

function extractElementStyle(el: HTMLElement, parentStyle: InheritedStyle): InheritedStyle {
  const next: InheritedStyle = { ...parentStyle };
  const tag = el.tagName.toUpperCase();

  if (tag === 'B' || tag === 'STRONG') {
    next.bold = true;
  }
  if (tag === 'I' || tag === 'EM') {
    next.italic = true;
  }
  if (tag === 'U') {
    next.underline = true;
  }

  const fontWeight = el.style?.fontWeight;
  if (fontWeight) {
    if (fontWeight === 'bold' || parseInt(fontWeight, 10) >= 600) {
      next.bold = true;
    } else if (fontWeight === 'normal' || fontWeight === '400') {
      next.bold = false;
    }
  }

  if (el.style?.fontStyle === 'italic') {
    next.italic = true;
  } else if (el.style?.fontStyle === 'normal') {
    next.italic = false;
  }

  const textDecoration = el.style?.textDecorationLine || el.style?.textDecoration || '';
  if (textDecoration.includes('underline')) {
    next.underline = true;
  } else if (textDecoration === 'none') {
    next.underline = false;
  }

  const dataColor = el.getAttribute('data-ink-color');
  const attrColor = el.getAttribute('color');
  const styleColor = el.style?.color;
  const resolved = resolveInkColorId(dataColor || styleColor || attrColor);
  if (resolved) {
    next.color = resolved;
  } else if (
    dataColor === 'default' ||
    (styleColor &&
      (normalizeColorString(styleColor) === hexToRgbNormalized(NOTE_INK_COLORS[0].lightHex) ||
        normalizeColorString(styleColor) === hexToRgbNormalized(NOTE_INK_COLORS[0].darkHex)))
  ) {
    next.color = undefined;
  }

  return next;
}

function mergeLineSegments(segments: RichNoteSegment[]): RichNoteSegment[] {
  const merged: RichNoteSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(seg.bold) &&
      Boolean(prev.italic) === Boolean(seg.italic) &&
      Boolean(prev.underline) === Boolean(seg.underline) &&
      prev.color === seg.color
    ) {
      prev.text += seg.text;
    } else {
      const cleanSeg: RichNoteSegment = { text: seg.text };
      if (seg.bold) cleanSeg.bold = true;
      if (seg.italic) cleanSeg.italic = true;
      if (seg.underline) cleanSeg.underline = true;
      if (seg.color) cleanSeg.color = seg.color;
      merged.push(cleanSeg);
    }
  }
  return merged;
}

export function parseEditorDomToRichLines(rootEl: HTMLElement): {
  plainText: string;
  richLines: RichNoteSegment[][];
} {
  const lines: RichNoteSegment[][] = [[]];

  const pushNewLine = () => {
    lines.push([]);
  };

  const pushText = (text: string, style: InheritedStyle) => {
    if (!text) return;
    const cleaned = text.replace(/\u00A0/g, ' ');
    const parts = cleaned.split(/\r?\n/);
    parts.forEach((part, idx) => {
      if (idx > 0) pushNewLine();
      if (part.length > 0) {
        const seg: RichNoteSegment = { text: part };
        if (style.bold) seg.bold = true;
        if (style.italic) seg.italic = true;
        if (style.underline) seg.underline = true;
        if (style.color) seg.color = style.color;
        lines[lines.length - 1].push(seg);
      }
    });
  };

  const BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE']);

  const walk = (node: Node, style: InheritedStyle) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent || '', style);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === 'BR') {
      pushNewLine();
      return;
    }

    const nextStyle = extractElementStyle(el, style);
    const isBlock = BLOCK_TAGS.has(tag);

    if (isBlock && lines[lines.length - 1].length > 0) {
      pushNewLine();
    }

    const childNodes = Array.from(el.childNodes);
    // Avoid double blank line when a block only contains a single <br>
    if (
      isBlock &&
      childNodes.length === 1 &&
      childNodes[0].nodeType === Node.ELEMENT_NODE &&
      (childNodes[0] as HTMLElement).tagName.toUpperCase() === 'BR'
    ) {
      if (lines[lines.length - 1].length > 0) {
        pushNewLine();
      }
      return;
    }

    for (const child of childNodes) {
      walk(child, nextStyle);
    }

    if (isBlock && lines[lines.length - 1].length > 0) {
      // Next sibling block or text starts on a new line naturally on entry,
      // but if trailing non-block inline text follows a block, break here.
      const nextSibling = el.nextSibling;
      if (
        nextSibling &&
        (nextSibling.nodeType === Node.TEXT_NODE ||
          (nextSibling.nodeType === Node.ELEMENT_NODE &&
            !BLOCK_TAGS.has((nextSibling as HTMLElement).tagName.toUpperCase())))
      ) {
        pushNewLine();
      }
    }
  };

  const baseStyle: InheritedStyle = { bold: false, italic: false, underline: false };
  for (const child of Array.from(rootEl.childNodes)) {
    walk(child, baseStyle);
  }

  // Trim leading/trailing completely empty lines while keeping inner blank lines
  while (lines.length > 1 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }

  const normalizedLines = lines.map(mergeLineSegments);
  const plainText = normalizedLines
    .map((line) => line.map((seg) => seg.text).join(''))
    .join('\n')
    .trimEnd();

  return {
    plainText,
    richLines: normalizedLines,
  };
}

export function populateEditorFromNote(
  rootEl: HTMLElement,
  note: QuickNote | null,
  isLight: boolean
): void {
  // Clear safely without raw HTML injection
  rootEl.replaceChildren();

  if (!note) return;

  const lines: RichNoteSegment[][] =
    note.richContent && note.richContent.length > 0
      ? note.richContent
      : (note.text || '').split('\n').map((lineText) => (lineText ? [{ text: lineText }] : []));

  lines.forEach((line, lineIdx) => {
    const lineDiv = document.createElement('div');
    if (line.length === 0) {
      lineDiv.appendChild(document.createElement('br'));
    } else {
      line.forEach((seg) => {
        const span = document.createElement('span');
        span.textContent = seg.text;
        if (seg.bold) span.style.fontWeight = '700';
        if (seg.italic) span.style.fontStyle = 'italic';
        if (seg.underline) span.style.textDecoration = 'underline';
        if (seg.color) {
          const hex = getInkColorHex(seg.color, isLight);
          if (hex) {
            span.style.color = hex;
            span.setAttribute('data-ink-color', seg.color);
          }
        }
        lineDiv.appendChild(span);
      });
    }

    // Only wrap subsequent lines or non-empty single lines cleanly
    if (lineIdx === 0 && lines.length === 1 && line.length === 0) {
      return;
    }
    rootEl.appendChild(lineDiv);
  });
}
