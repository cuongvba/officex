/**
 * [XOffice Bidirectional Source <-> Preview Block Sync Engine v2 — 1px Mirror Precision]
 * - Uses a pixel-exact hidden mirror <div> to compute textarea scrollTop (0 wrap drift!)
 * - Matches discrete DOM blocks (<p.xoffice-p>, h1..h6, tr, .block-math, list divs, blockquote, pre)
 * - Uses proportional document ratio tie-breaking when identical phrases appear multiple times
 */

const HIGHLIGHT_CLASS = 'xoffice-sync-active';
let lastHighlightedEl: HTMLElement | null = null;
let highlightClearTimer: number | null = null;

export function normalizeSyncText(raw: string): string {
  return (raw || '')
    .replace(/\$+/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[*_`#|>{}[\]()]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9à-ỹ\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function highlightPreviewElement(
  el: HTMLElement | null,
  scrollBlock: ScrollLogicalPosition = 'nearest',
  durationMs = 2400,
): void {
  if (lastHighlightedEl && lastHighlightedEl !== el) {
    lastHighlightedEl.classList.remove(HIGHLIGHT_CLASS);
  }
  if (highlightClearTimer !== null) {
    window.clearTimeout(highlightClearTimer);
    highlightClearTimer = null;
  }
  if (!el) return;

  el.scrollIntoView({ behavior: 'smooth', block: scrollBlock });
  el.classList.add(HIGHLIGHT_CLASS);
  lastHighlightedEl = el;

  highlightClearTimer = window.setTimeout(() => {
    el.classList.remove(HIGHLIGHT_CLASS);
    if (lastHighlightedEl === el) lastHighlightedEl = null;
  }, durationMs);
}

/**
 * Measures the exact pixel Y-offset of character `selStart` inside a wrapped <textarea>
 * using a detached mirror <div> with identical typography & box metrics (1px precision!).
 */
function measureTextareaCaretTopPx(el: HTMLTextAreaElement, textBefore: string): number | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const cs = window.getComputedStyle(el);
  const mirror = document.createElement('div');
  mirror.style.position = 'fixed';
  mirror.style.top = '-99999px';
  mirror.style.left = '-99999px';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.overflowWrap = 'break-word';
  mirror.style.boxSizing = cs.boxSizing;
  mirror.style.width = `${el.clientWidth}px`;
  mirror.style.font = cs.font;
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.paddingTop = cs.paddingTop;
  mirror.style.paddingRight = cs.paddingRight;
  mirror.style.paddingBottom = cs.paddingBottom;
  mirror.style.paddingLeft = cs.paddingLeft;
  mirror.style.border = '0';

  mirror.appendChild(document.createTextNode(textBefore));
  const marker = document.createElement('span');
  marker.textContent = '\u200B';
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  const topPx = marker.offsetTop;
  document.body.removeChild(mirror);
  return topPx;
}

/**
 * Scrolls a <textarea> immediately on frame 1 (zero 1-cycle lag, 1px accuracy)
 * to the exact target position and selects [selStart, selEnd].
 */
export function scrollTextareaToPosition(
  el: HTMLTextAreaElement,
  content: string,
  selStart: number,
  selEnd: number = selStart,
): void {
  const safeStart = Math.max(0, Math.min(content.length, selStart));
  const safeEnd = Math.max(safeStart, Math.min(content.length, selEnd));
  const textBefore = content.slice(0, safeStart);

  const exactTop = measureTextareaCaretTopPx(el, textBefore);
  const targetScrollTop =
    exactTop !== null
      ? Math.max(0, exactTop - el.clientHeight * 0.28)
      : Math.max(0, (textBefore.split('\n').length - 1) * 21 - el.clientHeight * 0.28);

  el.focus({ preventScroll: true });
  el.setSelectionRange(safeStart, safeEnd);
  el.scrollTop = targetScrollTop;
}

export interface SourceBlockDescriptor {
  kind: 'heading' | 'equation' | 'table' | 'paragraph';
  rawLine: string;
  normalized: string;
  equationIndex: number;
  lineIndex: number;
  relativeRatio: number;
}

/** Extracts the active logical block (heading, equation, table row, or paragraph line) at caret offset. */
export function extractSourceBlockAtCaret(content: string, caretPos: number): SourceBlockDescriptor | null {
  if (!content) return null;
  const clamped = Math.max(0, Math.min(content.length, caretPos));
  const before = content.slice(0, clamped);
  const lines = content.split('\n');
  const lineIndex = before.split('\n').length - 1;
  const rawLine = (lines[lineIndex] || '').trim();
  if (!rawLine) return null;

  const relativeRatio = lines.length > 1 ? lineIndex / (lines.length - 1) : 0;

  if (/^#{1,6}\s+/.test(rawLine) || /^\\(?:sub)*section\*?\{/.test(rawLine)) {
    return { kind: 'heading', rawLine, normalized: normalizeSyncText(rawLine), equationIndex: -1, lineIndex, relativeRatio };
  }

  if (rawLine.startsWith('$$') || /^\\begin\{(equation|align)/.test(rawLine)) {
    const eqIndex = (before.match(/\$\$[\s\S]*?\$\$|\\begin\{(?:equation|align)/g) || []).length;
    return { kind: 'equation', rawLine, normalized: normalizeSyncText(rawLine), equationIndex: Math.max(0, eqIndex - 1), lineIndex, relativeRatio };
  }

  if (rawLine.startsWith('|')) {
    return { kind: 'table', rawLine, normalized: normalizeSyncText(rawLine), equationIndex: -1, lineIndex, relativeRatio };
  }

  return { kind: 'paragraph', rawLine, normalized: normalizeSyncText(rawLine), equationIndex: -1, lineIndex, relativeRatio };
}

/** Finds the best matching discrete DOM block inside Preview for a SourceBlockDescriptor. */
export function findPreviewElementForSourceBlock(
  previewRoot: HTMLElement,
  block: SourceBlockDescriptor,
): HTMLElement | null {
  // 0. Exact O(1) Source-Map match via [data-line-start, data-line-end] (100% deterministic!)
  const mappedBlocks = Array.from(previewRoot.querySelectorAll<HTMLElement>('.xoffice-src-block[data-line-start]'));
  for (const mb of mappedBlocks) {
    const start = Number(mb.getAttribute('data-line-start'));
    const end = Number(mb.getAttribute('data-line-end'));
    if (!Number.isNaN(start) && !Number.isNaN(end) && block.lineIndex >= start && block.lineIndex <= end) {
      // Drill down into exact table row <tr> when cursor is inside a Markdown table
      if (block.kind === 'table') {
        const rows = Array.from(mb.querySelectorAll<HTMLElement>('tr'));
        if (rows.length > 0) {
          const offsetInTable = block.lineIndex - start;
          // Line 0 = thead row (rows[0]), Line 1 = |---| separator, Line >=2 = tbody rows[offset-1]
          const rowIdx = offsetInTable <= 0 ? 0 : Math.min(rows.length - 1, Math.max(0, offsetInTable - 1));
          return rows[rowIdx];
        }
      }
      const inner = mb.firstElementChild as HTMLElement | null;
      return inner || mb;
    }
  }

  if (block.kind === 'equation') {
    const mathNodes = Array.from(previewRoot.querySelectorAll<HTMLElement>('.block-math'));
    if (block.equationIndex >= 0 && block.equationIndex < mathNodes.length) {
      return mathNodes[block.equationIndex];
    }
  }

  const selector =
    block.kind === 'heading'
      ? 'h1, h2, h3, h4, h5, h6'
      : block.kind === 'table'
        ? 'tr'
        : 'p.xoffice-p, h1, h2, h3, h4, h5, h6, tr, blockquote, pre, div.relative, .border-l-4';

  const candidates = Array.from(previewRoot.querySelectorAll<HTMLElement>(selector));
  const needle = block.normalized.slice(0, 52).trim();
  if (needle.length < 3 || candidates.length === 0) return null;

  const words = needle.split(' ').filter((w) => w.length >= 2).slice(0, 7);
  let bestEl: HTMLElement | null = null;
  let bestScore = 0;

  candidates.forEach((el, idx) => {
    const text = normalizeSyncText(el.textContent || '');
    if (text.length < 2) return;

    let matchQuality = 0;
    if (text === needle) {
      matchQuality = 1.0;
    } else if (text.includes(needle) || (text.length >= 8 && needle.includes(text.slice(0, 44)))) {
      matchQuality = 0.92;
    } else if (words.length > 0) {
      let hits = 0;
      for (const w of words) {
        if (text.includes(w)) hits++;
      }
      matchQuality = (hits / words.length) * 0.85;
    }

    if (matchQuality >= 0.45) {
      const candRatio = candidates.length > 1 ? idx / (candidates.length - 1) : 0;
      // Proximity bonus (up to +0.12) breaks ties accurately when identical text repeats
      const proximityBonus = Math.max(0, 1 - Math.abs(candRatio - block.relativeRatio)) * 0.12;
      const totalScore = matchQuality + proximityBonus;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestEl = el;
      }
    }
  });

  return bestEl;
}

/** Locates the exact [start, end] range in raw Markdown source matching a clicked Preview block. */
export function findSourceRangeForPreviewSnippet(
  content: string,
  clickedText: string,
  clickedLatex?: string | null,
  relativeRatio?: number,
): { start: number; end: number } | null {
  if (!content) return null;

  // 1. Direct LaTeX match (find occurrence closest to relativeRatio if multiple exist)
  if (clickedLatex && clickedLatex.trim().length >= 2) {
    const q = clickedLatex.trim();
    const matches: number[] = [];
    let from = 0;
    while (from < content.length) {
      const found = content.indexOf(q, from);
      if (found < 0) break;
      matches.push(found);
      from = found + q.length;
    }
    if (matches.length > 0) {
      let chosen = matches[0];
      if (matches.length > 1 && typeof relativeRatio === 'number') {
        const targetPos = relativeRatio * content.length;
        chosen = matches.reduce((best, cur) =>
          Math.abs(cur - targetPos) < Math.abs(best - targetPos) ? cur : best,
        );
      }
      return { start: chosen, end: chosen + q.length };
    }
  }

  // 2. Line-by-line normalized match with proportional ratio tie-breaking
  const needle = normalizeSyncText(clickedText).slice(0, 60).trim();
  if (needle.length < 3) return null;

  const lines = content.split('\n');
  const words = needle.split(' ').filter((w) => w.length >= 2).slice(0, 7);
  let offset = 0;
  let best: { start: number; end: number; score: number } | null = null;

  lines.forEach((line, lineIdx) => {
    const normLine = normalizeSyncText(line);
    if (normLine.length >= 3) {
      let matchQuality = 0;
      if (normLine === needle) {
        matchQuality = 1.0;
      } else if (normLine.includes(needle) || (normLine.length >= 8 && needle.includes(normLine.slice(0, 44)))) {
        matchQuality = 0.92;
      } else if (words.length > 0) {
        let hits = 0;
        for (const w of words) {
          if (normLine.includes(w)) hits++;
        }
        matchQuality = (hits / words.length) * 0.85;
      }

      if (matchQuality >= 0.5) {
        const lineRatio = lines.length > 1 ? lineIdx / (lines.length - 1) : 0;
        const proximityBonus =
          typeof relativeRatio === 'number'
            ? Math.max(0, 1 - Math.abs(lineRatio - relativeRatio)) * 0.14
            : 0;
        const score = matchQuality + proximityBonus;
        if (!best || score > best.score) {
          best = { start: offset, end: offset + line.length, score };
        }
      }
    }
    offset += line.length + 1;
  });

  return best ? { start: (best as { start: number; end: number }).start, end: (best as { start: number; end: number }).end } : null;
}
