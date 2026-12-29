import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Download, Eye, EyeOff, GitBranch, KeyRound,
  List, Lock, Plus, Search, ShieldAlert, ShieldCheck, Upload, UserCheck, X,
} from 'lucide-react';
import { useOfficeXAdapter } from './OfficeXAdapter';
import {
  decryptVaultPayload,
  encryptVaultEntries,
  loadEncryptedVaultEnvelope,
  saveEncryptedVaultEnvelope,
  type EncryptedVaultEnvelope,
  type KeyVaultEntry,
  type SecVaultSettings,
  type VaultCategory,
} from './keyVaultCrypto';
import { analyzeVaultHealth } from './secVaultHealth';
import { SecVaultEntryForm, VAULT_CATEGORY_LABELS, type SecVaultFormData } from './SecVaultEntryForm';
import { SecVaultEntryCard } from './SecVaultEntryCard';
import { SecVaultTreeView } from './SecVaultTreeView';
import { SecVault2faChallengeBar, SecVault2faSetupPanel } from './SecVault2faPanel';

const AUTO_LOCK_MS = 5 * 60 * 1000;
const TOTP_SESSION_MS = 3 * 60 * 1000;
type HealthFilter = 'all' | 'alerts' | 'expired' | 'weak' | 'reused';

interface KeyVaultModalProps {
  open: boolean;
  onClose: () => void;
}

