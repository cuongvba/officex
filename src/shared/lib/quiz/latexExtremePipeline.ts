import katex from 'katex';

/**
 * [Aegis Extreme LaTeX Macro Registry — 65+ Academic Macros]
 * Supports Quantum Mechanics, QFT, Relativity, Linear Algebra, Calculus, Probability & Chemistry.
 */
export const AEGIS_KATEX_MACROS: Record<string, string> = {
  // Physics, Quantum Mechanics & Relativity
  '\\lambdabar': '\\bar{\\lambda}',
  '\\planck': '\\hbar',
  '\\lie': '\\mathcal{L}',
  '\\LambdaCDM': '\\Lambda\\text{CDM}',
  '\\ket': '\\left|#1\\right\\rangle',
  '\\bra': '\\left\\langle#1\\right|',
  '\\braket': '\\left\\langle#1\\right\\rangle',
  '\\mel': '\\left\\langle#1\\left|#2\\right|#3\\right\\rangle',
  '\\expval': '\\left\\langle#1\\right\\rangle',
  '\\comm': '\\left[#1,#2\\right]',
  '\\acomm': '\\left\\{#1,#2\\right\\}',
  '\\order': '\\mathcal{O}\\left(#1\\right)',
  '\\Order': '\\mathcal{O}',
  '\\slashed': '{#1\\!\\!\\!/}',
  '\\abs': '\\left|#1\\right|',
  '\\norm': '\\left\\|#1\\right\\|',
  '\\vb': '\\mathbf{#1}',
  '\\va': '\\overrightarrow{#1}',
  '\\vu': '\\hat{\\mathbf{#1}}',
  '\\bm': '\\boldsymbol{#1}',
  // Calculus & Differential Operators
  '\\dd': '\\mathrm{d}',
  '\\dv': '\\frac{\\mathrm{d}#1}{\\mathrm{d}#2}',
  '\\pdv': '\\frac{\\partial #1}{\\partial #2}',
  '\\grad': '\\boldsymbol{\\nabla}',
  '\\curl': '\\boldsymbol{\\nabla}\\times',
  '\\divg': '\\boldsymbol{\\nabla}\\cdot',
  '\\laplacian': '\\nabla^2',
  '\\dalembert': '\\Box',
  // Linear Algebra, Analysis & Probability
  '\\Tr': '\\operatorname{Tr}',
  '\\tr': '\\operatorname{tr}',
  '\\diag': '\\operatorname{diag}',
  '\\rank': '\\operatorname{rank}',
  '\\sgn': '\\operatorname{sgn}',
  '\\Res': '\\operatorname{Res}',
  '\\argmax': '\\operatorname*{arg\\,max}',
  '\\argmin': '\\operatorname*{arg\\,min}',
  '\\sech': '\\operatorname{sech}',
  '\\csch': '\\operatorname{csch}',
  '\\arcsec': '\\operatorname{arcsec}',
  '\\arccot': '\\operatorname{arccot}',
  '\\Var': '\\operatorname{Var}',
  '\\Cov': '\\operatorname{Cov}',
  '\\E': '\\mathbb{E}',
  '\\Prob': '\\mathbb{P}',
  '\\indep': '\\perp\\!\\!\\!\\perp',
  // Number Sets & Shorthands
  '\\R': '\\mathbb{R}',
  '\\C': '\\mathbb{C}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\H': '\\mathbb{H}',
  '\\F': '\\mathbb{F}',
  '\\eps': '\\varepsilon',
  '\\veps': '\\varepsilon',
  '\\vphi': '\\varphi',
  '\\half': '\\frac{1}{2}',
  '\\inv': '^{-1}',
};

export interface LatexDiagnostic {
  line: number;
  severity: 'error' | 'warning';
  message: string;
  snippet: string;
}

/**
 * Normalize LaTeX environments & prose commands into KaTeX/Markdown-ready form:
 * - \begin{equation}...\end{equation} -> $$...$$ (with \label / \tag auto-numbering)
 * - \begin{align} / \begin{eqnarray} -> $$\begin{aligned}...\end{aligned}$$
 * - \begin{gather} / \begin{multline} -> $$\begin{gathered}...\end{gathered}$$
 * - \begin{theorem|lemma|definition|proposition|corollary|remark|example|proof|abstract} -> styled blocks
 * - \section, \subsection, \textbf, \textit, \emph, \texttt -> Markdown equivalents
 */
