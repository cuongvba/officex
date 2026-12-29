import React from 'react';
import { useTranslation } from 'react-i18next';

export const LanguageSwitcher: React.FC = () => {
  const { i18n } = useTranslation();
  const isVi = (i18n.language || 'vi').startsWith('vi');

  return (
    <button
      type="button"
      onClick={() => void i18n.changeLanguage(isVi ? 'en' : 'vi')}
      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200"
      title="Switch language (VI / EN)"
    >
      {isVi ? 'VI' : 'EN'}
    </button>
  );
};
