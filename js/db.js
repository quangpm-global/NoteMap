/**
 * IndexedDB storage layer for NoteMap deposit records.
 */

const DB_NAME = 'notemap-db';
const DB_VERSION = 1;
const STORE_NAME = 'deposits';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('pickupDate', 'pickupDate', { unique: false });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB'));
  });
}

function runTx(mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        let result;
        try {
          result = fn(store);
        } catch (err) {
          reject(err);
          db.close();
          return;
        }
        tx.oncomplete = () => {
          resolve(result && result.result !== undefined ? result.result : result);
          db.close();
        };
        tx.onerror = () => {
          reject(tx.error || new Error('Lỗi giao dịch cơ sở dữ liệu'));
          db.close();
        };
      })
  );
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const persisted = await navigator.storage.persisted();
      if (!persisted) {
        await navigator.storage.persist();
      }
    }
  } catch {
    // Ignore on browsers that restrict storage API
  }
}

export async function getAllDeposits() {
  return runTx('readonly', (store) => store.getAll());
}

export async function saveDeposit(record) {
  return runTx('readwrite', (store) => store.put(record));
}

export async function deleteDeposit(id) {
  return runTx('readwrite', (store) => store.delete(id));
}

export async function clearAllDeposits() {
  return runTx('readwrite', (store) => store.clear());
}

export async function bulkUpsertDeposits(records) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of records) {
          if (item && item.id) {
            store.put(item);
          }
        }
        tx.oncomplete = () => {
          resolve(records.length);
          db.close();
        };
        tx.onerror = () => {
          reject(tx.error || new Error('Không thể nhập dữ liệu hàng loạt'));
          db.close();
        };
      })
  );
}
