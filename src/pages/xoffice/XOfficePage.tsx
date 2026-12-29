import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, PanelTopOpen } from 'lucide-react';
import type {
  OfficeParsedDocument,
  OfficeSheet,
} from '@/services/officeWorkspace.service';
import { useOfficeXAdapter } from './OfficeXAdapter';
import { attachOfficeXEmbedBridge } from './embedBridge';
import type { DocumentSecurityState } from '@/components/office/DocumentInspectorDrawer';
import { analyzeLatexDocument, autoFixLatexDocument } from '@/shared/lib/quiz/latexExtremePipeline';
import { LatexBilingualTranslatorPane } from '@/pages/free-office/LatexBilingualTranslatorPane';
import { useUndoRedoHistory } from '@/pages/free-office/useUndoRedoHistory';
import { buildCleanLatexExport, SAMPLE_SCIENTIFIC_PAPER } from '@/pages/free-office/latexTranslationShield';
import { detectGoogleDocsEscapedLatex, normalizeScientificMarkdown } from '@/pages/free-office/scientificMarkdownNormalizer';
import { XOfficeHeader } from './XOfficeHeader';
import { XOfficeTabsStrip } from './XOfficeTabsStrip';
import { XOfficeProModals } from './XOfficeProModals';
import { XOfficeStyleControlBar } from './XOfficeStyleControlBar';
import { XOfficeSplitViewPane } from './XOfficeSplitViewPane';
import {
  loadSavedXOfficeStyle,
  XOFFICE_STYLE_STORAGE_KEY,
  type XOfficeDocumentStyle,
} from './xofficeStyle.types';
import { createDefaultXOfficeSheets, makeXOfficeTabId, type XOfficeMode, type XOfficeTab } from './xoffice.types';
import { usePwaInstallAndOffline } from './usePwaInstallAndOffline';

const SpreadsheetGridEditor = lazy(() =>
  import('@/components/office/SpreadsheetGridEditor').then((m) => ({ default: m.SpreadsheetGridEditor })),
);
const OfficeAiCopilotBar = lazy(() =>
  import('@/components/office/OfficeAiCopilotBar').then((m) => ({ default: m.OfficeAiCopilotBar })),
);
const FindReplaceBar = lazy(() =>
  import('@/components/office/FindReplaceBar').then((m) => ({ default: m.FindReplaceBar })),
);
const ScientificInsertModal = lazy(() =>
  import('./ScientificInsertModal').then((m) => ({ default: m.ScientificInsertModal })),
);
const EpistemicVerifierModal = lazy(() =>
  import('./EpistemicVerifierModal').then((m) => ({ default: m.EpistemicVerifierModal })),
);
const XOfficeHistoryModal = lazy(() =>
  import('./XOfficeHistoryModal').then((m) => ({ default: m.XOfficeHistoryModal })),
);
const KeyVaultModal = lazy(() =>
  import('./KeyVaultModal').then((m) => ({ default: m.KeyVaultModal })),
);

const XOFFICE_STORAGE_KEY = 'aegis-xoffice-unified-v1';

function downloadTextBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const OfficeXStudio: React.FC = () => {
  const adapter = useOfficeXAdapter();
  const { t } = useTranslation('freeOffice');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const initialDraft = useMemo(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(XOFFICE_STORAGE_KEY) || '{}');
      return {
        title: (saved.title as string) || 'Phương Trình Schrödinger & LaTeX Khoa Học',
        content: typeof saved.content === 'string' && saved.content.trim() ? saved.content : SAMPLE_SCIENTIFIC_PAPER,
        sheets: Array.isArray(saved.sheets) && saved.sheets.length > 0 ? (saved.sheets as OfficeSheet[]) : createDefaultXOfficeSheets(),
      };
    } catch {
      return { title: 'Phương Trình Schrödinger & LaTeX Khoa Học', content: SAMPLE_SCIENTIFIC_PAPER, sheets: createDefaultXOfficeSheets() };
    }
  }, []);

  const [mode, setMode] = useState<XOfficeMode>('split');
  const [title, setTitle] = useState(initialDraft.title);
  const [docKind, setDocKind] = useState<'DOCX' | 'PDF' | 'XLSX' | 'MARKDOWN'>('MARKDOWN');
  const [sheets, setSheets] = useState<OfficeSheet[]>(initialDraft.sheets);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [tabs, setTabs] = useState<XOfficeTab[]>(() => [
    { id: makeXOfficeTabId(), title: initialDraft.title, docKind: 'MARKDOWN', content: initialDraft.content, sheets: initialDraft.sheets, pdfPreviewUrl: null },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  const { value: content, setValue: setContent, commitNow: commitContent, undo, redo, canUndo, canRedo, undoCount, maxHistory, setMaxHistory } =
    useUndoRedoHistory(initialDraft.content);
  const [debouncedContent, setDebouncedContent] = useState(content);

  // Pro UI States (lazy loaded on demand)
  const [zenMode, setZenMode] = useState(false);
  const [showOutline, setShowOutline] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [docStyle, setDocStyle] = useState<XOfficeDocumentStyle>(loadSavedXOfficeStyle);
  const [showAiBar, setShowAiBar] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [isCloudImportOpen, setIsCloudImportOpen] = useState(false);
  const [isMergerOpen, setIsMergerOpen] = useState(false);
  const [isPdfToolboxOpen, setIsPdfToolboxOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isSaveProOpen, setIsSaveProOpen] = useState(false);
  const [isScientificInsertOpen, setIsScientificInsertOpen] = useState(false);
  const [isVerifierOpen, setIsVerifierOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isKeyVaultOpen, setIsKeyVaultOpen] = useState(false);
  const [pendingArchiveFile, setPendingArchiveFile] = useState<File | null>(null);
  const pwa = usePwaInstallAndOffline();

  const handleInstallStandaloneApp = async () => {
    const outcome = await pwa.triggerInstall();
    if (outcome === 'accepted') {
      setNotice('Đã cài đặt Aegis XOffice như ứng dụng độc lập!');
    } else if (outcome === 'ios-guide') {
      setNotice('Trên iPhone/iPad (Safari): nhấn nút Chia sẻ (↑) -> chọn "Thêm vào Màn hình chính" để dùng như App độc lập.');
    } else if (outcome === 'manual-guide') {
      setNotice('Trên Chrome/Edge (Desktop/Android): nhấn biểu tượng Cài đặt (⊕) trên thanh địa chỉ hoặc Menu ⋮ -> "Cài đặt ứng dụng".');
    }
    window.setTimeout(() => setNotice(null), 8000);
  };

  // Register lightweight Offline-First PWA Service Worker for office.dehoc.vn
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw-xoffice.js').catch(() => undefined);
    }
  }, []);
  const [security, setSecurity] = useState<DocumentSecurityState>({
    watermarkEnabled: false,
    watermarkText: 'BẢN QUYỀN XOFFICE — DEHOC.VN',
    watermarkStyle: 'DIAGONAL',
    password: '',
    properties: {},
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(XOFFICE_STYLE_STORAGE_KEY, JSON.stringify(docStyle));
    } catch { /* ignore */ }
  }, [docStyle]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedContent(content), 120);
    // Attach universal postMessage bridge when embedded inside external platforms (/officex/embed)
  useEffect(() => {
    return attachOfficeXEmbedBridge({
      onSetContent: (nextContent, nextTitle) => {
        if (nextTitle) setTitle(nextTitle);
        commitContent(nextContent);
      },
      getSnapshot: () => ({ title, content }),
      onOpenSecVault: () => setIsKeyVaultOpen(true),
    });
  }, [title, content, commitContent]);

  return () => window.clearTimeout(timer);
  }, [content]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(XOFFICE_STORAGE_KEY, JSON.stringify({ title, content, sheets }));
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch { /* ignore quota */ }
    }, 500);
    // Attach universal postMessage bridge when embedded inside external platforms (/officex/embed)
  useEffect(() => {
    return attachOfficeXEmbedBridge({
      onSetContent: (nextContent, nextTitle) => {
        if (nextTitle) setTitle(nextTitle);
        commitContent(nextContent);
      },
      getSnapshot: () => ({ title, content }),
      onOpenSecVault: () => setIsKeyVaultOpen(true),
    });
  }, [title, content, commitContent]);

  return () => window.clearTimeout(timer);
  }, [title, content, sheets]);

  useEffect(() => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === activeTabId ? { ...tab, title, docKind, content, sheets, pdfPreviewUrl } : tab)),
    );
  }, [activeTabId, title, docKind, content, sheets, pdfPreviewUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
      else if (key === 'f') { e.preventDefault(); setShowFind((v) => !v); }
    };
    window.addEventListener('keydown', onKeyDown);
    // Attach universal postMessage bridge when embedded inside external platforms (/officex/embed)
  useEffect(() => {
    return attachOfficeXEmbedBridge({
      onSetContent: (nextContent, nextTitle) => {
        if (nextTitle) setTitle(nextTitle);
        commitContent(nextContent);
      },
      getSnapshot: () => ({ title, content }),
      onOpenSecVault: () => setIsKeyVaultOpen(true),
    });
  }, [title, content, commitContent]);

  return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const stats = useMemo(() => {
    const words = debouncedContent.trim() ? debouncedContent.trim().split(/\s+/).length : 0;
    const formulas = (debouncedContent.match(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\begin\{(?:equation|align)/g) || []).length;
    return { words, formulas };
  }, [debouncedContent]);

  const diagnostics = useMemo(() => analyzeLatexDocument(debouncedContent), [debouncedContent]);
  const hasEscapedGDocsLatex = useMemo(() => detectGoogleDocsEscapedLatex(debouncedContent), [debouncedContent]);

  const applyScientificNormalization = (rawText: string) => {
    const res = normalizeScientificMarkdown(rawText);
    const fixedLatex = autoFixLatexDocument(res.normalized);
    commitContent(fixedLatex);
    const { unescapedMath, convertedTables, repairedSubscripts, fencedCodeBlocks } = res.stats;
    if (unescapedMath > 0 || convertedTables > 0 || repairedSubscripts > 0 || fencedCodeBlocks > 0) {
      setNotice(`ISO/GDocs Auto-Clean: ${unescapedMath} LaTeX, ${repairedSubscripts} subscripts, ${convertedTables} tables, ${fencedCodeBlocks} code.`);
      window.setTimeout(() => setNotice(null), 6000);
    }
  };

  const switchToTab = (tab: XOfficeTab) => {
    setActiveTabId(tab.id);
    setTitle(tab.title);
    setDocKind(tab.docKind);
    setSheets(tab.sheets);
    setPdfPreviewUrl(tab.pdfPreviewUrl);
    commitContent(tab.content);
    setMode(tab.docKind === 'XLSX' ? 'sheet' : 'split');
  };

  const openNewTab = (next: Omit<XOfficeTab, 'id'>) => {
    const tab: XOfficeTab = { id: makeXOfficeTabId(), ...next };
    setTabs((prev) => [...prev, tab]);
    switchToTab(tab);
  };

  const applyParsedDoc = (parsed: OfficeParsedDocument, rawFile?: File) => {
    const nextPdfUrl = parsed.documentKind === 'PDF' && rawFile ? URL.createObjectURL(rawFile) : null;
    const rawMd = parsed.markdownContent || '';
    const cleanedMd = detectGoogleDocsEscapedLatex(rawMd) ? autoFixLatexDocument(normalizeScientificMarkdown(rawMd).normalized) : rawMd;
    openNewTab({
      title: parsed.title || parsed.fileName,
      docKind: parsed.documentKind,
      content: parsed.documentKind === 'XLSX' ? '' : cleanedMd,
      sheets: parsed.documentKind === 'XLSX' && parsed.sheets.length > 0 ? parsed.sheets : createDefaultXOfficeSheets(),
      pdfPreviewUrl: nextPdfUrl,
    });
  };

  const handleOpenFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    if (/\.(7z|zip|tar|gz)$/i.test(file.name)) {
      setPendingArchiveFile(file);
      setIsArchiveOpen(true);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (['tex', 'md', 'txt', 'csv'].includes(ext)) {
      const text = await file.text();
      const baseTitle = file.name.replace(/\.[^.]+$/, '');
      if (ext === 'csv') {
        const rows = text.split(/\r?\n/).filter(Boolean).map((line) => line.split(',').map((c) => c.trim()));
        openNewTab({ title: baseTitle, docKind: 'XLSX', content: '', sheets: [{ name: baseTitle, rows }], pdfPreviewUrl: null });
      } else {
        const finalText = detectGoogleDocsEscapedLatex(text) ? autoFixLatexDocument(normalizeScientificMarkdown(text).normalized) : text;
        openNewTab({ title: baseTitle, docKind: 'MARKDOWN', content: finalText, sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null });
      }
      return;
    }
    if (!adapter.backend?.parseFile) {
      setError('Chế độ Độc lập offline mở trực tiếp .md/.txt/.tex/.csv; cần gắn BackendAdapter cho .docx/.pdf/.xlsx.');
      return;
    }
    setIsLoading(true);
    try {
      const parsed = await adapter.backend.parseFile(file);
      applyParsedDoc(parsed, file);
    } catch {
      setError('Cannot parse file. Supported: .docx, .pdf, .tex, .md, .txt, .csv, .xlsx, .7z, .zip');
    } finally {
      setIsLoading(false);
    }
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el || mode !== 'split') { commitContent((prev) => `${prev}\n${snippet}`); return; }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    commitContent(content.slice(0, start) + snippet + content.slice(end));
    window.setTimeout(() => { el.focus(); el.setSelectionRange(start + snippet.length, start + snippet.length); }, 0);
  };

  // Attach universal postMessage bridge when embedded inside external platforms (/officex/embed)
  useEffect(() => {
    return attachOfficeXEmbedBridge({
      onSetContent: (nextContent, nextTitle) => {
        if (nextTitle) setTitle(nextTitle);
        commitContent(nextContent);
      },
      getSnapshot: () => ({ title, content }),
      onOpenSecVault: () => setIsKeyVaultOpen(true),
    });
  }, [title, content, commitContent]);

  return (
    <div
      className="h-[100dvh] overflow-hidden flex flex-col gap-1.5 bg-slate-950 text-slate-100 p-2 print:block print:h-auto print:overflow-visible print:bg-white print:text-slate-900 print:p-0"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); void handleOpenFile(e.dataTransfer.files?.[0]); }}
    >
      <input ref={fileInputRef} type="file" accept=".docx,.pdf,.tex,.md,.txt,.csv,.xlsx,.xls,.7z,.zip,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => { void handleOpenFile(e.target.files?.[0]); e.target.value = ''; }} />

      {zenMode ? (
        <button type="button" onClick={() => setZenMode(false)} className="fixed top-3 right-4 z-50 inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 border border-slate-700 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:text-white shadow-2xl print:hidden">
          <PanelTopOpen className="w-3.5 h-3.5" /> {t('xoffice.exitZen')}
        </button>
      ) : (
        <>
          <XOfficeHeader
            title={title} onChangeTitle={setTitle} mode={mode} onChangeMode={setMode} isLoading={isLoading} lastSavedAt={lastSavedAt}
            showAiBar={showAiBar} onToggleAiBar={() => setShowAiBar((v) => !v)} onToggleFind={() => setShowFind((v) => !v)}
            onToggleInspector={() => setShowInspector((v) => !v)} onToggleZenMode={() => setZenMode(true)} onGoHome={() => adapter.onExit?.()}
            onOpenUnifiedImport={() => setIsCloudImportOpen(true)}
            onNewDoc={() => openNewTab({ title: `Tài Liệu Mới ${tabs.length + 1}`, docKind: 'MARKDOWN', content: '# Tiêu đề mới\n\n', sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null })}
            onNewSheet={() => openNewTab({ title: `Bảng Tính ${tabs.length + 1}`, docKind: 'XLSX', content: '', sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null })}
            onLoadSample={() => openNewTab({ title: 'Phương Trình Schrödinger & LaTeX Khoa Học', docKind: 'MARKDOWN', content: SAMPLE_SCIENTIFIC_PAPER, sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null })}
            onOpenMerger={() => setIsMergerOpen(true)} onOpenPdfPro={() => setIsPdfToolboxOpen(true)}
            onOpenArchive={() => { setPendingArchiveFile(null); setIsArchiveOpen(true); }} onOpenSavePro={() => setIsSaveProOpen(true)}
            onOpenScientificInsert={() => setIsScientificInsertOpen(true)}
            onOpenVerifier={() => setIsVerifierOpen(true)}
            onOpenHistory={() => setIsHistoryOpen(true)}
            onOpenKeyVault={() => setIsKeyVaultOpen(true)}
            isOnline={pwa.isOnline}
            isStandalone={pwa.isStandalone}
            onInstallApp={() => void handleInstallStandaloneApp()}
            onExportDocx={() => {
              if (adapter.backend?.downloadDocx) {
                void adapter.backend.downloadDocx(title, content, security.watermarkEnabled ? security.watermarkText : undefined, security.password || undefined, security.properties);
              } else {
                setNotice('Chế độ Độc lập offline: Hãy dùng Xuất .tex / .md hoặc In PDF chuẩn A4.');
                window.setTimeout(() => setNotice(null), 4000);
              }
            }}
            onExportTex={() => downloadTextBlob(buildCleanLatexExport(title, content), `${(title || 'xoffice').trim()}.tex`, 'application/x-tex;charset=utf-8')}
            onExportMd={() => downloadTextBlob(content, `${(title || 'xoffice').trim()}.md`, 'text/markdown;charset=utf-8')}
            onPrintPdf={() => window.print()}
          />
          {tabs.length > 1 && (
            <XOfficeTabsStrip
              tabs={tabs} activeTabId={activeTabId}
              onSelectTab={(id) => { const found = tabs.find((x) => x.id === id); if (found) switchToTab(found); }}
              onCloseTab={(id) => {
                const remaining = tabs.filter((x) => x.id !== id);
                if (remaining.length === 0) return;
                setTabs(remaining);
                if (id === activeTabId) switchToTab(remaining[remaining.length - 1]);
              }}
              onAddDocTab={() => openNewTab({ title: `Tài Liệu Mới ${tabs.length + 1}`, docKind: 'MARKDOWN', content: '# Tiêu đề mới\n\n', sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null })}
            />
          )}
        </>
      )}

      <Suspense fallback={null}>
        {!zenMode && showAiBar && (
          <OfficeAiCopilotBar docKind={docKind} title={title} markdownContent={content} sheets={sheets} onReplaceMarkdown={commitContent} onAppendMarkdown={(add) => commitContent((prev) => `${prev.trim()}\n\n---\n\n${add}`)} onKidsCreated={() => adapter.onKidsCreated?.()} />
        )}
        {!zenMode && showFind && mode === 'split' && (
          <FindReplaceBar markdown={content} onChange={commitContent} onClose={() => setShowFind(false)} />
        )}
      </Suspense>

      {notice && (
        <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-200 flex items-center justify-between print:hidden">
          <span>✓ {notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-bold">×</button>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 px-3 py-1.5 text-xs text-amber-200 flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" /><span>{error}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col relative">
        {security.watermarkEnabled && security.watermarkText.trim() && (
          <div className="pointer-events-none select-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden print:hidden">
            <span className="-rotate-30 text-2xl sm:text-4xl font-black tracking-widest text-rose-500/15 uppercase">{security.watermarkText}</span>
          </div>
        )}

        {mode === 'sheet' ? (
          <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading spreadsheet...</div>}>
            <SpreadsheetGridEditor sheets={sheets} onChange={setSheets} />
          </Suspense>
        ) : mode === 'translate' ? (
          <LatexBilingualTranslatorPane title={title} sourceMarkdown={debouncedContent} onApplyTranslation={(md) => { commitContent(md); setMode('reader'); }} />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-1.5">
            {!zenMode && (
              <XOfficeStyleControlBar
                isSplitMode={mode === 'split'}
                style={docStyle}
                onChange={setDocStyle}
                showOutline={showOutline}
                onToggleOutline={() => setShowOutline((v) => !v)}
                contentForTts={debouncedContent}
                onUndo={undo}
                onRedo={redo}
                canUndo={canUndo}
                canRedo={canRedo}
                undoCount={undoCount}
                maxHistory={maxHistory}
                onChangeMaxHistory={setMaxHistory}
                onInsertSnippet={insertAtCursor}
                onAutoFixLatex={() => commitContent((prev) => autoFixLatexDocument(prev))}
                onNormalizeGDocs={() => applyScientificNormalization(content)}
                hasEscapedGDocsLatex={hasEscapedGDocsLatex}
                diagnostics={diagnostics}
                wordCount={stats.words}
                formulaCount={stats.formulas}
              />
            )}
            <XOfficeSplitViewPane
              viewMode={mode === 'reader' ? 'reader' : 'split'}
              title={title}
              content={content}
              debouncedContent={debouncedContent}
              onChangeContent={setContent}
              onSmartPaste={(insertedText, selStart, selEnd, sourceLabel) => {
                const processed = detectGoogleDocsEscapedLatex(insertedText)
                  ? autoFixLatexDocument(normalizeScientificMarkdown(insertedText).normalized)
                  : insertedText;
                const nextContent =
                  content.slice(0, selStart) + processed + content.slice(selEnd);
                commitContent(nextContent);
                if (sourceLabel) {
                  setNotice(`Đã dán bảo toàn định dạng từ ${sourceLabel} (bấm Ctrl+Z để hoàn tác).`);
                  window.setTimeout(() => setNotice(null), 5000);
                }
                window.setTimeout(() => {
                  const el = textareaRef.current;
                  if (el) {
                    const caret = selStart + processed.length;
                    el.focus();
                    el.setSelectionRange(caret, caret);
                  }
                }, 0);
              }}
              pdfPreviewUrl={pdfPreviewUrl}
              showOutline={showOutline}
              onCloseOutlineMobile={() => setShowOutline(false)}
              docStyle={docStyle}
              textareaRef={textareaRef}
            />
          </div>
        )}
      </div>

      <XOfficeProModals
        docKind={docKind} title={title} content={content} sheets={sheets} security={security} onChangeSecurity={setSecurity} onRenameTitle={setTitle}
        isCloudImportOpen={isCloudImportOpen} onCloseCloudImport={() => setIsCloudImportOpen(false)} onCloudImported={(doc) => applyParsedDoc(doc)} onPickLocalFile={() => fileInputRef.current?.click()}
        isMergerOpen={isMergerOpen} onCloseMerger={() => setIsMergerOpen(false)} onMergerApplied={(nt, nm) => openNewTab({ title: nt, docKind: 'DOCX', content: nm, sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null })}
        isPdfToolboxOpen={isPdfToolboxOpen} onClosePdfToolbox={() => setIsPdfToolboxOpen(false)}
        isArchiveOpen={isArchiveOpen} pendingArchiveFile={pendingArchiveFile} onCloseArchive={() => { setIsArchiveOpen(false); setPendingArchiveFile(null); }} onArchiveDocOpened={(doc) => applyParsedDoc(doc)}
        isSaveProOpen={isSaveProOpen} onCloseSavePro={() => setIsSaveProOpen(false)}
        showInspector={showInspector} onCloseInspector={() => setShowInspector(false)}
      />

      <Suspense fallback={null}>
        {isScientificInsertOpen && (
          <ScientificInsertModal
            open={isScientificInsertOpen}
            onClose={() => setIsScientificInsertOpen(false)}
            onInsertSnippet={(snippet, label) => {
              insertAtCursor(snippet);
              setNotice(label);
              window.setTimeout(() => setNotice(null), 4500);
            }}
            onApplyTemplate={(tpl) => {
              openNewTab({ title: tpl.name, docKind: 'MARKDOWN', content: tpl.content, sheets: createDefaultXOfficeSheets(), pdfPreviewUrl: null });
              if (typeof tpl.twoColumn === 'boolean') {
                setDocStyle((prev) => ({ ...prev, twoColumnExam: tpl.twoColumn! }));
              }
              setNotice(`Đã mở mẫu chuẩn "${tpl.name}".`);
              window.setTimeout(() => setNotice(null), 4500);
            }}
          />
        )}
        {isVerifierOpen && (
          <EpistemicVerifierModal
            open={isVerifierOpen}
            content={content}
            onClose={() => setIsVerifierOpen(false)}
            onJumpToLine={(lineNum) => {
              setMode('split');
              window.setTimeout(() => {
                const el = textareaRef.current;
                if (!el) return;
                const lines = content.split('\n');
                const idx = Math.max(0, Math.min(lines.length - 1, lineNum - 1));
                const pos = lines.slice(0, idx).join('\n').length + (idx > 0 ? 1 : 0);
                el.focus();
                el.setSelectionRange(pos, pos + (lines[idx]?.length || 0));
              }, 30);
            }}
          />
        )}
        {isHistoryOpen && (
          <XOfficeHistoryModal
            open={isHistoryOpen}
            docId={activeTabId}
            title={title}
            content={content}
            onClose={() => setIsHistoryOpen(false)}
            onRestore={(snapContent, snapNote) => {
              commitContent(snapContent);
              setNotice(`Đã khôi phục bản chụp "${snapNote}" (bấm Ctrl+Z để hoàn tác).`);
              window.setTimeout(() => setNotice(null), 4500);
            }}
          />
        )}
        {isKeyVaultOpen && (
          <KeyVaultModal open={isKeyVaultOpen} onClose={() => setIsKeyVaultOpen(false)} />
        )}
      </Suspense>
    </div>
  );
};

export default OfficeXStudio;
