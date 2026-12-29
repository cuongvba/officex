import React, { useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Link2, Paperclip, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import {
  estimatePasswordEntropyBits,
  generateStrongPassword,
  type KeyVaultEntry,
  type SecVaultAttachment,
  type VaultCategory,
} from './keyVaultCrypto';

export const VAULT_CATEGORY_LABELS: Record<VaultCategory, string> = {
  academic: 'Tạp chí / IEEE / ORCID',
  cloud: 'Cloud / Server / SSH',
  api: 'API Key / AI',
  finance: 'Tài chính / Ngân hàng / Core',
  general: 'Hệ thống khác (AD / SSO)',
};

const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

export interface SecVaultFormData {
  title: string;
  category: VaultCategory;
  url: string;
  username: string;
  password: string;
  notes: string;
  rotationDays: number;
  attachments: SecVaultAttachment[];
  changeReason: string;
  parentEntryId?: string;
  ouCode?: string;
  managedOuCodes: string[];
  totpSecret?: string;
  require2faForSecret: boolean;
  priority: 1 | 2 | 3 | 4;
}

interface SecVaultEntryFormProps {
  initial?: KeyVaultEntry | null;
  existingEntries: KeyVaultEntry[];
  onCancel: () => void;
  onSubmit: (data: SecVaultFormData) => Promise<void>;
}

export const SecVaultEntryForm: React.FC<SecVaultEntryFormProps> = ({
  initial,
  existingEntries,
  onCancel,
  onSubmit,
}) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [category, setCategory] = useState<VaultCategory>(initial?.category || 'academic');
  const [url, setUrl] = useState(initial?.url || '');
  const [username, setUsername] = useState(initial?.username || '');
  const [password, setPassword] = useState(initial?.password || '');
  const [showPassword, setShowPassword] = useState(false);
  const [parentEntryId, setParentEntryId] = useState(initial?.parentEntryId || '');
  const [ouCode, setOuCode] = useState(initial?.ouCode || '');
  const [managedOuText, setManagedOuText] = useState((initial?.managedOuCodes || []).join(', '));
  const [totpSecret, setTotpSecret] = useState(initial?.totpSecret || '');
  const [require2faForSecret, setRequire2faForSecret] = useState(Boolean(initial?.require2faForSecret));
  const [priority, setPriority] = useState<1 | 2 | 3 | 4>(initial?.priority || 3);
  const [notes, setNotes] = useState(initial?.notes || '');
  const [rotationDays, setRotationDays] = useState<number>(
    typeof initial?.rotationDays === 'number' ? initial.rotationDays : 90,
  );
  const [attachments, setAttachments] = useState<SecVaultAttachment[]>(initial?.attachments || []);
  const [changeReason, setChangeReason] = useState('');
  const [attachErr, setAttachErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const entropy = useMemo(() => estimatePasswordEntropyBits(password), [password]);
  const parentCandidates = useMemo(
    () => existingEntries.filter((e) => e.id !== initial?.id),
    [existingEntries, initial?.id],
  );
  const selectedParent = useMemo(
    () => parentCandidates.find((e) => e.id === parentEntryId) || null,
    [parentCandidates, parentEntryId],
  );

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttachErr(null);
    const added: SecVaultAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setAttachErr(`Tệp "${file.name}" vượt quá 2MB.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được tệp'));
        reader.readAsDataURL(file);
      });
      added.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
        addedAt: Date.now(),
      });
    }
    if (added.length > 0) setAttachments((prev) => [...prev, ...added]);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || (!parentEntryId && !password)) return;
    setSaving(true);
    try {
      const managedOuCodes = managedOuText
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSubmit({
        title: title.trim(),
        category,
        url: url.trim(),
        username: username.trim(),
        password: parentEntryId ? '' : password,
        notes,
        rotationDays,
        attachments,
        changeReason: changeReason.trim() || (initial ? 'Cập nhật tài khoản/mật khẩu' : 'Khởi tạo ban đầu'),
        parentEntryId: parentEntryId || undefined,
        ouCode: ouCode.trim() || undefined,
        managedOuCodes,
        totpSecret: totpSecret.trim() || undefined,
        require2faForSecret,
        priority,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleFormSubmit(e)} className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/40 space-y-2.5 text-xs">
      <div className="font-bold text-amber-300">
        {initial ? `Chỉnh sửa & Ghi nhật ký: ${initial.title}` : 'Thêm Hệ thống / Tài khoản Phân cấp OU & SSO'}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên hệ thống (VD: Active Directory, Ipcas) *" className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" required />
        <select value={category} onChange={(e) => setCategory(e.target.value as VaultCategory)} className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-200">
          {(Object.keys(VAULT_CATEGORY_LABELS) as VaultCategory[]).map((k) => (
            <option key={k} value={k}>{VAULT_CATEGORY_LABELS[k]}</option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3 | 4)} className="rounded-lg bg-slate-900 border border-amber-500/40 px-2.5 py-1.5 text-amber-200 font-semibold" title="Độ ưu tiên hiển thị trên cùng">
          <option value={1}>P0 • Tối quan trọng (Top)</option>
          <option value={2}>P1 • Ưu tiên cao</option>
          <option value={3}>P2 • Bình thường</option>
          <option value={4}>P3 • Ưu tiên thấp</option>
        </select>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Tài khoản / Email / User AD" className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" />
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL hệ thống (https://...)" className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" />
      </div>

      {/* Parent SSO Inheritance Selector (AD / Google / Keycloak) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="flex items-center gap-1.5 rounded-lg bg-slate-900 border border-indigo-500/40 px-2.5 py-1.5">
          <Link2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <select value={parentEntryId} onChange={(e) => setParentEntryId(e.target.value)} className="w-full bg-transparent text-indigo-200 focus:outline-none">
            <option value="" className="bg-slate-900">Mật khẩu độc lập (Không kế thừa SSO)</option>
            {parentCandidates.map((p) => (
              <option key={p.id} value={p.id} className="bg-slate-900">
                Kế thừa từ: {p.title}{p.username ? ` (${p.username})` : ''}{p.ouCode ? ` [${p.ouCode}]` : ''}
              </option>
            ))}
          </select>
        </label>
        <input type="text" value={ouCode} onChange={(e) => setOuCode(e.target.value)} placeholder="Mã OU đơn vị (VD: HO/IT, CN-HN/GD01, OU-2000)" className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-cyan-200" />
      </div>

      <input type="text" value={managedOuText} onChange={(e) => setManagedOuText(e.target.value)} placeholder="Quyền quản trị các mã OU con / OU ủy quyền (cách nhau dấu phẩy: VD CN-HN/*, OU-2001, OU-2005)" className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-slate-200" />

      {/* Password input with Eye Toggle (PasswordMask <-> ClearText) */}
      {selectedParent ? (
        <div className="p-2 rounded-lg bg-indigo-950/50 border border-indigo-500/40 text-indigo-200 text-[11px]">
          🔗 Đang dùng chung mật khẩu từ hệ thống cha <strong>{selectedParent.title}</strong>. Khi đổi mật khẩu hệ thống cha, hệ thống này sẽ tự động đồng bộ!
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu / API Token *"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-2.5 pr-9 py-1.5 font-mono text-amber-200"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-amber-300"
                title={showPassword ? 'Ẩn mật khẩu (PasswordMask)' : 'Hiện mật khẩu (ClearText)'}
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button type="button" onClick={() => setPassword(generateStrongPassword(22, true))} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-200 font-bold">
              <RefreshCw className="w-3.5 h-3.5" /> Sinh mật khẩu
            </button>
            <select value={rotationDays} onChange={(e) => setRotationDays(Number(e.target.value))} className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-slate-200">
              <option value={30}>Hạn 30 ngày</option>
              <option value={60}>Hạn 60 ngày</option>
              <option value={90}>Hạn 90 ngày</option>
              <option value={180}>Hạn 180 ngày</option>
              <option value={365}>Hạn 1 năm</option>
              <option value={0}>Không đặt hạn</option>
            </select>
          </div>
          {password && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>Entropy: <strong className={entropy.bits >= 65 ? 'text-emerald-400' : 'text-amber-400'}>{entropy.bits} bits ({entropy.label})</strong></span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className={`h-full transition-all ${entropy.bits >= 90 ? 'bg-emerald-400' : entropy.bits >= 65 ? 'bg-cyan-400' : entropy.bits >= 45 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, entropy.bits)}%` }} />
              </div>
            </div>
          )}
        </>
      )}

      {/* Optional Per-Entry 2FA TOTP Secret & Strict 2FA Gate Flag */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
        <input type="text" value={totpSecret} onChange={(e) => setTotpSecret(e.target.value)} placeholder="Khóa 2FA TOTP của hệ thống (Base32, tùy chọn)" className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-emerald-200" />
        <label className="inline-flex items-center gap-2 text-[11px] text-emerald-200 cursor-pointer select-none px-1">
          <input type="checkbox" checked={require2faForSecret} onChange={(e) => setRequire2faForSecret(e.target.checked)} className="rounded border-slate-600" />
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Yêu cầu xác thực 2FA khi Xem/Copy
        </label>
      </div>

      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Sổ tay / Memo bảo mật (mã khôi phục 2FA, cấu hình SSH, ghi chú vận hành)..." className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white leading-relaxed" />

      {initial && (
        <input type="text" value={changeReason} onChange={(e) => setChangeReason(e.target.value)} placeholder="Ghi chú nhật ký lần thay đổi này (VD: Đổi mật khẩu AD định kỳ 90 ngày)..." className="w-full rounded-lg bg-slate-900 border border-sky-500/40 px-2.5 py-1.5 text-sky-200" />
      )}

      <div className="space-y-1">
        <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold">
          <Paperclip className="w-3.5 h-3.5 text-cyan-400" /> Đính kèm Ảnh QR 2FA / Tệp (≤ 2MB)
        </button>
        <input ref={fileInputRef} type="file" multiple accept="image/*,.pdf,.txt,.pem,.key,.pub,.json" className="hidden" onChange={(e) => { void handleAttachFiles(e.target.files); e.target.value = ''; }} />
        {attachErr && <p className="text-[11px] text-rose-400">{attachErr}</p>}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span key={att.id} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200">
                <span className="truncate max-w-[160px]">{att.name}</span>
                <button type="button" onClick={() => setAttachments((p) => p.filter((x) => x.id !== att.id))} className="text-slate-400 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300">Hủy</button>
        <button type="submit" disabled={saving} className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-bold text-white">
          {saving ? 'Đang mã hóa...' : initial ? 'Lưu & Ghi Nhật Ký' : 'Mã hóa & Lưu'}
        </button>
      </div>
    </form>
  );
};
