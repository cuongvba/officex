/**
 * [Aegis XOffice — Zero-Knowledge Scientific Password & Secrets Vault (AES-256-GCM + PBKDF2)]
 * - 100% Client-Side Web Crypto API (zero external crypto dependencies, works 100% offline)
 * - PBKDF2-HMAC-SHA256 (310,000 iterations — OWASP 2024+ standard) -> 256-bit AES-GCM key
 * - Master Password is NEVER persisted; encrypted ciphertext + salt + IV stored in IndexedDB
 * - Supports encrypted .aegisvault.json export/import for air-gapped / USB / Drive backup
 */

export type VaultCategory = 'academic' | 'cloud' | 'api' | 'finance' | 'general';

export interface SecVaultAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  addedAt: number;
}

export interface SecVaultHistoryItem {
  changedAt: number;
  previousUsername: string;
  previousPassword: string;
  reason: string;
}

export interface KeyVaultEntry {
  id: string;
  title: string;
  category: VaultCategory;
  url: string;
  username: string;
  password: string;
  notes: string;
  updatedAt: number;
  /** Password rotation interval in days (0 = never expires; default 90) */
  rotationDays?: number;
  /** Timestamp when password was last rotated */
  lastPasswordChangedAt?: number;
  /** Audit log of previous username/password changes */
  history?: SecVaultHistoryItem[];
  /** Encrypted inline media attachments (2FA QR screenshots, SSH keys, recovery docs) */
  attachments?: SecVaultAttachment[];
  /** Pin important systems to top */
  pinned?: boolean;
  /** Inherit password from a parent identity provider entry (e.g. AD, Google, Keycloak) */
  parentEntryId?: string;
  /** Organizational Unit code this system/account belongs to (e.g. HO/IT, CN-HN/GD01) */
  ouCode?: string;
  /** Delegated/managed OU codes this admin account has authority over (e.g. ["CN-HN/*", "OU-2001"]) */
  managedOuCodes?: string[];
  /** Optional per-system Base32 TOTP 2FA secret for live 6-digit code generation */
  totpSecret?: string;
  /** Require Vault 2FA verification before revealing/copying/editing this entry's password */
  require2faForSecret?: boolean;
  /** Priority level: 1 = P0 Critical, 2 = P1 High, 3 = P2 Normal (default), 4 = P3 Low */
  priority?: 1 | 2 | 3 | 4;
}

export interface SecVaultSettings {
  vaultTotpSecret?: string;
  require2faForReveal?: boolean;
  /** Require 2FA verification before editing entries as well */
  require2faForEdit?: boolean;
  /** Verify unlock password against AegisGlobal login account when online */
  useAccountPassword?: boolean;
  /** Verify 2FA codes against AegisGlobal account 2FA (/api/auth/2fa/verify-action) */
  useAccount2fa?: boolean;
}

export interface SecVaultPayload {
  entries: KeyVaultEntry[];
  settings?: SecVaultSettings;
}

export interface EncryptedVaultEnvelope {
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  updatedAt: number;
}

const PBKDF2_ITERATIONS = 310_000;
const DB_NAME = 'aegis_xoffice_keyvault_v1';
const STORE_NAME = 'envelope';
const RECORD_KEY = 'primary_vault';

const toBase64 = (bytes: Uint8Array): string => {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
};

