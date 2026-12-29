import React, { useMemo, useState } from 'react';
import 'katex/dist/katex.min.css';
// @ts-ignore
import 'katex/dist/contrib/mhchem';
import { sanitizeWmfInText } from '@/shared/lib/quiz/wmfDecoder';
import { compileMathAndMarkdownHtml } from '@/shared/lib/quiz/mathHtmlCompiler';
import { compileDocumentIncremental } from '@/shared/lib/quiz/mathBlockCache';

interface MathRendererProps {
  content: string;
  className?: string;
  inline?: boolean;
  fontScale?: number;
  lineOffset?: number;
}

export const MathRenderer: React.FC<MathRendererProps> = ({
  content,
  className = '',
  inline = false,
  fontScale = 1.45,
  lineOffset,
}) => {
  const [copiedFormula, setCopiedFormula] = useState(false);

  const handleMathContainerClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = (e.target as HTMLElement | null)?.closest('[data-latex]') as HTMLElement | null;
    if (!target) return;
    const latex = target.getAttribute('data-latex');
    if (!latex) return;
    e.stopPropagation();
    void navigator.clipboard?.writeText(latex).then(() => {
      setCopiedFormula(true);
      window.setTimeout(() => setCopiedFormula(false), 1400);
    });
  };

  const sanitizedContent = useMemo(() => sanitizeWmfInText(content || ''), [content]);

  const renderedHtml = useMemo(() => {
    if (typeof lineOffset === 'number' && !inline) {
      return compileDocumentIncremental(sanitizedContent, fontScale, lineOffset);
    }
    return compileMathAndMarkdownHtml(sanitizedContent, fontScale);
  }, [sanitizedContent, fontScale, lineOffset, inline]);

  const Tag = inline ? 'span' : 'div';
  return (
    <Tag className={`relative ${className}`} onClick={handleMathContainerClick}>
      {copiedFormula && (
        <span className="fixed bottom-4 right-4 z-50 rounded-lg bg-slate-900 border border-cyan-500/40 px-3 py-1.5 text-xs font-bold text-cyan-300 shadow-xl print:hidden">
          ✓ Đã sao chép mã LaTeX
        </span>
      )}
      <Tag dangerouslySetInnerHTML={{ __html: renderedHtml || '' }} />
    </Tag>
  );
};
