import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AlignJustify,
  AlignLeft,
  CheckCircle2,
  ChevronDown,
  Columns3,
  ListTree,
  Palette,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  RotateCcw,
  Sigma,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { PAPER_SPECS, type MarginPreset, type PaperSizeCode } from '@/components/office/pageLayoutConfig';
import { useOfficeXAdapter } from './OfficeXAdapter';
import type { LatexDiagnostic } from '@/shared/lib/quiz/latexExtremePipeline';
import {
  DEFAULT_XOFFICE_STYLE,
  type XOfficeCalloutStyle,
  type XOfficeDocumentStyle,
  type XOfficeHeadingStyle,
  type XOfficePaperTheme,
  type XOfficeTableStyle,
} from './xofficeStyle.types';

interface XOfficeStyleControlBarProps {
  isSplitMode: boolean;
  style: XOfficeDocumentStyle;
  onChange: (next: XOfficeDocumentStyle) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  contentForTts: string;
  // Compact integrated Undo/Redo & LaTeX actions (saves 1 full toolbar row on mobile!)
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  maxHistory: number;
  onChangeMaxHistory: (next: number) => void;
  onInsertSnippet: (snippet: string) => void;
  onAutoFixLatex: () => void;
  onNormalizeGDocs: () => void;
  hasEscapedGDocsLatex: boolean;
  diagnostics: LatexDiagnostic[];
  wordCount: number;
  formulaCount: number;
}

const QUICK_SNIPPETS: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'a/b', snippet: '$\\frac{a}{b}$', title: 'Fraction' },
  { label: '∫', snippet: '$$\\int_{a}^{b} f(x)\\,\\dd x$$', title: 'Integral' },
  { label: '∑', snippet: '$$\\sum_{k=1}^{n} a_k$$', title: 'Sum' },
  { label: 'lim', snippet: '$\\lim_{x \\to \\infty} f(x)$', title: 'Limit' },
  { label: '√', snippet: '$\\sqrt{x^2 + y^2}$', title: 'Sqrt' },
  { label: 'Matrix', snippet: '$$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$$', title: 'Matrix' },
  { label: 'Align', snippet: '\\begin{align}\n  y &= ax + b \\\\\n  z &= cx + d\n\\end{align}', title: 'Align' },
  { label: 'Theorem', snippet: '\\begin{theorem}[Tên định lý]\nNội dung với $x \\in \\R$.\n\\end{theorem}', title: 'Theorem' },
  { label: 'Chem', snippet: '$\\ce{2H2 + O2 -> 2H2O}$', title: 'mhchem' },
  { label: '|ψ⟩', snippet: '$\\ket{\\psi} = \\alpha\\ket{0} + \\beta\\ket{1}$', title: 'Dirac Ket' },
];

