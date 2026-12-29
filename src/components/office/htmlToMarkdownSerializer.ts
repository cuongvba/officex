/**
 * Lossless DOM -> Markdown + LaTeX serializer for VisualDocsCanvas ("Soạn" mode).
 * Restores [data-latex] KaTeX nodes back to $...$ / $$...$$ instead of reading innerText,
 * and preserves headings, bold, italic, underline, strikethrough, inline code, lists, and tables.
 */
export function serializeEditorDomToMarkdown(root: HTMLElement): string {
  const wrapPreservingSpaces = (raw: string, marker: string): string => {
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return raw;
    return `${m[1]}${marker}${m[2]}${marker}${m[3]}`;
  };

  const serializeInline = (node: Node, inBold = false, inItalic = false): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\u00A0/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    // 0. Ignore non-content tags from Word/Google Docs/NotebookLM clipboard HTML
    if (tag === 'style' || tag === 'script' || tag === 'meta' || tag === 'link' || tag === 'title') {
      return '';
    }

    // 1. Preserve KaTeX math blocks & inline formulas via data-latex OR <annotation encoding="application/x-tex"> (NotebookLM/ChatGPT/Gemini)
    const dataLatex = el.getAttribute('data-latex');
    if (dataLatex !== null) {
      if (el.classList.contains('block-math')) {
        return `\n\n$$${dataLatex}$$\n\n`;
      }
      return `$${dataLatex}$`;
    }
    if (el.classList.contains('katex-display') || el.classList.contains('katex') || tag === 'math' || tag === 'mjx-container') {
      const ann = el.querySelector('annotation[encoding="application/x-tex"]');
      if (ann?.textContent) {
        const tex = ann.textContent.trim();
        const isDisplay = el.classList.contains('katex-display') || el.getAttribute('display') === 'block';
        return isDisplay ? `\n\n$$${tex}$$\n\n` : `$${tex}$`;
      }
    }

    if (tag === 'br') return '\n';
    if (tag === 'img') {
      const alt = (el.getAttribute('alt') || 'image').replace(/[\[\]]/g, '');
      const src = el.getAttribute('src') || '';
      return src ? `![${alt}](${src})` : '';
    }
    if (tag === 'code' && el.parentElement?.tagName.toLowerCase() !== 'pre') {
      // Never emit ** or * inside backticks; if code contains bold and we aren't already inBold, wrap outside.
      const hasInnerBold = !inBold && Boolean(el.querySelector('strong, b'));
      const inner = Array.from(el.childNodes)
        .map((c) => serializeInline(c, true, true))
        .join('')
        .replace(/`/g, '\\`');
      if (!inner) return '';
      return hasInnerBold ? `**\`${inner}\`**` : `\`${inner}\``;
    }
    if (tag === 'strong' || tag === 'b') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c, true, inItalic)).join('');
      return inBold ? inner : wrapPreservingSpaces(inner, '**');
    }
    if (tag === 'em' || tag === 'i') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c, inBold, true)).join('');
      return inItalic ? inner : wrapPreservingSpaces(inner, '*');
    }
    if (tag === 'span') {
      const fw = el.style?.fontWeight || '';
      const fs = el.style?.fontStyle || '';
      const spanBold = fw === 'bold' || Number(fw) >= 600;
      const spanItalic = fs === 'italic';
      let inner = Array.from(el.childNodes)
        .map((c) => serializeInline(c, inBold || spanBold, inItalic || spanItalic))
        .join('');
      if (spanItalic && !inItalic) inner = wrapPreservingSpaces(inner, '*');
      if (spanBold && !inBold) inner = wrapPreservingSpaces(inner, '**');
      return inner;
    }
    if (tag === 'u') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c, inBold, inItalic)).join('');
      return `<u>${inner}</u>`;
    }
    if (tag === 'del' || tag === 's') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c, inBold, inItalic)).join('');
      return `~~${inner}~~`;
    }
    if (tag === 'mark') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c, inBold, inItalic)).join('');
      return `<mark>${inner}</mark>`;
    }
    if (tag === 'a') {
      const text = Array.from(el.childNodes).map((c) => serializeInline(c, inBold, inItalic)).join('');
      const href = el.getAttribute('href') || '';
      if (href.startsWith('#aegis-eq-')) return text;
      return href ? `[${text}](${href})` : text;
    }

    return Array.from(el.childNodes).map((c) => serializeInline(c, inBold, inItalic)).join('');
  };

  const serializeTable = (tableEl: HTMLElement): string => {
    const rows = Array.from(tableEl.querySelectorAll('tr'));
    if (rows.length === 0) return '';
    const mdRows: string[] = [];
    rows.forEach((tr, rIdx) => {
      const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) => {
        // Ignore the column resizer handle
        const clone = cell.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('.aegis-col-resizer').forEach((r) => r.remove());
        return Array.from(clone.childNodes)
          .map((c) => serializeInline(c, false, false))
          .join('')
          .replace(/([^\s*])\*\*\*\*([^\s*])/g, '$1 $2')
          .replace(/\*\*\*\*/g, '')
          .replace(/\*\*[ \t]+\*\*/g, ' ')
          .replace(/\*\*\$([^$\n]+?)\*\*\$/g, (_m, eq: string) => `**$${eq}$**`)
          .replace(/(?<!\*)\*\$([^$\n]+?)\*\$(?!\*)/g, (_m, eq: string) => `*$${eq}$*`)
          .replace(/\s*\n\s*/g, ' ')
          .replace(/\|/g, '\\|')
          .trim();
      });
      mdRows.push(`| ${cells.join(' | ')} |`);
      if (rIdx === 0) {
        mdRows.push(`| ${cells.map(() => ':---').join(' | ')} |`);
      }
    });
    return `\n\n${mdRows.join('\n')}\n\n`;
  };

  const serializeBlock = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\u00A0/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'style' || tag === 'script' || tag === 'meta' || tag === 'link' || tag === 'title') {
      return '';
    }

    if (el.getAttribute('data-latex') !== null) {
      return el.classList.contains('block-math')
        ? `\n\n$$${el.getAttribute('data-latex')}$$\n\n`
        : `$${el.getAttribute('data-latex')}$`;
    }
    if (el.classList.contains('katex-display') || el.classList.contains('katex')) {
      const ann = el.querySelector('annotation[encoding="application/x-tex"]');
      if (ann?.textContent) {
        const tex = ann.textContent.trim();
        return el.classList.contains('katex-display') ? `\n\n$$${tex}$$\n\n` : `$${tex}$`;
      }
    }

    // Support role="heading" aria-level="N" used by NotebookLM / Google Docs
    const ariaLevel = el.getAttribute('role') === 'heading' ? Number(el.getAttribute('aria-level')) : 0;
    if (ariaLevel >= 1 && ariaLevel <= 6) {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c)).join('').trim();
      return inner ? `\n\n${'#'.repeat(ariaLevel)} ${inner}\n\n` : '';
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const level = Number(tag[1]);
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c)).join('').trim();
      return inner ? `\n\n${'#'.repeat(level)} ${inner}\n\n` : '';
    }
    if (tag === 'pre') {
      const code = (el.textContent || '').replace(/\u00A0/g, ' ').trimEnd();
      return `\n\n\`\`\`\n${code}\n\`\`\`\n\n`;
    }
    if (tag === 'blockquote') {
      const inner = Array.from(el.childNodes).map((c) => serializeInline(c)).join('').trim();
      return `\n\n> ${inner}\n\n`;
    }
    if (tag === 'hr') {
      return '\n\n---\n\n';
    }
    if (tag === 'table') {
      return serializeTable(el);
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '- ';
          return `${prefix}${Array.from(li.childNodes).map((c) => serializeInline(c)).join('').trim()}`;
        });
      return `\n${items.join('\n')}\n`;
    }
    if (tag === 'div' || tag === 'p' || tag === 'section' || tag === 'article' || tag === 'main') {
      // Detect compiled list item divs (have margin-left and first child is bullet/number span)
      const firstChild = el.firstElementChild as HTMLElement | null;
      if (
        tag === 'div' &&
        firstChild?.tagName.toLowerCase() === 'span' &&
        firstChild.classList.contains('select-none')
      ) {
        const marker = (firstChild.textContent || '').trim();
        const mlRem = parseFloat(el.style.marginLeft || '0') || 0;
        const indentSpaces = '  '.repeat(Math.max(0, Math.round(mlRem / 1.4)));
        const restNodes = Array.from(el.childNodes).slice(1);
        const body = restNodes.map((c) => serializeInline(c)).join('').trim();
        const mdMarker = /^\d+\.$/.test(marker) ? `${marker} ` : '- ';
        return `${indentSpaces}${mdMarker}${body}\n`;
      }

      // Wrapper containing block children (tables, headings, lists, paragraphs)
      if (el.querySelector(':scope > table, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > ul, :scope > ol, :scope > p, :scope > div')) {
        return Array.from(el.childNodes).map(serializeBlock).join('');
      }

      const inner = Array.from(el.childNodes).map((c) => serializeInline(c)).join('').trim();
      return inner ? `${inner}\n\n` : '';
    }

    return serializeInline(el);
  };

  const raw = Array.from(root.childNodes).map(serializeBlock).join('');
  return raw
    .replace(/([^\s*])\*\*\*\*([^\s*])/g, '$1 $2')
    .replace(/\*\*\*\*/g, '')
    .replace(/\*\*[ \t]+\*\*/g, ' ')
    .replace(/\*\*\$([^$\n]+?)\*\*\$/g, (_m, eq: string) => `**$${eq}$**`)
    .replace(/(?<!\*)\*\$([^$\n]+?)\*\$(?!\*)/g, (_m, eq: string) => `*$${eq}$*`)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Checks whether clipboard HTML carries meaningful rich formatting (headings, tables,
 * bold/italic, lists, code, or KaTeX math) worth preserving over flat text/plain.
 */
export function hasRichClipboardHtml(html: string): boolean {
  if (!html || html.length < 12) return false;
  return /<(?:h[1-6]|table|tr|th|td|strong|b|em|i|ul|ol|li|pre|blockquote)\b|font-weight\s*:\s*(?:bold|[6-9]00)|role=["']heading["']|katex|application\/x-tex/i.test(
    html,
  );
}

/**
 * Converts rich clipboard HTML (from NotebookLM, Google Docs, Word, ChatGPT, Gemini, Claude)
 * into clean, lossless Markdown + LaTeX preserving headings, tables, bold/italic, lists & math.
 */
export function convertClipboardHtmlToMarkdown(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return serializeEditorDomToMarkdown(doc.body);
}
