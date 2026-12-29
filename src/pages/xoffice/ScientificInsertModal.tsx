import React, { useState } from 'react';
import { BookMarked, FileText, GitBranch, LineChart, Loader2, Search, X } from 'lucide-react';
import {
  buildBibtexBlock,
  fetchBibEntryByDoi,
  formatBibEntry,
  type BibEntry,
  type CitationStyle,
} from './scientificCitationEngine';
import { SCIENTIFIC_TEMPLATES, type ScientificTemplate } from './scientificTemplates';

interface ScientificInsertModalProps {
  open: boolean;
  onClose: () => void;
  onInsertSnippet: (snippet: string, label: string) => void;
  onApplyTemplate: (tpl: ScientificTemplate) => void;
}

export const ScientificInsertModal: React.FC<ScientificInsertModalProps> = ({
  open,
  onClose,
  onInsertSnippet,
  onApplyTemplate,
}) => {
  const [tab, setTab] = useState<'doi' | 'templates' | 'diagrams'>('doi');
  const [doiInput, setDoiInput] = useState('');
  const [style, setStyle] = useState<CitationStyle>('ISO690');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<BibEntry | null>(null);

  if (!open) return null;

  const handleLookupDoi = async () => {
    setError(null);
    setLoading(true);
    try {
      const entry = await fetchBibEntryByDoi(doiInput);
      setResolved(entry);
    } catch (err) {
      setResolved(null);
      setError(err instanceof Error ? err.message : 'Lỗi tra cứu DOI');
    } finally {
      setLoading(false);
    }
  };

  const handleInsertCitation = () => {
    if (!resolved) return;
    const snippet = `\\cite{${resolved.key}}\n\n\`\`\`bibtex\n${buildBibtexBlock(resolved)}\n\`\`\`\n`;
    onInsertSnippet(snippet, `Đã chèn trích dẫn [${resolved.key}] (${style})`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/95">
          <div className="flex items-center gap-2 font-bold text-sm text-cyan-300">
            <BookMarked className="w-4 h-4" />
            <span>Xuất bản Khoa học (DOI • Mẫu chuẩn • Đồ thị)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1 px-4 pt-3 border-b border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('doi')}
            className={`px-3 py-1.5 rounded-t-lg border-b-2 transition ${tab === 'doi' ? 'border-cyan-400 text-cyan-300 bg-slate-800/60' : 'border-transparent text-slate-400 hover:text-white'}`}
          >
            Trích dẫn DOI / BibTeX
          </button>
          <button
            type="button"
            onClick={() => setTab('templates')}
            className={`px-3 py-1.5 rounded-t-lg border-b-2 transition ${tab === 'templates' ? 'border-cyan-400 text-cyan-300 bg-slate-800/60' : 'border-transparent text-slate-400 hover:text-white'}`}
          >
            Mẫu ISO / IEEE / Luận văn
          </button>
          <button
            type="button"
            onClick={() => setTab('diagrams')}
            className={`px-3 py-1.5 rounded-t-lg border-b-2 transition ${tab === 'diagrams' ? 'border-cyan-400 text-cyan-300 bg-slate-800/60' : 'border-transparent text-slate-400 hover:text-white'}`}
          >
            Đồ thị 2D & Sơ đồ
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {tab === 'doi' && (
            <>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={doiInput}
                  onChange={(e) => setDoiInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleLookupDoi()}
                  placeholder="Nhập mã DOI (VD: 10.1038/nature12373)..."
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value as CitationStyle)}
                  className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-slate-200"
                >
                  <option value="ISO690">ISO 690</option>
                  <option value="IEEE">IEEE</option>
                  <option value="APA7">APA 7</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleLookupDoi()}
                  disabled={loading || !doiInput.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-bold text-white"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Tra cứu
                </button>
              </div>
              {error && <p className="text-xs text-rose-400">{error}</p>}
              {resolved && (
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-400">Khóa trích dẫn: \cite&#123;{resolved.key}&#125;</div>
                  <p className="text-xs text-slate-200 leading-relaxed">{formatBibEntry(resolved, style, 1)}</p>
                  <button
                    type="button"
                    onClick={handleInsertCitation}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                  >
                    Chèn \cite&#123;{resolved.key}&#125; + BibTeX vào tài liệu
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'templates' && (
            <div className="space-y-2">
              {SCIENTIFIC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onApplyTemplate(tpl);
                    onClose();
                  }}
                  className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/50 transition flex items-start gap-3"
                >
                  <FileText className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{tpl.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300">{tpl.badge}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{tpl.description}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === 'diagrams' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onInsertSnippet(
                    `\n\`\`\`plot2d\ntitle: Đồ thị hàm số chuẩn hóa\nx: [-6, 6]\ny: [-2, 2]\ny = sin(x)\ny = cos(x) * exp(-abs(x)/5)\n\`\`\`\n`,
                    'Đã chèn đồ thị hàm số 2D Vector SVG',
                  );
                  onClose();
                }}
                className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 text-left space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                  <LineChart className="w-4 h-4" /> Đồ thị Hàm số 2D (SVG)
                </div>
                <p className="text-[11px] text-slate-400">Vẽ đa đường cong sin/cos/exp/phi sắc nét 600-DPI, chạy 100% offline.</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  onInsertSnippet(
                    `\n\`\`\`mermaid\ngraph LR\n  A[Giả thuyết] --> B[Mô hình toán]\n  B --> C[Kiểm chứng]\n  C --> D[Xuất bản ISO]\n\`\`\`\n`,
                    'Đã chèn sơ đồ luồng khoa học Mermaid',
                  );
                  onClose();
                }}
                className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 text-left space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <GitBranch className="w-4 h-4" /> Sơ đồ Luồng Mermaid
                </div>
                <p className="text-[11px] text-slate-400">Vẽ sơ đồ quy trình, kiến trúc hệ thống vector ngay trên trang A4.</p>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
