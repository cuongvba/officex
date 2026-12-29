import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import viFreeOffice from './locales/vi.json';
import enFreeOffice from './locales/en.json';

void i18n.use(initReactI18next).init({
  lng: 'vi',
  fallbackLng: 'en',
  defaultNS: 'freeOffice',
  ns: ['freeOffice'],
  resources: {
    vi: { freeOffice: viFreeOffice },
    en: { freeOffice: enFreeOffice },
  },
  interpolation: { escapeValue: false },
});

export default i18n;