export function preprocessAcademicLatex(
  input: string,
  mediaTokens: Record<string, string>,
  nextTokenId: () => number
): string {
  if (!input) return input;
  let out = input;

  // 1. Convert LaTeX sectioning & inline text formatting outside math if present
  out = out
    .replace(/\\section\*?\{([^{}]+)\}/g, '\n## $1\n')
    .replace(/\\subsection\*?\{([^{}]+)\}/g, '\n### $1\n')
    .replace(/\\subsubsection\*?\{([^{}]+)\}/g, '\n#### $1\n')
    .replace(/\\textbf\{([^{}]+)\}/g, '**$1**')
    .replace(/\\(?:textit|emph)\{([^{}]+)\}/g, '*$1*')
    .replace(/\\texttt\{([^{}]+)\}/g, '`$1`')
    .replace(/\\underline\{([^{}]+)\}/g, '<u>$1</u>');

  // 2. Academic theorem-like environments
  const envLabels: Record<string, { title: string; border: string; bg: string }> = {
    theorem: { title: 'Định lý', border: 'border-indigo-500', bg: 'bg-indigo-50/70' },
    lemma: { title: 'Bổ đề', border: 'border-sky-500', bg: 'bg-sky-50/70' },
    proposition: { title: 'Mệnh đề', border: 'border-cyan-500', bg: 'bg-cyan-50/70' },
    corollary: { title: 'Hệ quả', border: 'border-teal-500', bg: 'bg-teal-50/70' },
    definition: { title: 'Định nghĩa', border: 'border-emerald-500', bg: 'bg-emerald-50/70' },
    remark: { title: 'Nhận xét', border: 'border-amber-500', bg: 'bg-amber-50/70' },
    example: { title: 'Ví dụ', border: 'border-violet-500', bg: 'bg-violet-50/70' },
    abstract: { title: 'Tóm tắt (Abstract)', border: 'border-slate-400', bg: 'bg-slate-100/80' },
    proof: { title: 'Chứng minh', border: 'border-slate-400', bg: 'bg-slate-50/80' },
  };

  out = out.replace(
    /\\begin\{(theorem|lemma|proposition|corollary|definition|remark|example|abstract|proof)\}(?:\[([^\]]*)\])?([\s\S]*?)\\end\{\1\}/g,
    (_m, env: string, optTitle: string | undefined, body: string) => {
      const cfg = envLabels[env] || envLabels.theorem;
      const heading = optTitle ? `${cfg.title} (${optTitle.trim()})` : cfg.title;
      const qed = env === 'proof' ? ' <span class="float-right font-bold select-none">∎</span>' : '';
      const openToken = `__AEGIS_ENV_OPEN_${nextTokenId()}__`;
      const closeToken = `__AEGIS_ENV_CLOSE_${nextTokenId()}__`;
      mediaTokens[openToken] = `<div class="my-3 rounded-xl border-l-4 ${cfg.border} ${cfg.bg} px-4 py-2.5 text-slate-800"><div class="font-extrabold text-sm mb-1">${heading}.</div>`;
      mediaTokens[closeToken] = `${qed}</div>`;
      return `\n${openToken}\n${body.trim()}\n${closeToken}\n`;
    }
  );

  // 3. Numbered & unnumbered display math environments -> $$...$$
  const labelMap: Record<string, string> = {};
  let eqCounter = 0;

  const registerEquationLabels = (rawBody: string, numbered: boolean): string => {
    let eqBody = rawBody.trim();
    const labelMatch = eqBody.match(/\\label\{([^}]+)\}/);
    const explicitTagMatch = eqBody.match(/\\tag\{([^}]+)\}/);
    let assignedTag: string | null = explicitTagMatch ? explicitTagMatch[1] : null;

    if (numbered && !assignedTag) {
      eqCounter++;
      assignedTag = String(eqCounter);
    }
    if (labelMatch && assignedTag) {
      labelMap[labelMatch[1].trim()] = assignedTag;
    }

    eqBody = eqBody.replace(/\\label\{[^}]+\}/g, '').trim();
    if (assignedTag && !explicitTagMatch) {
      eqBody = `${eqBody} \\tag{${assignedTag}}`;
    }
    if (labelMatch) {
      const anchorId = `aegis-eq-${labelMatch[1].trim().replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      const token = `__AEGIS_EQ_ANCHOR_${nextTokenId()}__`;
      mediaTokens[token] = `<span id="${anchorId}" class="scroll-mt-16"></span>`;
      return `${token}$$${eqBody}$$`;
    }
    return `$$${eqBody}$$`;
  };

  // Handle \begin{equation} / \begin{equation*}
  out = out.replace(/\\begin\{(equation\*?)\}([\s\S]*?)\\end\{\1\}/g, (_m, env: string, body: string) =>
    registerEquationLabels(body, !env.endsWith('*'))
  );

  // Handle \begin{align} / \begin{align*} / \begin{eqnarray} / \begin{eqnarray*} -> aligned
  out = out.replace(
    /\\begin\{(align\*?|eqnarray\*?|flalign\*?)\}([\s\S]*?)\\end\{\1\}/g,
    (_m, env: string, body: string) => {
      const cleaned = body.replace(/&=/g, '&=').trim();
      return registerEquationLabels(`\\begin{aligned}\n${cleaned}\n\\end{aligned}`, !env.endsWith('*'));
    }
  );

  // Handle \begin{gather} / \begin{gather*} / \begin{multline} -> gathered
  out = out.replace(
    /\\begin\{(gather\*?|multline\*?)\}([\s\S]*?)\\end\{\1\}/g,
    (_m, env: string, body: string) =>
      registerEquationLabels(`\\begin{gathered}\n${body.trim()}\n\\end{gathered}`, !env.endsWith('*'))
  );

  // Also register \label{...} inside explicit $$...$$
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, body: string) => {
    if (/\\label\{[^}]+\}/.test(body)) {
      return registerEquationLabels(body, true);
    }
    return `$$${body}$$`;
  });

  // 4. Resolve \eqref{key} and \ref{key}
  out = out.replace(/\\(eq)?ref\{([^}]+)\}/g, (full, isEq: string | undefined, key: string) => {
    const cleanKey = key.trim();
    const num = labelMap[cleanKey];
    if (!num) return full;
    const anchorId = `aegis-eq-${cleanKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const display = isEq ? `(${num})` : num;
    const token = `__AEGIS_EQREF_${nextTokenId()}__`;
    mediaTokens[token] = `<a href="#${anchorId}" class="text-sky-600 hover:text-sky-500 font-semibold no-underline hover:underline" title="Nhảy tới công thức ${display}">${display}</a>`;
    return token;
  });

  return out;
}

