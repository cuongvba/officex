import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  Columns2,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  History,
  Home,
  Images,
  KeyRound,
  Languages,
  MonitorDown,
  PanelTopClose,
  Plus,
  Printer,
  Scissors,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { LanguageSwitcher } from '@/widgets/app-header/LanguageSwitcher';
import type { XOfficeMode } from './xoffice.types';

interface XOfficeHeaderProps {
  title: string;
  onChangeTitle: (next: string) => void;
  mode: XOfficeMode;
  onChangeMode: (next: XOfficeMode) => void;
  isLoading: boolean;
  lastSavedAt: string | null;
  showAiBar: boolean;
  onToggleAiBar: () => void;
  onToggleFind: () => void;
  onToggleInspector: () => void;
  onToggleZenMode: () => void;
  onGoHome: () => void;
  onOpenUnifiedImport: () => void;
  onNewDoc: () => void;
  onNewSheet: () => void;
  onLoadSample: () => void;
  onOpenMerger: () => void;
  onOpenPdfPro: () => void;
  onOpenArchive: () => void;
  onOpenSavePro: () => void;
  onOpenScientificInsert: () => void;
  onOpenVerifier: () => void;
  onOpenHistory: () => void;
  onOpenKeyVault: () => void;
  isOnline: boolean;
  isStandalone: boolean;
  onInstallApp: () => void;
  onExportDocx: () => void;
  onExportTex: () => void;
  onExportMd: () => void;
  onPrintPdf: () => void;
}

