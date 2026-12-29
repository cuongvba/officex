/**
 * [Aegis XOffice — PDCA Cycle 2: Scientific Citation (DOI/BibTeX) & Cross-Reference Engine]
 * - 1-Click DOI lookup via CrossRef REST API (0 backend cost, client-native)
 * - Formats references in ISO 690, IEEE, or APA 7
 * - Compiles \cite{key}, \label{fig:...}/\label{tab:...}, and \ref{...} into clickable numbered badges
 */

export type CitationStyle = 'ISO690' | 'IEEE' | 'APA7';

export interface BibEntry {
  key: string;
  type: string;
  title: string;
  authors: string;
  year: string;
  venue?: string;
  doi?: string;
}

export async function fetchBibEntryByDoi(rawDoi: string): Promise<BibEntry> {
  const doi = rawDoi.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  if (!doi || !doi.includes('/')) {
    throw new Error('Mã DOI không hợp lệ (VD: 10.1038/nature12373)');
  }
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Không tìm thấy DOI (${res.status})`);
  }
  const data = (await res.json()) as {
    message?: {
      title?: string[];
      author?: Array<{ family?: string; given?: string }>;
      published?: { 'date-parts'?: number[][] };
      'published-print'?: { 'date-parts'?: number[][] };
      'container-title'?: string[];
      type?: string;
      DOI?: string;
    };
  };
  const m = data.message || {};
  const authorsArr = (m.author || []).slice(0, 6).map((a) => [a.family, a.given].filter(Boolean).join(', '));
  const authors = authorsArr.length > 0 ? authorsArr.join('; ') : 'Unknown Author';
  const year = String(
    m.published?.['date-parts']?.[0]?.[0] ||
      m['published-print']?.['date-parts']?.[0]?.[0] ||
      new Date().getFullYear(),
  );
  const firstAuthorSlug = (m.author?.[0]?.family || 'ref').toLowerCase().replace(/[^a-z0-9]/g, '') || 'ref';
  const title = (m.title?.[0] || 'Untitled Scientific Work').replace(/\s+/g, ' ').trim();
  const venue = (m['container-title']?.[0] || '').trim() || undefined;

  return {
    key: `${firstAuthorSlug}${year}`,
    type: m.type === 'book' ? 'book' : 'article',
    title,
    authors,
    year,
    venue,
    doi: m.DOI || doi,
  };
}

export function formatBibEntry(entry: BibEntry, style: CitationStyle, index: number): string {
  const doiSuffix = entry.doi ? ` https://doi.org/${entry.doi}` : '';
  if (style === 'IEEE') {
    return `[${index}] ${entry.authors}, "${entry.title},"${entry.venue ? ` *${entry.venue}*,` : ''} ${entry.year}.${doiSuffix}`;
  }
  if (style === 'APA7') {
    return `${entry.authors} (${entry.year}). ${entry.title}.${entry.venue ? ` *${entry.venue}*.` : ''}${doiSuffix}`;
  }
  // ISO 690 (default academic monograph standard)
  return `[${index}] ${entry.authors.toUpperCase()}, ${entry.year}. ${entry.title}.${entry.venue ? ` *${entry.venue}*.` : ''}${doiSuffix}`;
}

export function buildBibtexBlock(entry: BibEntry): string {
  const lines = [
    `@${entry.type}{${entry.key},`,
    `  author = {${entry.authors}},`,
    `  title = {${entry.title}},`,
    ...(entry.venue ? [`  journal = {${entry.venue}},`] : []),
    `  year = {${entry.year}},`,
    ...(entry.doi ? [`  doi = {${entry.doi}},`] : []),
    `}`,
  ];
  return lines.join('\n');
}

/** Parses inline `@article{key, ...}` BibTeX blocks from a document. */
export function parseBibtexEntries(content: string): { cleaned: string; entries: Record<string, BibEntry> } {
  const entries: Record<string, BibEntry> = {};
  if (!content.includes('@')) return { cleaned: content, entries };

  const cleaned = content.replace(
    /```bibtex\s*([\s\S]*?)```|@(article|book|inproceedings|misc)\{([^,\s]+),([\s\S]*?)\n\}/gi,
    (full, fenced: string | undefined, directType: string | undefined, directKey: string | undefined, directBody: string | undefined) => {
      const parseOne = (type: string, key: string, body: string) => {
        const getField = (name: string) => {
          const m = body.match(new RegExp(`${name}\\s*=\\s*[{\"]([\\s\\S]*?)[}\"]`, 'i'));
          return m ? m[1].replace(/\s+/g, ' ').trim() : '';
        };
        entries[key.trim()] = {
          key: key.trim(),
          type: type.toLowerCase(),
          title: getField('title') || key,
          authors: getField('author') || 'Unknown',
          year: getField('year') || '',
          venue: getField('journal') || getField('booktitle') || getField('publisher') || undefined,
          doi: getField('doi') || undefined,
        };
      };

      if (fenced) {
        const re = /@(article|book|inproceedings|misc)\{([^,\s]+),([\s\S]*?)\n\s*\}/gi;
        let m: RegExpExecArray | null;
        while ((m = re.exec(fenced)) !== null) {
          parseOne(m[1], m[2], m[3]);
        }
        return '';
      }
      if (directType && directKey && directBody) {
        parseOne(directType, directKey, directBody);
        return '';
      }
      return full;
    },
  );

  return { cleaned, entries };
}

