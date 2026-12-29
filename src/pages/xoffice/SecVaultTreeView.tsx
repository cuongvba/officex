import React, { useMemo, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, Copy, Edit3, GitBranch, History, KeyRound, Link2 } from 'lucide-react';
import { resolveEffectivePassword, type KeyVaultEntry } from './keyVaultCrypto';

interface SecVaultTreeViewProps {
  entries: KeyVaultEntry[];
  onEdit: (entry: KeyVaultEntry) => void;
  onCopySecret: (secret: string, label: string) => void;
  onGuard2fa: (entry: KeyVaultEntry, run: () => void) => void;
}

export const SecVaultTreeView: React.FC<SecVaultTreeViewProps> = ({
  entries,
  onEdit,
  onCopySecret,
  onGuard2fa,
}) => {
  const [treeMode, setTreeMode] = useState<'sso' | 'ou'>('sso');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const toggle = (key: string) => setExpanded((p) => ({ ...p, [key]: p[key] === false ? true : false }));

  // 1. SSO Parent -> Children tree (sorted by pinned -> priority -> updatedAt)
  const sortEntries = (list: KeyVaultEntry[]) =>
    [...list].sort(
      (a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
        (a.priority || 3) - (b.priority || 3) ||
        b.updatedAt - a.updatedAt,
    );

  const ssoTree = useMemo(() => {
    const idSet = new Set(entries.map((e) => e.id));
    const roots = sortEntries(entries.filter((e) => !e.parentEntryId || !idSet.has(e.parentEntryId)));
    const childrenMap = new Map<string, KeyVaultEntry[]>();
    for (const e of entries) {
      if (e.parentEntryId && idSet.has(e.parentEntryId)) {
        const list = childrenMap.get(e.parentEntryId) || [];
        list.push(e);
        childrenMap.set(e.parentEntryId, list);
      }
    }
    childrenMap.forEach((v, k) => childrenMap.set(k, sortEntries(v)));
    return { roots, childrenMap };
  }, [entries]);

  // 2. OU Hierarchy groups (sorted by path depth e.g. HO -> HO/IT -> CN-HN -> CN-HN/GD01)
  const ouGroups = useMemo(() => {
    const map = new Map<string, KeyVaultEntry[]>();
    for (const e of entries) {
      const ou = (e.ouCode || 'Chưa phân OU').trim();
      const list = map.get(ou) || [];
      list.push(e);
      map.set(ou, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [entries]);

  const renderAccountNode = (entry: KeyVaultEntry, depth = 0) => {
    const children = treeMode === 'sso' ? ssoTree.childrenMap.get(entry.id) || [] : [];
    const history = entry.history || [];
    const isOpen = expanded[entry.id] !== false;
    const { password: effPwd, inheritedFrom } = resolveEffectivePassword(entry, entries);

    return (
      <div key={entry.id} style={{ marginLeft: depth > 0 ? 18 : 0 }} className="border-l border-slate-700/80 pl-2.5 py-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            {(children.length > 0 || history.length > 0) ? (
              <button type="button" onClick={() => toggle(entry.id)} className="text-slate-400 hover:text-white">
                {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <KeyRound className="w-3 h-3 text-amber-400 shrink-0" />
            )}
            <span className="font-bold text-white truncate">{entry.title}</span>
            {entry.username && <span className="text-[11px] font-mono text-slate-400">({entry.username})</span>}
            {entry.ouCode && <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-mono">{entry.ouCode}</span>}
            {inheritedFrom && <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px]"><Link2 className="w-2.5 h-2.5 inline mr-0.5" />SSO</span>}
            {(entry.managedOuCodes?.length || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono">
                Quản trị: {entry.managedOuCodes!.join(', ')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onGuard2fa(entry, () => onCopySecret(effPwd, entry.title))}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600/25 hover:bg-amber-600/40 text-amber-200 text-[10px] font-bold"
            >
              <Copy className="w-2.5 h-2.5" /> Copy
            </button>
            <button type="button" onClick={() => onEdit(entry)} className="p-1 rounded bg-slate-800 hover:bg-sky-600/30 text-sky-300" title="Sửa">
              <Edit3 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Account/Password Change History Sub-Branch */}
        {isOpen && history.length > 0 && (
          <div className="ml-4 border-l border-sky-500/40 pl-2.5 space-y-1">
            <div className="text-[10px] font-bold text-sky-300 flex items-center gap-1">
              <History className="w-3 h-3" /> Nhánh Lịch sử Tài khoản / Mật khẩu ({history.length} lần đổi)
            </div>
            {history.map((h, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-900/90 border border-slate-800 px-2 py-1 text-[10px]">
                <span className="text-slate-300">
                  <strong className="text-sky-300">#{history.length - i}</strong> {new Date(h.changedAt).toLocaleString('vi-VN')} — {h.reason}
                  {h.previousUsername ? ` (User: ${h.previousUsername})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => onGuard2fa(entry, () => onCopySecret(h.previousPassword, `mật khẩu cũ #${history.length - i}`))}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-200"
                >
                  Copy cũ
                </button>
              </div>
            ))}
          </div>
        )}

        {/* SSO Child Systems Sub-Branch */}
        {isOpen && children.length > 0 && (
          <div className="space-y-1">
            {children.map((child) => renderAccountNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setTreeMode('sso')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${treeMode === 'sso' ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'}`}
        >
          <GitBranch className="w-3.5 h-3.5" /> Cây Hệ thống Cha–Con (SSO) & Lịch sử
        </button>
        <button
          type="button"
          onClick={() => setTreeMode('ou')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${treeMode === 'ou' ? 'bg-sky-600/30 border-sky-400 text-sky-200' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'}`}
        >
          <Building2 className="w-3.5 h-3.5" /> Cây Phân cấp Đơn vị (OU) & Lịch sử
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-6">Chưa có hệ thống nào để dựng cây phân cấp.</p>
      ) : treeMode === 'sso' ? (
        <div className="space-y-1.5">{ssoTree.roots.map((r) => renderAccountNode(r, 0))}</div>
      ) : (
        <div className="space-y-2">
          {ouGroups.map(([ou, list]) => {
            const depth = Math.max(0, ou.split('/').length - 1);
            return (
              <div key={ou} style={{ marginLeft: depth * 16 }} className="rounded-xl bg-slate-950/70 border border-slate-800 p-2 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{ou}</span>
                  <span className="text-[10px] font-normal text-slate-400">({list.length} tài khoản)</span>
                </div>
                {list.map((ent) => renderAccountNode(ent, 1))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
