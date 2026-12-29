import React, { Suspense, lazy } from 'react';
import type { OfficeParsedDocument, OfficeSheet } from '@/services/officeWorkspace.service';
import type { DocumentSecurityState } from '@/components/office/DocumentInspectorDrawer';
import { CloudSourceImportModal } from '@/pages/free-office/CloudSourceImportModal';

const PdfToolboxModal = lazy(() =>
  import('@/components/office/PdfToolboxModal').then((m) => ({ default: m.PdfToolboxModal })),
);
const Archive7zModal = lazy(() =>
  import('@/components/office/Archive7zModal').then((m) => ({ default: m.Archive7zModal })),
);
const ImageBatchMergerModal = lazy(() =>
  import('@/components/office/ImageBatchMergerModal').then((m) => ({ default: m.ImageBatchMergerModal })),
);
const SaveExportModal = lazy(() =>
  import('@/components/office/SaveExportModal').then((m) => ({ default: m.SaveExportModal })),
);
const DocumentInspectorDrawer = lazy(() =>
  import('@/components/office/DocumentInspectorDrawer').then((m) => ({ default: m.DocumentInspectorDrawer })),
);

interface XOfficeProModalsProps {
  docKind: 'DOCX' | 'PDF' | 'XLSX' | 'MARKDOWN';
  title: string;
  content: string;
  sheets: OfficeSheet[];
  security: DocumentSecurityState;
  onChangeSecurity: (next: DocumentSecurityState) => void;
  onRenameTitle: (next: string) => void;
  isCloudImportOpen: boolean;
  onCloseCloudImport: () => void;
  onCloudImported: (doc: OfficeParsedDocument) => void;
  onPickLocalFile?: () => void;
  isMergerOpen: boolean;
  onCloseMerger: () => void;
  onMergerApplied: (nextTitle: string, nextMd: string) => void;
  isPdfToolboxOpen: boolean;
  onClosePdfToolbox: () => void;
  isArchiveOpen: boolean;
  pendingArchiveFile: File | null;
  onCloseArchive: () => void;
  onArchiveDocOpened: (doc: OfficeParsedDocument) => void;
  isSaveProOpen: boolean;
  onCloseSavePro: () => void;
  showInspector: boolean;
  onCloseInspector: () => void;
}

export const XOfficeProModals: React.FC<XOfficeProModalsProps> = (p) => {
  return (
    <>
      <CloudSourceImportModal
        open={p.isCloudImportOpen}
        onClose={p.onCloseCloudImport}
        onImported={p.onCloudImported}
        onPickLocalFile={p.onPickLocalFile}
      />

      <Suspense fallback={null}>
        {p.showInspector && (
          <DocumentInspectorDrawer
            open={p.showInspector}
            state={p.security}
            onChange={p.onChangeSecurity}
            onClose={p.onCloseInspector}
          />
        )}

        {p.isSaveProOpen && (
          <SaveExportModal
            open={p.isSaveProOpen}
            docKind={p.docKind}
            title={p.title}
            markdown={p.content}
            sheets={p.sheets}
            security={p.security}
            onUpdateSecurity={p.onChangeSecurity}
            onRenameTitle={p.onRenameTitle}
            onClose={p.onCloseSavePro}
          />
        )}

        {p.isMergerOpen && (
          <ImageBatchMergerModal
            open={p.isMergerOpen}
            onClose={p.onCloseMerger}
            onApplyToStudio={p.onMergerApplied}
          />
        )}

        {p.isPdfToolboxOpen && (
          <PdfToolboxModal open={p.isPdfToolboxOpen} onClose={p.onClosePdfToolbox} />
        )}

        {p.isArchiveOpen && (
          <Archive7zModal
            open={p.isArchiveOpen}
            initialArchiveFile={p.pendingArchiveFile}
            onClose={p.onCloseArchive}
            onOpenParsedDoc={p.onArchiveDocOpened}
          />
        )}
      </Suspense>
    </>
  );
};
