import type {
  Account,
  AppSettings,
  BnplPlan,
  Category,
  CurrencyCode,
  DebtRecord,
  ImportanceLevel,
  Language,
  QuickTemplate,
  ReceiptRecord,
  RecurringBill,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import type { DatabaseSnapshot } from '../db/indexedDb';
import { parseBankSms } from './smsParser';

/* ============================================================================
 * 1. Excel-Ready Arabic CSV Export (UTF-8 BOM + Formula Injection Defense)
 * ============================================================================ */

const FORMULA_PREFIX_RE = /^[\s\t\r]*[=+\-@]/;

/**
 * Neutralizes spreadsheet formula injection (DDE / Excel / Sheets) by prefixing
 * text cells that begin with =, +, -, or @ with a single apostrophe, then
 * applies RFC-4180 CSV escaping.
 */
export function neutralizeCsvCell(value: unknown, isNumeric = false): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (!isNumeric && FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  const needsQuotes = /[",\r\n]/.test(str);
  if (needsQuotes) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(params: {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  lang: Language;
}): string {
  const { transactions, accounts, categories, lang } = params;
  const isAr = lang === 'ar';
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const headers = isAr
    ? [
        'التاريخ',
        'النوع',
        'المبلغ',
        'العملة',
        'المبلغ بالريال (SAR)',
        'الحساب',
        'إلى حساب',
        'التصنيف',
        'التاجر / الجهة',
        'الأولوية',
        'ملاحظة',
      ]
    : [
        'Date',
        'Type',
        'Amount',
        'Currency',
        'Amount (SAR)',
        'Account',
        'To Account',
        'Category',
        'Merchant',
        'Priority',
        'Note',
      ];

  const sorted = [...transactions].sort((a, b) =>
    b.dateISO === a.dateISO
      ? b.createdAt.localeCompare(a.createdAt)
      : b.dateISO.localeCompare(a.dateISO)
  );

  const lines: string[] = [headers.map((h) => neutralizeCsvCell(h)).join(',')];

  for (const tx of sorted) {
    const acc = accMap.get(tx.accountId);
    const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;

    const row = [
      neutralizeCsvCell(tx.dateISO),
      neutralizeCsvCell(tx.type),
      neutralizeCsvCell(tx.amount.toFixed(2), true),
      neutralizeCsvCell(tx.currency),
      neutralizeCsvCell(tx.convertedAmountBase.toFixed(2), true),
      neutralizeCsvCell(acc ? (isAr ? acc.name : acc.nameEn) : tx.accountId),
      neutralizeCsvCell(toAcc ? (isAr ? toAcc.name : toAcc.nameEn) : ''),
      neutralizeCsvCell(cat ? (isAr ? cat.nameAr : cat.nameEn) : ''),
      neutralizeCsvCell(tx.merchant ?? ''),
      neutralizeCsvCell(tx.importance ?? ''),
      neutralizeCsvCell(tx.note ?? ''),
    ];
    lines.push(row.join(','));
  }

  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel opens Arabic characters cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ============================================================================
 * 2. Validated JSON Backup & Restore (with Optional Base64 Receipt Embedding)
 * ============================================================================ */

export interface BackupValidationResult {
  ok: boolean;
  snapshot?: DatabaseSnapshot;
  errorCode?: 'INVALID_JSON' | 'MISSING_STORES' | 'INVALID_RECORDS';
  summary?: {
    accounts: number;
    transactions: number;
    receipts: number;
  };
}

const VALID_TX_TYPES = new Set(['expense', 'income', 'transfer', 'refund', 'adjustment']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) return false;
  }
  return true;
}

function hasValidIds(arr: unknown): arr is Array<{ id: string }> {
  if (!Array.isArray(arr)) return false;
  return arr.every(
    (item) => isPlainRecord(item) && typeof item.id === 'string' && item.id.trim().length > 0
  );
}

/**
 * Strictly validates an untrusted JSON backup payload BEFORE touching IndexedDB
 * so corrupted or hostile files can never wipe user financial data.
 */
export function validateBackupSnapshot(raw: unknown): BackupValidationResult {
  if (!isPlainRecord(raw)) {
    return { ok: false, errorCode: 'INVALID_JSON' };
  }

  // Required core stores must exist as arrays
  const requiredArrays = ['accounts', 'transactions', 'categories', 'settings'] as const;
  for (const store of requiredArrays) {
    if (!Array.isArray(raw[store])) {
      return { ok: false, errorCode: 'MISSING_STORES' };
    }
  }

  if (
    !hasValidIds(raw.accounts) ||
    !hasValidIds(raw.transactions) ||
    !hasValidIds(raw.categories) ||
    !hasValidIds(raw.settings)
  ) {
    return { ok: false, errorCode: 'INVALID_RECORDS' };
  }

  // Validate critical transaction fields
  for (const tx of raw.transactions as Array<Record<string, unknown>>) {
    if (
      typeof tx.type !== 'string' ||
      !VALID_TX_TYPES.has(tx.type) ||
      typeof tx.amount !== 'number' ||
      !Number.isFinite(tx.amount) ||
      typeof tx.accountId !== 'string' ||
      typeof tx.dateISO !== 'string'
    ) {
      return { ok: false, errorCode: 'INVALID_RECORDS' };
    }
  }

  // Validate critical account fields
  for (const acc of raw.accounts as Array<Record<string, unknown>>) {
    if (
      typeof acc.name !== 'string' ||
      typeof acc.type !== 'string' ||
      typeof acc.initialBalance !== 'number' ||
      !Number.isFinite(acc.initialBalance)
    ) {
      return { ok: false, errorCode: 'INVALID_RECORDS' };
    }
  }

  const optionalArrays = [
    'quickTemplates',
    'bnplPlans',
    'debts',
    'recurringBills',
    'savingsGoals',
    'receipts',
  ] as const;

  for (const key of optionalArrays) {
    if (raw[key] !== undefined && !hasValidIds(raw[key])) {
      return { ok: false, errorCode: 'INVALID_RECORDS' };
    }
  }

  const snapshot: DatabaseSnapshot = {
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    dbName: typeof raw.dbName === 'string' ? raw.dbName : 'MasareefakDB',
    dbVersion: typeof raw.dbVersion === 'number' ? raw.dbVersion : 1,
    accounts: raw.accounts as unknown as Account[],
    transactions: raw.transactions as unknown as Transaction[],
    categories: raw.categories as unknown as Category[],
    quickTemplates: (raw.quickTemplates as unknown as QuickTemplate[]) ?? [],
    bnplPlans: (raw.bnplPlans as unknown as BnplPlan[]) ?? [],
    debts: (raw.debts as unknown as DebtRecord[]) ?? [],
    recurringBills: (raw.recurringBills as unknown as RecurringBill[]) ?? [],
    savingsGoals: (raw.savingsGoals as unknown as SavingsGoal[]) ?? [],
    receipts: (raw.receipts as unknown as ReceiptRecord[]) ?? [],
    settings: raw.settings as unknown as AppSettings[],
  };

  return {
    ok: true,
    snapshot,
    summary: {
      accounts: snapshot.accounts.length,
      transactions: snapshot.transactions.length,
      receipts: snapshot.receipts.length,
    },
  };
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed converting receipt blob to data URL'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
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

export function estimateBackupBytes(params: {
  baseJsonBytes: number;
  receiptBlobsBytes: number;
  includeReceipts: boolean;
}): number {
  const { baseJsonBytes, receiptBlobsBytes, includeReceipts } = params;
  // Base64 encoding adds ~34% overhead
  return includeReceipts ? baseJsonBytes + Math.ceil(receiptBlobsBytes * 1.35) : baseJsonBytes;
}

export function isBackupReminderDue(lastBackupAt?: string, now: Date = new Date()): boolean {
  if (!lastBackupAt) return true;
  const parsed = Date.parse(lastBackupAt);
  if (!Number.isFinite(parsed)) return true;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return now.getTime() - parsed > sevenDaysMs;
}

/* ============================================================================
 * 3. iOS Shortcuts & Apple Pay URL Intake (?quickAdd=1&sms=...&amount=...)
 * ============================================================================ */

export interface QuickAddPrefill {
  mode: 'expense' | 'income' | 'transfer';
  amount?: number;
  currency?: CurrencyCode;
  merchant?: string;
  note?: string;
  categoryId?: string;
  importance?: ImportanceLevel;
}

export function parseQuickAddUrlParams(search: string): QuickAddPrefill | null {
  const params = new URLSearchParams(search);
  const flag = params.get('quickAdd');
  if (flag !== '1' && flag !== 'true') return null;

  let mode: QuickAddPrefill['mode'] = 'expense';
  let amount: number | undefined;
  let currency: CurrencyCode | undefined;
  let merchant: string | undefined;
  let note: string | undefined;
  let categoryId: string | undefined;
  let importance: ImportanceLevel | undefined;

  const smsParam = params.get('sms')?.trim();
  if (smsParam) {
    const parsed = parseBankSms(smsParam.slice(0, 600));
    if (parsed.success && parsed.amount !== null) {
      amount = parsed.amount;
      currency = parsed.currency;
      mode = parsed.type === 'income' ? 'income' : 'expense';
      if (parsed.merchant) merchant = parsed.merchant.slice(0, 80);
      categoryId = parsed.matchedCategoryId;
      importance = parsed.matchedImportance;
    }
  }

  const rawType = params.get('type')?.trim().toLowerCase();
  if (rawType === 'income' || rawType === 'expense' || rawType === 'transfer') {
    mode = rawType;
  }

  const rawAmount = params.get('amount')?.trim();
  if (rawAmount) {
    const num = Number(rawAmount.replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0 && num < 100_000_000) {
      amount = Math.round(num * 100) / 100;
    }
  }

  const rawMerchant = params.get('merchant')?.trim();
  if (rawMerchant) {
    merchant = rawMerchant.slice(0, 80);
  }

  const rawNote = params.get('note')?.trim();
  if (rawNote) {
    note = rawNote.slice(0, 200);
  }

  return {
    mode,
    amount,
    currency,
    merchant,
    note,
    categoryId,
    importance,
  };
}