/**
 * Resolves \cite{...}, \label{fig:/tab:/thm:...}, and \ref{...} inside a document,
 * returning tokenized HTML badges + an auto-generated References block when citations exist.
 */
export function preprocessCitationsAndCrossRefs(
  input: string,
  mediaTokens: Record<string, string>,
  nextTokenId: () => number,
  style: CitationStyle = 'ISO690',
): string {
  if (!input || (!input.includes('\\cite{') && !input.includes('\\ref{') && !input.includes('@'))) {
    return input;
  }

  const { cleaned, entries } = parseBibtexEntries(input);
  let out = cleaned;

  // 1. Collect figure / table / theorem labels: \label{fig:foo}, \label{tab:bar}, \label{thm:baz}
  const labelMap: Record<string, { label: string; id: string }> = {};
  let figCount = 0;
  let tabCount = 0;
  let thmCount = 0;

  out = out.replace(/\\label\{((?:fig|tab|thm|sec):[a-zA-Z0-9_:-]+)\}/g, (_m, key: string) => {
    let display = key;
    if (key.startsWith('fig:')) display = `Hình ${++figCount}`;
    else if (key.startsWith('tab:')) display = `Bảng ${++tabCount}`;
    else if (key.startsWith('thm:')) display = `Định lý ${++thmCount}`;
    else display = `Mục ${key.slice(4)}`;
    const anchorId = `aegis-ref-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    labelMap[key] = { label: display, id: anchorId };
    const tok = `__AEGIS_REF_ANCHOR_${nextTokenId()}__`;
    mediaTokens[tok] = `<span id="${anchorId}" class="inline-flex items-center px-1.5 py-0.5 mr-1 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[0.82em] font-bold">${display}</span>`;
    return tok;
  });

  // 2. Resolve \ref{key}
  out = out.replace(/\\ref\{([a-zA-Z0-9_:-]+)\}/g, (_m, key: string) => {
    const info = labelMap[key];
    const tok = `__AEGIS_REF_LINK_${nextTokenId()}__`;
    if (info) {
      mediaTokens[tok] = `<a href="#${info.id}" class="text-sky-700 font-semibold hover:underline">${info.label}</a>`;
    } else {
      mediaTokens[tok] = `<span class="text-amber-600 font-mono text-[0.85em]">[?${key}]</span>`;
    }
    return tok;
  });

  // 3. Resolve \cite{k1, k2} and build ordered bibliography
  const citedOrder: string[] = [];
  const getCiteNum = (key: string): number => {
    const idx = citedOrder.indexOf(key);
    if (idx >= 0) return idx + 1;
    citedOrder.push(key);
    return citedOrder.length;
  };

  out = out.replace(/\\cite\{([^}]+)\}/g, (_m, rawKeys: string) => {
    const keys = rawKeys
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (keys.length === 0) return '';
    const links = keys
      .map((k) => {
        const num = getCiteNum(k);
        const anchor = `aegis-bib-${k.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const titleAttr = entries[k]?.title ? ` title="${entries[k].title.replace(/"/g, '&quot;')}"` : '';
        return `<a href="#${anchor}"${titleAttr} class="text-indigo-700 font-bold hover:underline">${num}</a>`;
      })
      .join(', ');
    const tok = `__AEGIS_CITE_${nextTokenId()}__`;
    mediaTokens[tok] = `<sup class="text-[0.78em] mx-0.5 select-text">[${links}]</sup>`;
    return tok;
  });

  // 4. Append formatted Bibliography section if there are BibTeX entries or citations
  const allKeys = [...citedOrder, ...Object.keys(entries).filter((k) => !citedOrder.includes(k))];
  if (allKeys.length > 0 && Object.keys(entries).length > 0) {
    const itemsHtml = allKeys
      .map((k, idx) => {
        const entry = entries[k];
        const anchor = `aegis-bib-${k.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const formatted = entry
          ? formatBibEntry(entry, style, idx + 1)
              .replace(/\*([^*]+)\*/g, '<em>$1</em>')
              .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noreferrer" class="text-sky-700 hover:underline">$1</a>')
          : `[${idx + 1}] <em>Thiếu mục BibTeX cho khóa <code>${k}</code></em>`;
        return `<li id="${anchor}" class="text-[0.9em] text-slate-700 leading-relaxed">${formatted}</li>`;
      })
      .join('');
    const bibTok = `__AEGIS_BIB_BLOCK_${nextTokenId()}__`;
    mediaTokens[bibTok] = `<section class="mt-6 pt-3 border-t-2 border-slate-200"><h2 class="text-base font-black text-slate-900 uppercase tracking-wide mb-2">Tài liệu tham khảo (${style})</h2><ol class="space-y-1.5 list-none pl-0">${itemsHtml}</ol></section>`;
    out = `${out.trimEnd()}\n\n${bibTok}`;
  }

  return out;
}
