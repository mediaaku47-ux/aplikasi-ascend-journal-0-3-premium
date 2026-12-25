import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { NoteFontFamily, NoteFontSize, QuickNote, RichNoteSegment, UserProfile } from '../../types';
import {
  StickyNote,
  Plus,
  Calendar,
  Clock,
  Search,
  Copy,
  Check,
  Trash2,
  Tag,
  Mic,
  X,
  Pencil,
  Feather,
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  Type,
  Palette,
  ChevronDown,
  MoreVertical,
  Ban,
  RotateCcw,
} from 'lucide-react';
import { triggerConfetti } from '../../utils/confetti';
import { getRealToday, MONTH_NAMES_ID } from '../../utils/dateUtils';
import { VoiceNoteRecorderModal } from '../VoiceNoteRecorderModal';
import { VoiceNotePlayer } from '../VoiceNotePlayer';
import { primeMicrophoneStream } from '../../utils/voiceRecorder';
import { HeaderCurveOverlay, UnifiedPageHeader } from '../HeaderCurveOverlay';
import {
  NOTE_FONT_FAMILIES,
  NOTE_FONT_SIZES,
  NOTE_HIGHLIGHT_COLORS,
  NOTE_INK_COLORS,
  NoteHighlightColorId,
  NoteInkColorId,
  applyInlinePatchToSelection,
  getEffectiveStyleAtNode,
  getFontFamilyClass,
  getFontSizeClass,
  getFontSizePx,
  getHighlightColorCss,
  getInkColorHex,
  normalizeFontSize,
  parseEditorDomToRichLines,
  populateEditorFromNote,
} from '../../utils/richNoteFormat';

interface NotesViewProps {
  notes: QuickNote[];
  userProfile: UserProfile;
  onSaveNote: (note: QuickNote) => void;
  onDeleteNote: (id: string) => void;
  onSheetOpenChange?: (isOpen: boolean) => void;
  theme?: 'dark' | 'light';
}

const CATEGORY_TAGS = [
  'Semua',
  'Umum',
  'Refleksi',
  'Pekerjaan',
  'Ide Kreatif',
  'Pribadi',
  'Belajar',
  'Penting',
];

interface PaperCategoryTheme {
  accentBar: string;
  lightCard: string;
  darkCard: string;
  lightBadge: string;
  darkBadge: string;
  lightCorner: string;
  darkCorner: string;
}