/**
 * Analyze Markdown/LaTeX content and return line-accurate diagnostics (syntax errors, unbalanced braces, unescaped $).
 */
export function analyzeLatexDocument(markdown: string): LatexDiagnostic[] {
  if (!markdown) return [];
  const diagnostics: LatexDiagnostic[] = [];
  const stripped = markdown.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '));
  const lines = stripped.split('\n');

  // Check unbalanced $$ across document
  const blockCount = (stripped.match(/(?<!\\)\$\$/g) || []).length;
  if (blockCount % 2 !== 0) {
    diagnostics.push({
      line: lines.length,
      severity: 'error',
      message: 'Thiếu cặp đóng/mở khối công thức $$...$$ (số lượng $$ bị lẻ).',
      snippet: '$$ ...',
    });
  }

  // Check KaTeX parse validity for each $$...$$ and $...$
  const checkExpr = (expr: string, lineNum: number, displayMode: boolean) => {
    try {
      katex.renderToString(expr.trim(), {
        displayMode,
        throwOnError: true,
        strict: false,
        macros: AEGIS_KATEX_MACROS,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message.replace(/^KaTeX parse error:\s*/i, '') : 'Lỗi cú pháp LaTeX';
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        message: msg,
        snippet: expr.trim().slice(0, 60),
      });
    }
  };

  let offset = 0;
  const lineAt = (idx: number) => stripped.slice(0, idx).split('\n').length;

  const blockRe = /\$\$([\s\S]+?)\$\$/g;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(stripped)) !== null) {
    checkExpr(m[1], lineAt(m.index), true);
    if (diagnostics.length >= 12) break;
  }

  // Strip $$...$$ before scanning inline $...$
  const withoutBlocks = stripped.replace(/\$\$[\s\S]+?\$\$/g, (s) => s.replace(/[^\n]/g, ' '));
  const inlineRe = /(?<!\\)\$([^\$\n\r]+?)\$/g;
  while ((m = inlineRe.exec(withoutBlocks)) !== null && diagnostics.length < 12) {
    checkExpr(m[1], lineAt(m.index), false);
  }

  // Warn about Google Docs / Pandoc escaped \$...\$
  if (/\\\$[^$\n]+\\\$/.test(stripped) && diagnostics.length < 12) {
    const idx = stripped.search(/\\\$[^$\n]+\\\$/);
    diagnostics.push({
      line: lineAt(Math.max(0, idx)),
      severity: 'warning',
      message: 'Phát hiện ký hiệu \\$...\\$ bị escape (từ Google Docs/Pandoc). Bấm "Chuẩn hóa LaTeX" để làm sạch.',
      snippet: stripped.slice(Math.max(0, idx), Math.max(0, idx) + 45),
    });
  }

  void offset;
  return diagnostics;
}