export const XOfficeStyleControlBar: React.FC<XOfficeStyleControlBarProps> = (p) => {
  const adapter = useOfficeXAdapter();
  const [styleOpen, setStyleOpen] = useState(false);
  const [latexOpen, setLatexOpen] = useState(false);
  const [ttsLang, setTtsLang] = useState('vi-VN');
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => adapter.stopSpeech?.(), [adapter]);

  const patch = (partial: Partial<XOfficeDocumentStyle>) => p.onChange({ ...p.style, ...partial });

  const toggleSpeak = () => {
    if (speaking) { adapter.stopSpeech?.(); setSpeaking(false); return; }
    const text = (p.contentForTts || '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/---page---/g, ' ')
      .trim();
    if (!text) return;
    setSpeaking(true);
    adapter.speakText?.(text);
  };

  return (
    <div className="shrink-0 relative z-30 flex flex-col gap-1 print:hidden">
      {/* Single Compact Micro-Bar (mobile-first: saves ~100px vertical space!) */}
      <div className="h-9 rounded-xl bg-slate-900/90 border border-slate-800 px-2 flex items-center justify-between gap-1.5 overflow-x-auto scrollbar-none text-[11px]">
        {/* Left: Outline + Undo/Redo + Unified "Trang & Style" Popover Trigger */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={p.onToggleOutline}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold border ${
              p.showOutline ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200' : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
            title="Ẩn/Hiện Mục lục"
          >
            <ListTree className="w-3.5 h-3.5" />
          </button>

          {p.isSplitMode && (
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-950 border border-slate-800 px-1 py-0.5" title={`Ctrl+Z / Ctrl+Y (${p.maxHistory} lần)`}>
              <button type="button" onClick={p.onUndo} disabled={!p.canUndo} className="p-0.5 rounded hover:bg-slate-800 text-slate-200 disabled:opacity-35" title="Hoàn tác (Ctrl+Z)">
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={p.onRedo} disabled={!p.canRedo} className="p-0.5 rounded hover:bg-slate-800 text-slate-200 disabled:opacity-35" title="Làm lại (Ctrl+Y)">
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-500 pl-0.5">{p.undoCount}/</span>
              <input
                type="number" min={1} max={50} value={p.maxHistory}
                onChange={(e) => p.onChangeMaxHistory(Number(e.target.value))}
                aria-label="Undo limit"
                className="w-7 bg-slate-900 border border-slate-700 rounded px-0.5 text-[10px] font-mono font-bold text-cyan-300 text-center focus:outline-none"
              />
            </div>
          )}

          {/* Unified Page & Block Style Trigger (collapsed by default!) */}
          <button
            type="button"
            onClick={() => { setStyleOpen((v) => !v); setLatexOpen(false); }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold border transition-colors ${
              styleOpen
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-slate-950 border-slate-700 text-amber-200 hover:bg-slate-800'
            }`}
            title="Khổ giấy, Lề, Font chữ & Style Khối (bấm để mở rộng)"
          >
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>{p.style.paperSize} · {p.style.zoomPct}%</span>
            <ChevronDown className={`w-3 h-3 transition-transform ${styleOpen ? 'rotate-180' : ''}`} />
          </button>

          {p.isSplitMode && (
            <button
              type="button"
              onClick={() => { setLatexOpen((v) => !v); setStyleOpen(false); }}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold border transition-colors ${
                latexOpen
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-cyan-300 hover:bg-slate-800'
              }`}
              title="Mở thanh chèn nhanh công thức LaTeX"
            >
              <Sigma className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">LaTeX</span>
            </button>
          )}
        </div>

        {/* Right: GDocs Clean + Diagnostics + TTS */}
        <div className="flex items-center gap-1.5 shrink-0">
          {p.isSplitMode && (
            <button
              type="button"
              onClick={p.onNormalizeGDocs}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-bold border ${
                p.hasEscapedGDocsLatex
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 animate-pulse'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
              title="Chuẩn hóa LaTeX Google Docs / ISO"
            >
              <Sparkles className="w-3 h-3 text-cyan-400" />
              <span className="hidden sm:inline">GDocs/ISO</span>
            </button>
          )}

          {p.diagnostics.length > 0 ? (
            <button
              type="button"
              onClick={p.onAutoFixLatex}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 font-bold text-amber-200"
            >
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              <span>{p.diagnostics.length}</span>
              <Wand2 className="w-3 h-3" />
            </button>
          ) : (
            <span className="hidden md:inline-flex items-center gap-1 text-emerald-300 font-bold">
              <CheckCircle2 className="w-3 h-3" />
              <span>{p.wordCount}t · {p.formulaCount}Σ</span>
            </span>
          )}

          <button
            type="button"
            onClick={toggleSpeak}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold text-white ${
              speaking ? 'bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
            title="Nghe đọc (kể cả công thức Toán)"
          >
            {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{speaking ? 'Dừng' : 'Đọc'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Floating Overlay: LaTeX Quick Palette */}
      {latexOpen && p.isSplitMode && (
        <div className="absolute left-0 right-0 top-10 z-40 rounded-xl bg-slate-900/98 border border-cyan-500/40 p-2 shadow-2xl flex flex-wrap items-center gap-1.5 backdrop-blur-md">
          {QUICK_SNIPPETS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => { p.onInsertSnippet(item.snippet); setLatexOpen(false); }}
              title={item.title}
              className="rounded-lg bg-slate-800 hover:bg-sky-600/35 border border-slate-700 px-2.5 py-1 text-xs font-mono font-bold text-slate-100"
            >
              {item.label}
            </button>
          ))}
          <button type="button" onClick={() => setLatexOpen(false)} className="ml-auto p-1 text-slate-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Collapsible Floating Overlay: Unified Paper Layout + Font + Block Style */}
      {styleOpen && (
        <div className="absolute left-0 right-0 sm:right-auto sm:w-[540px] top-10 z-40 rounded-2xl bg-slate-900/98 border border-amber-500/40 p-3 shadow-2xl space-y-2.5 text-xs backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-black text-amber-300 flex items-center gap-1.5"><Palette className="w-3.5 h-3.5" /> Định dạng Trang In, Font & Style Khối</span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => p.onChange(DEFAULT_XOFFICE_STYLE)} className="inline-flex items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-slate-300"><RotateCcw className="w-3 h-3" /> Mặc định</button>
              <button type="button" onClick={() => setStyleOpen(false)} className="p-0.5 text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Group 1: Paper & Layout */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <select value={p.style.paperSize} onChange={(e) => patch({ paperSize: e.target.value as PaperSizeCode })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 font-bold text-cyan-200">
              {Object.values(PAPER_SPECS).map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
            </select>
            <button type="button" onClick={() => patch({ orientation: p.style.orientation === 'portrait' ? 'landscape' : 'portrait' })} className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-slate-200">
              {p.style.orientation === 'portrait' ? <RectangleVertical className="w-3.5 h-3.5 text-sky-400" /> : <RectangleHorizontal className="w-3.5 h-3.5 text-sky-400" />}
              <span>{p.style.orientation === 'portrait' ? 'Dọc' : 'Ngang'}</span>
            </button>
            <select value={p.style.marginPreset} onChange={(e) => patch({ marginPreset: e.target.value as MarginPreset })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-slate-200">
              <option value="narrow">Lề hẹp</option><option value="normal">Lề chuẩn</option><option value="wide">Lề rộng</option>
            </select>
            <select value={p.style.zoomPct} onChange={(e) => patch({ zoomPct: Number(e.target.value) })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 font-mono text-slate-200">
              {[75, 85, 95, 100, 110, 125, 140].map((z) => <option key={z} value={z}>{z}%</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
              {([{ id: 'white', label: 'Giấy In' }, { id: 'sepia', label: 'Sepia' }, { id: 'dark', label: 'Đêm' }] as Array<{ id: XOfficePaperTheme; label: string }>).map((th) => (
                <button key={th.id} type="button" onClick={() => patch({ paperTheme: th.id })} className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${p.style.paperTheme === th.id ? 'bg-sky-600 text-white' : 'text-slate-400'}`}>{th.label}</button>
              ))}
            </div>
            <button type="button" onClick={() => patch({ twoColumn: !p.style.twoColumn })} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${p.style.twoColumn ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-slate-950 border-slate-700 text-slate-300'}`}>
              <Columns3 className="w-3.5 h-3.5" /> 2 Cột
            </button>
            <button type="button" onClick={() => patch({ textAlign: p.style.textAlign === 'justify' ? 'left' : 'justify' })} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${p.style.textAlign === 'justify' ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200' : 'bg-slate-950 border-slate-700 text-slate-300'}`}>
              {p.style.textAlign === 'justify' ? <AlignJustify className="w-3.5 h-3.5" /> : <AlignLeft className="w-3.5 h-3.5" />} Justify
            </button>
            <select value={ttsLang} onChange={(e) => setTtsLang(e.target.value)} className="ml-auto rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-slate-200">
              <option value="vi-VN">TTS: VI</option><option value="en-US">TTS: EN</option><option value="ja-JP">TTS: JA</option><option value="zh-CN">TTS: ZH</option>
            </select>
          </div>

          {/* Group 2: Typography & Block Styles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-slate-800">
            <select value={p.style.fontFamily} onChange={(e) => patch({ fontFamily: e.target.value })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100">
              <option value="'Georgia', 'Times New Roman', serif">Font: Serif Học thuật</option>
              <option value="'Inter', system-ui, sans-serif">Font: Sans Hiện đại (Inter)</option>
              <option value="'Palatino Linotype', 'Book Antiqua', serif">Font: Palatino Sách in</option>
              <option value="'JetBrains Mono', monospace">Font: Mono Kỹ thuật</option>
            </select>
            <div className="grid grid-cols-3 gap-1">
              <select value={p.style.fontSizePx} onChange={(e) => patch({ fontSizePx: Number(e.target.value) })} className="rounded-lg bg-slate-950 border border-slate-700 px-1.5 py-1 text-slate-100">
                {[13, 14, 15, 16, 17, 18, 20].map((s) => <option key={s} value={s}>{s}px</option>)}
              </select>
              <select value={p.style.lineHeight} onChange={(e) => patch({ lineHeight: Number(e.target.value) })} className="rounded-lg bg-slate-950 border border-slate-700 px-1.5 py-1 text-slate-100">
                {[1.4, 1.55, 1.68, 1.85, 2.0].map((lh) => <option key={lh} value={lh}>{lh}×</option>)}
              </select>
              <select value={p.style.mathScale} onChange={(e) => patch({ mathScale: Number(e.target.value) })} className="rounded-lg bg-slate-950 border border-slate-700 px-1.5 py-1 text-amber-200">
                <option value={0.98}>Σ 0.98×</option><option value={1.05}>Σ 1.05×</option><option value={1.15}>Σ 1.15×</option>
              </select>
            </div>
            <select value={p.style.headingStyle} onChange={(e) => patch({ headingStyle: e.target.value as XOfficeHeadingStyle })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-sky-200">
              <option value="academic">Tiêu đề: Học thuật ISO</option>
              <option value="modern">Tiêu đề: Hiện đại Tối giản</option>
              <option value="accent">Tiêu đề: Thanh nhấn trái</option>
            </select>
            <select value={p.style.tableStyle} onChange={(e) => patch({ tableStyle: e.target.value as XOfficeTableStyle })} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-emerald-200">
              <option value="booktabs">Bảng: Booktabs (IEEE/Nature)</option>
              <option value="grid">Bảng: ISO Kẻ ô đầy đủ</option>
              <option value="striped">Bảng: Zebra xen kẽ</option>
            </select>
            <select value={p.style.calloutStyle} onChange={(e) => patch({ calloutStyle: e.target.value as XOfficeCalloutStyle })} className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-indigo-200">
              <option value="soft">Khối Định lý/Abstract: Thẻ mềm có nền</option>
              <option value="ieee">Khối Định lý/Abstract: Khung in IEEE (Nền trắng viền mảnh)</option>
              <option value="minimal">Khối Định lý/Abstract: Tối giản biên trái</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
};
