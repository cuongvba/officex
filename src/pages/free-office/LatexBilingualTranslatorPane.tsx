import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  Eye,
  Languages,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MathRenderer } from '@/components/common/MathRenderer';
import { officeWorkspaceService } from '@/services/officeWorkspace.service';
import {
  buildCleanLatexExport,
  restoreLatex,
  shieldLatex,
  type RestoreResult,
} from './latexTranslationShield';

interface LatexBilingualTranslatorPaneProps {
  title: string;
  sourceMarkdown: string;
  onApplyTranslation: (translatedMarkdown: string) => void;
}

const TARGET_LANGUAGES = [
  { code: 'Vietnamese', label: 'Tiếng Việt (VI)' },
  { code: 'English', label: 'English (EN)' },
  { code: 'Japanese', label: '日本語 (JA)' },
  { code: 'Korean', label: '한국어 (KO)' },
  { code: 'Chinese (Simplified)', label: '中文 (ZH)' },
  { code: 'French', label: 'Français (FR)' },
  { code: 'German', label: 'Deutsch (DE)' },
  { code: 'Spanish', label: 'Español (ES)' },
  { code: 'Russian', label: 'Русский (RU)' },
];

type TranslateStyle = 'academic' | 'bilingual' | 'student';

export const LatexBilingualTranslatorPane: React.FC<LatexBilingualTranslatorPaneProps> = ({
  title,
  sourceMarkdown,
  onApplyTranslation,
}) => {
  const { t } = useTranslation('freeOffice');
  const [targetLang, setTargetLang] = useState('English');
  const [style, setStyle] = useState<TranslateStyle>('academic');
  const [translated, setTranslated] = useState('');
  const [restoreReport, setRestoreReport] = useState<RestoreResult | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);

  const shieldSnapshot = useMemo(() => shieldLatex(sourceMarkdown), [sourceMarkdown]);

  const handleTranslateWithShield = async () => {
    if (!sourceMarkdown.trim()) return;
    setIsBusy(true);
    setStatusMsg(null);
    try {
      const styleDirective =
        style === 'bilingual'
          ? 'Produce paragraph-by-paragraph bilingual output (original paragraph followed by translated paragraph).'
          : style === 'student'
            ? 'Translate into clear, accessible academic prose suitable for university students.'
            : 'Translate with strict scientific terminology precision and formal academic tone.';

      const instruction = [
        `Translate the following scientific document into ${targetLang}.`,
        styleDirective,
        'CRITICAL INVARIANT: Keep EVERY placeholder token matching [[AEGIS_M####]] 100% verbatim in its exact mathematical position. Never alter, translate, or remove any [[AEGIS_M####]] token.',
        'Preserve Markdown headings (#, ##), tables, and \\begin{theorem|lemma|proof|abstract}...\\end{...} blocks.',
      ].join(' ');

      const res = await officeWorkspaceService.runAiAssist({
        action: 'CUSTOM',
        title,
        markdownContent: shieldSnapshot.shieldedText,
        customInstruction: instruction,
      });

      const restored = restoreLatex(res.resultMarkdown || '', shieldSnapshot.tokens);
      setTranslated(restored.restoredText);
      setRestoreReport(restored);
      setStatusMsg(res.message || null);
    } catch {
      setStatusMsg(t('translator.offlineNotice'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyShieldedZeroCredit = async () => {
    await navigator.clipboard?.writeText(shieldSnapshot.shieldedText);
    setCopiedFlag(true);
    window.setTimeout(() => setCopiedFlag(false), 1500);
  };

  const handleRestoreFromClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) return;
      const restored = restoreLatex(clipText, shieldSnapshot.tokens);
      setTranslated(restored.restoredText);
      setRestoreReport(restored);
    } catch {
      setStatusMsg(t('translator.offlineNotice'));
    }
  };

  const handleDownloadTranslatedTex = () => {
    if (!translated.trim()) return;
    const tex = buildCleanLatexExport(`${title} (${targetLang})`, translated);
    const blob = new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'aegis-paper').trim()}-${targetLang.toLowerCase().slice(0, 2)}.tex`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      {/* Control Ribbon */}
      <div className="rounded-xl bg-slate-900/95 border border-indigo-500/30 p-2.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-300">
            <Languages className="w-4 h-4 text-cyan-400" />
            {t('translator.title')}
          </span>

          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label={t('translator.targetLang')}
            className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-100"
          >
            {TARGET_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>

          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as TranslateStyle)}
            aria-label={t('translator.style')}
            className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-200"
          >
            <option value="academic">{t('translator.styles.academic')}</option>
            <option value="bilingual">{t('translator.styles.bilingual')}</option>
            <option value="student">{t('translator.styles.student')}</option>
          </select>

          <button
            type="button"
            disabled={isBusy || !sourceMarkdown.trim()}
            onClick={handleTranslateWithShield}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3 py-1.5 text-xs font-black text-white transition-transform active:scale-95"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{isBusy ? t('translator.translating') : t('translator.translateBtn')}</span>
          </button>
        </div>

        {/* Zero-Credit Manual Shield Tools + Integrity Badge */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyShieldedZeroCredit}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-cyan-200"
          >
            {copiedFlag ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedFlag ? t('actions.copied') : t('translator.copyShielded')}</span>
          </button>

          <button
            type="button"
            onClick={handleRestoreFromClipboard}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-emerald-300"
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>{t('translator.pasteRestore')}</span>
          </button>

          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2 py-1 text-[11px] font-bold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            {restoreReport
              ? `${t('translator.integrity')}: ${restoreReport.intactCount}/${restoreReport.totalCount} (${restoreReport.integrityPct}%)`
              : `${shieldSnapshot.formulaCount} ${t('stats.formulas')} locked`}
          </span>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/35 px-3 py-1.5 text-xs text-amber-200 print:hidden">
          {statusMsg}
        </div>
      )}

      {/* Side-by-Side Bilingual Split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-2 overflow-hidden">
        <section className="min-h-0 flex flex-col rounded-2xl bg-slate-900/70 border border-slate-800 overflow-hidden">
          <div className="h-9 shrink-0 px-3 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
            <span>{t('translator.originalPane')}</span>
            <span className="text-[11px] font-mono text-slate-500">
              {shieldSnapshot.tokens.length} LaTeX tokens
            </span>
          </div>
          <div className="flex-1 overflow-y-auto bg-white text-slate-900 p-5 text-[15px] leading-relaxed">
            <MathRenderer content={sourceMarkdown} />
          </div>
        </section>

        <section className="min-h-0 flex flex-col rounded-2xl bg-slate-900/70 border border-indigo-500/30 overflow-hidden">
          <div className="h-9 shrink-0 px-3 border-b border-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-indigo-200">
            <span>{t('translator.translatedPane')}</span>
            {translated && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowRaw((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[11px] text-amber-300"
                >
                  {showRaw ? <Eye className="w-3 h-3" /> : <Code2 className="w-3 h-3" />}
                  <span>{showRaw ? 'KaTeX' : 'LaTeX'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTranslatedTex}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[11px] text-cyan-300"
                >
                  <Download className="w-3 h-3" /> .tex
                </button>
                <button
                  type="button"
                  onClick={() => onApplyTranslation(translated)}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2 py-0.5 text-[11px] text-white"
                >
                  <Check className="w-3 h-3" /> {t('actions.applyToDoc')}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto bg-white text-slate-900 p-5 text-[15px] leading-relaxed">
            {!translated ? (
              <div className="h-full flex items-center justify-center text-center text-sm text-slate-500 px-6">
                {t('translator.emptyHint')}
              </div>
            ) : showRaw ? (
              <pre className="whitespace-pre-wrap font-mono text-xs text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200">
                {translated}
              </pre>
            ) : (
              <MathRenderer content={translated} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