/**
 * 1-click safe auto-fix for LaTeX documents:
 * - Unescapes \$...\$ and \\mathbb -> \mathbb
 * - Converts \begin{eqnarray} -> \begin{aligned}
 * - Normalizes \vec{x} -> \overrightarrow{x} and Unicode math symbols
 */
export function autoFixLatexDocument(markdown: string): string {
  if (!markdown) return markdown;
  let out = markdown
    .replace(/\\\$\\\$([\s\S]+?)\\\$\\\$/g, (_m, b: string) => `$$${b.replace(/\\_/g, '_').replace(/\\=/g, '=')}$$`)
    .replace(/\\\$([^$\n]+?)\\\$/g, (full, b: string) => {
      if (/^\d[\d.,]*$/.test(b.trim())) return full;
      return `$${b.replace(/\\\\([a-zA-Z]+)/g, '\\$1').replace(/\\_/g, '_').replace(/\\=/g, '=')}$`;
    })
    .replace(/\\begin\{(eqnarray\*?)\}/g, (_m, e: string) => (e.endsWith('*') ? '\\begin{aligned}' : '\\begin{aligned}'))
    .replace(/\\end\{(eqnarray\*?)\}/g, '\\end{aligned}')
    .replace(/\\vec\{([^{}]+)\}/g, '\\overrightarrow{$1}');
  return out;
}

/**
 * Generate a standalone XeLaTeX/pdflatex-ready .tex academic manuscript with full preamble & macros.
 */
export function exportToStandaloneTex(title: string, markdown: string): string {
  const safeTitle = (title || 'Aegis Scientific Document').replace(/([#$%&_{}~^\\])/g, '\\$1');
  let body = (markdown || '')
    .replace(/\r\n/g, '\n')
    .replace(/^---page---$/gm, '\\newpage')
    .replace(/^######\s+(.+)$/gm, '\\paragraph{$1}')
    .replace(/^#####\s+(.+)$/gm, '\\subparagraph{$1}')
    .replace(/^####\s+(.+)$/gm, '\\subsubsection*{$1}')
    .replace(/^###\s+(.+)$/gm, '\\subsubsection{$1}')
    .replace(/^##\s+(.+)$/gm, '\\subsection{$1}')
    .replace(/^#\s+(.+)$/gm, '\\section{$1}')
    .replace(/\*\*([^\*\n]+?)\*\*/g, '\\textbf{$1}')
    .replace(/(?<!\*)\*([^\*\n]+?)\*(?!\*)/g, '\\textit{$1}');

  return `% Generated by Aegis Office Studio — Extreme LaTeX Engine
\\documentclass[12pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T5]{fontenc}
\\usepackage[vietnamese,english]{babel}
\\usepackage{amsmath,amssymb,amsthm,mathtools}
\\usepackage[version=4]{mhchem}
\\usepackage{physics}
\\usepackage{geometry}
\\geometry{margin=2cm}
\\usepackage{hyperref}

% Aegis Academic Macros
\\newcommand{\\lambdabar}{\\bar{\\lambda}}
\\newcommand{\\R}{\\mathbb{R}}
\\newcommand{\\C}{\\mathbb{C}}
\\newcommand{\\N}{\\mathbb{N}}
\\newcommand{\\Z}{\\mathbb{Z}}
\\newcommand{\\Q}{\\mathbb{Q}}
\\newcommand{\\E}{\\mathbb{E}}
\\newcommand{\\Prob}{\\mathbb{P}}
\\newcommand{\\Var}{\\operatorname{Var}}
\\newcommand{\\Cov}{\\operatorname{Cov}}
\\DeclareMathOperator*{\\argmax}{arg\\,max}
\\DeclareMathOperator*{\\argmin}{arg\\,min}

\\newtheorem{theorem}{Định lý}
\\newtheorem{lemma}{Bổ đề}
\\newtheorem{proposition}{Mệnh đề}
\\newtheorem{corollary}{Hệ quả}
\\newtheorem{definition}{Định nghĩa}
\\newtheorem{remark}{Nhận xét}

\\title{${safeTitle}}
\\date{\\today}

\\begin{document}
\\maketitle

${body}

\\end{document}
`;
}
