import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useOfficeXAdapter } from './OfficeXAdapter';
import type { SecVaultSettings } from './keyVaultCrypto';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  generateTotpCode,
  getTotpRemainingSeconds,
  verifyTotpCode,
} from './secVaultTotp';

interface SecVault2faSetupProps {
  settings: SecVaultSettings;
  isAccountLoggedIn: boolean;
  accountEmail?: string;
  onSaveSettings: (next: SecVaultSettings) => Promise<void>;
  onClose: () => void;
}

export const SecVault2faSetupPanel: React.FC<SecVault2faSetupProps> = ({
  settings,
  isAccountLoggedIn,
  accountEmail,
  onSaveSettings,
  onClose,
}) => {
  const [secret, setSecret] = useState(settings.vaultTotpSecret || generateBase32Secret());
  const [useAccount2fa, setUseAccount2fa] = useState(
    Boolean(isAccountLoggedIn && (settings.useAccount2fa ?? true)),
  );
  const [requireReveal, setRequireReveal] = useState(Boolean(settings.require2faForReveal ?? true));
  const [requireEdit, setRequireEdit] = useState(Boolean(settings.require2faForEdit ?? true));
  const [liveCode, setLiveCode] = useState('');
  const [remaining, setRemaining] = useState(30);
  const [testCode, setTestCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (useAccount2fa) return;
    let active = true;
    const tick = async () => {
      try {
        const c = await generateTotpCode(secret);
        if (active) {
          setLiveCode(c);
          setRemaining(getTotpRemainingSeconds());
        }
      } catch {}
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [secret, useAccount2fa]);

  const handleSave = async () => {
    if (!useAccount2fa && (requireReveal || requireEdit) && testCode.trim()) {
      const ok = await verifyTotpCode(secret, testCode);
      if (!ok) {
        setMsg('Mã 6 số kiểm thử chưa khớp. Vui lòng kiểm tra lại Authenticator.');
        return;
      }
    }
    await onSaveSettings({
      ...settings,
      vaultTotpSecret: secret.trim(),
      useAccount2fa: isAccountLoggedIn && useAccount2fa,
      require2faForReveal: requireReveal,
      require2faForEdit: requireEdit,
    });
    onClose();
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-bold text-emerald-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" /> Cấu hình Xác thực 2FA cho Xem &amp; Sửa SecVault
        </span>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
      </div>

      {isAccountLoggedIn && (
        <label className="flex items-center gap-2 p-2 rounded-lg bg-sky-950/50 border border-sky-500/35 text-sky-200 cursor-pointer select-none">
          <input type="checkbox" checked={useAccount2fa} onChange={(e) => setUseAccount2fa(e.target.checked)} />
          <span>Dùng trực tiếp <strong>2FA Google Authenticator của tài khoản AegisGlobal</strong> ({accountEmail || 'đang đăng nhập'})</span>
        </label>
      )}

      {!useAccount2fa && (
        <>
          <p className="text-[11px] text-slate-300">
            Hoặc dùng khóa 2FA cục bộ 100% Offline (nhập Base32 vào Google / Microsoft Authenticator):
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-amber-300 break-all">{secret}</code>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(secret)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold">
              <Copy className="w-3 h-3" /> Copy Key
            </button>
            <button type="button" onClick={() => setSecret(generateBase32Secret())} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300">Sinh mới</button>
          </div>
          <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>Mã hiện tại: <strong className="font-mono text-emerald-300">{liveCode.slice(0, 3)} {liveCode.slice(3)}</strong> ({remaining}s)</span>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(buildOtpAuthUri(secret, 'AegisSecVault'))} className="text-cyan-300 hover:underline">Copy otpauth:// URI</button>
          </div>
          <input type="text" inputMode="numeric" maxLength={6} value={testCode} onChange={(e) => setTestCode(e.target.value.replace(/\D/g, ''))} placeholder="Nhập 6 số TOTP để kiểm thử (tùy chọn)..." className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-white" />
        </>
      )}

      <div className="space-y-1.5 pt-1">
        <label className="flex items-center gap-2 text-emerald-200 cursor-pointer select-none">
          <input type="checkbox" checked={requireReveal} onChange={(e) => setRequireReveal(e.target.checked)} />
          <span>Bắt buộc xác thực 2FA trước khi <strong>Xem / Copy</strong> mật khẩu</span>
        </label>
        <label className="flex items-center gap-2 text-emerald-200 cursor-pointer select-none">
          <input type="checkbox" checked={requireEdit} onChange={(e) => setRequireEdit(e.target.checked)} />
          <span>Bắt buộc xác thực 2FA trước khi <strong>Sửa</strong> tài khoản / mật khẩu</span>
        </label>
      </div>

      {msg && <div className="text-[11px] text-rose-400">{msg}</div>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300">Hủy</button>
        <button type="button" onClick={() => void handleSave()} className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold text-white">Lưu cấu hình 2FA</button>
      </div>
    </div>
  );
};

interface SecVault2faChallengeProps {
  secret?: string;
  useAccount2fa?: boolean;
  onVerified: () => void;
  onCancel: () => void;
}

export const SecVault2faChallengeBar: React.FC<SecVault2faChallengeProps> = ({
  secret,
  useAccount2fa,
  onVerified,
  onCancel,
}) => {
  const { auth } = useOfficeXAdapter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (useAccount2fa && auth?.verify2fa) {
        const res = await auth.verify2fa(code.trim());
        if (res?.verified) {
          onVerified();
          return;
        }
        setErr(res?.message || 'Mã 2FA tài khoản không hợp lệ.');
      } else if (secret) {
        const ok = await verifyTotpCode(secret, code);
        if (ok) {
          onVerified();
          return;
        }
        setErr('Mã 2FA 6 số không đúng hoặc đã hết hạn.');
      }
    } catch (error: unknown) {
      const serverMsg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      // Offline fallback to local secret if configured
      if (!serverMsg && secret) {
        const ok = await verifyTotpCode(secret, code);
        if (ok) {
          onVerified();
          return;
        }
      }
      setErr(serverMsg || 'Xác thực 2FA thất bại. Kiểm tra mã 6 số hoặc cấu hình 2FA tài khoản.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleCheck(e)} className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 space-y-2 text-xs">
      <div className="flex items-center justify-between font-bold text-emerald-200">
        <span className="flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5" />
          {useAccount2fa ? 'Nhập mã 2FA của tài khoản AegisGlobal để Xem / Sửa' : 'Xác thực 2FA để Xem / Sửa mật khẩu'}
        </span>
        <button type="button" onClick={onCancel} className="text-slate-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={8}
          value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\s+/g, '')); setErr(null); }}
          placeholder="Nhập mã 6 số Authenticator (hoặc mã dự phòng)..."
          className="flex-1 rounded-lg bg-slate-950 border border-emerald-500/40 px-3 py-1.5 font-mono text-sm tracking-widest text-white focus:outline-none"
          autoFocus
        />
        <button type="submit" disabled={busy || !code.trim()} className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold text-white">
          {busy ? 'Đang kiểm tra...' : 'Xác nhận'}
        </button>
      </div>
      {err && <div className="text-[11px] text-rose-300">{err}</div>}
    </form>
  );
};