export const XOfficeHeader: React.FC<XOfficeHeaderProps> = (p) => {
  const { t } = useTranslation('freeOffice');
  const [openMenu, setOpenMenu] = useState<'new' | 'tools' | 'export' | null>(null);
  const closeMenus = () => setOpenMenu(null);

  const modes: Array<{ id: XOfficeMode; label: string; icon: React.ReactNode }> = [
    { id: 'split', label: t('modes.split'), icon: <Columns2 className="w-3.5 h-3.5" /> },
    { id: 'reader', label: t('modes.reader'), icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'translate', label: t('modes.translate'), icon: <Languages className="w-3.5 h-3.5" /> },
    { id: 'sheet', label: t('modes.sheet'), icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-12 shrink-0 relative z-40 rounded-xl bg-slate-900/95 border border-slate-800 px-2.5 flex items-center justify-between gap-2 shadow-lg backdrop-blur-md print:hidden">
      {/* Left: XOffice Brand + Title */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
        <button
          type="button"
          onClick={p.onGoHome}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-600/30 to-indigo-600/30 hover:from-sky-600/45 hover:to-indigo-600/45 border border-sky-500/40 px-2.5 py-1.5 text-xs font-black text-sky-200 transition-transform active:scale-95 shrink-0 whitespace-nowrap"
          title="XOffice — Scientific & Pro Office"
        >
          <Home className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="hidden lg:inline">XOffice</span>
        </button>

        <input
          value={p.title}
          onChange={(e) => p.onChangeTitle(e.target.value)}
          aria-label="Document title"
          className="min-w-0 max-w-[240px] flex-1 bg-transparent border border-transparent hover:border-slate-700 focus:border-sky-500 focus:bg-slate-950 rounded-lg px-2 py-1 text-xs font-bold text-slate-100 focus:outline-none truncate"
        />

        {p.lastSavedAt && (
          <span className="hidden 2xl:inline text-[10px] font-medium text-slate-500 shrink-0">
            {t('stats.saved')} {p.lastSavedAt}
          </span>
        )}
      </div>

      {/* Center: 4 Unified Modes */}
      <nav className="flex items-center gap-0.5 rounded-xl bg-slate-950/90 border border-slate-800 p-0.5 shrink-0">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => p.onChangeMode(m.id)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-bold transition-transform active:scale-95 ${
              p.mode === m.id
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
            }`}
          >
            {m.icon}
            <span className="hidden md:inline">{m.label}</span>
          </button>
        ))}
      </nav>

      {/* Right: Unified Open (File + Drive/URI), New, Pro Tools, AI, Export, Zen, Lang */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={p.onOpenUnifiedImport}
          disabled={p.isLoading}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 px-2 py-1.5 text-xs font-bold text-sky-200 transition-transform active:scale-95"
          title="Mở file từ máy, Google Drive hoặc URI chia sẻ"
        >
          <FolderOpen className="w-3.5 h-3.5 text-cyan-300" />
          <span className="hidden sm:inline">{p.isLoading ? t('actions.opening') : t('actions.open')}</span>
        </button>

        {/* New Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'new' ? null : 'new')}
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1.5 text-xs font-bold text-slate-200"
            title={t('xoffice.newMenu')}
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>
          {openMenu === 'new' && (
            <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-1 z-50 text-xs">
              <button type="button" onClick={() => { closeMenus(); p.onNewDoc(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-sky-400" /> {t('xoffice.newDoc')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onNewSheet(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> {t('xoffice.newSheet')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onLoadSample(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-indigo-200 flex items-center gap-2 border-t border-slate-800">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> {t('actions.sample')}
              </button>
            </div>
          )}
        </div>

        {/* Pro Tools Dropdown (all lazy-loaded) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'tools' ? null : 'tools')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1.5 text-xs font-bold text-amber-200"
            title={t('xoffice.proTools')}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden lg:inline">{t('xoffice.proTools')}</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>
          {openMenu === 'tools' && (
            <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-1 z-50 text-xs">
              <button type="button" onClick={() => { closeMenus(); p.onOpenKeyVault(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-amber-300 flex items-center gap-2 font-bold">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" /> SecVault — Mật Khẩu & Sổ Tay
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenScientificInsert(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-cyan-200 flex items-center gap-2 font-semibold">
                <BookMarked className="w-3.5 h-3.5 text-cyan-400" /> DOI • Mẫu ISO/IEEE • Đồ thị
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenVerifier(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-emerald-200 flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Kiểm chứng Khoa học (AI)
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenHistory(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-sky-200 flex items-center gap-2">
                <History className="w-3.5 h-3.5 text-sky-400" /> Kho Phiên bản Offline (Vault)
              </button>
              {!p.isStandalone && (
                <button type="button" onClick={() => { closeMenus(); p.onInstallApp(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-indigo-200 flex items-center gap-2 border-b border-slate-800 font-semibold">
                  <MonitorDown className="w-3.5 h-3.5 text-indigo-400" /> Cài App Độc Lập (PC/Mobile)
                </button>
              )}
              <button type="button" onClick={() => { closeMenus(); p.onToggleFind(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-sky-400" /> {t('xoffice.findReplace')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenMerger(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <Images className="w-3.5 h-3.5 text-violet-400" /> {t('xoffice.imageOcr')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenPdfPro(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <Scissors className="w-3.5 h-3.5 text-emerald-400" /> {t('xoffice.pdfPro')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenArchive(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileArchive className="w-3.5 h-3.5 text-amber-400" /> {t('xoffice.vault7z')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onToggleInspector(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-rose-200 flex items-center gap-2 border-t border-slate-800">
                <Shield className="w-3.5 h-3.5 text-rose-400" /> {t('xoffice.securityWatermark')}
              </button>
            </div>
          )}
        </div>

        {!p.isOnline && (
          <span
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-500/40 px-2 py-1 text-[11px] font-bold text-amber-200"
            title="Đang chạy chế độ Offline — Soạn thảo, KaTeX, Đồ thị & KeyVault vẫn hoạt động 100%"
          >
            <WifiOff className="w-3 h-3" />
            <span className="hidden sm:inline">Offline</span>
          </span>
        )}
        <button
          type="button"
          onClick={p.onToggleAiBar}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold border transition-transform active:scale-95 ${
            p.showAiBar
              ? 'bg-violet-600/35 border-violet-400/60 text-violet-100'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
          }`}
          title="AI Co-Pilot"
        >
          <Sparkles className="w-3.5 h-3.5 text-violet-400" />
          <span className="hidden xl:inline">AI</span>
        </button>

        {/* Export Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 px-2 py-1.5 text-xs font-bold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('actions.export')}</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>
          {openMenu === 'export' && (
            <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-1 z-50 text-xs">
              <button type="button" onClick={() => { closeMenus(); p.onExportTex(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileCode2 className="w-3.5 h-3.5 text-cyan-400" /> {t('actions.exportTex')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onExportDocx(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-sky-400" /> {t('actions.exportDocx')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onExportMd(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-emerald-400" /> {t('actions.exportMd')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onOpenSavePro(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-amber-200 flex items-center gap-2 border-t border-slate-800">
                <Shield className="w-3.5 h-3.5 text-amber-400" /> {t('xoffice.saveExportPro')}
              </button>
              <button type="button" onClick={() => { closeMenus(); p.onPrintPdf(); }} className="w-full px-3 py-2 text-left hover:bg-slate-800 text-slate-200 flex items-center gap-2">
                <Printer className="w-3.5 h-3.5 text-slate-400" /> {t('actions.printPdf')}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={p.onToggleZenMode}
          className="hidden sm:inline-flex items-center p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
          title="Zen Mode"
          aria-label="Zen Mode"
        >
          <PanelTopClose className="w-3.5 h-3.5" />
        </button>

        <LanguageSwitcher />
      </div>
    </header>
  );
};
