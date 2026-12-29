/**
 * [Aegis Free Office — Zero-Corruption LaTeX Translation Shield]
 * Locks every inline/display math formula, LaTeX environment, citation, and cross-reference
 * into immutable placeholders before translation, then atomically restores them with 100% fidelity.
 */

export interface GlossaryTerm {
  source: string;
  target: string;
}

export interface ShieldedToken {
  id: string;
  placeholder: string;
  original: string;
  kind: 'display' | 'inline' | 'env' | 'command' | 'glossary';
}

export interface ShieldResult {
  shieldedText: string;
  tokens: ShieldedToken[];
  formulaCount: number;
}

export interface RestoreResult {
  restoredText: string;
  intactCount: number;
  totalCount: number;
  integrityPct: number;
  missingIds: string[];
}

export interface ScientificOutlineItem {
  id: string;
  label: string;
  level: number;
  line: number;
  kind: 'heading' | 'equation';
}

const MATH_ENV_NAMES =
  'equation\\*?|align\\*?|aligned|gather\\*?|gathered|multline\\*?|eqnarray\\*?|flalign\\*?|split|cases|dcases|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix';

const SHIELD_PATTERNS: Array<{ regex: RegExp; kind: ShieldedToken['kind'] }> = [
  // 1. LaTeX math environments (\begin{equation}...\end{equation}, etc.)
  {
    regex: new RegExp(`\\\\begin\\{(${MATH_ENV_NAMES})\\}[\\s\\S]*?\\\\end\\{\\1\\}`, 'g'),
    kind: 'env',
  },
  // 2. Display math $$...$$ and \[...\]
  { regex: /\$\$[\s\S]*?\$\$/g, kind: 'display' },
  { regex: /\\\[[\s\S]*?\\\]/g, kind: 'display' },
  // 3. Inline math \(...\) and $...$ (avoid matching currency like $100)
  { regex: /\\\([\s\S]*?\\\)/g, kind: 'inline' },
  { regex: /(?<!\\)\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$/g, kind: 'inline' },
  // 4. Chemical formulas \ce{...} and structural refs \label, \ref, \eqref, \cite
  { regex: /\\(?:ce|label|eqref|ref|cite|autoref)\{[^{}]*\}/g, kind: 'command' },
];

export function shieldLatex(input: string, glossary: GlossaryTerm[] = []): ShieldResult {
  if (!input) return { shieldedText: '', tokens: [], formulaCount: 0 };

  const tokens: ShieldedToken[] = [];
  let text = input;

  for (const { regex, kind } of SHIELD_PATTERNS) {
    text = text.replace(regex, (match) => {
      const idx = tokens.length + 1;
      const id = `M${String(idx).padStart(4, '0')}`;
      const placeholder = `[[AEGIS_${id}]]`;
      tokens.push({ id, placeholder, original: match, kind });
      return placeholder;
    });
  }

  // Terminology Glossary Lock: shield domain terms so they translate deterministically
  const validGlossary = glossary
    .filter((g) => g.source.trim().length > 0 && g.target.trim().length > 0)
    .sort((a, b) => b.source.length - a.source.length);

  for (const term of validGlossary) {
    const escaped = term.source.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    text = text.replace(re, () => {
      const idx = tokens.length + 1;
      const id = `G${String(idx).padStart(4, '0')}`;
      const placeholder = `[[AEGIS_${id}]]`;
      tokens.push({ id, placeholder, original: term.target.trim(), kind: 'glossary' });
      return placeholder;
    });
  }

  return {
    shieldedText: text,
    tokens,
    formulaCount: tokens.filter((t) => t.kind !== 'command' && t.kind !== 'glossary').length,
  };
}

export function restoreLatex(translatedText: string, tokens: ShieldedToken[]): RestoreResult {
  if (!translatedText || tokens.length === 0) {
    return {
      restoredText: translatedText || '',
      intactCount: tokens.length,
      totalCount: tokens.length,
      integrityPct: 100,
      missingIds: [],
    };
  }

  let output = translatedText;
  let intactCount = 0;
  const missingIds: string[] = [];

  // Restore in reverse order so nested tokens (if any) unwind cleanly
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    // Tolerate spaces or bracket tweaks introduced by translators: [[ AEGIS_M0001 ]] or [AEGIS_M0001]
    const flexiblePattern = new RegExp(`\\[{1,2}\\s*AEGIS_${token.id}\\s*\\]{1,2}`, 'gi');
    if (flexiblePattern.test(output)) {
      output = output.replace(flexiblePattern, () => token.original);
      intactCount++;
    } else {
      missingIds.push(token.id);
    }
  }

  const integrityPct =
    tokens.length === 0 ? 100 : Math.round((intactCount / tokens.length) * 100);

  return {
    restoredText: output,
    intactCount,
    totalCount: tokens.length,
    integrityPct,
    missingIds,
  };
}

