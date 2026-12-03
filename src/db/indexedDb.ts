import type {
  Account,
  AppSettings,
  BnplPlan,
  Category,
  DebtRecord,
  QuickTemplate,
  ReceiptRecord,
  RecurringBill,
  SavingsGoal,
  Transaction,
} from '../types/finance';

export const DB_NAME = 'MasareefakDB';
export const DB_VERSION = 1;

export type StoreName =
  | 'accounts'
  | 'transactions'
  | 'categories'
  | 'quickTemplates'
  | 'bnplPlans'
  | 'debts'
  | 'recurringBills'
  | 'savingsGoals'
  | 'receipts'
  | 'settings';

export const ALL_STORES: StoreName[] = [
  'accounts',
  'transactions',
  'categories',
  'quickTemplates',
  'bnplPlans',
  'debts',
  'recurringBills',
  'savingsGoals',
  'receipts',
  'settings',
];

export interface DatabaseSnapshot {
  exportedAt: string;
  dbName: string;
  dbVersion: number;
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  quickTemplates: QuickTemplate[];
  bnplPlans: BnplPlan[];
  debts: DebtRecord[];
  recurringBills: RecurringBill[];
  savingsGoals: SavingsGoal[];
  receipts: ReceiptRecord[];
  settings: AppSettings[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of ALL_STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: 'id' });
          if (storeName === 'transactions') {
            store.createIndex('by_dateISO', 'dateISO', { unique: false });
            store.createIndex('by_accountId', 'accountId', { unique: false });
          }
          if (storeName === 'accounts') {
            store.createIndex('by_order', 'order', { unique: false });
          }
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open MasareefakDB'));
    };
  });

  return dbPromise;
}

export async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function getFromStore<T>(storeName: StoreName, id: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function putInStore<T extends { id: string }>(
  storeName: StoreName,
  record: T
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function bulkPutInStore<T extends { id: string }>(
  storeName: StoreName,
  records: T[]
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const rec of records) {
      store.put(rec);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllStores(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL_STORES, 'readwrite');
    for (const storeName of ALL_STORES) {
      tx.objectStore(storeName).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function blobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed converting blob'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function base64DataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) return null;
    const mimeType = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  } catch {
    return null;
  }
}

export async function getReceiptsStorageStats(): Promise<{ count: number; totalBytes: number }> {
  const rawReceipts = await getAllFromStore<ReceiptRecord>('receipts');
  let totalBytes = 0;
  for (const r of rawReceipts) {
    totalBytes += r.blob?.size ?? r.sizeBytes ?? (r.dataUrl ? Math.ceil(r.dataUrl.length * 0.75) : 0);
  }
  return { count: rawReceipts.length, totalBytes };
}

export async function exportFullDatabaseSnapshot(options?: {
  includeReceipts?: boolean;
}): Promise<DatabaseSnapshot> {
  const includeReceipts = Boolean(options?.includeReceipts);
  const [
    accounts,
    transactions,
    categories,
    quickTemplates,
    bnplPlans,
    debts,
    recurringBills,
    savingsGoals,
    rawReceipts,
    settings,
  ] = await Promise.all([
    getAllFromStore<Account>('accounts'),
    getAllFromStore<Transaction>('transactions'),
    getAllFromStore<Category>('categories'),
    getAllFromStore<QuickTemplate>('quickTemplates'),
    getAllFromStore<BnplPlan>('bnplPlans'),
    getAllFromStore<DebtRecord>('debts'),
    getAllFromStore<RecurringBill>('recurringBills'),
    getAllFromStore<SavingsGoal>('savingsGoals'),
    getAllFromStore<ReceiptRecord>('receipts'),
    getAllFromStore<AppSettings>('settings'),
  ]);

  const receipts: ReceiptRecord[] = [];
  if (includeReceipts) {
    for (const rec of rawReceipts) {
      const { blob, ...rest } = rec;
      if (blob) {
        try {
          const dataUrl = await blobToBase64DataUrl(blob);
          receipts.push({ ...rest, dataUrl, sizeBytes: rest.sizeBytes ?? blob.size });
        } catch {
          receipts.push(rest);
        }
      } else {
        receipts.push(rest);
      }
    }
  } else {
    for (const rec of rawReceipts) {
      const { blob: _blob, dataUrl: _dataUrl, ...rest } = rec;
      receipts.push(rest);
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    dbName: DB_NAME,
    dbVersion: DB_VERSION,
    accounts,
    transactions,
    categories,
    quickTemplates,
    bnplPlans,
    debts,
    recurringBills,
    savingsGoals,
    receipts,
    settings,
  };
}

export async function restoreFullDatabaseSnapshot(snapshot: DatabaseSnapshot): Promise<void> {
  const hydratedReceipts: ReceiptRecord[] = snapshot.receipts.map((rec) => {
    if (rec.dataUrl && !rec.blob) {
      const decoded = base64DataUrlToBlob(rec.dataUrl);
      if (decoded) {
        return {
          ...rec,
          blob: decoded,
          sizeBytes: rec.sizeBytes ?? decoded.size,
        };
      }
    }
    return rec;
  });

  await clearAllStores();
  await Promise.all([
    bulkPutInStore('accounts', snapshot.accounts),
    bulkPutInStore('transactions', snapshot.transactions),
    bulkPutInStore('categories', snapshot.categories),
    bulkPutInStore('quickTemplates', snapshot.quickTemplates),
    bulkPutInStore('bnplPlans', snapshot.bnplPlans),
    bulkPutInStore('debts', snapshot.debts),
    bulkPutInStore('recurringBills', snapshot.recurringBills),
    bulkPutInStore('savingsGoals', snapshot.savingsGoals),
    bulkPutInStore('receipts', hydratedReceipts),
    bulkPutInStore('settings', snapshot.settings),
  ]);
}

export function triggerJsonDownload(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
