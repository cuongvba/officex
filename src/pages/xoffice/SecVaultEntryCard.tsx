import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, Building2, Clock, Copy, Download, Edit3, ExternalLink,
  Eye, EyeOff, History, Link2, Paperclip, Pin, ShieldCheck, Trash2,
} from 'lucide-react';
import { resolveEffectivePassword, type KeyVaultEntry } from './keyVaultCrypto';
import type { EntryHealthStatus } from './secVaultHealth';
import { generateTotpCode, getTotpRemainingSeconds } from './secVaultTotp';
import { VAULT_CATEGORY_LABELS } from './SecVaultEntryForm';

interface SecVaultEntryCardProps {
  entry: KeyVaultEntry;
  allEntries: KeyVaultEntry[];
  health?: EntryHealthStatus;
  onEdit: (entry: KeyVaultEntry) => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  onCopySecret: (secret: string, label: string) => void;
  onGuard2fa: (entry: KeyVaultEntry, run: () => void) => void;
}

export const SecVaultEntryCard: React.FC<SecVaultEntryCardProps> = ({
  entry,
  allEntries,
  health,
  onEdit,
  onDelete,
  onTogglePin,
  onCopySecret,
  onGuard2fa,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpRemaining, setOtpRemaining] = useState(30);

  const { password: effectivePassword, inheritedFrom } = resolveEffectivePassword(entry, allEntries);
  const history = entry.history || [];
  const attachments = entry.attachments || [];
  const managedOus = entry.managedOuCodes || [];

  useEffect(() => {
    if (!entry.totpSecret) {
      setOtpCode(null);
      return;
    }
    let active = true;
    const tick = async () => {
      try {
        const code = await generateTotpCode(entry.totpSecret!);
        if (active) {
          setOtpCode(code);
          setOtpRemaining(getTotpRemainingSeconds());
        }
      } catch {
        if (active) setOtpCode(null);
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [entry.totpSecret]);

  const handleToggleReveal = () => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    onGuard2fa(entry, () => setRevealed(true));
  };

  const handleGuardedCopy = (secret: string, label: string) => {
    onGuard2fa(entry, () => onCopySecret(secret, label));
  };

  const expiryBadge = (() => {
    if (!health || health.expiryStatus === 'none') return null;
    if (health.expiryStatus === 'expired') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">
          <AlertTriangle className="w-2.5 h-2.5" /> Quá hạn {Math.abs(health.daysUntilExpiry || 0)}d
        </span>
      );
    }
    if (health.expiryStatus === 'expiring') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[10px] font-bold">
          <Clock className="w-2.5 h-2.5" /> Còn {health.daysUntilExpiry}d
        </span>
      );
    }
    return <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">Còn {health.daysUntilExpiry}d</span>;
  })();

  const priorityBadge = (() => {
    const p = entry.priority || 3;
    if (p === 1) return <span className="px-1.5 py-0.5 rounded bg-rose-600/30 border border-rose-500/50 text-rose-200 text-[10px] font-black">P0</span>;
    if (p === 2) return <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-bold">P1</span>;
    if (p === 4) return <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">P3</span>;
    return null;
  })();

  return (
    <div className={`p-3 rounded-xl bg-slate-950 border space-y-2 ${entry.pinned ? 'border-amber-500/50' : entry.priority === 1 ? 'border-rose-500/40' : 'border-slate-800'}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="min-w-0 space-y-1 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {priorityBadge}
            <span className="text-xs font-bold text-white truncate">{entry.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-cyan-300">{VAULT_CATEGORY_LABELS[entry.category]}</span>
            {inheritedFrom && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-[10px] font-bold">
                <Link2 className="w-2.5 h-2.5" /> SSO ← {inheritedFrom.title}
              </span>
            )}
            {entry.ouCode && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-mono">
                <Building2 className="w-2.5 h-2.5" /> {entry.ouCode}
              </span>
            )}
            {entry.require2faForSecret && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold" title="Bắt buộc xác thực 2FA để Xem/Copy">
                <ShieldCheck className="w-2.5 h-2.5" /> 2FA
              </span>
            )}
            {expiryBadge}
            {health?.isWeak && <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">Yếu ({health.entropyBits}b)</span>}
            {health?.isReused && <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 text-[10px] font-bold">Trùng ({health.reusedCount}×)</span>}
            {entry.url && (
              <a href={entry.url.startsWith('http') ? entry.url : `https://${entry.url}`} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-cyan-300">
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {managedOus.length > 0 && (
            <div className="text-[10px] text-sky-300/90 font-mono">
              Quyền quản trị OU: {managedOus.join(' • ')}
            </div>
          )}
          {entry.username && <div className="text-[11px] text-slate-400 font-mono truncate">User: {entry.username}</div>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-amber-300 break-all">
              {revealed ? effectivePassword : '••••••••••••••••'}
            </span>
            {otpCode && (
              <button
                type="button"
                onClick={() => onCopySecret(otpCode, 'mã 2FA TOTP')}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-bold hover:bg-emerald-500/25"
                title="Bấm để copy mã 2FA 6 số"
              >
                OTP: {otpCode.slice(0, 3)} {otpCode.slice(3)} ({otpRemaining}s)
              </button>
            )}
          </div>
          {entry.notes && (
            <div className="text-[11px] text-slate-300 bg-slate-900/70 rounded-lg px-2 py-1.5 whitespace-pre-wrap leading-relaxed border border-slate-800/80">
              {entry.notes}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button type="button" onClick={() => onTogglePin(entry.id)} className={`p-1.5 rounded-lg ${entry.pinned ? 'bg-amber-500/25 text-amber-300' : 'bg-slate-800 text-slate-400 hover:text-white'}`} title="Ghim"><Pin className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleToggleReveal} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300" title={revealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu (ClearText)'}>
            {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          {entry.username && (
            <button type="button" onClick={() => onCopySecret(entry.username, 'tài khoản')} className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200">User</button>
          )}
          <button type="button" onClick={() => handleGuardedCopy(effectivePassword, inheritedFrom ? `mật khẩu SSO (${inheritedFrom.title})` : 'mật khẩu')} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/40 text-amber-200 text-[11px] font-bold">
            <Copy className="w-3 h-3" /> Copy
          </button>
          <button type="button" onClick={() => onGuard2fa(entry, () => onEdit(entry))} className="p-1.5 rounded-lg bg-slate-800 hover:bg-sky-600/30 text-sky-300" title="Sửa & Ghi nhật ký (có bảo vệ 2FA)"><Edit3 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => onDelete(entry.id)} className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400" title="Xóa"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {(attachments.length > 0 || history.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80 text-[11px]">
          {attachments.length > 0 && (
            <button type="button" onClick={() => setShowMedia((v) => !v)} className="inline-flex items-center gap-1 text-cyan-300 hover:underline font-semibold">
              <Paperclip className="w-3 h-3" /> {attachments.length} tệp đính kèm
            </button>
          )}
          {history.length > 0 && (
            <button type="button" onClick={() => setShowHistory((v) => !v)} className="inline-flex items-center gap-1 text-sky-300 hover:underline font-semibold">
              <History className="w-3 h-3" /> Nhật ký thay đổi ({history.length})
            </button>
          )}
        </div>
      )}

      {showMedia && attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {attachments.map((att) => (
            <div key={att.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
              {att.mimeType.startsWith('image/') && <img src={att.dataUrl} alt={att.name} className="max-h-36 w-full object-contain rounded bg-white p-1" />}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-slate-300">{att.name}</span>
                <a href={att.dataUrl} download={att.name} className="inline-flex items-center gap-1 text-emerald-300 hover:underline shrink-0"><Download className="w-3 h-3" /> Tải</a>
              </div>
            </div>
          ))}
        </div>
      )}

      {showHistory && history.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-slate-800/60">
          {history.map((h, idx) => (
            <div key={idx} className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-slate-300 font-semibold">{h.reason} <span className="text-slate-500 font-normal">• {new Date(h.changedAt).toLocaleString('vi-VN')}</span></div>
                <div className="text-slate-400 font-mono truncate">User cũ: {h.previousUsername || '—'} • Mật khẩu cũ: {revealed ? h.previousPassword : '••••••••'}</div>
              </div>
              <button type="button" onClick={() => handleGuardedCopy(h.previousPassword, 'mật khẩu cũ')} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200">Copy cũ</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
