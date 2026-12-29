export interface OfficeSheet {
  name: string;
  rows: string[][];
}

export interface OfficeParsedDocument {
  fileName: string;
  documentKind: 'DOCX' | 'PDF' | 'XLSX' | 'MARKDOWN';
  title: string;
  markdownContent: string;
  sheets: OfficeSheet[];
  warnings: string[];
  pageCount?: number;
}

export interface OfficeAiAssistResponse {
  resultMarkdown: string;
  action: string;
  message: string;
  provider?: string;
  latencyMs?: number;
}

export interface OfficeDocumentProperties {
  author?: string;
  subject?: string;
  keywords?: string;
  comments?: string;
  company?: string;
  classification?: string;
  description?: string;
}

export interface ArchiveEntryInfo {
  path: string;
  name: string;
  size: number;
  sizeBytes?: number;
  isDirectory: boolean;
  isEncrypted?: boolean;
  canReadDirectly?: boolean;
}

export interface ArchiveInspectionResult {
  archiveName: string;
  format: string;
  entries: ArchiveEntryInfo[];
  isEncrypted?: boolean;
  requiresPassword: boolean;
  error?: string;
}

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '';

async function postJson<T>(path: string, body: unknown): Promise<T> {
  if (!API_BASE) {
    throw new Error('Tính năng máy chủ cần cấu hình VITE_API_URL (toàn bộ tính năng Offline cốt lõi vẫn chạy 100%).');
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const officeWorkspaceService = {
  async parseFile(file: File): Promise<OfficeParsedDocument> {
    if (!API_BASE) throw new Error('Offline mode: chỉ mở trực tiếp .md, .txt, .tex, .csv');
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${API_BASE}/api/office-workspace/parse`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as OfficeParsedDocument;
  },

  async parseFromUrl(url: string, accessToken?: string): Promise<OfficeParsedDocument> {
    return postJson<OfficeParsedDocument>('/api/office-workspace/parse-url', { url, accessToken });
  },

  async buildDocxBlob(
    title: string,
    markdownContent: string,
    watermarkText?: string,
    protectionPassword?: string,
    properties?: OfficeDocumentProperties,
  ): Promise<Blob> {
    if (!API_BASE) {
      return new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
    }
    const res = await fetch(`${API_BASE}/api/office-workspace/export-docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, markdownContent, watermarkText, protectionPassword, properties }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  },

  async downloadDocx(
    title: string,
    markdownContent: string,
    watermarkText?: string,
    protectionPassword?: string,
    properties?: OfficeDocumentProperties,
  ): Promise<void> {
    const blob = await this.buildDocxBlob(title, markdownContent, watermarkText, protectionPassword, properties);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'officex').trim()}.${API_BASE ? 'docx' : 'md'}`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async buildXlsxBlob(title: string, sheets: OfficeSheet[]): Promise<Blob> {
    const csv = (sheets[0]?.rows || []).map((r) => r.join(',')).join('\n');
    return new Blob([csv], { type: 'text/csv;charset=utf-8' });
  },

  async downloadXlsx(title: string, sheets: OfficeSheet[]): Promise<void> {
    const blob = await this.buildXlsxBlob(title, sheets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'officex-sheet').trim()}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async runAiAssist(payload: {
    action: string;
    title: string;
    markdownContent: string;
    sheets?: OfficeSheet[];
    customInstruction?: string;
  }): Promise<OfficeAiAssistResponse> {
    return postJson<OfficeAiAssistResponse>('/api/office-workspace/ai-assist', payload);
  },

  async sendToKids(_payload: unknown): Promise<{ message?: string }> {
    throw new Error('Cần kết nối AegisGlobal Backend (VITE_API_URL) cho tính năng Kids Studio.');
  },

  async mergeImagesToDoc(
    _files: File[],
    _title: string,
    _enableOcr: boolean,
    _autoOrder: boolean,
  ): Promise<OfficeParsedDocument> {
    throw new Error('Cần gắn VITE_API_URL để chạy OCR phía máy chủ.');
  },

  async inspectArchive(_file: File, _password?: string): Promise<ArchiveInspectionResult> {
    throw new Error('Cần gắn VITE_API_URL để giải nén 7z phía máy chủ.');
  },

  async readArchiveEntry(_archive: File, _entryPath: string, _password?: string): Promise<OfficeParsedDocument> {
    throw new Error('Cần gắn VITE_API_URL để đọc tệp trong 7z.');
  },

  async extractArchiveEntry(_archive: File, _entryPath: string, _fileName?: string, _password?: string): Promise<void> {
    throw new Error('Cần gắn VITE_API_URL để trích xuất tệp trong 7z.');
  },

  async pack7z(_files: File[], _archiveName: string, _password?: string): Promise<void> {
    throw new Error('Cần gắn VITE_API_URL để nén 7z bảo mật phía máy chủ.');
  },
};
