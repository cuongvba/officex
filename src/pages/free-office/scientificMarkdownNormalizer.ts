/**
 * [Aegis Free Office — Scientific & Google Docs Markdown-LaTeX Normalizer]
 * Repairs real-world academic Markdown exports (Google Docs, Notion, Pandoc):
 * 1. Unescapes Google Docs LaTeX (\$...\$ / \$\$...\$\$, \\cmd, \=, \-, \+, \_, \), \<, \>, \!)
 * 2. Fixes broken bold/italic math boundaries (**$x**$ -> **$x$**, *$x*$ -> *$x$*)
 * 3. Repairs italic-corrupted subscripts inside math (\mathbb{H}*4 -> \mathbb{H}_4)
 * 4. Converts embedded RFC-4180 CSV tables into crisp Markdown pipe tables
 * 5. Auto-fences unescaped Python/code blocks (import/def blocks)
 */

export interface NormalizationStats {
  unescapedMath: number;
  repairedBoldMath: number;
  repairedSubscripts: number;
  convertedTables: number;
  fencedCodeBlocks: number;
}

export interface NormalizationResult {
  normalized: string;
  changed: boolean;
  stats: NormalizationStats;
}

export function detectGoogleDocsEscapedLatex(input: string): boolean {
  if (!input) return false;
  return /\\\$[\s\S]{1,120}\\\$/.test(input) || /\\\$\\\$/.test(input);
}

function parseCsvLine(line: string): string[] | null {
  if (!line.includes(',')) return null;
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  let inMath = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '$' && line[i - 1] !== '\\') {
      if (line[i + 1] === '$') {
        cur += '$$';
        i++;
      } else {
        cur += '$';
      }
      inMath = !inMath;
      continue;
    }
    if (ch === '"' && !inMath) {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes && !inMath) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (inQuotes || inMath) return null; // Unbalanced quotes/math -> not a valid single-line CSV row
  cells.push(cur.trim());
  return cells.length >= 2 ? cells : null;
}

function isLikelyCsvTableHeader(cells: string[]): boolean {
  if (cells.length < 2 || cells.length > 8) return false;
  // Prose paragraphs have very long clauses or end with a sentence period
  if (cells.some((c) => c.length === 0 || c.length > 130)) return false;
  if (cells[cells.length - 1].endsWith('.') && !cells[cells.length - 1].includes('...')) return false;
  return true;
}

function convertEmbeddedCsvTables(text: string): { text: string; count: number } {
  const lines = text.split('\n');
  const out: string[] = [];
  let count = 0;
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    const headerCells =
      !trimmed.startsWith('#') &&
      !trimmed.startsWith('|') &&
      !trimmed.startsWith('$$') &&
      !trimmed.startsWith('* ') &&
      !trimmed.startsWith('- ') &&
      !/^\d+\./.test(trimmed)
        ? parseCsvLine(trimmed)
        : null;

    if (headerCells && isLikelyCsvTableHeader(headerCells)) {
      const colCount = headerCells.length;
      const rows: string[][] = [headerCells];
      let j = i + 1;

      while (j < lines.length) {
        const nextTrimmed = lines[j].trim();
        if (!nextTrimmed) break;
        const parsed = parseCsvLine(nextTrimmed);
        if (!parsed || parsed.length !== colCount) break;
        rows.push(parsed);
        j++;
      }

      if (rows.length >= 2) {
        const escapePipe = (s: string) => s.replace(/\|/g, '\\|');
        out.push('');
        out.push(`| ${rows[0].map(escapePipe).join(' | ')} |`);
        out.push(`| ${rows[0].map(() => '---').join(' | ')} |`);
        for (let r = 1; r < rows.length; r++) {
          out.push(`| ${rows[r].map(escapePipe).join(' | ')} |`);
        }
        out.push('');
        count++;
        i = j;
        continue;
      }
    }

    out.push(lines[i]);
    i++;
  }

  return { text: out.join('\n'), count };
}

function repairMathBody(rawBody: string, stats: NormalizationStats): string {
  let body = rawBody;

  // 1. Collapse Google Docs double-escaped LaTeX commands: \\Phi -> \Phi, \\\| -> \|
  body = body.replace(/\\\\\\\|/g, '\\|');
  body = body.replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  body = body.replace(/\\\\([,;:\s!])/g, '\\$1');

  // 2. Unescape punctuation Google Docs escaped inside math: \= \- \+ \_ \) \( \< \> \! \*
  body = body.replace(/\\([=\-+_)(<>!])/g, '$1');
  body = body.replace(/\^\\\*/g, '^*');
  body = body.replace(/\\_/g, '_');

  // 3. Repair italic-corrupted subscripts: \mathbb{H}*4 -> \mathbb{H}_4, \mathcal{K}^4*{\text{spiral}} -> \mathcal{K}^4_{\text{spiral}}
  const beforeSub = body;
  body = body
    .replace(/([A-Za-z0-9}\]])\*(\{(?:[^{}]|\{[^{}]*\})+\})/g, '$1_$2')
    .replace(/([A-Za-z0-9}\]])\*(\\[A-Za-z]+)/g, '$1_$2')
    .replace(/([A-Za-z0-9}\]])\*([A-Za-z0-9])(?![A-Za-z0-9]*\*)/g, '$1_$2');
  if (body !== beforeSub) stats.repairedSubscripts++;

  // 4. Remove stray bold/italic markers leaked inside math
  body = body.replace(/\*\*/g, '');

  return body.trim();
}

