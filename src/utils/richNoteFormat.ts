import { NoteFontFamily, NoteFontSize, QuickNote, RichNoteSegment } from '../types';

export type NoteInkColorId = 'default' | 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo';
export type NoteHighlightColorId = 'none' | 'yellow' | 'emerald' | 'sky' | 'rose' | 'violet';

export interface NoteInkColorOption {
  id: NoteInkColorId;
  label: string;
  lightHex: string;
  darkHex: string;
  swatchClass: string;
}

export interface NoteHighlightColorOption {
  id: NoteHighlightColorId;
  label: string;
  lightBg: string;
  darkBg: string;
  swatchLight: string;
  swatchDark: string;
}

export const NOTE_INK_COLORS: NoteInkColorOption[] = [
  {
    id: 'default',
    label: 'Tanpa Warna',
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

export const NOTE_HIGHLIGHT_COLORS: NoteHighlightColorOption[] = [
  {
    id: 'none',
    label: 'Tanpa Sorotan',
    lightBg: 'transparent',
    darkBg: 'transparent',
    swatchLight: 'transparent',
    swatchDark: 'transparent',
  },
  {
    id: 'yellow',
    label: 'Kuning',
    lightBg: 'rgba(253, 224, 71, 0.5)',
    darkBg: 'rgba(250, 204, 21, 0.28)',
    swatchLight: '#FDE047',
    swatchDark: '#EAB308',
  },
  {
    id: 'emerald',
    label: 'Hijau',
    lightBg: 'rgba(110, 231, 183, 0.45)',
    darkBg: 'rgba(52, 211, 153, 0.24)',
    swatchLight: '#6EE7B7',
    swatchDark: '#10B981',
  },
  {
    id: 'sky',
    label: 'Biru',
    lightBg: 'rgba(125, 211, 252, 0.45)',
    darkBg: 'rgba(56, 189, 248, 0.24)',
    swatchLight: '#7DD3FC',
    swatchDark: '#0EA5E9',
  },
  {
    id: 'rose',
    label: 'Merah',
    lightBg: 'rgba(253, 164, 175, 0.45)',
    darkBg: 'rgba(251, 113, 133, 0.24)',
    swatchLight: '#FDA4AF',
    swatchDark: '#F43F5E',
  },
  {
    id: 'violet',
    label: 'Ungu',
    lightBg: 'rgba(196, 181, 253, 0.45)',
    darkBg: 'rgba(167, 139, 250, 0.26)',
    swatchLight: '#C4B5FD',
    swatchDark: '#8B5CF6',
  },
];

export const NOTE_FONT_FAMILIES: {
  id: NoteFontFamily;
  label: string;
  className: string;
  cssFamily: string;
}[] = [
  {
    id: 'sans',
    label: 'Sans',
    className: 'font-sans',
    cssFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  },
  {
    id: 'serif',
    label: 'Serif',
    className: 'font-serif',
    cssFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif",
  },
  {
    id: 'mono',
    label: 'Mono',
    className: 'font-mono',
    cssFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
];

export const NOTE_FONT_SIZES: {
  id: NoteFontSize;
  label: string;
  px: number;
  cardPx: number;
  editorClass: string;
  cardClass: string;
}[] = [
  { id: '12', label: '12', px: 12, cardPx: 11.5, editorClass: 'text-[12px] leading-[24px]', cardClass: 'text-[11.5px] leading-[24px]' },
  { id: '14', label: '14', px: 14, cardPx: 12.5, editorClass: 'text-[14px] leading-[26px]', cardClass: 'text-[12.5px] leading-[26px]' },
  { id: '16', label: '16', px: 16, cardPx: 13.5, editorClass: 'text-[16px] leading-[28px]', cardClass: 'text-[13.5px] leading-[28px]' },
  { id: '18', label: '18', px: 18, cardPx: 15, editorClass: 'text-[18px] leading-[30px]', cardClass: 'text-[15px] leading-[29px]' },
  { id: '20', label: '20', px: 20, cardPx: 16.5, editorClass: 'text-[20px] leading-[32px]', cardClass: 'text-[16.5px] leading-[30px]' },
  { id: '24', label: '24', px: 24, cardPx: 18, editorClass: 'text-[24px] leading-[36px]', cardClass: 'text-[18px] leading-[32px]' },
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

export function getFontSizePx(size?: NoteFontSize, mode: 'editor' | 'card' = 'editor'): number {
  const normalized = normalizeFontSize(size);
  const entry = NOTE_FONT_SIZES.find((s) => s.id === normalized) || NOTE_FONT_SIZES[2];
  return mode === 'editor' ? entry.px : entry.cardPx;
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

export function resolveHighlightColorId(rawBg?: string | null): NoteHighlightColorId | undefined {
  if (!rawBg) return undefined;
  const normalized = normalizeColorString(rawBg);
  if (normalized === 'none' || normalized === 'transparent' || normalized === 'rgba(0,0,0,0)') {
    return undefined;
  }

  for (const option of NOTE_HIGHLIGHT_COLORS) {
    if (option.id === 'none') continue;
    if (
      option.id === normalized ||
      normalizeColorString(option.lightBg) === normalized ||
      normalizeColorString(option.darkBg) === normalized
    ) {
      return option.id;
    }
  }
  return undefined;
}

export function resolveFontSizeId(rawSize?: string | null): NoteFontSize | undefined {
  if (!rawSize) return undefined;
  const cleaned = rawSize.trim().toLowerCase();
  if (LEGACY_SIZE_MAP[cleaned]) return LEGACY_SIZE_MAP[cleaned];
  const numeric = parseFloat(cleaned);
  if (!Number.isFinite(numeric)) return undefined;
  const exact = NOTE_FONT_SIZES.find((s) => s.px === Math.round(numeric));
  return exact?.id;
}

export function resolveFontFamilyId(rawFamily?: string | null): NoteFontFamily | undefined {
  if (!rawFamily) return undefined;
  const cleaned = rawFamily.trim().toLowerCase();
  if (cleaned === 'sans' || cleaned === 'serif' || cleaned === 'mono') return cleaned;
  if (cleaned.includes('mono') || cleaned.includes('jetbrains') || cleaned.includes('menlo') || cleaned.includes('consolas')) {
    return 'mono';
  }
  if (cleaned.includes('serif') || cleaned.includes('georgia') || cleaned.includes('times') || cleaned.includes('cambria')) {
    return 'serif';
  }
  if (cleaned.includes('jakarta') || cleaned.includes('system-ui') || cleaned.includes('sans-serif')) {
    return 'sans';
  }
  return undefined;
}

export function getFontFamilyCss(family?: NoteFontFamily): string | undefined {
  if (!family) return undefined;
  return NOTE_FONT_FAMILIES.find((f) => f.id === family)?.cssFamily;
}

export function getInkColorHex(colorId: string | undefined, isLight: boolean): string | undefined {
  if (!colorId || colorId === 'default') return undefined;
  const option = NOTE_INK_COLORS.find((c) => c.id === colorId);
  if (!option) return undefined;
  return isLight ? option.lightHex : option.darkHex;
}

export function getHighlightColorCss(
  highlightId: string | undefined,
  isLight: boolean
): string | undefined {
  if (!highlightId || highlightId === 'none') return undefined;
  const option = NOTE_HIGHLIGHT_COLORS.find((h) => h.id === highlightId);
  if (!option) return undefined;
  return isLight ? option.lightBg : option.darkBg;
}

export interface InheritedStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color?: NoteInkColorId;
  highlight?: NoteHighlightColorId;
  fontSize?: NoteFontSize;
  fontFamily?: NoteFontFamily;
}

export interface InlineStylePatch {
  color?: NoteInkColorId | null;
  highlight?: NoteHighlightColorId | null;
  fontSize?: NoteFontSize;
  fontFamily?: NoteFontFamily;
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE']);
const INLINE_STYLE_TAGS = new Set(['SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'FONT', 'MARK']);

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
  if (dataColor === 'default' || dataColor === 'none') {
    next.color = undefined;
  } else {
    const resolved = resolveInkColorId(dataColor || styleColor || attrColor);
    if (resolved) {
      next.color = resolved;
    } else if (
      styleColor &&
      (normalizeColorString(styleColor) === hexToRgbNormalized(NOTE_INK_COLORS[0].lightHex) ||
        normalizeColorString(styleColor) === hexToRgbNormalized(NOTE_INK_COLORS[0].darkHex))
    ) {
      next.color = undefined;
    }
  }

  const dataHighlight = el.getAttribute('data-highlight-color');
  const styleBg = el.style?.backgroundColor;
  if (dataHighlight === 'none') {
    next.highlight = undefined;
  } else {
    const resolvedHighlight = resolveHighlightColorId(dataHighlight || styleBg);
    if (resolvedHighlight) {
      next.highlight = resolvedHighlight;
    }
  }

  const dataFontSize = el.getAttribute('data-font-size');
  const styleFontSize = el.style?.fontSize;
  const resolvedSize = resolveFontSizeId(dataFontSize || styleFontSize);
  if (resolvedSize) {
    next.fontSize = resolvedSize;
  }

  const dataFontFamily = el.getAttribute('data-font-family');
  const styleFontFamily = el.style?.fontFamily;
  const resolvedFamily = resolveFontFamilyId(dataFontFamily || styleFontFamily);
  if (resolvedFamily) {
    next.fontFamily = resolvedFamily;
  }

  return next;
}

export function getEffectiveStyleAtNode(node: Node | null, rootEl: HTMLElement): InheritedStyle {
  const chain: HTMLElement[] = [];
  let curr: Node | null = node;
  while (curr && curr !== rootEl) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      chain.unshift(curr as HTMLElement);
    }
    curr = curr.parentNode;
  }
  let style: InheritedStyle = { bold: false, italic: false, underline: false };
  for (const el of chain) {
    style = extractElementStyle(el, style);
  }
  return style;
}

function createStyledSpan(style: InheritedStyle, text: string, isLight: boolean): HTMLSpanElement {
  const span = document.createElement('span');
  span.textContent = text;
  applyStyleAttributesToSpan(span, style, isLight);
  return span;
}

function applyStyleAttributesToSpan(
  span: HTMLSpanElement,
  style: InheritedStyle,
  isLight: boolean
): void {
  if (style.bold) span.style.fontWeight = '700';
  if (style.italic) span.style.fontStyle = 'italic';
  if (style.underline) span.style.textDecoration = 'underline';

  if (style.color) {
    const hex = getInkColorHex(style.color, isLight);
    if (hex) {
      span.style.color = hex;
      span.setAttribute('data-ink-color', style.color);
    }
  }

  if (style.highlight) {
    const bg = getHighlightColorCss(style.highlight, isLight);
    if (bg) {
      span.style.backgroundColor = bg;
      span.style.borderRadius = '3px';
      span.style.padding = '0 1px';
      span.setAttribute('data-highlight-color', style.highlight);
    }
  }

  if (style.fontSize) {
    const px = getFontSizePx(style.fontSize, 'editor');
    span.style.fontSize = `${px}px`;
    span.style.lineHeight = '1.5';
    span.setAttribute('data-font-size', style.fontSize);
  }

  if (style.fontFamily) {
    const css = getFontFamilyCss(style.fontFamily);
    if (css) {
      span.style.fontFamily = css;
      span.setAttribute('data-font-family', style.fontFamily);
    }
  }
}

function mergeStyleWithPatch(base: InheritedStyle, patch: InlineStylePatch): InheritedStyle {
  const next: InheritedStyle = { ...base };
  if (patch.color !== undefined) {
    next.color = patch.color && patch.color !== 'default' ? patch.color : undefined;
  }
  if (patch.highlight !== undefined) {
    next.highlight = patch.highlight && patch.highlight !== 'none' ? patch.highlight : undefined;
  }
  if (patch.fontSize !== undefined) {
    next.fontSize = patch.fontSize;
  }
  if (patch.fontFamily !== undefined) {
    next.fontFamily = patch.fontFamily;
  }
  return next;
}

function hasAnyInlineStyle(style: InheritedStyle): boolean {
  return Boolean(
    style.bold ||
      style.italic ||
      style.underline ||
      style.color ||
      style.highlight ||
      style.fontSize ||
      style.fontFamily
  );
}

/**
 * Splits inline ancestor elements around `targetNode` up to `blockBoundary` so that
 * `targetNode` ends up directly inside `blockBoundary`, cleanly preserving styles on
 * before/after siblings while allowing full removal/override of any style property.
 */
function isolateNodeToBlockLevel(targetNode: Node, blockBoundary: HTMLElement): Node {
  let curr: Node = targetNode;
  while (curr.parentNode && curr.parentNode !== blockBoundary) {
    const parent = curr.parentNode as HTMLElement;
    if (parent.nodeType !== Node.ELEMENT_NODE || !INLINE_STYLE_TAGS.has(parent.tagName.toUpperCase())) {
      break;
    }

    const beforeNodes: Node[] = [];
    const afterNodes: Node[] = [];
    let seen = false;
    for (const child of Array.from(parent.childNodes)) {
      if (child === curr) {
        seen = true;
      } else if (!seen) {
        beforeNodes.push(child);
      } else {
        afterNodes.push(child);
      }
    }

    const grandParent = parent.parentNode;
    if (!grandParent) break;

    if (beforeNodes.length > 0) {
      const beforeClone = parent.cloneNode(false) as HTMLElement;
      beforeNodes.forEach((n) => beforeClone.appendChild(n));
      grandParent.insertBefore(beforeClone, parent);
    }

    grandParent.insertBefore(curr, parent);

    if (afterNodes.length > 0) {
      const afterClone = parent.cloneNode(false) as HTMLElement;
      afterNodes.forEach((n) => afterClone.appendChild(n));
      grandParent.insertBefore(afterClone, parent);
    }

    grandParent.removeChild(parent);
  }
  return curr;
}

function getBlockBoundary(node: Node, editorEl: HTMLElement): HTMLElement {
  let curr: Node | null = node.parentNode;
  while (curr && curr !== editorEl) {
    if (curr.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has((curr as HTMLElement).tagName.toUpperCase())) {
      return curr as HTMLElement;
    }
    curr = curr.parentNode;
  }
  return editorEl;
}

/**
 * Applies partial inline formatting (font size, text color, highlight, or resetting color)
 * precisely to the given Range (or inserts a typing span at the collapsed caret).
 * Works across partial words, nested tags, and multi-line blocks without throwing.
 */
export function applyInlinePatchToSelection(
  editorEl: HTMLElement,
  range: Range,
  patch: InlineStylePatch,
  isLight: boolean
): Range | null {
  if (!editorEl.contains(range.commonAncestorContainer)) {
    return null;
  }

  // Case 1: Collapsed cursor -> reuse empty caret span if present, else insert a zero-width-space typing span
  if (range.collapsed) {
    const caretBaseStyle = getEffectiveStyleAtNode(range.startContainer, editorEl);
    const nextStyle = mergeStyleWithPatch(caretBaseStyle, patch);

    // If the cursor is sitting inside an empty ZWSP typing span (e.g., user changed font family then size before typing),
    // update that span in place so newly typed text gets all combined settings cleanly.
    const existingEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as HTMLElement)
        : range.startContainer.parentElement;
    if (
      existingEl &&
      existingEl !== editorEl &&
      existingEl.getAttribute('data-zwsp-caret') === '1' &&
      existingEl.textContent === '\u200B'
    ) {
      existingEl.removeAttribute('style');
      existingEl.removeAttribute('data-ink-color');
      existingEl.removeAttribute('data-highlight-color');
      existingEl.removeAttribute('data-font-size');
      existingEl.removeAttribute('data-font-family');
      applyStyleAttributesToSpan(existingEl as HTMLSpanElement, nextStyle, isLight);
      const nextRange = document.createRange();
      const firstText = existingEl.firstChild || existingEl;
      nextRange.setStart(firstText, firstText.textContent?.length || 1);
      nextRange.collapse(true);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
      return nextRange;
    }

    // Split text node if cursor sits inside one
    let anchorMarker: Text;
    if (range.startContainer.nodeType === Node.TEXT_NODE) {
      const textNode = range.startContainer as Text;
      const offset = range.startOffset;
      if (offset === 0) {
        anchorMarker = document.createTextNode('\u200B');
        textNode.parentNode?.insertBefore(anchorMarker, textNode);
      } else if (offset >= textNode.length) {
        anchorMarker = document.createTextNode('\u200B');
        textNode.parentNode?.insertBefore(anchorMarker, textNode.nextSibling);
      } else {
        const afterNode = textNode.splitText(offset);
        anchorMarker = document.createTextNode('\u200B');
        afterNode.parentNode?.insertBefore(anchorMarker, afterNode);
      }
    } else {
      anchorMarker = document.createTextNode('\u200B');
      range.insertNode(anchorMarker);
    }

    const blockEl = getBlockBoundary(anchorMarker, editorEl);
    isolateNodeToBlockLevel(anchorMarker, blockEl);

    let focusNode: Node = anchorMarker;
    if (hasAnyInlineStyle(nextStyle)) {
      const span = document.createElement('span');
      span.setAttribute('data-zwsp-caret', '1');
      applyStyleAttributesToSpan(span, nextStyle, isLight);
      anchorMarker.parentNode?.insertBefore(span, anchorMarker);
      span.appendChild(anchorMarker);
      focusNode = anchorMarker;
    }

    const nextRange = document.createRange();
    nextRange.setStart(focusNode, focusNode.textContent?.length || 1);
    nextRange.collapse(true);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    return nextRange;
  }

  // Case 2: Non-collapsed text selection across 1 or more nodes/lines
  const intersectingNodes: Text[] = [];
  const walker = document.createTreeWalker(editorEl, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (range.intersectsNode(node)) {
      const t = node as Text;
      if (t.length > 0) {
        intersectingNodes.push(t);
      }
    }
    node = walker.nextNode();
  }

  if (intersectingNodes.length === 0) return null;

  const startContainer = range.startContainer;
  const startOffset = range.startOffset;
  const endContainer = range.endContainer;
  const endOffset = range.endOffset;

  const sliceTargets: { node: Text; style: InheritedStyle }[] = [];

  for (const t of intersectingNodes) {
    const sOffset = t === startContainer ? startOffset : 0;
    const eOffset = t === endContainer ? endOffset : t.length;
    if (sOffset >= eOffset) continue;

    // Split end first so startOffset stays valid
    let targetTextNode = t;
    if (eOffset < targetTextNode.length) {
      targetTextNode.splitText(eOffset);
    }
    if (sOffset > 0) {
      targetTextNode = targetTextNode.splitText(sOffset);
    }

    const cleanCheck = targetTextNode.textContent?.replace(/\u200B/g, '') || '';
    if (!cleanCheck && !targetTextNode.textContent) continue;

    const currentStyle = getEffectiveStyleAtNode(targetTextNode, editorEl);
    sliceTargets.push({
      node: targetTextNode,
      style: mergeStyleWithPatch(currentStyle, patch),
    });
  }

  if (sliceTargets.length === 0) return null;

  const resultingNodes: Node[] = [];

  for (const item of sliceTargets) {
    const blockEl = getBlockBoundary(item.node, editorEl);
    const isolated = isolateNodeToBlockLevel(item.node, blockEl);

    if (hasAnyInlineStyle(item.style)) {
      const span = document.createElement('span');
      applyStyleAttributesToSpan(span, item.style, isLight);
      isolated.parentNode?.insertBefore(span, isolated);
      span.appendChild(isolated);
    }
    resultingNodes.push(isolated);
  }

  const first = resultingNodes[0];
  const last = resultingNodes[resultingNodes.length - 1];
  const nextRange = document.createRange();
  nextRange.setStart(first, 0);
  nextRange.setEnd(last, last.textContent?.length || 0);

  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }
  return nextRange;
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
      prev.color === seg.color &&
      prev.highlight === seg.highlight &&
      prev.fontSize === seg.fontSize &&
      prev.fontFamily === seg.fontFamily
    ) {
      prev.text += seg.text;
    } else {
      const cleanSeg: RichNoteSegment = { text: seg.text };
      if (seg.bold) cleanSeg.bold = true;
      if (seg.italic) cleanSeg.italic = true;
      if (seg.underline) cleanSeg.underline = true;
      if (seg.color) cleanSeg.color = seg.color;
      if (seg.highlight) cleanSeg.highlight = seg.highlight;
      if (seg.fontSize) cleanSeg.fontSize = seg.fontSize;
      if (seg.fontFamily) cleanSeg.fontFamily = seg.fontFamily;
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
    const cleaned = text.replace(/\u200B/g, '').replace(/\u00A0/g, ' ');
    if (!cleaned) return;
    const parts = cleaned.split(/\r?\n/);
    parts.forEach((part, idx) => {
      if (idx > 0) pushNewLine();
      if (part.length > 0) {
        const seg: RichNoteSegment = { text: part };
        if (style.bold) seg.bold = true;
        if (style.italic) seg.italic = true;
        if (style.underline) seg.underline = true;
        if (style.color) seg.color = style.color;
        if (style.highlight) seg.highlight = style.highlight;
        if (style.fontSize) seg.fontSize = style.fontSize;
        if (style.fontFamily) seg.fontFamily = style.fontFamily;
        lines[lines.length - 1].push(seg);
      }
    });
  };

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
        const style: InheritedStyle = {
          bold: Boolean(seg.bold),
          italic: Boolean(seg.italic),
          underline: Boolean(seg.underline),
          color: resolveInkColorId(seg.color),
          highlight: resolveHighlightColorId(seg.highlight),
          fontSize: resolveFontSizeId(seg.fontSize),
          fontFamily: resolveFontFamilyId(seg.fontFamily),
        };
        if (hasAnyInlineStyle(style)) {
          lineDiv.appendChild(createStyledSpan(style, seg.text, isLight));
        } else {
          lineDiv.appendChild(document.createTextNode(seg.text));
        }
      });
    }

    if (lineIdx === 0 && lines.length === 1 && line.length === 0) {
      return;
    }
    rootEl.appendChild(lineDiv);
  });
}
