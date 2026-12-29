import React from 'react';
import { FileSpreadsheet, FileText, Plus, X } from 'lucide-react';
import type { XOfficeTab } from './xoffice.types';

interface XOfficeTabsStripProps {
  tabs: XOfficeTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onAddDocTab: () => void;
}

export const XOfficeTabsStrip: React.FC<XOfficeTabsStripProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onAddDocTab,
}) => {
  return (
    <div className="h-8 shrink-0 flex items-center gap-1 overflow-x-auto scrollbar-none px-1 print:hidden">
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer max-w-[180px] shrink-0 border transition-colors ${
              active
                ? 'bg-slate-800 border-sky-500/50 text-white shadow-sm'
                : 'bg-slate-900/70 border-slate-800/80 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            {tab.docKind === 'XLSX' ? (
              <FileSpreadsheet className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <FileText className="w-3 h-3 text-sky-400 shrink-0" />
            )}
            <span className="truncate">{tab.title || 'Untitled'}</span>
            {tabs.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="p-0.5 rounded hover:bg-rose-500/30 text-slate-500 hover:text-rose-200 opacity-75 group-hover:opacity-100 shrink-0"
                aria-label="Close tab"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={onAddDocTab}
        className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white shrink-0"
        title="New tab"
        aria-label="New tab"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
