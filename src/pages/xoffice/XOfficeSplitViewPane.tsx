import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, GripVertical, Sigma, X } from 'lucide-react';
import { PaginatedA4Viewer } from '@/components/office/PaginatedA4Viewer';
import {
  convertClipboardHtmlToMarkdown,
  hasRichClipboardHtml,
} from '@/components/office/htmlToMarkdownSerializer';
import {
  extractScientificOutline,
  type ScientificOutlineItem,
} from '@/pages/free-office/latexTranslationShield';
import {
  buildXOfficePaperClassName,
  type XOfficeDocumentStyle,
} from './xofficeStyle.types';
import {
  extractSourceBlockAtCaret,
  findPreviewElementForSourceBlock,
  findSourceRangeForPreviewSnippet,
  highlightPreviewElement,
  scrollTextareaToPosition,
} from './xofficeBlockSync';

interface XOfficeSplitViewPaneProps {
  viewMode: 'split' | 'reader';
  title: string;
  content: string;
  debouncedContent: string;
  onChangeContent: (next: string) => void;
  onSmartPaste: (insertedText: string, selStart: number, selEnd: number, sourceLabel?: string) => void;
  pdfPreviewUrl: string | null;
  showOutline: boolean;
  onCloseOutlineMobile?: () => void;
  docStyle: XOfficeDocumentStyle;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

export const XOfficeSplitViewPane: React.FC<XOfficeSplitViewPaneProps> = ({
  viewMode,
  title,
  content,
  debouncedContent,
  onChangeContent,
  onSmartPaste,
  pdfPreviewUrl,
  showOutline,
  onCloseOutlineMobile,
  docStyle,
  textareaRef,
}) => {
  const { t } = useTranslation('freeOffice');
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const previewSectionRef = useRef<HTMLElement | null>(null);

  const [outlineWidth, setOutlineWidth] = useState(232);
  const [splitPct, setSplitPct] = useState(44);
  const [mobileSplitPct, setMobileSplitPct] = useState(42);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const outline = useMemo(() => extractScientificOutline(debouncedContent), [debouncedContent]);

  const startResizeOutline = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = outlineWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(170, Math.min(380, startW + (ev.clientX - startX)));
      setOutlineWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResizeSplit = (e: React.PointerEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (isDesktop) {
        if (rect.width <= 0) return;
        const pct = ((ev.clientX - rect.left) / rect.width) * 100;
        setSplitPct(Math.max(22, Math.min(78, Math.round(pct))));
      } else {
        if (rect.height <= 0) return;
        const pct = ((ev.clientY - rect.top) / rect.height) * 100;
        setMobileSplitPct(Math.max(20, Math.min(80, Math.round(pct))));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const scrollPreviewToOutlineItem = (item: ScientificOutlineItem) => {
    const container = previewSectionRef.current;
    if (!container) return;

    let targetEl: HTMLElement | null = null;

    if (item.kind === 'equation') {
      const eqItems = outline.filter((o) => o.kind === 'equation');
      const eqIdx = eqItems.findIndex((o) => o.id === item.id);
      const mathNodes = container.querySelectorAll<HTMLElement>('.block-math');
      if (eqIdx >= 0 && eqIdx < mathNodes.length) {
        targetEl = mathNodes[eqIdx];
      }
    } else {
      const norm = (s: string) =>
        s.toLowerCase().replace(/[^a-z0-9à-ỹ\s]/gi, ' ').replace(/\s+/g, ' ').trim();
      const needle = norm(item.label);
      const headings = Array.from(container.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'));

      // 1. Exact or prefix/substring match against rendered heading text
      targetEl =
        headings.find((h) => {
          const hText = norm(h.textContent || '');
          return hText === needle || (needle.length >= 4 && (hText.includes(needle) || needle.includes(hText)));
        }) || null;

      // 2. Positional fallback by heading order in outline
      if (!targetEl) {
        const headingItems = outline.filter((o) => o.kind === 'heading');
        const hIdx = headingItems.findIndex((o) => o.id === item.id);
        if (hIdx >= 0 && hIdx < headings.length) {
          targetEl = headings[hIdx];
        }
      }
    }

    if (targetEl) {
      highlightPreviewElement(targetEl, 'start', 2000);
    }
  };

  const jumpToOutlineItem = (item: ScientificOutlineItem) => {
    // 1. Always scroll & highlight the Preview / Reader panel to the exact matching heading or equation
    scrollPreviewToOutlineItem(item);

    // 2. If in Split mode, immediately scroll & place caret in the source editor (zero 1-cycle lag!)
    if (viewMode === 'split') {
      const el = textareaRef.current;
      if (el) {
        const lines = content.split('\n');
        const pos = lines.slice(0, item.line).join('\n').length + (item.line > 0 ? 1 : 0);
        const lineEnd = pos + (lines[item.line]?.length || 0);
        scrollTextareaToPosition(el, content, pos, lineEnd);
      }
    }

    // 3. Auto-close mobile outline drawer after selection
    if (!isDesktop && onCloseOutlineMobile) {
      onCloseOutlineMobile();
    }
  };

  const syncPreviewFromSourceCaret = (caretPos: number, scrollBehavior: ScrollLogicalPosition = 'nearest') => {
    const previewRoot = previewSectionRef.current;
    if (!previewRoot || viewMode !== 'split') return;
    const block = extractSourceBlockAtCaret(content, caretPos);
    if (!block) return;
    const targetEl = findPreviewElementForSourceBlock(previewRoot, block);
    if (targetEl) {
      highlightPreviewElement(targetEl, scrollBehavior, 2200);
    }
  };

  const handlePreviewClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || target.closest('button, input, select')) return;

    const blockSelector = 'p.xoffice-p, h1, h2, h3, h4, h5, h6, tr, .block-math, blockquote, pre, div.relative, .border-l-4';
    const latexEl = target.closest('[data-latex]') as HTMLElement | null;
    const blockEl = (target.closest(blockSelector) || latexEl) as HTMLElement | null;

    if (blockEl) {
      highlightPreviewElement(blockEl, 'nearest', 2000);
    }

    if (viewMode !== 'split' || !textareaRef.current || !previewSectionRef.current) return;

    // 1. Exact O(1) Source-Map jump via [data-line-start, data-line-end]
    const srcBlockEl = target.closest('.xoffice-src-block[data-line-start]') as HTMLElement | null;
    if (srcBlockEl) {
      const startLine = Number(srcBlockEl.getAttribute('data-line-start'));
      if (!Number.isNaN(startLine)) {
        let targetLine = startLine;
        const clickedRow = target.closest('tr') as HTMLTableRowElement | null;
        if (clickedRow) {
          const allRows = Array.from(srcBlockEl.querySelectorAll<HTMLTableRowElement>('tr'));
          const rowIdx = allRows.indexOf(clickedRow);
          if (rowIdx > 0) {
            // Skip Markdown separator line (| --- |) at startLine + 1
            targetLine = startLine + rowIdx + 1;
          }
        }
        const lines = content.split('\n');
        const clampedLine = Math.max(0, Math.min(lines.length - 1, targetLine));
        const pos = lines.slice(0, clampedLine).join('\n').length + (clampedLine > 0 ? 1 : 0);
        const lineEnd = pos + (lines[clampedLine]?.length || 0);
        scrollTextareaToPosition(textareaRef.current, content, pos, lineEnd);
        return;
      }
    }

    // 2. Fallback: proportional ratio snippet search
    const allBlocks = Array.from(previewSectionRef.current.querySelectorAll<HTMLElement>(blockSelector));
    const blockIdx = blockEl ? allBlocks.indexOf(blockEl) : -1;
    const relativeRatio =
      blockIdx >= 0 && allBlocks.length > 1 ? blockIdx / (allBlocks.length - 1) : undefined;

    const clickedLatex = latexEl?.getAttribute('data-latex') || null;
    const clickedText = (blockEl?.textContent || target.textContent || '').trim();
    const range = findSourceRangeForPreviewSnippet(content, clickedText, clickedLatex, relativeRatio);
    if (range) {
      scrollTextareaToPosition(textareaRef.current, content, range.start, range.end);
    }
  };

  const paperClass = buildXOfficePaperClassName(docStyle);
  const paperVars = { '--xoffice-math-scale': `${docStyle.mathScale}em` } as React.CSSProperties;

  return (
    <div className="flex-1 min-h-0 flex gap-0 overflow-hidden print:block print:h-auto">
      {/* Zone 1: Resizable Outline & Equations Sidebar (Desktop inline + Mobile slide-over drawer) */}
      {showOutline && (
        <>
          <aside
            style={{ width: isDesktop ? `${outlineWidth}px` : undefined }}
            className={`${
              isDesktop
                ? 'flex shrink-0'
                : 'fixed inset-y-12 left-2 z-50 w-72 max-w-[82vw] flex shadow-2xl'
            } flex-col rounded-2xl bg-slate-900/95 border border-slate-700/90 p-2.5 overflow-y-auto backdrop-blur-md print:hidden`}
          >
            <div className="flex items-center justify-between gap-1.5 text-xs font-black text-cyan-300 mb-2 px-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('reader.outline')}</span>
              </div>
              {!isDesktop && onCloseOutlineMobile && (
                <button type="button" onClick={onCloseOutlineMobile} className="p-0.5 text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {outline.length === 0 ? (
              <p className="text-[11px] text-slate-500 px-1 leading-relaxed">{t('reader.noOutline')}</p>
            ) : (
              <ul className="space-y-0.5">
                {outline.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => jumpToOutlineItem(item)}
                      className={`w-full text-left flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] hover:bg-slate-800/90 transition-colors ${
                        item.kind === 'equation'
                          ? 'text-amber-300/90 font-mono bg-amber-500/5'
                          : item.level === 1
                            ? 'text-slate-100 font-bold'
                            : 'text-slate-400 pl-4'
                      }`}
                      title={item.label}
                    >
                      {item.kind === 'equation' && <Sigma className="w-3 h-3 shrink-0" />}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto pt-2.5 border-t border-slate-800 text-[10px] text-slate-500 px-1">
              {t('reader.clickHint')}
            </div>
          </aside>

          {/* Outline Resize Handle */}
          <div
            onPointerDown={startResizeOutline}
            className="hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center group print:hidden"
            title="Kéo để thay đổi độ rộng Mục lục"
          >
            <div className="w-0.5 h-12 rounded-full bg-slate-800 group-hover:bg-cyan-400 transition-colors" />
          </div>
        </>
      )}

      {/* Zone 2 & 3: Resizable Source + Print-Fidelity A4 Paper Preview */}
      <div
        ref={splitContainerRef}
        className={`flex-1 min-w-0 min-h-0 flex ${
          isDesktop ? 'flex-row' : 'flex-col'
        } overflow-hidden print:block print:h-auto`}
      >
        {viewMode === 'split' && (
          <>
            <section
              style={isDesktop ? { width: `${splitPct}%` } : { height: `${mobileSplitPct}%` }}
              className="shrink-0 min-w-0 min-h-0 flex flex-col rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden print:hidden"
            >
              <div className="h-8 shrink-0 px-3 border-b border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-400">
                <span>{pdfPreviewUrl ? 'PDF Original Preview' : t('editor.sourceHeader')}</span>
                <span className="font-mono text-[10px] text-slate-500">{splitPct}%</span>
              </div>
              {pdfPreviewUrl ? (
                <iframe src={pdfPreviewUrl} title={title} className="flex-1 w-full border-0 bg-slate-900" />
              ) : (
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => {
                    onChangeContent(e.target.value);
                    syncPreviewFromSourceCaret(e.target.selectionStart ?? 0, 'nearest');
                  }}
                  onClick={(e) => syncPreviewFromSourceCaret(e.currentTarget.selectionStart ?? 0, 'center')}
                  onKeyUp={(e) => {
                    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
                      syncPreviewFromSourceCaret(e.currentTarget.selectionStart ?? 0, 'nearest');
                    }
                  }}
                  onPaste={(e) => {
                    const el = e.currentTarget;
                    const selStart = el.selectionStart ?? content.length;
                    const selEnd = el.selectionEnd ?? content.length;
                    const html = e.clipboardData.getData('text/html');
                    const plain = e.clipboardData.getData('text/plain');

                    // 1. Rich HTML Paste (NotebookLM, Google Docs, Word, ChatGPT, Gemini) -> preserves Headings, Tables, Bold, Italic, Lists & KaTeX!
                    if (html && hasRichClipboardHtml(html)) {
                      const md = convertClipboardHtmlToMarkdown(html);
                      if (md.trim()) {
                        e.preventDefault();
                        onSmartPaste(md, selStart, selEnd, 'Rich HTML (NotebookLM / Word / Docs)');
                        return;
                      }
                    }

                    // 2. Plain text Google Docs escaped LaTeX (\$...\$)
                    if (plain && plain.length > 80 && /\\\$[\s\S]{1,120}\\\$/.test(plain)) {
                      e.preventDefault();
                      onSmartPaste(plain, selStart, selEnd, 'Google Docs LaTeX');
                    }
                  }}
                  placeholder={t('editor.placeholder')}
                  spellCheck={false}
                  className="flex-1 w-full resize-none bg-slate-950/90 p-4 font-mono text-[13px] leading-relaxed text-slate-100 focus:outline-none"
                />
              )}
            </section>

            {/* Draggable Split Handle */}
            <div
              onPointerDown={startResizeSplit}
              className={`${
                isDesktop ? 'w-2.5 cursor-col-resize flex-col' : 'h-2.5 cursor-row-resize flex-row'
              } shrink-0 flex items-center justify-center group select-none print:hidden`}
              title="Kéo để thay đổi tỷ lệ Soạn / Xem"
            >
              <GripVertical
                className={`w-3.5 h-3.5 text-slate-600 group-hover:text-sky-400 transition-colors ${
                  isDesktop ? '' : 'rotate-90'
                }`}
              />
            </div>
          </>
        )}

        {/* Print-Fidelity A4/Letter/A5 Paginated Paper Preview */}
        <section
          ref={previewSectionRef}
          onClick={handlePreviewClick}
          style={paperVars}
          className={`flex-1 min-w-0 min-h-0 flex flex-col rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden print:border-0 print:bg-white print:overflow-visible ${paperClass}`}
        >
          <PaginatedA4Viewer
            content={debouncedContent}
            pageHeader={title}
            zoomPct={docStyle.zoomPct}
            fontFamily={docStyle.fontFamily}
            fontSizePx={docStyle.fontSizePx}
            lineHeight={docStyle.lineHeight}
            marginPreset={docStyle.marginPreset}
            twoColumnExam={docStyle.twoColumn}
            paperSize={docStyle.paperSize}
            orientation={docStyle.orientation}
          />
        </section>
      </div>
    </div>
  );
};
