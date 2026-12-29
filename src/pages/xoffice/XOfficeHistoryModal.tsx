import React, { useEffect, useState } from 'react';
import { Clock, History, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  deleteVaultSnapshot,
  listVaultSnapshots,
  saveVaultSnapshot,
  type VaultSnapshot,
} from './xofficeVaultDb';

interface XOfficeHistoryModalProps {
  open: boolean;
  docId: string;
  title: string;
  content: string;
  onClose: () => void;
  onRestore: (snapshotContent: string, note: string) => void;
}

export const XOfficeHistoryModal: React.FC<XOfficeHistoryModalProps> = ({
  open,
  docId,
  title,
  content,
  onClose,
  onRestore,
}) => {
  const [snapshots, setSnapshots] = useState<VaultSnapshot[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const reload = async () => {
    const items = await listVaultSnapshots(docId);
    setSnapshots(items);
  };

  useEffect(() => {
    if (open) void reload();
  }, [open, docId]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveVaultSnapshot(docId, title, content, note.trim() || 'Bản chụp thủ công');
      setNote('');
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteVaultSnapshot(id);
    await reload();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sm text-sky-300">
            <History className="w-4 h-4" />
            <span>Kho Phiên Bản Offline (IndexedDB Vault)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSave()}
              placeholder="Ghi chú phiên bản (VD: Trước khi sửa Chương 2)..."
              className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-bold text-white"
            >
              <Save className="w-3.5 h-3.5" /> Lưu bản chụp
            </button>
          </div>

          {snapshots.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Chưa có bản chụp nào cho tài liệu này. Nhấn &ldquo;Lưu bản chụp&rdquo; để lưu vào IndexedDB (hỗ trợ tài liệu lớn 100MB+ offline).
            </p>
          ) : (
            <div className="space-y-2">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate">{snap.note}</div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {new Date(snap.createdAt).toLocaleString('vi-VN')}
                      </span>
                      <span>• {snap.charCount.toLocaleString('vi-VN')} ký tự</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRestore(snap.content, snap.note);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold"
                    >
                      <RotateCcw className="w-3 h-3" /> Khôi phục
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(snap.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                      title="Xóa bản chụp"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