const fromBase64 = (b64: string): Uint8Array => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function deriveAesKey(masterPassword: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(masterPassword), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVaultEntries(
  entries: KeyVaultEntry[],
  masterPassword: string,
  settings?: SecVaultSettings,
): Promise<EncryptedVaultEnvelope> {
  if (!masterPassword || masterPassword.length < 6) {
    throw new Error('Mật khẩu chủ (Master Password) phải dài tối thiểu 6 ký tự.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(masterPassword, salt, PBKDF2_ITERATIONS);
  const payload: SecVaultPayload = { entries, settings };
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, plaintext);
  return {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    saltB64: toBase64(salt),
    ivB64: toBase64(iv),
    ciphertextB64: toBase64(new Uint8Array(cipherBuf)),
    updatedAt: Date.now(),
  };
}

export async function decryptVaultPayload(
  envelope: EncryptedVaultEnvelope,
  masterPassword: string,
): Promise<SecVaultPayload> {
  const salt = fromBase64(envelope.saltB64);
  const iv = fromBase64(envelope.ivB64);
  const ciphertext = fromBase64(envelope.ciphertextB64);
  const key = await deriveAesKey(masterPassword, salt, envelope.iterations || PBKDF2_ITERATIONS);
  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf)) as KeyVaultEntry[] | SecVaultPayload;
    // Backward-compatible with v1 plain array format
    if (Array.isArray(parsed)) {
      return { entries: parsed, settings: {} };
    }
    return {
      entries: Array.isArray(parsed?.entries) ? parsed.entries : [],
      settings: parsed?.settings || {},
    };
  } catch {
    throw new Error('Mật khẩu chủ không đúng hoặc dữ liệu két đã bị thay đổi.');
  }
}

export async function decryptVaultEntries(
  envelope: EncryptedVaultEnvelope,
  masterPassword: string,
): Promise<KeyVaultEntry[]> {
  const payload = await decryptVaultPayload(envelope, masterPassword);
  return payload.entries;
}

/** Resolves effective password (following SSO parentEntryId chain safely with cycle guard). */
export function resolveEffectivePassword(
  entry: KeyVaultEntry,
  allEntries: KeyVaultEntry[],
): { password: string; inheritedFrom?: KeyVaultEntry } {
  if (!entry.parentEntryId) return { password: entry.password };
  const byId = new Map(allEntries.map((e) => [e.id, e]));
  const visited = new Set<string>([entry.id]);
  let cur: KeyVaultEntry | undefined = byId.get(entry.parentEntryId);
  let rootParent: KeyVaultEntry | undefined = cur;
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    rootParent = cur;
    if (!cur.parentEntryId) break;
    cur = byId.get(cur.parentEntryId);
  }
  return {
    password: rootParent?.password || entry.password,
    inheritedFrom: rootParent,
  };
}

/** Cryptographically secure password generator using window.crypto.getRandomValues */
export function generateStrongPassword(length = 20, includeSymbols = true): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*()-_=+[]{}';
  const alphabet = includeSymbols ? lower + upper + digits + symbols : lower + upper + digits;
  const safeLen = Math.max(10, Math.min(64, length));
  const bytes = crypto.getRandomValues(new Uint32Array(safeLen));
  let out = '';
  for (let i = 0; i < safeLen; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

/** Estimates Shannon pool entropy in bits for password strength telemetry. */
export function estimatePasswordEntropyBits(password: string): { bits: number; label: 'Yếu' | 'Trung bình' | 'Mạnh' | 'Siêu mạnh' } {
  if (!password) return { bits: 0, label: 'Yếu' };
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32;
  const bits = Math.round(password.length * Math.log2(Math.max(1, pool)));
  if (bits >= 90) return { bits, label: 'Siêu mạnh' };
  if (bits >= 65) return { bits, label: 'Mạnh' };
  if (bits >= 45) return { bits, label: 'Trung bình' };
  return { bits, label: 'Yếu' };
}

function openKeyVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB error'));
  });
}

export function resolveVaultStorageKey(userId?: string | null): string {
  const clean = (userId || '').trim();
  return clean ? `vault_user_${clean}` : RECORD_KEY;
}

export async function loadEncryptedVaultEnvelope(userId?: string | null): Promise<EncryptedVaultEnvelope | null> {
  try {
    const db = await openKeyVaultDb();
    const key = resolveVaultStorageKey(userId);
    const result = await new Promise<EncryptedVaultEnvelope | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as EncryptedVaultEnvelope) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function saveEncryptedVaultEnvelope(
  envelope: EncryptedVaultEnvelope,
  userId?: string | null,
): Promise<void> {
  const db = await openKeyVaultDb();
  const key = resolveVaultStorageKey(userId);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(envelope, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
