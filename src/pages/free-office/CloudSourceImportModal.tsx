import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Cloud,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  officeWorkspaceService,
  type OfficeParsedDocument,
} from '@/services/officeWorkspace.service';

interface CloudSourceImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (doc: OfficeParsedDocument) => void;
  onPickLocalFile?: () => void;
}

export function normalizePublicRawUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  // GitHub blob -> raw.githubusercontent.com for direct client fallback
  const ghBlob = trimmed.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/(.+)$/i);
  if (ghBlob) {
    return `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}`;
  }
  return trimmed;
}

export const CloudSourceImportModal: React.FC<CloudSourceImportModalProps> = ({
  open,
  onClose,
  onImported,
  onPickLocalFile,
}) => {
  const { t } = useTranslation('freeOffice');
  const [url, setUrl] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [accessToken, setAccessToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  if (!open) return null;

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = url.trim();
    if (!cleanUrl) return;

    setIsLoading(true);
    setError(null);
    setHint(null);

    try {
      const parsed = await officeWorkspaceService.parseFromUrl(cleanUrl, accessToken);
      onImported(parsed);
      setUrl('');
      onClose();
    } catch (err: unknown) {
      const respData = (err as { response?: { data?: { error?: string; suggestedAction?: string } } })?.response?.data;
      if (respData?.error) {
        setError(respData.error);
        if (respData.suggestedAction) setHint(respData.suggestedAction);
        setIsLoading(false);
        return;
      }

      // Client-first fallback when Backend is offline: try direct CORS fetch for public .md/.tex/.txt/.csv/GitHub raw
      try {
        const directUrl = normalizePublicRawUrl(cleanUrl);
        const res = await fetch(directUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const fileName = directUrl.split('/').pop()?.split('?')[0] || 'shared-document.md';
        onImported({
          fileName,
          documentKind: 'MARKDOWN',
          title: fileName.replace(/\.[^.]+$/, ''),
          markdownContent: text,
          pageCount: 1,
          sheets: [],
          warnings: [],
        });
        setUrl('');
        onClose();
      } catch {
        setError(t('cloudImport.fetchFailed'));
        setHint(t('cloudImport.shareHint'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 print:hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-black text-sky-300">
            <Cloud className="w-4 h-4 text-cyan-400" />
            <span>{t('cloudImport.title')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {onPickLocalFile && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPickLocalFile();
                }}
                className="w-full rounded-xl bg-gradient-to-r from-sky-600/25 to-indigo-600/25 hover:from-sky-600/35 hover:to-indigo-600/35 border border-sky-500/45 px-4 py-3 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-sky-500/20 flex items-center justify-center shrink-0">
                    <Upload className="w-4 h-4 text-sky-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white">Mở file từ máy tính / điện thoại</div>
                    <div className="text-[10px] text-slate-400 truncate">.docx, .pdf, .xlsx, .tex, .md, .txt, .csv, .7z, .zip</div>
                  </div>
                </div>
                <span className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white shrink-0">
                  Chọn file
                </span>
              </button>

              <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                <span className="h-px flex-1 bg-slate-800" />
                <span>Hoặc mở từ Google Drive / URI chia sẻ</span>
                <span className="h-px flex-1 bg-slate-800" />
              </div>
            </>
          )}

          <form onSubmit={handleImport} className="space-y-3">
            <p className="text-xs text-slate-300 leading-relaxed">{t('cloudImport.desc')}</p>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-sky-400" />
              {t('cloudImport.urlLabel')}
            </label>
            <input
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/... hoặc https://docs.google.com/document/d/... hoặc URI .md/.tex/.docx"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-sky-500 px-3 py-2 text-xs text-slate-100 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400">
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5">Google Drive</span>
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5">Google Docs</span>
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5">Google Sheets</span>
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5">GitHub .md/.tex</span>
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5">Direct URI (.docx/.pdf/.csv)</span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <KeyRound className="w-3 h-3" />
              <span>{t('cloudImport.privateTokenToggle')}</span>
            </button>
            {showToken && (
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="ya29.a0... (Google Drive OAuth Access Token - tùy chọn cho file riêng tư)"
                className="mt-1.5 w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-500 px-3 py-1.5 text-xs text-slate-100 focus:outline-none font-mono"
              />
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 p-2.5 text-xs text-rose-200 space-y-1">
              <div className="flex items-start gap-1.5 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {hint && <p className="text-[11px] text-amber-200/90 pl-5">{hint}</p>}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-300"
            >
              {t('cloudImport.cancel')}
            </button>
            <button
              type="submit"
              disabled={isLoading || !url.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2 text-xs font-black text-white transition-transform active:scale-95"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>{isLoading ? t('cloudImport.loading') : t('cloudImport.submit')}</span>
            </button>
          </div>
          </form>
        </div>
      </div>
    </div>
  );
};
