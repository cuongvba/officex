import React, { createContext, useContext } from 'react';
import type { OfficeParsedDocument, OfficeSheet } from '@/services/officeWorkspace.service';

export interface OfficeXAuthAdapter {
  userId?: string | null;
  email?: string;
  displayName?: string;
  isAuthenticated?: boolean;
  verifyPassword?: (password: string) => Promise<{ verified: boolean; isTwoFactorEnabled?: boolean }>;
  verify2fa?: (code: string) => Promise<{ verified: boolean; message?: string }>;
}

export interface OfficeXBackendAdapter {
  parseFile?: (file: File) => Promise<OfficeParsedDocument>;
  parseFromUrl?: (url: string, accessToken?: string) => Promise<OfficeParsedDocument>;
  downloadDocx?: (
    title: string,
    content: string,
    watermark?: string,
    password?: string,
    properties?: unknown,
  ) => Promise<void>;
  runAiAssist?: (payload: {
    action: string;
    title: string;
    markdownContent: string;
    sheets?: OfficeSheet[];
    customInstruction?: string;
  }) => Promise<{ resultMarkdown?: string }>;
}

export interface OfficeXAdapter {
  auth?: OfficeXAuthAdapter;
  backend?: OfficeXBackendAdapter;
  onExit?: () => void;
  onKidsCreated?: () => void;
  speakText?: (text: string) => void;
  stopSpeech?: () => void;
  embedded?: boolean;
}

const defaultSpeakText = (text: string) => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 4000));
    utter.lang = 'vi-VN';
    window.speechSynthesis.speak(utter);
  } catch {}
};

const defaultStopSpeech = () => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {}
};

const DEFAULT_ADAPTER: OfficeXAdapter = {
  speakText: defaultSpeakText,
  stopSpeech: defaultStopSpeech,
};

const OfficeXAdapterContext = createContext<OfficeXAdapter>(DEFAULT_ADAPTER);

export const OfficeXAdapterProvider: React.FC<{
  adapter?: OfficeXAdapter;
  children: React.ReactNode;
}> = ({ adapter, children }) => {
  const merged: OfficeXAdapter = {
    ...DEFAULT_ADAPTER,
    ...adapter,
  };
  return <OfficeXAdapterContext.Provider value={merged}>{children}</OfficeXAdapterContext.Provider>;
};

export function useOfficeXAdapter(): OfficeXAdapter {
  return useContext(OfficeXAdapterContext);
}