export const KeyVaultModal: React.FC<KeyVaultModalProps> = ({ open, onClose }) => {
  const { auth } = useOfficeXAdapter();
  const ownerId = auth?.isAuthenticated && auth?.userId ? auth.userId : null;
  const ownerEmail = auth?.email;
  const ownerName = auth?.displayName;

  const [envelope, setEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [checkedStorage, setCheckedStorage] = useState(false);
  const [masterPwd, setMasterPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showMasterPwd, setShowMasterPwd] = useState(false);
  const [useAccountPwdMode, setUseAccountPwdMode] = useState(Boolean(ownerId));
  const [unlockedKey, setUnlockedKey] = useState<string | null>(null);
  const [entries, setEntries] = useState<KeyVaultEntry[]>([]);
  const [settings, setSettings] = useState<SecVaultSettings>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [viewTab, setViewTab] = useState<'list' | 'tree'>('list');
  const [collapsedParents, setCollapsedParents] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<VaultCategory | 'all'>('all');
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  const [formMode, setFormMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingEntry, setEditingEntry] = useState<KeyVaultEntry | null>(null);
  const [show2faSetup, setShow2faSetup] = useState(false);
  const [totpVerifiedUntil, setTotpVerifiedUntil] = useState(0);
  const [pending2faAction, setPending2faAction] = useState<(() => void) | null>(null);

  const importRef = useRef<HTMLInputElement | null>(null);
  const lockTimerRef = useRef<number | null>(null);

  const lockVault = () => {
    setUnlockedKey(null);
    setEntries([]);
    setSettings({});
    setMasterPwd('');
    setConfirmPwd('');
    setFormMode('closed');
    setEditingEntry(null);
    setShow2faSetup(false);
    setTotpVerifiedUntil(0);
    setPending2faAction(null);
  };

  // Load isolated vault for the current AegisGlobal user (or guest vault if offline/unauthenticated)
  useEffect(() => {
    if (!open) return;
    lockVault();
    setCheckedStorage(false);
    setUseAccountPwdMode(Boolean(ownerId));
    void loadEncryptedVaultEnvelope(ownerId).then((env) => {
      setEnvelope(env);
      setCheckedStorage(true);
    });
  }, [open, ownerId]);

  useEffect(() => {
    if (!unlockedKey) return;
    const resetTimer = () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = window.setTimeout(() => {
        lockVault();
        setNotice('SecVault đã tự động khóa sau 5 phút không thao tác.');
      }, AUTO_LOCK_MS);
    };
    resetTimer();
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [unlockedKey]);

  const persistVault = async (nextEntries: KeyVaultEntry[], nextSettings: SecVaultSettings, pwd: string) => {
    const nextEnv = await encryptVaultEntries(nextEntries, pwd, nextSettings);
    await saveEncryptedVaultEnvelope(nextEnv, ownerId);
    setEnvelope(nextEnv);
    setEntries(nextEntries);
    setSettings(nextSettings);
  };

  const handleUnlockOrCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let account2faEnabled = false;
      // When logged in & "Use host account password" is enabled, verify via injected auth adapter
      if (ownerId && useAccountPwdMode && auth?.verifyPassword && navigator.onLine) {
        try {
          const res = await auth.verifyPassword(masterPwd);
          if (!res?.verified) throw new Error('Mật khẩu tài khoản đăng nhập không chính xác.');
          account2faEnabled = Boolean(res.isTwoFactorEnabled);
        } catch (apiErr: unknown) {
          const status = (apiErr as { response?: { status?: number } })?.response?.status;
          const msg = (apiErr as { response?: { data?: { message?: string } } })?.response?.data?.message;
          if (status === 401 || status === 400) {
            throw new Error(msg || 'Mật khẩu tài khoản đăng nhập không chính xác.');
          }
          // Network/offline error -> gracefully continue with local PBKDF2-AES-256 decryption
        }
      }

      if (!envelope) {
        if (masterPwd.length < 6) throw new Error('Mật khẩu phải có tối thiểu 6 ký tự.');
        if (!useAccountPwdMode && masterPwd !== confirmPwd) throw new Error('Mật khẩu xác nhận không khớp.');
        const initSettings: SecVaultSettings = {
          useAccountPassword: Boolean(ownerId && useAccountPwdMode),
          useAccount2fa: Boolean(ownerId && account2faEnabled),
          require2faForReveal: account2faEnabled,
          require2faForEdit: account2faEnabled,
        };
        await persistVault([], initSettings, masterPwd);
        setUnlockedKey(masterPwd);
        setNotice(
          account2faEnabled
            ? 'Đã khởi tạo SecVault riêng gắn với tài khoản & 2FA AegisGlobal!'
            : 'Đã khởi tạo SecVault riêng (AES-256-GCM Zero-Knowledge) thành công!',
        );
      } else {
        const payload = await decryptVaultPayload(envelope, masterPwd);
        setEntries(payload.entries);
        setSettings(payload.settings || {});
        setUnlockedKey(masterPwd);
      }
      setMasterPwd('');
      setConfirmPwd('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi mở khóa SecVault.');
    } finally {
      setBusy(false);
    }
  };

  const handleGuard2fa = (entry: KeyVaultEntry, run: () => void, kind: 'reveal' | 'edit' = 'reveal') => {
    const has2faConfigured = Boolean((ownerId && settings.useAccount2fa) || settings.vaultTotpSecret);
    const needsGate =
      has2faConfigured &&
      (entry.require2faForSecret ||
        (kind === 'edit' ? Boolean(settings.require2faForEdit) : Boolean(settings.require2faForReveal)));
    if (!needsGate || Date.now() < totpVerifiedUntil) {
      run();
      return;
    }
    setPending2faAction(() => run);
  };

  const handleSaveForm = async (data: SecVaultFormData) => {
    if (!unlockedKey) return;
    const now = Date.now();
    if (formMode === 'edit' && editingEntry) {
      const credChanged =
        editingEntry.password !== data.password ||
        editingEntry.username !== data.username ||
        editingEntry.parentEntryId !== data.parentEntryId;
      const nextHistory = credChanged
        ? [
            {
              changedAt: now,
              previousUsername: editingEntry.username,
              previousPassword: editingEntry.password,
              reason: data.changeReason,
            },
            ...(editingEntry.history || []),
          ].slice(0, 30)
        : editingEntry.history || [];

      const updated: KeyVaultEntry = {
        ...editingEntry,
        title: data.title,
        category: data.category,
        url: data.url,
        username: data.username,
        password: data.password,
        notes: data.notes,
        rotationDays: data.rotationDays,
        attachments: data.attachments,
        parentEntryId: data.parentEntryId,
        ouCode: data.ouCode,
        managedOuCodes: data.managedOuCodes,
        totpSecret: data.totpSecret,
        require2faForSecret: data.require2faForSecret,
        priority: data.priority,
        updatedAt: now,
        lastPasswordChangedAt:
          editingEntry.password !== data.password ? now : editingEntry.lastPasswordChangedAt || editingEntry.updatedAt,
        history: nextHistory,
      };
      await persistVault(entries.map((x) => (x.id === updated.id ? updated : x)), settings, unlockedKey);
      setNotice(credChanged ? `Đã cập nhật "${updated.title}" & ghi vào Cây Lịch sử.` : `Đã cập nhật "${updated.title}".`);
    } else {
      const created: KeyVaultEntry = {
        id: `sv_${now}_${Math.random().toString(36).slice(2, 6)}`,
        title: data.title,
        category: data.category,
        url: data.url,
        username: data.username,
        password: data.password,
        notes: data.notes,
        rotationDays: data.rotationDays,
        attachments: data.attachments,
        parentEntryId: data.parentEntryId,
        ouCode: data.ouCode,
        managedOuCodes: data.managedOuCodes,
        totpSecret: data.totpSecret,
        require2faForSecret: data.require2faForSecret,
        priority: data.priority,
        history: [],
        updatedAt: now,
        lastPasswordChangedAt: now,
      };
      await persistVault([created, ...entries], settings, unlockedKey);
      setNotice(`Đã mã hóa & lưu "${created.title}" bằng AES-256-GCM.`);
    }
    setFormMode('closed');
    setEditingEntry(null);
  };

  const handleCopySecret = (secret: string, label: string) => {
    void navigator.clipboard?.writeText(secret).then(() => {
      setNotice(`Đã copy ${label} (tự động xóa clipboard sau 20 giây).`);
      window.setTimeout(() => {
        void navigator.clipboard?.readText?.().then((cur) => {
          if (cur === secret) void navigator.clipboard?.writeText('');
        }).catch(() => undefined);
      }, 20_000);
    });
  };

  const handleExportEncrypted = () => {
    if (!envelope) return;
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aegis-secvault-${ownerEmail || 'offline'}-${new Date().toISOString().slice(0, 10)}.aegisvault.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Đã xuất bản sao lưu SecVault mã hóa AES-256-GCM (.aegisvault.json).');
  };

  const handleImportEncrypted = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as EncryptedVaultEnvelope;
      if (!parsed.ciphertextB64 || !parsed.saltB64 || !parsed.ivB64) {
        throw new Error('File không đúng định dạng .aegisvault.json');
      }
      await saveEncryptedVaultEnvelope(parsed, ownerId);
      setEnvelope(parsed);
      lockVault();
      setNotice('Đã nạp file két mã hóa! Nhập Mật khẩu để mở khóa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi nhập file két.');
    }
  };

  const health = useMemo(() => analyzeVaultHealth(entries), [entries]);

  // Sort: Pinned -> Priority (P0=1..P3=4) -> Most recently updated
  const sortByPriority = (list: KeyVaultEntry[]) =>
    [...list].sort(
      (a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
        (a.priority || 3) - (b.priority || 3) ||
        b.updatedAt - a.updatedAt,
    );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByPriority(
      entries.filter((e) => {
        if (catFilter !== 'all' && e.category !== catFilter) return false;
        const h = health.byId[e.id];
        if (healthFilter === 'alerts' && (!h || h.warnings.length === 0)) return false;
        if (healthFilter === 'expired' && h?.expiryStatus !== 'expired' && h?.expiryStatus !== 'expiring') return false;
        if (healthFilter === 'weak' && !h?.isWeak) return false;
        if (healthFilter === 'reused' && !h?.isReused) return false;
        if (!q) return true;
        return `${e.title} ${e.username} ${e.url} ${e.notes} ${e.ouCode || ''} ${(e.managedOuCodes || []).join(' ')}`
          .toLowerCase()
          .includes(q);
      }),
    );
  }, [entries, search, catFilter, healthFilter, health.byId]);

  // Group child entries neatly under their Parent System right in the main List view!
  const groupedList = useMemo(() => {
    const visibleIds = new Set(filtered.map((e) => e.id));
    const childrenByParent = new Map<string, KeyVaultEntry[]>();
    const roots: KeyVaultEntry[] = [];
    for (const e of filtered) {
      if (e.parentEntryId && visibleIds.has(e.parentEntryId)) {
        const list = childrenByParent.get(e.parentEntryId) || [];
        list.push(e);
        childrenByParent.set(e.parentEntryId, list);
      } else {
        roots.push(e);
      }
    }
    return { roots, childrenByParent };
  }, [filtered]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-3">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70 gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-amber-300 min-w-0">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span className="truncate">Aegis SecVault — Quản trị Tài khoản, OU, SSO &amp; 2FA</span>
            {ownerId && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-[10px] text-sky-300 font-semibold shrink-0">
                <UserCheck className="w-3 h-3" /> {ownerEmail || ownerName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {unlockedKey && (
              <>
                <button
                  type="button"
                  onClick={() => setShow2faSetup((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                    settings.require2faForReveal || settings.require2faForEdit
                      ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> 2FA
                </button>
                <button type="button" onClick={lockVault} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold">
                  <Lock className="w-3 h-3" /> Khóa
                </button>
              </>
            )}
            <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <input ref={importRef} type="file" accept=".json,.aegisvault.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportEncrypted(f); e.target.value = ''; }} />

        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {notice && <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex justify-between"><span>✓ {notice}</span><button type="button" onClick={() => setNotice(null)}>×</button></div>}
          {error && <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">{error}</div>}

          {!unlockedKey ? (
            <form onSubmit={(e) => void handleUnlockOrCreate(e)} className="max-w-md mx-auto py-4 space-y-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  {ownerId ? `SecVault riêng của ${ownerEmail || ownerName}` : 'Zero-Knowledge AES-256-GCM • 100% Offline'}
                </div>
                <p>Mã hóa riêng biệt theo từng tài khoản bằng <strong>PBKDF2-SHA256 (310.000 vòng) + AES-256-GCM</strong>.</p>
              </div>
              {checkedStorage && (
                <>
                  {ownerId && (
                    <label className="flex items-center gap-2 text-xs text-sky-200 cursor-pointer select-none">
                      <input type="checkbox" checked={useAccountPwdMode} onChange={(e) => setUseAccountPwdMode(e.target.checked)} />
                      <span>Dùng mật khẩu tài khoản đăng nhập AegisGlobal để mở khóa</span>
                    </label>
                  )}
                  <div className="relative">
                    <input
                      type={showMasterPwd ? 'text' : 'password'}
                      value={masterPwd}
                      onChange={(e) => setMasterPwd(e.target.value)}
                      placeholder={
                        ownerId && useAccountPwdMode
                          ? 'Nhập mật khẩu đăng nhập AegisGlobal...'
                          : envelope
                            ? 'Nhập Mật khẩu chủ để mở SecVault...'
                            : 'Tạo Mật khẩu chủ mới (tối thiểu 6 ký tự)...'
                      }
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-3 pr-10 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                      autoFocus
                      required
                    />
                    <button type="button" onClick={() => setShowMasterPwd((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300">
                      {showMasterPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {!envelope && !useAccountPwdMode && (
                    <input type={showMasterPwd ? 'text' : 'password'} value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="Xác nhận lại Mật khẩu chủ..." className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none" required />
                  )}
                  <div className="flex items-center gap-2">
                    <button type="submit" disabled={busy} className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-xs font-black text-white">
                      {busy ? 'Đang xác thực & giải mã AES-256...' : envelope ? 'Mở khóa SecVault' : 'Khởi tạo SecVault'}
                    </button>
                    <button type="button" onClick={() => importRef.current?.click()} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"><Upload className="w-3.5 h-3.5" /> Nhập file</button>
                  </div>
                </>
              )}
            </form>
          ) : (
            <>
              {show2faSetup && (
                <SecVault2faSetupPanel
                  settings={settings}
                  isAccountLoggedIn={Boolean(ownerId)}
                  accountEmail={ownerEmail}
                  onClose={() => setShow2faSetup(false)}
                  onSaveSettings={async (nextSettings) => {
                    await persistVault(entries, nextSettings, unlockedKey);
                    setNotice('Đã lưu cấu hình xác thực 2FA cho Xem & Sửa SecVault!');
                  }}
                />
              )}

              {pending2faAction && ((ownerId && settings.useAccount2fa) || settings.vaultTotpSecret) && (
                <SecVault2faChallengeBar
                  secret={settings.vaultTotpSecret}
                  useAccount2fa={Boolean(ownerId && settings.useAccount2fa)}
                  onCancel={() => setPending2faAction(null)}
                  onVerified={() => {
                    setTotpVerifiedUntil(Date.now() + TOTP_SESSION_MS);
                    const fn = pending2faAction;
                    setPending2faAction(null);
                    fn();
                    setNotice('Xác thực 2FA thành công (hiệu lực 3 phút).');
                  }}
                />
              )}

              {entries.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-bold">
                      {health.score >= 85 ? <ShieldCheck className="w-4 h-4 text-emerald-400" /> : <ShieldAlert className="w-4 h-4 text-amber-400" />}
                      <span>Chỉ số An toàn: <strong className={health.score >= 85 ? 'text-emerald-400' : health.score >= 60 ? 'text-amber-300' : 'text-rose-400'}>{health.score}/100</strong></span>
                    </div>
                    <div className="flex flex-wrap gap-1 text-[11px]">
                      {(['all', 'alerts', 'expired', 'weak', 'reused'] as HealthFilter[]).map((f) => {
                        const labels: Record<HealthFilter, string> = {
                          all: `Tất cả (${entries.length})`,
                          alerts: 'Cần chú ý',
                          expired: `Hạn dùng (${health.expiredCount + health.expiringSoonCount})`,
                          weak: `Yếu (${health.weakCount})`,
                          reused: `Trùng (${health.reusedCount})`,
                        };
                        return (
                          <button key={f} type="button" onClick={() => setHealthFilter(f)} className={`px-2 py-0.5 rounded-md border font-semibold ${healthFilter === f ? 'bg-amber-500/25 border-amber-400 text-amber-200' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'}`}>
                            {labels[f]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-300 space-y-0.5">
                    {health.recommendations.map((rec, i) => <div key={i}>• {rec}</div>)}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
                  <button type="button" onClick={() => setViewTab('list')} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold ${viewTab === 'list' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                    <List className="w-3.5 h-3.5" /> Nhóm Cha–Con
                  </button>
                  <button type="button" onClick={() => setViewTab('tree')} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold ${viewTab === 'tree' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                    <GitBranch className="w-3.5 h-3.5" /> Cây SSO/OU &amp; Lịch sử
                  </button>
                </div>
                <div className="relative flex-1 min-w-[150px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm hệ thống, mã OU, user, memo..." className="w-full rounded-lg bg-slate-950 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none" />
                </div>
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as VaultCategory | 'all')} className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-200">
                  <option value="all">Mọi danh mục</option>
                  {(Object.keys(VAULT_CATEGORY_LABELS) as VaultCategory[]).map((k) => <option key={k} value={k}>{VAULT_CATEGORY_LABELS[k]}</option>)}
                </select>
                <button type="button" onClick={() => { setEditingEntry(null); setFormMode(formMode === 'add' ? 'closed' : 'add'); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"><Plus className="w-3.5 h-3.5" /> Thêm mới</button>
                <button type="button" onClick={handleExportEncrypted} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"><Download className="w-3.5 h-3.5 text-emerald-400" /> Sao lưu</button>
              </div>

              {formMode !== 'closed' && (
                <SecVaultEntryForm
                  initial={formMode === 'edit' ? editingEntry : null}
                  existingEntries={entries}
                  onCancel={() => { setFormMode('closed'); setEditingEntry(null); }}
                  onSubmit={handleSaveForm}
                />
              )}

              {viewTab === 'tree' ? (
                <SecVaultTreeView
                  entries={filtered}
                  onEdit={(ent) => handleGuard2fa(ent, () => { setEditingEntry(ent); setFormMode('edit'); setViewTab('list'); }, 'edit')}
                  onCopySecret={handleCopySecret}
                  onGuard2fa={(ent, fn) => handleGuard2fa(ent, fn, 'reveal')}
                />
              ) : groupedList.roots.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">Không có mục nào khớp bộ lọc. Nhấn &ldquo;Thêm mới&rdquo; để tạo tài khoản/sổ tay bảo mật.</p>
              ) : (
                <div className="space-y-2.5">
                  {groupedList.roots.map((rootItem) => {
                    const kids = groupedList.childrenByParent.get(rootItem.id) || [];
                    const isCollapsed = Boolean(collapsedParents[rootItem.id]);
                    return (
                      <div key={rootItem.id} className="space-y-1.5">
                        <SecVaultEntryCard
                          entry={rootItem}
                          allEntries={entries}
                          health={health.byId[rootItem.id]}
                          onEdit={(ent) => handleGuard2fa(ent, () => { setEditingEntry(ent); setFormMode('edit'); }, 'edit')}
                          onDelete={(id) => void persistVault(entries.filter((x) => x.id !== id), settings, unlockedKey)}
                          onTogglePin={(id) => void persistVault(entries.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)), settings, unlockedKey)}
                          onCopySecret={handleCopySecret}
                          onGuard2fa={(ent, fn) => handleGuard2fa(ent, fn, 'reveal')}
                        />
                        {kids.length > 0 && (
                          <div className="ml-4 pl-3 border-l-2 border-indigo-500/40 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setCollapsedParents((p) => ({ ...p, [rootItem.id]: !p[rootItem.id] }))}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-300 hover:text-indigo-200"
                            >
                              {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              <span>{kids.length} hệ thống con kế thừa từ {rootItem.title}</span>
                            </button>
                            {!isCollapsed &&
                              kids.map((child) => (
                                <SecVaultEntryCard
                                  key={child.id}
                                  entry={child}
                                  allEntries={entries}
                                  health={health.byId[child.id]}
                                  onEdit={(ent) => handleGuard2fa(ent, () => { setEditingEntry(ent); setFormMode('edit'); }, 'edit')}
                                  onDelete={(id) => void persistVault(entries.filter((x) => x.id !== id), settings, unlockedKey)}
                                  onTogglePin={(id) => void persistVault(entries.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)), settings, unlockedKey)}
                                  onCopySecret={handleCopySecret}
                                  onGuard2fa={(ent, fn) => handleGuard2fa(ent, fn, 'reveal')}
                                />
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
