/**
 * [Aegis XOffice — PDCA Cycle 4: Offline-First IndexedDB Vault & Git-Lite Version Snapshots]
 * Eliminates the 5MB localStorage ceiling for large 100MB+ scientific manuscripts and
 * provides instant local version snapshots with 1-click Restore.
 */

export interface VaultSnapshot {
  id: string;
  docId: string;
  title: string;
  content: string;
  note: string;
  createdAt: number;
  charCount: number;
}

const DB_NAME = 'aegis_xoffice_vault_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const store = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        store.createIndex('docId', 'docId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveVaultSnapshot(
  docId: string,
  title: string,
  content: string,
  note = 'Bản lưu thủ công',
): Promise<VaultSnapshot> {
  const snap: VaultSnapshot = {
    id: `${docId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    docId,
    title,
    content,
    note,
    createdAt: Date.now(),
    charCount: content.length,
  };
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(snap);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return snap;
}

export async function listVaultSnapshots(docId: string, limit = 25): Promise<VaultSnapshot[]> {
  try {
    const db = await openVaultDb();
    const list = await new Promise<VaultSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const idx = tx.objectStore(STORE_SNAPSHOTS).index('docId');
      const req = idx.getAll(docId);
      req.onsuccess = () => resolve((req.result as VaultSnapshot[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  } catch {
    return [];
  }
}

export async function deleteVaultSnapshot(id: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
