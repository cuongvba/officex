import React from 'react';
import ReactDOM from 'react-dom/client';
import './i18n';
import './index.css';
import { OfficeXAdapterProvider } from './pages/xoffice/OfficeXAdapter';
import { OfficeXStudio } from './pages/xoffice/XOfficePage';

const isEmbedded =
  typeof window !== 'undefined' &&
  (window.location.pathname.includes('/embed') || window.parent !== window);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <OfficeXAdapterProvider adapter={{ embedded: isEmbedded }}>
      <OfficeXStudio />
    </OfficeXAdapterProvider>
  </React.StrictMode>,
);
