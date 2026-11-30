import { isRecord, validateData, type WealthData } from './wealth';

interface StoredWealth {
  revision: string;
  data: WealthData;
}

const databaseName = 'stillworth';
const storeName = 'wealth';
const key = 'current';
let connection: Promise<IDBDatabase> | undefined;

export class StaleDataError extends Error {
  constructor() {
    super('Your saved data changed in another tab. Reopen this screen to work with the latest balances.');
  }
}

function openDatabase() {
  if (connection) return connection;
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other Stillworth tabs and try again.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = db.onclose = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readWealth(): Promise<StoredWealth> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const entry: unknown = request.result;
      if (entry === undefined) return resolve({ revision: '', data: { accounts: [], snapshots: [] } });
      if (isRecord(entry) && typeof entry.revision === 'string' && validateData(entry.data)) {
        return resolve({ revision: entry.revision, data: entry.data });
      }
      reject(new Error('The stored data could not be read.'));
    };
  });
}

export async function writeWealth(data: WealthData, expectedRevision: string): Promise<StoredWealth> {
  if (!validateData(data)) throw new Error('The balances or history are invalid.');
  const db = await openDatabase();
  const next = { revision: crypto.randomUUID(), data };
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite', { durability: 'strict' });
    const store = transaction.objectStore(storeName);
    const request = store.get(key);
    let stale = false;

    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(stale ? new StaleDataError() : transaction.error ?? new Error('The update could not be saved.'));
    request.onsuccess = () => {
      if ((request.result?.revision ?? '') !== expectedRevision) {
        stale = true;
        transaction.abort();
        return;
      }
      store.put(next, key);
    };
  });
}