function fenceUnfencedPythonBlocks(text: string): { text: string; count: number } {
  const lines = text.split('\n');
  const out: string[] = [];
  let count = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (/^(?:import|from)\s+[a-zA-Z_][\w.]*/.test(line.trim())) {
      const block: string[] = [];
      let j = i;
      while (j < lines.length) {
        const l = lines[j];
        const t = l.trim();
        if (
          t === '' ||
          /^(?:import|from|def|class|for|while|if|elif|else|return|#|\\#)/.test(t) ||
          /^\s{2,}/.test(l)
        ) {
          block.push(l);
          j++;
        } else {
          break;
        }
      }
      // Trim trailing blank lines from code block
      while (block.length > 0 && block[block.length - 1].trim() === '') {
        block.pop();
        j--;
      }
      if (block.length >= 3) {
        const cleanedCode = block
          .map((l) => l.replace(/\\([_=\-+*#()<>!.])/g, '$1').replace(/  +$/, ''))
          .join('\n');
        out.push('', '```python', cleanedCode, '```', '');
        count++;
        i = j;
        continue;
      }
    }
    out.push(line);
    i++;
  }

  return { text: out.join('\n'), count };
}

export function normalizeScientificMarkdown(raw: string): NormalizationResult {
  if (!raw) {
    return {
      normalized: '',
      changed: false,
      stats: { unescapedMath: 0, repairedBoldMath: 0, repairedSubscripts: 0, convertedTables: 0, fencedCodeBlocks: 0 },
    };
  }

  const stats: NormalizationStats = {
    unescapedMath: 0,
    repairedBoldMath: 0,
    repairedSubscripts: 0,
    convertedTables: 0,
    fencedCodeBlocks: 0,
  };

  let text = raw.replace(/\r\n/g, '\n');

  // Step 1: Fix broken bold/italic math wrappers from Google Docs: **\$...**\$ -> **\$...\$**
  text = text.replace(/\*\*\\\$([^$\n]+?)\*\*\\\$/g, (_m, inner: string) => {
    stats.repairedBoldMath++;
    return `**\\$${inner}\\$**`;
  });
  text = text.replace(/\*\\\$([^$\n]+?)\*\\\$/g, (_m, inner: string) => {
    stats.repairedBoldMath++;
    return `*\\$${inner}\\$*`;
  });

  // Step 2: Unescape Google Docs display math \$\$...\$\$
  text = text.replace(/\\\$\\\$([\s\S]*?)\\\$\\\$/g, (_m, body: string) => {
    stats.unescapedMath++;
    return `$$${repairMathBody(body, stats)}$$`;
  });

  // Step 3: Unescape Google Docs inline math \$...\$
  text = text.replace(/\\\$([^\n$]+?)\\\$/g, (_m, body: string) => {
    stats.unescapedMath++;
    return `$${repairMathBody(body, stats)}$`;
  });

  // Step 3b: Safely merge adjacent Google Docs bold runs (**A**  **B** -> **A B**) without ever crossing unbold prose
  let prevBold = '';
  let guard = 0;
  while (prevBold !== text && guard < 12) {
    prevBold = text;
    text = text.replace(/\*\*([^\*\n]+?)\*\*[ \t]+\*\*([^\*\n]+?)\*\*/g, '**$1 $2**');
    guard++;
  }

  // Step 4: Clean prose-level Google Docs escapes outside math (e.g., `1\.`, `ISO 214\)`, `\+`, `\-`)
  text = text
    .replace(/^(\s*#{1,6}\s+\d+)\\\./gm, '$1.')
    .replace(/(\d+)\\\./g, '$1.')
    .replace(/\\([()+\-])/g, '$1');

  // Step 5: Auto-fence unfenced Python code blocks
  const codeRes = fenceUnfencedPythonBlocks(text);
  text = codeRes.text;
  stats.fencedCodeBlocks = codeRes.count;

  // Step 6: Convert embedded RFC-4180 CSV tables to Markdown pipe tables
  const tableRes = convertEmbeddedCsvTables(text);
  text = tableRes.text;
  stats.convertedTables = tableRes.count;

  // Collapse excessive double spaces Google Docs adds around inline formulas
  text = text.replace(/  (\$[^$\n]+\$)  /g, ' $1 ');

  return {
    normalized: text,
    changed: text !== raw,
    stats,
  };
}
