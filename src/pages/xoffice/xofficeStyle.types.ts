import type { MarginPreset, PageOrientation, PaperSizeCode } from '@/components/office/pageLayoutConfig';

export type XOfficePaperTheme = 'white' | 'sepia' | 'dark';
export type XOfficeHeadingStyle = 'modern' | 'academic' | 'accent';
export type XOfficeTableStyle = 'grid' | 'booktabs' | 'striped';
export type XOfficeCalloutStyle = 'soft' | 'ieee' | 'minimal';
export type XOfficeTextAlign = 'left' | 'justify';

export interface XOfficeDocumentStyle {
  paperSize: PaperSizeCode;
  orientation: PageOrientation;
  marginPreset: MarginPreset;
  twoColumn: boolean;
  zoomPct: number;
  fontFamily: string;
  fontSizePx: number;
  lineHeight: number;
  textAlign: XOfficeTextAlign;
  paperTheme: XOfficePaperTheme;
  headingStyle: XOfficeHeadingStyle;
  tableStyle: XOfficeTableStyle;
  calloutStyle: XOfficeCalloutStyle;
  mathScale: number;
}

export const DEFAULT_XOFFICE_STYLE: XOfficeDocumentStyle = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginPreset: 'normal',
  twoColumn: false,
  zoomPct: 100,
  fontFamily: "'Georgia', 'Times New Roman', serif",
  fontSizePx: 15,
  lineHeight: 1.68,
  textAlign: 'justify',
  paperTheme: 'white',
  headingStyle: 'academic',
  tableStyle: 'booktabs',
  calloutStyle: 'soft',
  mathScale: 1.05,
};

export const XOFFICE_STYLE_STORAGE_KEY = 'aegis-xoffice-doc-style-v1';

export function loadSavedXOfficeStyle(): XOfficeDocumentStyle {
  try {
    const raw = JSON.parse(localStorage.getItem(XOFFICE_STYLE_STORAGE_KEY) || '{}');
    return { ...DEFAULT_XOFFICE_STYLE, ...raw };
  } catch {
    return DEFAULT_XOFFICE_STYLE;
  }
}

export function buildXOfficePaperClassName(style: XOfficeDocumentStyle): string {
  return [
    'xoffice-paper',
    `xoffice-theme-${style.paperTheme}`,
    `xoffice-heading-${style.headingStyle}`,
    `xoffice-table-${style.tableStyle}`,
    `xoffice-callout-${style.calloutStyle}`,
    style.textAlign === 'justify' ? 'xoffice-align-justify' : 'xoffice-align-left',
  ].join(' ');
}
