import type { OfficeSheet } from '@/services/officeWorkspace.service';

export type XOfficeMode = 'split' | 'reader' | 'translate' | 'sheet';

export interface XOfficeTab {
  id: string;
  title: string;
  docKind: 'DOCX' | 'PDF' | 'XLSX' | 'MARKDOWN';
  content: string;
  sheets: OfficeSheet[];
  pdfPreviewUrl: string | null;
}

export const makeXOfficeTabId = () =>
  `xtab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const createDefaultXOfficeSheets = (): OfficeSheet[] => [
  {
    name: 'Sheet1',
    rows: [
      ['STT', 'Hạng mục / Thí nghiệm', 'Giá trị', 'Ghi chú'],
      ['1', 'Mẫu chuẩn 1', '1.618034', 'Tỷ lệ vàng Φ'],
      ['2', 'Mẫu chuẩn 2', '3.141593', 'π(Φ)'],
    ],
  },
];