export function extractScientificOutline(content: string): ScientificOutlineItem[] {
  if (!content) return [];
  const items: ScientificOutlineItem[] = [];
  const lines = content.split('\n');
  let eqIdx = 0;

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    const mdHeading = line.match(/^(#{1,6})\s+(.+)$/);
    if (mdHeading) {
      items.push({
        id: `h-${idx}`,
        label: mdHeading[2].replace(/[*_`]/g, '').replace(/\$[^$]+\$/g, '').replace(/\s+/g, ' ').trim(),
        level: Math.min(3, Math.max(1, mdHeading[1].length - 2)),
        line: idx,
        kind: 'heading',
      });
      return;
    }

    const texSection = line.match(/^\\(sub)*section\*?\{([^{}]+)\}/);
    if (texSection) {
      const level = texSection[1] ? (texSection[1].length / 3) + 1 : 1;
      items.push({
        id: `s-${idx}`,
        label: texSection[2].trim(),
        level: Math.min(3, level),
        line: idx,
        kind: 'heading',
      });
      return;
    }

    if (line.startsWith('$$') || /^\\begin\{(equation|align)/.test(line)) {
      eqIdx++;
      const snippet = line.replace(/\$\$/g, '').replace(/\\begin\{[^}]+\}/g, '').trim().slice(0, 32);
      items.push({
        id: `eq-${idx}`,
        label: `Eq. (${eqIdx}) ${snippet ? `— ${snippet}` : ''}`,
        level: 3,
        line: idx,
        kind: 'equation',
      });
    }
  });

  return items;
}

export function buildCleanLatexExport(title: string, markdown: string): string {
  const safeTitle = (title || 'Aegis Scientific Document').replace(/[#%&_]/g, '\\$&');
  const body = (markdown || '')
    .replace(/^###\s+(.+)$/gm, '\\subsubsection{$1}')
    .replace(/^##\s+(.+)$/gm, '\\subsection{$1}')
    .replace(/^#\s+(.+)$/gm, '\\section{$1}')
    .replace(/\*\*([^*]+)\*\*/g, '\\textbf{$1}')
    .replace(/\*([^*]+)\*/g, '\\textit{$1}')
    .replace(/---page---/g, '\\newpage');

  return [
    '\\documentclass[12pt,a4paper]{article}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage[T5]{fontenc}',
    '\\usepackage{amsmath,amssymb,amsthm}',
    '\\usepackage[version=4]{mhchem}',
    '\\usepackage{geometry}',
    '\\geometry{margin=2.2cm}',
    `\\title{${safeTitle}}`,
    '\\date{\\today}',
    '\\begin{document}',
    '\\maketitle',
    '',
    body,
    '',
    '\\end{document}',
  ].join('\n');
}

export const SAMPLE_SCIENTIFIC_PAPER = `# Phương Trình Schrödinger & Nguyên Lý Bất Định Heisenberg

\\begin{abstract}
Tài liệu mẫu trình diễn **Aegis Free Office Lite** — tối ưu hóa cho đọc hiểu tài liệu khoa học, hiển thị KaTeX 60fps và dịch song ngữ bảo toàn 100% công thức LaTeX.
\\end{abstract}

## 1. Động lực học Lượng tử

Trạng thái lượng tử $\\ket{\\psi(t)}$ trong không gian Hilbert $\\mathcal{H}$ tiến hóa theo phương trình Schrödinger phụ thuộc thời gian:

$$i\\hbar \\frac{\\partial}{\\partial t}\\ket{\\psi(t)} = \\hat{H}\\ket{\\psi(t)}$$

Trong đó $\\hat{H} = -\\frac{\\hbar^2}{2m}\\nabla^2 + V(\\mathbf{r}, t)$ là toán tử Hamilton tổng năng lượng.

\\begin{theorem}[Hệ thức bất định Robertson–Schrödinger]
Với mọi cặp toán tử Hermitian $\\hat{A}$ và $\\hat{B}$, độ lệch chuẩn thỏa mãn:
$$\\sigma_A \\sigma_B \\ge \\frac{1}{2}\\left|\\langle [\\hat{A}, \\hat{B}] \\rangle\\right|$$
\\end{theorem}

## 2. Ứng dụng Hóa lượng tử & Giải tích

Phản ứng cân bằng nhiệt động học có thể biểu diễn trực tiếp qua \`mhchem\`: $\\ce{CO2 + H2O <=> H2CO3 <=> H+ + HCO3-}$.

Tích phân Gaussian chuẩn hóa trên toàn trục thực $\\R$:

$$\\int_{-\\infty}^{+\\infty} e^{-\\alpha x^2}\\,\\dd x = \\sqrt{\\frac{\\pi}{\\alpha}}, \\quad \\alpha > 0$$
`;
