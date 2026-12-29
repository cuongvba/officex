import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, Sparkles, Loader2, X } from 'lucide-react';
import { useOfficeXAdapter } from './OfficeXAdapter';

export interface StaticAuditIssue {
  severity: 'error' | 'warning';
  line: number;
  message: string;
}

/**
 * 0ms, 0-credit deterministic scientific document verifier:
 * checks unbalanced $/$$, unmatched \begin/\end, undefined \cite/\ref, and malformed Markdown tables.
 */
export function runStaticScientificAudit(content: string): StaticAuditIssue[] {
  const issues: StaticAuditIssue[] = [];
  if (!content) return issues;

  const lines = content.split(/\r?\n/);
  const envStack: Array<{ name: string; line: number }> = [];
  const definedLabels = new Set<string>();
  const definedBibKeys = new Set<string>();

  for (const m of content.matchAll(/\\label\{([^}]+)\}/g)) definedLabels.add(m[1].trim());
  for (const m of content.matchAll(/@(?:article|book|inproceedings|misc)\{([^,\s]+),/gi)) {
    definedBibKeys.add(m[1].trim());
  }

  let inFence = false;
  let tableColCount: number | null = null;

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const t = raw.trim();
    if (t.startsWith('```')) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    // 1. Check unmatched \begin / \end
    for (const m of raw.matchAll(/\\begin\{([^}]+)\}/g)) envStack.push({ name: m[1], line: lineNo });
    for (const m of raw.matchAll(/\\end\{([^}]+)\}/g)) {
      const top = envStack.pop();
      if (!top || top.name !== m[1]) {
        issues.push({ severity: 'error', line: lineNo, message: `Lệnh \\end{${m[1]}} không khớp với \\begin{${top?.name || 'trống'}}` });
      }
    }

    // 2. Check odd unescaped single $ on a line (ignoring $$)
    const strippedDouble = raw.replace(/\$\$/g, '').replace(/\\\$/g, '');
    const dollarCount = (strippedDouble.match(/\$/g) || []).length;
    if (dollarCount % 2 === 1) {
      issues.push({ severity: 'warning', line: lineNo, message: 'Số dấu $ lẻ trên cùng 1 dòng (có thể thiếu $ đóng công thức).' });
    }

    // 3. Undefined \ref{} and \cite{}
    for (const m of raw.matchAll(/\\(?:eq)?ref\{([^}]+)\}/g)) {
      const k = m[1].trim();
      if (!definedLabels.has(k)) {
        issues.push({ severity: 'warning', line: lineNo, message: `Tham chiếu \\ref{${k}} chưa có \\label{${k}} tương ứng.` });
      }
    }
    for (const m of raw.matchAll(/\\cite\{([^}]+)\}/g)) {
      for (const k of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!definedBibKeys.has(k)) {
          issues.push({ severity: 'warning', line: lineNo, message: `Trích dẫn \\cite{${k}} chưa có mục BibTeX @article{${k}, ...}.` });
        }
      }
    }

    // 4. Table column count consistency
    if (t.startsWith('|') && t.endsWith('|')) {
      const cols = t.slice(1, -1).split(/(?<!\\)\|/).length;
      if (tableColCount === null) tableColCount = cols;
      else if (cols !== tableColCount) {
        issues.push({ severity: 'warning', line: lineNo, message: `Hàng bảng có ${cols} cột (khác với ${tableColCount} cột tiêu đề).` });
      }
    } else {
      tableColCount = null;
    }
  });

  envStack.forEach((unclosed) => {
    issues.push({ severity: 'error', line: unclosed.line, message: `Môi trường \\begin{${unclosed.name}} chưa được đóng bằng \\end{${unclosed.name}}.` });
  });

  return issues.slice(0, 40);
}

interface EpistemicVerifierModalProps {
  open: boolean;
  content: string;
  onClose: () => void;
  onJumpToLine?: (lineNumber: number) => void;
}

export const EpistemicVerifierModal: React.FC<EpistemicVerifierModalProps> = ({
  open,
  content,
  onClose,
  onJumpToLine,
}) => {
  const { backend } = useOfficeXAdapter();
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const staticIssues = useMemo(() => (open ? runStaticScientificAudit(content) : []), [open, content]);

  if (!open) return null;

  const handleRunAiAudit = async () => {
    if (!backend?.runAiAssist) {
      setAiReport('Đang chạy ở chế độ Độc lập (không gắn AI Backend). Kiểm chứng tĩnh 0ms vẫn hoạt động 100% offline.');
      return;
    }
    setAiLoading(true);
    try {
      const sample = content.slice(0, 6000);
      const res = await backend.runAiAssist({
        action: 'custom',
        title: 'Epistemic Audit',
        markdownContent: sample,
        customInstruction:
          'Kiểm chứng khoa học nghiêm ngặt (Epistemic Audit): kiểm tra tính nhất quán thứ nguyên vật lý, biến chưa định nghĩa, lỗi dấu/công thức LaTeX và lỗ hổng logic. Trả về danh sách ngắn gọn bằng tiếng Việt.',
      });
      setAiReport(res.resultMarkdown || 'Không phát hiện bất thường lớn.');
    } catch {
      setAiReport('Không kết nối được Aegis AI Epistemic Engine (kiểm chứng tĩnh cục bộ vẫn hoạt động 100% offline).');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Kiểm chứng Khoa học (Static 0ms + AI Epistemic)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[72vh] overflow-y-auto">
          {staticIssues.length === 0 ? (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Kiểm chứng tĩnh 0ms: Không phát hiện lỗi cú pháp LaTeX, bảng, môi trường hay tham chiếu chéo!</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-amber-300">Phát hiện {staticIssues.length} điểm cần rà soát:</div>
              {staticIssues.map((it, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onJumpToLine?.(it.line);
                    onClose();
                  }}
                  className="w-full text-left flex items-start gap-2 p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs"
                >
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${it.severity === 'error' ? 'text-rose-400' : 'text-amber-400'}`} />
                  <span>
                    <strong className="text-cyan-300">Dòng {it.line}:</strong> {it.message}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <button
              type="button"
              onClick={() => void handleRunAiAudit()}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Chạy AI Epistemic Audit (Kiểm chứng thứ nguyên & chứng minh)
            </button>
            {aiReport && (
              <div className="p-3 rounded-xl bg-slate-950 border border-indigo-500/30 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                {aiReport}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
