import type { OlistTableKey, StoredOlistTable } from './types';

const DB_NAME = 'businessai_olist_db_v1';
const STORE_NAME = 'olist_tables';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'storageKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveOlistTableToIndexedDb(table: StoredOlistTable): Promise<void> {
  const db = await openDb();
  const storageKey = table.meta.tableKey ?? table.meta.id;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ storageKey, table });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write Olist table to IndexedDB.'));
  });
}

export async function loadAllOlistTablesFromIndexedDb(): Promise<StoredOlistTable[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredOlistTable[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result ?? []) as { storageKey: string; table: StoredOlistTable }[];
        resolve(items.map((x) => x.table));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read Olist tables.'));
    });
  } catch {
    return [];
  }
}

export async function deleteOlistTableFromIndexedDb(
  tableKeyOrId: OlistTableKey | string
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(tableKeyOrId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete Olist table.'));
  });
}

export async function clearAllOlistTablesFromIndexedDb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB.'));
    });
  } catch {
    // ignore if unavailable
  }
}