const CATEGORY_PAPER_STYLES: Record<string, PaperCategoryTheme> = {
  Umum: {
    accentBar: 'bg-teal-500',
    lightCard: 'bg-[#E9FAF5] border-[#BBE9DB] hover:border-[#8FDAC4]',
    darkCard: 'bg-[#10222E] border-teal-500/25 hover:border-teal-400/50',
    lightBadge: 'bg-white/75 text-teal-900 border-teal-200/80',
    darkBadge: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    lightCorner: 'from-teal-50/60',
    darkCorner: 'from-teal-500/10',
  },
  Refleksi: {
    accentBar: 'bg-indigo-500',
    lightCard: 'bg-[#EEF1FF] border-[#CCD4FB] hover:border-[#ABB7FA]',
    darkCard: 'bg-[#151C36] border-indigo-500/25 hover:border-indigo-400/50',
    lightBadge: 'bg-white/75 text-indigo-900 border-indigo-200/80',
    darkBadge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    lightCorner: 'from-indigo-50/60',
    darkCorner: 'from-indigo-500/10',
  },
  Pekerjaan: {
    accentBar: 'bg-sky-500',
    lightCard: 'bg-[#E6F4FE] border-[#BCDEF9] hover:border-[#8ECAFA]',
    darkCard: 'bg-[#112036] border-sky-500/25 hover:border-sky-400/50',
    lightBadge: 'bg-white/75 text-sky-900 border-sky-200/80',
    darkBadge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    lightCorner: 'from-sky-50/60',
    darkCorner: 'from-sky-500/10',
  },
  'Ide Kreatif': {
    accentBar: 'bg-amber-500',
    lightCard: 'bg-[#FEF7DE] border-[#F6E19E] hover:border-[#ECCD6C]',
    darkCard: 'bg-[#211E17] border-amber-500/25 hover:border-amber-400/50',
    lightBadge: 'bg-white/75 text-amber-900 border-amber-200/80',
    darkBadge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    lightCorner: 'from-amber-50/60',
    darkCorner: 'from-amber-500/10',
  },
  Pribadi: {
    accentBar: 'bg-rose-400',
    lightCard: 'bg-[#FFEBF0] border-[#F8C7D3] hover:border-[#F2A4B7]',
    darkCard: 'bg-[#231628] border-rose-500/25 hover:border-rose-400/50',
    lightBadge: 'bg-white/75 text-rose-900 border-rose-200/80',
    darkBadge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    lightCorner: 'from-rose-50/60',
    darkCorner: 'from-rose-500/10',
  },
  Belajar: {
    accentBar: 'bg-emerald-500',
    lightCard: 'bg-[#E8FAEE] border-[#BAE8CD] hover:border-[#8FDCAF]',
    darkCard: 'bg-[#102424] border-emerald-500/25 hover:border-emerald-400/50',
    lightBadge: 'bg-white/75 text-emerald-900 border-emerald-200/80',
    darkBadge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    lightCorner: 'from-emerald-50/60',
    darkCorner: 'from-emerald-500/10',
  },
  Penting: {
    accentBar: 'bg-red-500',
    lightCard: 'bg-[#FFECEB] border-[#F8C5C2] hover:border-[#F3A09B]',
    darkCard: 'bg-[#251622] border-red-500/25 hover:border-red-400/50',
    lightBadge: 'bg-white/75 text-red-900 border-red-200/80',
    darkBadge: 'bg-red-500/15 text-red-300 border-red-500/30',
    lightCorner: 'from-red-50/60',
    darkCorner: 'from-red-500/10',
  },
  Suara: {
    accentBar: 'bg-emerald-500',
    lightCard: 'bg-[#E8FAEE] border-[#BAE8CD] hover:border-[#8FDCAF]',
    darkCard: 'bg-[#102424] border-emerald-500/25 hover:border-emerald-400/50',
    lightBadge: 'bg-white/75 text-emerald-900 border-emerald-200/80',
    darkBadge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    lightCorner: 'from-emerald-50/60',
    darkCorner: 'from-emerald-500/10',
  },
};

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  onSaveNote,
  onDeleteNote,
  onSheetOpenChange,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const sharedNoteTransition = useMemo(
    () =>
      prefersReducedMotion
        ? { duration: 0 }
        : {
            layout: {
              duration: 0.28,
              ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
            },
            opacity: { duration: 0.2, ease: 'easeOut' as const },
          },
    [prefersReducedMotion]
  );
  const realToday = getRealToday();
  const todayDateISO = `${realToday.year}-${String(realToday.monthIndex + 1).padStart(2, '0')}-${String(realToday.day).padStart(2, '0')}`;

  // Blank Writing Page state
  const [isEditorPageOpen, setIsEditorPageOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<QuickNote | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [plainContent, setPlainContent] = useState('');
  const [currentRichJson, setCurrentRichJson] = useState('');
  const [initialEditorSnapshot, setInitialEditorSnapshot] = useState<{
    title: string;
    richJson: string;
    tag: string;
    fontFamily: NoteFontFamily;
    fontSize: NoteFontSize;
  } | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>('Umum');
  const [fontFamily, setFontFamily] = useState<NoteFontFamily>('sans');
  const [fontSize, setFontSize] = useState<NoteFontSize>('16');
  const [openToolbarMenu, setOpenToolbarMenu] = useState<'font' | 'size' | 'color' | null>(null);

  // Active selection format states
  const [activeFormats, setActiveFormats] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    color: NoteInkColorId;
    highlight: NoteHighlightColorId;
    fontSize: NoteFontSize | null;
    fontFamily: NoteFontFamily | null;
  }>({
    bold: false,
    italic: false,
    underline: false,
    color: 'default',
    highlight: 'none',
    fontSize: null,
    fontFamily: null,
  });

  const editorRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const pendingInitialNoteRef = useRef<QuickNote | null>(null);
  const pendingAppendTranscriptRef = useRef<string | null>(null);

  // Filter, Search & List Accordion / Menu states
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder] = useState<'newest' | 'oldest'>('newest');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [readingNoteId, setReadingNoteId] = useState<string | null>(null);
  const [openMenuNoteId, setOpenMenuNoteId] = useState<string | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  useEffect(() => {
    if (!openMenuNoteId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest(`[data-note-menu-id="${openMenuNoteId}"]`)) {
        return;
      }
      setOpenMenuNoteId(null);
      setConfirmDeleteId(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuNoteId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuNoteId]);

  useEffect(() => {
    if (!readingNoteId || isEditorPageOpen) return;
    const handleEscReader = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isVoiceModalOpen && !openMenuNoteId) {
        setReadingNoteId(null);
      }
    };
    window.addEventListener('keydown', handleEscReader);
    return () => window.removeEventListener('keydown', handleEscReader);
  }, [readingNoteId, isEditorPageOpen, isVoiceModalOpen, openMenuNoteId]);

  useEffect(() => {
    const isSheetActive = isEditorPageOpen || Boolean(readingNoteId);
    onSheetOpenChange?.(isSheetActive);
  }, [isEditorPageOpen, readingNoteId, onSheetOpenChange]);

  useEffect(() => {
    return () => {
      onSheetOpenChange?.(false);
    };
  }, [onSheetOpenChange]);

  const REFLECTION_TEMPLATE = `✨ Catatan Syukur:
- 

🎯 Evaluasi Diri:
- 

💭 Perasaan Hari Ini:
- `;

  const refreshActiveFormats = useCallback(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!editorEl.contains(range.commonAncestorContainer)) return;

    // Persist latest range so clicking dropdown buttons on mobile/desktop never drops selection
    savedSelectionRef.current = range.cloneRange();

    let bold = false;
    let italic = false;
    let underline = false;
    try {
      bold = document.queryCommandState('bold');
      italic = document.queryCommandState('italic');
      underline = document.queryCommandState('underline');
    } catch {
      // Ignore queryCommandState fallback
    }

    const effective = getEffectiveStyleAtNode(selection.anchorNode, editorEl);
    setActiveFormats({
      bold: bold || effective.bold,
      italic: italic || effective.italic,
      underline: underline || effective.underline,
      color: effective.color || 'default',
      highlight: effective.highlight || 'none',
      fontSize: effective.fontSize || null,
      fontFamily: effective.fontFamily || null,
    });
  }, []);

  useEffect(() => {
    if (!isEditorPageOpen) return;
    const onSelectionChange = () => refreshActiveFormats();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [isEditorPageOpen, refreshActiveFormats]);

  useEffect(() => {
    if (!isEditorPageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isVoiceModalOpen) {
        if (openToolbarMenu) {
          setOpenToolbarMenu(null);
          return;
        }
        setIsEditorPageOpen(false);
        setEditingNote(null);
      }
    };
    const onMouseDownOutside = (e: MouseEvent) => {
      if (openToolbarMenu && toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenToolbarMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDownOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDownOutside);
    };
  }, [isEditorPageOpen, isVoiceModalOpen, openToolbarMenu]);

  const editorInitializedRef = useRef(false);

  // Populate editor safely once when entering the blank writing page
  useEffect(() => {
    if (!isEditorPageOpen) {
      editorInitializedRef.current = false;
      return;
    }
    if (!editorRef.current || editorInitializedRef.current) return;
    editorInitializedRef.current = true;

    const noteToLoad = pendingInitialNoteRef.current;
    pendingInitialNoteRef.current = null;
    populateEditorFromNote(editorRef.current, noteToLoad, isLight);

    if (pendingAppendTranscriptRef.current) {
      const transcript = pendingAppendTranscriptRef.current;
      pendingAppendTranscriptRef.current = null;
      const lines = transcript.split('\n');
      lines.forEach((line) => {
        const div = document.createElement('div');
        div.textContent = line;
        if (!line) div.appendChild(document.createElement('br'));
        editorRef.current?.appendChild(div);
      });
    }

    const { plainText, richLines } = parseEditorDomToRichLines(editorRef.current);
    const serializedRich = JSON.stringify(richLines);
    setPlainContent(plainText);
    setCurrentRichJson(serializedRich);

    if (noteToLoad) {
      const noteWithNum = noteToLoad as QuickNote & { assignedNumber?: number };
      const loadedTag =
        noteToLoad.tags?.find((t) => CATEGORY_TAGS.includes(t) && t !== 'Semua') || 'Umum';
      setInitialEditorSnapshot({
        title: (noteToLoad.title || `Catatan ${noteWithNum.assignedNumber || 1}`).trim(),
        richJson: serializedRich,
        tag: loadedTag,
        fontFamily: noteToLoad.fontFamily || 'sans',
        fontSize: normalizeFontSize(noteToLoad.fontSize),
      });
    } else {
      setInitialEditorSnapshot(null);
      requestAnimationFrame(() => {
        editorRef.current?.focus();
      });
    }
  }, [isEditorPageOpen, isLight]);

  const formatDisplayDate = (dateStr?: string, timestamp?: number): string => {
    if (dateStr && dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const y = parts[0];
        const m = parseInt(parts[1], 10) - 1;
        const d = parts[2];
        const monthName = MONTH_NAMES_ID[m] || parts[1];
        return `${d} ${monthName} ${y}`;
      }
    }
    if (timestamp) {
      return new Date(timestamp).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return dateStr || 'Tanggal tidak disetel';
  };

  const notesWithNumbers = useMemo(() => {
    const sortedChronological = [...notes].sort((a, b) => {
      const timeA = a.timestamp || 0;
      const timeB = b.timestamp || 0;
      return timeA - timeB;
    });

    const numberMap = new Map<string, number>();
    sortedChronological.forEach((n, idx) => {
      numberMap.set(n.id, n.noteNumber || idx + 1);
    });

    return notes.map((n) => ({
      ...n,
      assignedNumber: numberMap.get(n.id) || 1,
    }));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notesWithNumbers
      .filter((n) => {
        const titleMatch = (n.title || '').toLowerCase().includes(searchQuery.toLowerCase());
        const textMatch = n.text.toLowerCase().includes(searchQuery.toLowerCase());
        const dateMatch = (n.date || n.createdAt || '').toLowerCase().includes(searchQuery.toLowerCase());
        const numMatch = `catatan ${n.assignedNumber}`.includes(searchQuery.toLowerCase());

        return titleMatch || textMatch || dateMatch || numMatch;
      })
      .sort((a, b) => {
        const timeA = a.timestamp || 0;
        const timeB = b.timestamp || 0;
        return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [notesWithNumbers, searchQuery, sortOrder]);

  const openBlankNotePage = () => {
    pendingInitialNoteRef.current = null;
    pendingAppendTranscriptRef.current = null;
    setEditingNote(null);
    setInitialEditorSnapshot(null);
    setCurrentRichJson('');
    setNoteTitle('');
    setPlainContent('');
    setSelectedTag('Umum');
    setFontFamily('sans');
    setFontSize('16');
    setOpenToolbarMenu(null);
    savedSelectionRef.current = null;
    setActiveFormats({
      bold: false,
      italic: false,
      underline: false,
      color: 'default',
      highlight: 'none',
      fontSize: null,
      fontFamily: null,
    });
    setIsEditorPageOpen(true);
  };

  const openEditNotePage = (note: QuickNote & { assignedNumber?: number }) => {
    pendingInitialNoteRef.current = note;
    pendingAppendTranscriptRef.current = null;
    setEditingNote(note);
    setInitialEditorSnapshot(null);
    setCurrentRichJson('');
    setNoteTitle(note.title || `Catatan ${note.assignedNumber || 1}`);
    setPlainContent(note.text || '');
    const firstValidTag = note.tags?.find((t) => CATEGORY_TAGS.includes(t) && t !== 'Semua') || 'Umum';
    setSelectedTag(firstValidTag);
    setFontFamily(note.fontFamily || 'sans');
    setFontSize(normalizeFontSize(note.fontSize));
    setOpenToolbarMenu(null);
    savedSelectionRef.current = null;
    setActiveFormats({
      bold: false,
      italic: false,
      underline: false,
      color: 'default',
      highlight: 'none',
      fontSize: null,
      fontFamily: null,
    });
    setIsEditorPageOpen(true);
  };

  const closeEditorPage = () => {
    setOpenToolbarMenu(null);
    savedSelectionRef.current = null;
    setIsEditorPageOpen(false);
    setEditingNote(null);
    setInitialEditorSnapshot(null);
    setCurrentRichJson('');
  };

  const syncEditorState = () => {
    if (!editorRef.current) return;
    const { plainText, richLines } = parseEditorDomToRichLines(editorRef.current);
    setPlainContent(plainText);
    setCurrentRichJson(JSON.stringify(richLines));
    refreshActiveFormats();
  };

  const hasNoteChanges = useMemo(() => {
    if (!editingNote || !initialEditorSnapshot) return true;
    return (
      noteTitle.trim() !== initialEditorSnapshot.title ||
      currentRichJson !== initialEditorSnapshot.richJson ||
      selectedTag !== initialEditorSnapshot.tag ||
      fontFamily !== initialEditorSnapshot.fontFamily ||
      fontSize !== initialEditorSnapshot.fontSize
    );
  }, [editingNote, initialEditorSnapshot, noteTitle, currentRichJson, selectedTag, fontFamily, fontSize]);

  const canSaveNote = plainContent.trim().length > 0 && hasNoteChanges;

  const getActiveOrSavedRange = (): Range | null => {
    const editorEl = editorRef.current;
    if (!editorEl) return null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const liveRange = sel.getRangeAt(0);
      if (editorEl.contains(liveRange.commonAncestorContainer)) {
        return liveRange;
      }
    }
    const saved = savedSelectionRef.current;
    if (saved && editorEl.contains(saved.commonAncestorContainer)) {
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(saved);
      }
      return saved;
    }
    return null;
  };

  const execFormatCommand = (command: 'bold' | 'italic' | 'underline') => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    editorEl.focus();
    getActiveOrSavedRange();
    try {
      document.execCommand(command, false);
    } catch {
      // Ignore unsupported execCommand edge cases
    }
    syncEditorState();
  };

  const applyInlineStylePatch = (patch: {
    fontSize?: NoteFontSize;
    fontFamily?: NoteFontFamily;
    color?: NoteInkColorId | null;
    highlight?: NoteHighlightColorId | null;
  }) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    editorEl.focus();

    let range = getActiveOrSavedRange();
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(editorEl);
      range.collapse(false);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    const updatedRange = applyInlinePatchToSelection(editorEl, range, patch, isLight);
    if (updatedRange) {
      savedSelectionRef.current = updatedRange.cloneRange();
    }

    setActiveFormats((prev) => ({
      ...prev,
      ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
      ...(patch.fontFamily !== undefined ? { fontFamily: patch.fontFamily } : {}),
      ...(patch.color !== undefined
        ? { color: patch.color && patch.color !== 'default' ? patch.color : 'default' }
        : {}),
      ...(patch.highlight !== undefined
        ? { highlight: patch.highlight && patch.highlight !== 'none' ? patch.highlight : 'none' }
        : {}),
    }));

    syncEditorState();
  };

  const applyFontFamilyToSelection = (nextFamily: NoteFontFamily) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    const range = getActiveOrSavedRange();
    const isEmptyNote = !plainContent.trim();

    if (isEmptyNote && (!range || range.collapsed)) {
      setFontFamily(nextFamily);
      setActiveFormats((prev) => ({ ...prev, fontFamily: nextFamily }));
      editorEl.focus();
      return;
    }

    applyInlineStylePatch({ fontFamily: nextFamily });
  };

  const applyFontSizeToSelection = (nextSize: NoteFontSize) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    const range = getActiveOrSavedRange();
    const isEmptyNote = !plainContent.trim();

    if (isEmptyNote && (!range || range.collapsed)) {
      setFontSize(nextSize);
      setActiveFormats((prev) => ({ ...prev, fontSize: nextSize }));
      editorEl.focus();
      return;
    }

    applyInlineStylePatch({ fontSize: nextSize });
  };

  const applyInkColor = (colorId: NoteInkColorId) => {
    applyInlineStylePatch({ color: colorId === 'default' ? null : colorId });
  };

  const applyHighlightColor = (highlightId: NoteHighlightColorId) => {
    applyInlineStylePatch({ highlight: highlightId === 'none' ? null : highlightId });
  };

  const resetAllColors = () => {
    applyInlineStylePatch({ color: null, highlight: null });
  };

  const handleSaveEditorNote = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSaveNote) return;
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const { plainText, richLines } = parseEditorDomToRichLines(editorEl);
    if (!plainText.trim()) return;

    if (editingNote) {
      const updatedNote: QuickNote = {
        ...editingNote,
        title: noteTitle.trim() || editingNote.title || 'Catatan',
        text: plainText.trim(),
        richContent: richLines,
        fontFamily,
        fontSize,
        tags: editingNote.isVoiceNote ? ['Suara', selectedTag] : [selectedTag],
      };
      onSaveNote(updatedNote);
      closeEditorPage();
      return;
    }

    const now = Date.now();
    const realDate = getRealToday();
    const autoDateISO = `${realDate.year}-${String(realDate.monthIndex + 1).padStart(2, '0')}-${String(realDate.day).padStart(2, '0')}`;
    const formattedDate = formatDisplayDate(autoDateISO, now);
    const timeStr = new Date(now).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    const nextNumber = notes.length + 1;
    const finalTitle = noteTitle.trim() || `Catatan ${nextNumber}`;

    const newNote: QuickNote = {
      id: `note-${now}`,
      title: finalTitle,
      text: plainText.trim(),
      richContent: richLines,
      fontFamily,
      fontSize,
      createdAt: `${formattedDate}, ${timeStr}`,
      date: autoDateISO,
      timestamp: now,
      tags: [selectedTag],
      noteNumber: nextNumber,
    };

    onSaveNote(newNote);
    setNoteTitle('');
    setPlainContent('');
    setSelectedTag('Umum');
    closeEditorPage();

    triggerConfetti({
      particleCount: 25,
      spread: 50,
      origin: { y: 0.7 },
      colors: ['#38bdf8', '#2dd4bf', '#818cf8', '#f59e0b'],
    });
  };

  const handleCopyNote = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCategoryChange = (newTag: string) => {
    setSelectedTag(newTag);
    const editorEl = editorRef.current;
    if (!editingNote && newTag === 'Refleksi') {
      if (!noteTitle.trim()) {
        setNoteTitle(`Refleksi Harian - ${formatDisplayDate(todayDateISO)}`);
      }
      if (editorEl && !plainContent.trim()) {
        populateEditorFromNote(
          editorEl,
          { id: 'temp', text: REFLECTION_TEMPLATE, createdAt: '' },
          isLight
        );
        syncEditorState();
      }
    } else if (!editingNote && plainContent.trim() === REFLECTION_TEMPLATE.trim()) {
      if (editorEl) {
        editorEl.replaceChildren();
        syncEditorState();
      }
      if (noteTitle.startsWith('Refleksi Harian - ')) {
        setNoteTitle('');
      }
    }
  };

  const handleSaveVoiceNoteDirectly = (result: { text: string; audioUrl?: string; duration: number }) => {
    const now = Date.now();
    const realDate = getRealToday();
    const autoDateISO = `${realDate.year}-${String(realDate.monthIndex + 1).padStart(2, '0')}-${String(realDate.day).padStart(2, '0')}`;
    const formattedDate = formatDisplayDate(autoDateISO, now);
    const timeStr = new Date(now).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    const nextNumber = notes.length + 1;

    const cleanSnippet = result.text.replace(/\[.*?\]/g, '').trim().split(/\s+/).slice(0, 5).join(' ');
    const voiceTitle = cleanSnippet ? `🎙️ ${cleanSnippet}...` : `Catatan Suara ${nextNumber}`;

    const newNote: QuickNote = {
      id: `note-${now}`,
      title: voiceTitle,
      text: result.text,
      createdAt: `${formattedDate}, ${timeStr}`,
      date: autoDateISO,
      timestamp: now,
      tags: ['Suara', selectedTag !== 'Umum' ? selectedTag : 'Suara'],
      noteNumber: nextNumber,
      audioUrl: result.audioUrl,
      audioDuration: result.duration,
      isVoiceNote: true,
    };

    onSaveNote(newNote);
    if (isEditorPageOpen) {
      closeEditorPage();
    }

    triggerConfetti({
      particleCount: 30,
      spread: 60,
      origin: { y: 0.7 },
      colors: ['#2dd4bf', '#38bdf8', '#818cf8', '#10b981'],
    });
  };

  const handleApplyVoiceToForm = (transcript: string) => {
    if (isEditorPageOpen && editorRef.current) {
      transcript.split('\n').forEach((line) => {
        const div = document.createElement('div');
        div.textContent = line;
        if (!line) div.appendChild(document.createElement('br'));
        editorRef.current?.appendChild(div);
      });
      syncEditorState();
    } else {
      pendingInitialNoteRef.current = null;
      pendingAppendTranscriptRef.current = transcript;
      setEditingNote(null);
      setNoteTitle('');
      setSelectedTag('Umum');
      setFontFamily('sans');
      setFontSize('16');
      setIsEditorPageOpen(true);
    }
  };

  const ruledPaperStyle: React.CSSProperties = isLight
    ? {
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent, transparent 27px, rgba(168, 152, 126, 0.17) 27px, rgba(168, 152, 126, 0.17) 28px)',
        backgroundPositionY: '4px',
      }
    : {
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent, transparent 27px, rgba(148, 163, 184, 0.085) 27px, rgba(148, 163, 184, 0.085) 28px)',
        backgroundPositionY: '4px',
      };

  const activeCategoryTheme =
    CATEGORY_PAPER_STYLES[selectedTag] || CATEGORY_PAPER_STYLES.Umum;

  const renderNoteRichBody = (note: QuickNote, fullPage = false) => {
    const familyClass = getFontFamilyClass(note.fontFamily);
    const mode: 'editor' | 'card' = fullPage ? 'editor' : 'card';
    const sizeClass = getFontSizeClass(note.fontSize, mode);
    const heightClass = fullPage ? 'min-h-[46vh]' : 'min-h-[84px]';

    if (note.richContent && note.richContent.length > 0) {
      return (
        <div
          style={ruledPaperStyle}
          className={`${heightClass} py-1 font-medium break-words select-text cursor-text ${familyClass} ${sizeClass} ${
            isLight ? 'text-slate-800' : 'text-slate-200'
          }`}
        >
          {note.richContent.map((line: RichNoteSegment[], lineIdx: number) => (
            <div key={lineIdx} className="min-h-[28px]">
              {line.length === 0 ? (
                <br />
              ) : (
                line.map((seg, segIdx) => {
                  const colorHex = getInkColorHex(seg.color, isLight);
                  const highlightBg = getHighlightColorCss(seg.highlight, isLight);
                  const segStyle: React.CSSProperties = {};
                  if (colorHex) segStyle.color = colorHex;
                  if (highlightBg) {
                    segStyle.backgroundColor = highlightBg;
                    segStyle.borderRadius = '3px';
                    segStyle.padding = '0 1px';
                  }
                  if (seg.fontSize) {
                    segStyle.fontSize = `${getFontSizePx(seg.fontSize, mode)}px`;
                    segStyle.lineHeight = '1.5';
                  }
                  return (
                    <span
                      key={segIdx}
                      style={Object.keys(segStyle).length > 0 ? segStyle : undefined}
                      className={[
                        seg.fontFamily ? getFontFamilyClass(seg.fontFamily) : '',
                        seg.bold ? 'font-bold' : '',
                        seg.italic ? 'italic' : '',
                        seg.underline ? 'underline decoration-1 underline-offset-4' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {seg.text}
                    </span>
                  );
                })
              )}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div
        style={ruledPaperStyle}
        className={`${heightClass} py-1 whitespace-pre-wrap font-medium break-words select-text cursor-text ${familyClass} ${sizeClass} ${
          isLight ? 'text-slate-800' : 'text-slate-200'
        }`}
      >
        {note.text}
      </div>
    );
  };

  const readingNote = useMemo(
    () => (readingNoteId ? notesWithNumbers.find((n) => n.id === readingNoteId) || null : null),
    [readingNoteId, notesWithNumbers]
  );

  const readingNoteMeta = useMemo(() => {
    if (!readingNote) return null;
    const noteNumberBadge = `Catatan ${readingNote.assignedNumber}`;
    const displayDate = formatDisplayDate(readingNote.date, readingNote.timestamp);
    const primaryTag = readingNote.tags && readingNote.tags[0] ? readingNote.tags[0] : 'Umum';
    const catTheme = CATEGORY_PAPER_STYLES[primaryTag] || CATEGORY_PAPER_STYLES.Umum;
    const resolvedTitle =
      readingNote.title && readingNote.title.trim() ? readingNote.title.trim() : noteNumberBadge;
    return { displayDate, primaryTag, catTheme, resolvedTitle };
  }, [readingNote]);

  return (
    <LayoutGroup id="notes-shared-layout">
      {isEditorPageOpen ? (
        /* HALAMAN KOSONG KHUSUS MENULIS CATATAN (Full Blank Page Editor) */
        <>
          <div
            id="note-blank-page-editor"
            data-no-swipe="true"
            className="pb-[calc(24px+env(safe-area-inset-bottom,0px))] md:pb-16 space-y-4"
          >
            {/* Bar Navigasi Atas Halaman Kosong */}
            <header
              className={`relative overflow-hidden rounded-2xl rounded-b-[24px] px-3.5 py-2.5 sm:px-5 sm:py-3 border flex items-center justify-between gap-3 text-white transition-colors ${
                isLight
                  ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_8px_22px_-10px_rgba(3,45,34,0.42)]'
                  : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_8px_22px_-10px_rgba(0,0,0,0.68)]'
              }`}
            >
              <HeaderCurveOverlay isLight={isLight} idPrefix="notes-editor-hdr" subtle />
              <div className="relative z-10 flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={closeEditorPage}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border bg-white/10 hover:bg-white/20 border-white/15 text-white transition-colors cursor-pointer active:scale-95 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Kembali</span>
                </button>
                <span className="text-sm sm:text-base font-bold tracking-tight truncate text-white/95">
                  {editingNote ? 'Edit Lembar Catatan' : 'Lembar Catatan Baru'}
                </span>
              </div>
            </header>

            {/* Lembar Kertas Penuh Halaman Kosong */}
            <motion.form
              id="form-tambah-catatan"
              layoutId={!prefersReducedMotion && editingNote ? `note-card-${editingNote.id}` : undefined}
              initial={
                prefersReducedMotion || editingNote
                  ? false
                  : { opacity: 0, scale: 0.96, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={
                editingNote
                  ? sharedNoteTransition
                  : prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
              style={{ borderRadius: 16 }}
              onSubmit={handleSaveEditorNote}
              className={`rounded-2xl border relative overflow-hidden z-10 transition-colors will-change-[transform,opacity] ${
                isLight
                  ? 'bg-[#FFFCF5] border-[#E6DEC9] text-slate-900 shadow-[0_14px_40px_-10px_rgba(92,74,45,0.14)]'
                  : 'bg-gradient-to-b from-[#131C31] to-[#0E1525] border-[#263449] text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.75)]'
              }`}
            >
              {/* Aksen Pita Kategori di Atas Kertas */}
              <div className={`h-1.5 w-full ${activeCategoryTheme.accentBar}`} />

              <div className="p-4 sm:p-7 md:p-8 space-y-4 sm:space-y-5">
              {/* Metadata Tanggal & Kategori (selalu bersebelahan sebaris) */}
              <div className="flex flex-nowrap items-center justify-start gap-2 overflow-x-auto no-scrollbar">
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 ${
                    isLight
                      ? 'bg-[#F8F3E6] border-[#E5DEC9] text-stone-700'
                      : 'bg-[#18233C] border-[#2B3B5A] text-cyan-200'
                  }`}
                >
                  <Clock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-teal-700' : 'text-cyan-400'}`} />
                  <span className="font-mono">
                    {editingNote
                      ? formatDisplayDate(editingNote.date, editingNote.timestamp)
                      : formatDisplayDate(todayDateISO)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Tag className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-teal-700' : 'text-amber-400'}`} />
                  <select
                    id="composer-note-category"
                    aria-label="Kategori Catatan"
                    value={selectedTag}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={`rounded-md px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold border outline-hidden cursor-pointer ${
                      isLight
                        ? 'bg-white/90 border-[#E3DAC6] text-slate-900 focus:border-teal-600'
                        : 'bg-[#17233D] border-[#2B3B5A] text-white focus:border-cyan-400'
                    }`}
                  >
                    {CATEGORY_TAGS.filter((t) => t !== 'Semua').map((tag) => (
                      <option
                        key={tag}
                        value={tag}
                        className={isLight ? 'bg-white text-slate-950' : 'bg-[#152038] text-white'}
                      >
                        {tag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Toolbar Format Teks Sebaris (Tebal, Miring, Garis Bawah + Dropdown Model, Ukuran Angka & Warna) */}
              <div
                ref={toolbarRef}
                className={`flex flex-nowrap items-center justify-between sm:justify-start gap-1 sm:gap-2 px-1.5 py-1.5 sm:px-2.5 sm:py-2 rounded-lg border relative ${
                  isLight
                    ? 'bg-[#F8F3E8]/95 border-[#E5DEC9]'
                    : 'bg-[#162139]/95 border-[#283856]'
                }`}
              >
                {/* Tebal / Miring / Garis Bawah */}
                <div className="flex items-center gap-0.5 sm:gap-1 pr-1 sm:pr-2 border-r border-current/10 shrink-0">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormatCommand('bold')}
                    aria-label="Font Tebal"
                    aria-pressed={activeFormats.bold}
                    title="Tebal (Bold)"
                    className={`w-6.5 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center transition-all cursor-pointer border ${
                      activeFormats.bold
                        ? isLight
                          ? 'bg-[#032D22] border-[#032D22] text-white'
                          : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                        : isLight
                        ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-slate-700'
                        : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormatCommand('italic')}
                    aria-label="Font Miring"
                    aria-pressed={activeFormats.italic}
                    title="Miring (Italic)"
                    className={`w-6.5 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center transition-all cursor-pointer border ${
                      activeFormats.italic
                        ? isLight
                          ? 'bg-[#032D22] border-[#032D22] text-white'
                          : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                        : isLight
                        ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-slate-700'
                        : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormatCommand('underline')}
                    aria-label="Garis Bawah Font"
                    aria-pressed={activeFormats.underline}
                    title="Garis Bawah (Underline)"
                    className={`w-6.5 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center transition-all cursor-pointer border ${
                      activeFormats.underline
                        ? isLight
                          ? 'bg-[#032D22] border-[#032D22] text-white'
                          : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                        : isLight
                        ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-slate-700'
                        : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                    }`}
                  >
                    <Underline className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>

                {/* Pilihan Model Teks per Seleksi (Terlipat -> Klik untuk Buka) */}
                <div className="relative shrink-0 pr-1 sm:pr-2 border-r border-current/10">
                  {(() => {
                    const displayFontFamily: NoteFontFamily = activeFormats.fontFamily || fontFamily;
                    return (
                      <>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            setOpenToolbarMenu((prev) => (prev === 'font' ? null : 'font'))
                          }
                          aria-expanded={openToolbarMenu === 'font'}
                          aria-label="Pilih Model Teks Sebagian"
                          title="Model Teks (teks yang diblok atau yang baru diketik)"
                          className={`h-7 sm:h-8 px-1.5 sm:px-2 rounded-md text-[10.5px] sm:text-[11px] font-bold flex items-center gap-0.5 sm:gap-1 transition-all cursor-pointer border ${
                            openToolbarMenu === 'font'
                              ? isLight
                                ? 'bg-[#032D22] border-[#032D22] text-white'
                                : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                              : isLight
                              ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-stone-700'
                              : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                          }`}
                        >
                          <Type className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className={getFontFamilyClass(displayFontFamily)}>
                            {NOTE_FONT_FAMILIES.find((f) => f.id === displayFontFamily)?.label || 'Sans'}
                          </span>
                          <ChevronDown
                            className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-transform ${
                              openToolbarMenu === 'font' ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {openToolbarMenu === 'font' && (
                          <div
                            className={`absolute left-0 top-full mt-1.5 z-30 min-w-[110px] p-1 rounded-lg border shadow-xl flex flex-col gap-0.5 ${
                              isLight
                                ? 'bg-[#FFFCF5] border-[#DFD5C0] shadow-stone-900/15'
                                : 'bg-[#121B30] border-[#2D3E60] shadow-black/60'
                            }`}
                          >
                            {NOTE_FONT_FAMILIES.map((ff) => {
                              const activeFont = displayFontFamily === ff.id;
                              return (
                                <button
                                  key={ff.id}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    applyFontFamilyToSelection(ff.id);
                                    setOpenToolbarMenu(null);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${ff.className} ${
                                    activeFont
                                      ? isLight
                                        ? 'bg-[#032D22] text-white'
                                        : 'bg-cyan-400/20 text-cyan-200'
                                      : isLight
                                      ? 'text-stone-700 hover:bg-[#F3ECE0]'
                                      : 'text-slate-200 hover:bg-[#1B2947]'
                                  }`}
                                >
                                  <span>{ff.label}</span>
                                  {activeFont && <Check className="w-3 h-3" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Pilihan Ukuran Teks Angka per Seleksi (Terlipat -> Klik untuk Buka) */}
                <div className="relative shrink-0 pr-1 sm:pr-2 border-r border-current/10">
                  {(() => {
                    const displaySize = normalizeFontSize(activeFormats.fontSize || fontSize);
                    return (
                      <>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            setOpenToolbarMenu((prev) => (prev === 'size' ? null : 'size'))
                          }
                          aria-expanded={openToolbarMenu === 'size'}
                          aria-label="Pilih Ukuran Teks Sebagian"
                          title="Ukuran Teks (teks yang diblok)"
                          className={`h-7 sm:h-8 px-1.5 sm:px-2 rounded-md text-[10.5px] sm:text-[11px] font-mono font-bold flex items-center gap-0.5 sm:gap-1 transition-all cursor-pointer border ${
                            openToolbarMenu === 'size'
                              ? isLight
                                ? 'bg-[#032D22] border-[#032D22] text-white'
                                : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                              : isLight
                              ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-stone-700'
                              : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                          }`}
                        >
                          <span>{displaySize}</span>
                          <ChevronDown
                            className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-transform ${
                              openToolbarMenu === 'size' ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {openToolbarMenu === 'size' && (
                          <div
                            className={`absolute left-0 top-full mt-1.5 z-30 min-w-[80px] p-1 rounded-lg border shadow-xl flex flex-col gap-0.5 ${
                              isLight
                                ? 'bg-[#FFFCF5] border-[#DFD5C0] shadow-stone-900/15'
                                : 'bg-[#121B30] border-[#2D3E60] shadow-black/60'
                            }`}
                          >
                            {NOTE_FONT_SIZES.map((sz) => {
                              const activeSize = displaySize === sz.id;
                              return (
                                <button
                                  key={sz.id}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    applyFontSizeToSelection(sz.id);
                                    setOpenToolbarMenu(null);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-mono font-bold flex items-center justify-between transition-colors cursor-pointer ${
                                    activeSize
                                      ? isLight
                                        ? 'bg-[#032D22] text-white'
                                        : 'bg-cyan-400/20 text-cyan-200'
                                      : isLight
                                      ? 'text-stone-700 hover:bg-[#F3ECE0]'
                                      : 'text-slate-200 hover:bg-[#1B2947]'
                                  }`}
                                >
                                  <span>{sz.label}</span>
                                  {activeSize && <Check className="w-3 h-3" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Pilihan Warna Teks, Highlight & Reset Tanpa Warna (per Seleksi) */}
                <div className="relative shrink-0">
                  {(() => {
                    const activeInkOption =
                      NOTE_INK_COLORS.find((c) => c.id === activeFormats.color) || NOTE_INK_COLORS[0];
                    const hasCustomInk = activeFormats.color !== 'default';
                    const activeSwatchHex = isLight
                      ? activeInkOption.lightHex
                      : activeInkOption.darkHex;
                    const activeHighlightBg = getHighlightColorCss(activeFormats.highlight, isLight);
                    return (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          setOpenToolbarMenu((prev) => (prev === 'color' ? null : 'color'))
                        }
                        aria-expanded={openToolbarMenu === 'color'}
                        aria-label="Pilih Warna Teks dan Sorotan"
                        title="Warna Teks, Sorotan & Tanpa Warna"
                        className={`h-7 sm:h-8 px-1.5 sm:px-2 rounded-md flex items-center gap-1 transition-all cursor-pointer border ${
                          openToolbarMenu === 'color'
                            ? isLight
                              ? 'bg-[#032D22] border-[#032D22] text-white'
                              : 'bg-cyan-400/25 border-cyan-400/60 text-cyan-200'
                            : isLight
                            ? 'bg-white/85 hover:bg-white border-[#E4DBC8] text-stone-700'
                            : 'bg-[#1B2844] hover:bg-[#233457] border-[#2C3E60] text-slate-200'
                        }`}
                      >
                        <Palette className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: hasCustomInk ? activeSwatchHex : 'transparent',
                            boxShadow: activeHighlightBg ? `0 0 0 2px ${activeHighlightBg}` : undefined,
                          }}
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border shrink-0 ${
                            hasCustomInk
                              ? isLight
                                ? 'border-stone-300'
                                : 'border-white/40'
                              : isLight
                              ? 'border-stone-400 border-dashed'
                              : 'border-slate-400 border-dashed'
                          }`}
                        />
                        <ChevronDown
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-transform ${
                            openToolbarMenu === 'color' ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    );
                  })()}

                  {openToolbarMenu === 'color' && (
                    <div
                      className={`absolute right-0 top-full mt-1.5 z-30 p-2.5 rounded-lg border shadow-xl w-[224px] space-y-2.5 ${
                        isLight
                          ? 'bg-[#FFFCF5] border-[#DFD5C0] shadow-stone-900/15'
                          : 'bg-[#121B30] border-[#2D3E60] shadow-black/60'
                      }`}
                    >
                      {/* Warna Teks */}
                      <div className="space-y-1.5">
                        <div
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isLight ? 'text-stone-500' : 'text-slate-400'
                          }`}
                        >
                          Warna Teks
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          {NOTE_INK_COLORS.map((ink) => {
                            const isDefault = ink.id === 'default';
                            const isSelected = activeFormats.color === ink.id;
                            const hex = isLight ? ink.lightHex : ink.darkHex;
                            return (
                              <button
                                key={ink.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  applyInkColor(ink.id);
                                  setOpenToolbarMenu(null);
                                }}
                                title={isDefault ? 'Tanpa Warna (Reset Warna Teks)' : `Warna ${ink.label}`}
                                aria-label={isDefault ? 'Tanpa Warna Teks' : `Warna Font ${ink.label}`}
                                style={isDefault ? undefined : { backgroundColor: hex }}
                                className={`w-6 h-6 rounded-full cursor-pointer transition-transform border-2 shrink-0 flex items-center justify-center ${
                                  isDefault
                                    ? isLight
                                      ? 'bg-white text-slate-600'
                                      : 'bg-[#1A2642] text-slate-300'
                                    : ''
                                } ${
                                  isSelected
                                    ? isLight
                                      ? 'scale-110 border-slate-900 ring-2 ring-teal-600/40'
                                      : 'scale-110 border-white ring-2 ring-cyan-400/50'
                                    : isLight
                                    ? isDefault
                                      ? 'border-stone-300 hover:scale-105'
                                      : 'border-white/90 hover:scale-105'
                                    : isDefault
                                    ? 'border-slate-600 hover:scale-105'
                                    : 'border-slate-900/80 hover:scale-105'
                                }`}
                              >
                                {isDefault && <Ban className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Warna Sorotan / Highlight */}
                      <div className="space-y-1.5">
                        <div
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isLight ? 'text-stone-500' : 'text-slate-400'
                          }`}
                        >
                          Sorotan Teks
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          {NOTE_HIGHLIGHT_COLORS.map((hl) => {
                            const isNone = hl.id === 'none';
                            const isSelected = activeFormats.highlight === hl.id;
                            const swatchColor = isLight ? hl.swatchLight : hl.swatchDark;
                            return (
                              <button
                                key={hl.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  applyHighlightColor(hl.id);
                                  setOpenToolbarMenu(null);
                                }}
                                title={isNone ? 'Tanpa Sorotan' : `Sorotan ${hl.label}`}
                                aria-label={isNone ? 'Tanpa Sorotan' : `Sorotan ${hl.label}`}
                                style={isNone ? undefined : { backgroundColor: swatchColor }}
                                className={`w-6 h-6 rounded-md cursor-pointer transition-transform border-2 shrink-0 flex items-center justify-center ${
                                  isNone
                                    ? isLight
                                      ? 'bg-white text-slate-600'
                                      : 'bg-[#1A2642] text-slate-300'
                                    : ''
                                } ${
                                  isSelected
                                    ? isLight
                                      ? 'scale-110 border-slate-900 ring-2 ring-teal-600/40'
                                      : 'scale-110 border-white ring-2 ring-cyan-400/50'
                                    : isLight
                                    ? isNone
                                      ? 'border-stone-300 hover:scale-105'
                                      : 'border-white/80 hover:scale-105'
                                    : isNone
                                    ? 'border-slate-600 hover:scale-105'
                                    : 'border-slate-900/70 hover:scale-105'
                                }`}
                              >
                                {isNone && <Ban className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Tombol Reset Semua Warna pada Bagian yang Dipilih */}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          resetAllColors();
                          setOpenToolbarMenu(null);
                        }}
                        className={`w-full pt-2 mt-1 border-t flex items-center justify-center gap-1.5 text-[11px] font-bold py-1.5 rounded-md transition-colors cursor-pointer ${
                          isLight
                            ? 'border-[#E6DEC9] text-slate-700 hover:bg-[#F3ECE0]'
                            : 'border-[#283856] text-slate-200 hover:bg-[#1B2947]'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Tanpa Warna (Reset)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Judul Catatan di Bawah Kartu Toolbar */}
              <input
                id="composer-note-title"
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Judul catatan..."
                className={`w-full bg-transparent text-xl sm:text-2xl font-black tracking-tight outline-hidden pb-2 border-b ${
                  isLight
                    ? 'border-[#ECE4D3] text-slate-950 placeholder-stone-400 focus:border-teal-600'
                    : 'border-[#22314A] text-white placeholder-slate-500 focus:border-cyan-400'
                }`}
              />

              {/* Area Menulis Kosong Bergaris Kertas */}
              <div className="relative">
                {!plainContent.trim() && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1 left-0 select-none ${getFontFamilyClass(
                      fontFamily
                    )} ${getFontSizeClass(fontSize, 'editor')} ${
                      isLight ? 'text-stone-400' : 'text-slate-500'
                    }`}
                  >
                    Mulai menulis catatan Anda di halaman kosong ini...
                  </div>
                )}

                <div
                  ref={editorRef}
                  id="composer-note-content"
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Isi Catatan"
                  contentEditable
                  suppressContentEditableWarning
                  onInput={syncEditorState}
                  onKeyUp={refreshActiveFormats}
                  onMouseUp={refreshActiveFormats}
                  onTouchEnd={refreshActiveFormats}
                  onCopy={(e) => {
                    const sel = window.getSelection();
                    const rawText = sel ? sel.toString() : '';
                    if (rawText.includes('\u200B')) {
                      e.preventDefault();
                      e.clipboardData.setData('text/plain', rawText.replace(/\u200B/g, ''));
                    }
                  }}
                  onCut={(e) => {
                    const sel = window.getSelection();
                    const rawText = sel ? sel.toString() : '';
                    if (rawText.includes('\u200B')) {
                      e.preventDefault();
                      e.clipboardData.setData('text/plain', rawText.replace(/\u200B/g, ''));
                      try {
                        document.execCommand('delete');
                      } catch {
                        sel?.deleteFromDocument();
                      }
                      syncEditorState();
                    }
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const text = e.clipboardData.getData('text/plain');
                    if (text) {
                      let inserted = false;
                      try {
                        inserted = document.execCommand('insertText', false, text);
                      } catch {
                        inserted = false;
                      }
                      if (!inserted) {
                        const sel = window.getSelection();
                        if (sel && sel.rangeCount > 0) {
                          const range = sel.getRangeAt(0);
                          range.deleteContents();
                          const node = document.createTextNode(text);
                          range.insertNode(node);
                          range.setStartAfter(node);
                          range.collapse(true);
                          sel.removeAllRanges();
                          sel.addRange(range);
                        }
                      }
                      syncEditorState();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      handleSaveEditorNote();
                    }
                  }}
                  style={ruledPaperStyle}
                  className={`w-full min-h-[52vh] py-1 outline-hidden break-words select-text cursor-text ${getFontFamilyClass(
                    fontFamily
                  )} ${getFontSizeClass(fontSize, 'editor')} ${
                    isLight ? 'text-slate-800' : 'text-slate-100'
                  }`}
                />
              </div>
            </div>
          </motion.form>

          {/* Tombol Aksi Model Panjang di Bawah Kartu Catatan */}
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleSaveEditorNote()}
              disabled={!canSaveNote}
              className={`w-full font-black text-sm px-5 py-3.5 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed ${
                isLight
                  ? 'bg-[#032D22] hover:bg-[#043D2E] text-white shadow-md shadow-emerald-950/15'
                  : 'bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-slate-950 shadow-lg shadow-teal-500/20'
              }`}
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{editingNote ? 'Simpan Perubahan' : 'Simpan Catatan'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                primeMicrophoneStream();
                setIsVoiceModalOpen(true);
              }}
              className={`w-full px-5 py-3 rounded-lg text-sm font-bold border flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] ${
                isLight
                  ? 'bg-[#FFFCF5] hover:bg-[#F5EFE2] text-teal-800 border-[#E4DBC8] shadow-xs'
                  : 'bg-[#142038] hover:bg-[#1B2B4B] text-cyan-200 border-cyan-400/35 shadow-md'
              }`}
            >
              <Mic className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-cyan-300'}`} />
              <span>Catatan Suara Instan</span>
            </button>
          </div>
        </div>

        <VoiceNoteRecorderModal
          isOpen={isVoiceModalOpen}
          onClose={() => setIsVoiceModalOpen(false)}
          onFinishSaveDirectly={handleSaveVoiceNoteDirectly}
          onApplyToForm={handleApplyVoiceToForm}
          theme={theme}
        />
      </>
      ) : readingNote && readingNoteMeta ? (
        /* HALAMAN BACA KERTAS PENUH (Ketika Kartu Catatan Diklik) */
        <div
          id="note-full-page-reader"
          data-no-swipe="true"
          className="pb-[calc(24px+env(safe-area-inset-bottom,0px))] md:pb-16 space-y-4"
        >
          {/* Bar Navigasi Atas Halaman Baca Penuh */}
          <header
            className={`relative overflow-hidden rounded-2xl rounded-b-[24px] px-3.5 py-2.5 sm:px-5 sm:py-3 border flex items-center justify-between gap-3 text-white transition-colors ${
              isLight
                ? 'bg-gradient-to-br from-[#02261C] via-[#033427] to-[#064C39] border-emerald-400/25 shadow-[0_8px_22px_-10px_rgba(3,45,34,0.42)]'
                : 'bg-gradient-to-br from-[#0A111E] via-[#0F1B2E] to-[#12263C] border-teal-400/20 shadow-[0_8px_22px_-10px_rgba(0,0,0,0.68)]'
            }`}
          >
            <HeaderCurveOverlay isLight={isLight} idPrefix="notes-reader-hdr" subtle />
            <div className="relative z-10 flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setReadingNoteId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border bg-white/10 hover:bg-white/20 border-white/15 text-white transition-colors cursor-pointer active:scale-95 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali</span>
              </button>
              <span className="text-sm sm:text-base font-bold tracking-tight truncate text-white/95">
                {readingNoteMeta.resolvedTitle}
              </span>
            </div>
          </header>

          {/* Lembaran Kertas Penuh Baca Catatan (Shared Element dengan Kartu di Daftar) */}
          <motion.article
            layoutId={!prefersReducedMotion ? `note-card-${readingNote.id}` : undefined}
            transition={sharedNoteTransition}
            style={{ borderRadius: 16 }}
            className={`rounded-2xl border relative overflow-hidden z-10 transition-colors will-change-[transform,opacity] ${
              isLight
                ? 'bg-[#FFFCF5] border-[#E6DEC9] text-slate-900 shadow-[0_14px_40px_-10px_rgba(92,74,45,0.14)]'
                : 'bg-gradient-to-b from-[#131C31] to-[#0E1525] border-[#263449] text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.75)]'
            }`}
          >
            <div className={`h-1.5 w-full ${readingNoteMeta.catTheme.accentBar}`} />

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, delay: 0.04, ease: 'easeOut' }}
              className="p-5 sm:p-7 md:p-8 space-y-5 will-change-[transform,opacity]"
            >
              {/* Metadata Tanggal & Kategori */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-bold ${
                    isLight
                      ? 'bg-[#F8F3E6] border-[#E5DEC9] text-stone-700'
                      : 'bg-[#18233C] border-[#2B3B5A] text-cyan-200'
                  }`}
                >
                  <Calendar className={`w-3.5 h-3.5 ${isLight ? 'text-teal-700' : 'text-cyan-400'}`} />
                  <span className="font-mono">{readingNoteMeta.displayDate}</span>
                </div>

              <span
                className={`text-xs font-bold px-3 py-1.5 rounded-md border ${
                  isLight ? readingNoteMeta.catTheme.lightBadge : readingNoteMeta.catTheme.darkBadge
                }`}
              >
                {readingNoteMeta.primaryTag}
              </span>

              {(readingNote.isVoiceNote || readingNote.audioUrl) && (
                <span
                  className={`text-xs font-bold px-2.5 py-1.5 rounded-md border flex items-center gap-1 font-mono ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  <Mic className="w-3 h-3" /> Suara
                </span>
              )}
            </div>

            {/* Judul Catatan */}
            <h3
              className={`text-xl sm:text-2xl font-black tracking-tight pb-3 border-b break-words ${
                isLight ? 'border-[#ECE4D3] text-slate-950' : 'border-[#22314A] text-white'
              }`}
            >
              {readingNoteMeta.resolvedTitle}
            </h3>

            {/* Isi Catatan Penuh Bergaris Kertas */}
            {renderNoteRichBody(readingNote, true)}

            {readingNote.audioUrl && (
              <div className="pt-2">
                <VoiceNotePlayer
                  audioUrl={readingNote.audioUrl}
                  duration={readingNote.audioDuration}
                  isLight={isLight}
                />
              </div>
            )}

            {/* Footer Aksi di Dalam Lembaran Catatan: Edit & Salin */}
            <div
              className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
                isLight ? 'border-[#ECE4D3] text-stone-500' : 'border-[#22314A] text-slate-400'
              }`}
            >
              <span className="font-mono text-[11px]">{readingNote.createdAt}</span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditNotePage(readingNote)}
                  className={`px-3.5 py-2 rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer font-bold ${
                    isLight
                      ? 'bg-[#F8F3E6] text-teal-800 hover:bg-[#EFE7D4] border-[#E0D6C0]'
                      : 'bg-[#19243D] text-cyan-200 hover:bg-[#223154] border-[#2E4166]'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyNote(
                      readingNote.id,
                      `${readingNoteMeta.resolvedTitle}\nTanggal: ${readingNoteMeta.displayDate}\n\n${readingNote.text}`
                    )
                  }
                  className={`px-3.5 py-2 rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer font-bold ${
                    isLight
                      ? 'bg-white text-stone-700 hover:bg-[#F5EFE2] border-[#E0D6C0]'
                      : 'bg-[#19243D] text-slate-200 hover:bg-[#223154] border-[#2E4166]'
                  }`}
                >
                  {copiedId === readingNote.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span className={`font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                        Tersalin
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            </motion.div>
          </motion.article>
        </div>
      ) : (
        <div className="space-y-6 pb-28 md:pb-16 relative">
      {/* Header Utama Fitur Catatan */}
      <UnifiedPageHeader
        isLight={isLight}
        idPrefix="notes-hdr"
        icon={<StickyNote className="w-5 h-5 sm:w-6 sm:h-6" />}
        title="Catatan & Memo"
        rightSlot={
          <button
            type="button"
            onClick={() => {
              primeMicrophoneStream();
              setIsVoiceModalOpen(true);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer shadow-sm active:scale-95 ${
              isLight
                ? 'bg-white text-[#032D22] hover:bg-emerald-50 border-emerald-200/60'
                : 'bg-teal-400 hover:bg-teal-300 text-slate-950 border-teal-300/40'
            }`}
            title="Rekam suara untuk membuat catatan baru secara instan tanpa mengetik"
          >
            <Mic className="w-4 h-4 animate-pulse" />
            <span>Catatan Suara Instan</span>
          </button>
        }
      />

      {/* DAFTAR LEMBARAN CATATAN & FILTER */}
      <div id="riwayat-catatan-container" className="space-y-4">
        <div className="flex items-center justify-end gap-3">
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search
                className={`w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isLight ? 'text-stone-400' : 'text-slate-400'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari catatan..."
                className={`w-full rounded-2xl pl-9 pr-8 py-2 text-xs font-semibold border transition-all outline-hidden ${
                  isLight
                    ? 'bg-[#FFFCF5] border-[#E6DFD1] text-slate-900 placeholder-stone-400 focus:bg-white focus:border-teal-600'
                    : 'bg-[#121A2E] border-[#263449] text-white placeholder-slate-400 focus:border-cyan-400/60'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${
                    isLight ? 'text-stone-400 hover:text-stone-700' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Daftar Lembaran Kertas Catatan */}
        {filteredNotes.length === 0 ? (
          <div
            className={`p-10 sm:p-12 text-center rounded-[26px] border space-y-3.5 relative overflow-hidden ${
              isLight
                ? 'bg-[#FFFCF5] border-[#E8E0D0] text-slate-800 shadow-[0_8px_24px_-6px_rgba(90,72,40,0.08)]'
                : 'bg-[#11192B] border-[#263449] text-slate-300 shadow-xl'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
                isLight
                  ? 'bg-amber-50/80 border-amber-200/70 text-teal-800'
                  : 'bg-[#18233C] border-[#2D3E5E] text-cyan-300'
              }`}
            >
              <Feather className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {searchQuery
                  ? 'Catatan tidak ditemukan'
                  : 'Lembaran catatan masih kosong'}
              </h4>
              <p className={`text-xs max-w-xs mx-auto ${isLight ? 'text-stone-500' : 'text-slate-400'}`}>
                {searchQuery
                  ? 'Coba ubah kata kunci pencarian Anda.'
                  : 'Tekan tombol tambah (+) di pojok kanan bawah untuk membuka halaman kosong menulis catatan.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredNotes.map((note) => {
              const noteNumberBadge = `Catatan ${note.assignedNumber}`;
              const displayDate = formatDisplayDate(note.date, note.timestamp);
              const primaryTag = note.tags && note.tags[0] ? note.tags[0] : 'Umum';
              const catTheme = CATEGORY_PAPER_STYLES[primaryTag] || CATEGORY_PAPER_STYLES.Umum;
              const resolvedTitle =
                note.title && note.title.trim() ? note.title.trim() : noteNumberBadge;
              const isMenuOpen = openMenuNoteId === note.id;
              const isConfirmingDelete = confirmDeleteId === note.id;

              return (
                <motion.article
                  key={note.id}
                  layoutId={!prefersReducedMotion ? `note-card-${note.id}` : undefined}
                  transition={sharedNoteTransition}
                  style={{ borderRadius: 16 }}
                  className={`rounded-2xl border relative transition-colors duration-150 will-change-[transform,opacity] ${
                    isMenuOpen ? 'z-20' : 'z-0'
                  } ${
                    isLight
                      ? `${catTheme.lightCard} text-slate-900 shadow-[0_4px_16px_-4px_rgba(92,74,45,0.08)] hover:shadow-[0_10px_24px_-6px_rgba(92,74,45,0.14)]`
                      : `${catTheme.darkCard} text-white shadow-[0_8px_22px_-6px_rgba(0,0,0,0.45)]`
                  }`}
                >
                  {/* Aksen Pita Kiri */}
                  <div
                    aria-hidden="true"
                    className={`absolute left-0 top-3.5 bottom-3.5 w-[3.5px] rounded-r-full opacity-90 ${catTheme.accentBar}`}
                  />

                  {/* Baris Kartu Ringkas (Klik untuk Buka Halaman Catatan Penuh) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setOpenMenuNoteId(null);
                      setConfirmDeleteId(null);
                      setReadingNoteId(note.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setOpenMenuNoteId(null);
                        setConfirmDeleteId(null);
                        setReadingNoteId(note.id);
                      }
                    }}
                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 pl-5 sm:pl-6 flex items-center justify-between gap-3 cursor-pointer select-none rounded-2xl transition-transform duration-150 active:scale-[0.985] will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <h4
                        className={`text-sm sm:text-base font-extrabold tracking-tight leading-snug truncate ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {resolvedTitle}
                      </h4>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`font-bold px-2 py-0.5 rounded-md border ${
                            isLight ? catTheme.lightBadge : catTheme.darkBadge
                          }`}
                        >
                          {primaryTag}
                        </span>

                        {(note.isVoiceNote || note.audioUrl) && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 font-mono ${
                              isLight
                                ? 'bg-white/80 border-emerald-200 text-emerald-800'
                                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            }`}
                          >
                            <Mic className="w-2.5 h-2.5" /> Suara
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold ml-0.5 ${
                            isLight ? 'text-stone-600' : 'text-slate-300'
                          }`}
                        >
                          <Calendar className="w-3 h-3 opacity-75" />
                          <span>{displayDate}</span>
                        </span>
                      </div>
                    </div>

                    {/* Menu Titik Tiga (⋮) di Sisi Kanan */}
                    <div
                      className="relative shrink-0"
                      data-note-menu-id={note.id}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={`Opsi untuk ${resolvedTitle}`}
                        aria-expanded={isMenuOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(null);
                          setOpenMenuNoteId((prev) => (prev === note.id ? null : note.id));
                        }}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                          isMenuOpen
                            ? isLight
                              ? 'bg-black/10 text-slate-900'
                              : 'bg-white/15 text-white'
                            : isLight
                            ? 'text-stone-600 hover:bg-black/5 hover:text-slate-900'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          className={`absolute right-0 top-full mt-1.5 z-30 min-w-[168px] p-1.5 rounded-xl border shadow-xl ${
                            isLight
                              ? 'bg-[#FFFCF5] border-[#DFD5C0] shadow-stone-900/15'
                              : 'bg-[#121B30] border-[#2D3E60] shadow-black/70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuNoteId(null);
                              setReadingNoteId(note.id);
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                              isLight
                                ? 'text-stone-700 hover:bg-[#F3ECE0]'
                                : 'text-slate-200 hover:bg-[#1B2947]'
                            }`}
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                            <span>Buka Catatan</span>
                          </button>

                          <div
                            className={`my-1 h-[1px] ${
                              isLight ? 'bg-[#ECE4D3]' : 'bg-[#24324D]'
                            }`}
                          />

                          {isConfirmingDelete ? (
                            <div className="p-1 space-y-1.5">
                              <p
                                className={`text-[11px] font-bold px-1 ${
                                  isLight ? 'text-rose-700' : 'text-rose-300'
                                }`}
                              >
                                Hapus catatan ini?
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteNote(note.id);
                                    setConfirmDeleteId(null);
                                    setOpenMenuNoteId(null);
                                    if (readingNoteId === note.id) setReadingNoteId(null);
                                  }}
                                  className="flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer transition-colors"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                    isLight
                                      ? 'text-stone-600 hover:bg-stone-100'
                                      : 'text-slate-300 hover:bg-white/10'
                                  }`}
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(note.id)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                                isLight
                                  ? 'text-rose-600 hover:bg-rose-50'
                                  : 'text-rose-400 hover:bg-rose-500/15'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      {/* TOMBOL TAMBAH BULAT (FAB) -> LANGSUNG BUKA HALAMAN KOSONG */}
      <button
        type="button"
        id="notes-add-fab"
        onClick={openBlankNotePage}
        aria-label="Buat Catatan Baru"
        title="Buka Halaman Kosong untuk Mencatat"
        className={`fixed bottom-[94px] right-4 sm:right-6 md:bottom-8 md:right-8 z-30 w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-95 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          isLight
            ? 'bg-[#032D22] hover:bg-[#043D2E] text-white border border-teal-400/35 shadow-[0_12px_28px_-4px_rgba(3,45,34,0.48)] focus-visible:ring-teal-600'
            : 'bg-gradient-to-br from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-slate-950 border border-cyan-200/60 shadow-[0_12px_28px_-4px_rgba(45,212,191,0.45)] focus-visible:ring-cyan-400'
        }`}
      >
        <Plus className="w-6 h-6 stroke-[2.6]" />
      </button>

      {/* Modal Perekam Catatan Suara Instan */}
      <VoiceNoteRecorderModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onFinishSaveDirectly={handleSaveVoiceNoteDirectly}
        onApplyToForm={handleApplyVoiceToForm}
        theme={theme}
      />
        </div>
      )}
    </LayoutGroup>
  );
};
