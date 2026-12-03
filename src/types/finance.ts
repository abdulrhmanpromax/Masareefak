export type Language = 'ar' | 'en';
export type ThemeMode = 'auto' | 'light' | 'dark';
export type NumeralStyle = 'latn' | 'arab';
export type CurrencyDisplayMode = 'svg' | 'text';

export type CurrencyCode =
  | 'SAR'
  | 'AED'
  | 'KWD'
  | 'QAR'
  | 'BHD'
  | 'OMR'
  | 'EGP'
  | 'JOD'
  | 'USD'
  | 'EUR'
  | 'GBP';

export const CURRENCY_META: Record<
  CurrencyCode,
  {
    code: CurrencyCode;
    nameAr: string;
    nameEn: string;
    symbolAr: string;
    symbolEn: string;
    rateToSAR: number;
  }
> = {
  SAR: { code: 'SAR', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal', symbolAr: 'ر.س', symbolEn: 'SAR', rateToSAR: 1 },
  AED: { code: 'AED', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham', symbolAr: 'د.إ', symbolEn: 'AED', rateToSAR: 1.02 },
  KWD: { code: 'KWD', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar', symbolAr: 'د.ك', symbolEn: 'KWD', rateToSAR: 12.2 },
  QAR: { code: 'QAR', nameAr: 'ريال قطري', nameEn: 'Qatari Riyal', symbolAr: 'ر.ق', symbolEn: 'QAR', rateToSAR: 1.03 },
  BHD: { code: 'BHD', nameAr: 'دينار بحريني', nameEn: 'Bahraini Dinar', symbolAr: 'د.ب', symbolEn: 'BHD', rateToSAR: 9.95 },
  OMR: { code: 'OMR', nameAr: 'ريال عماني', nameEn: 'Omani Rial', symbolAr: 'ر.ع', symbolEn: 'OMR', rateToSAR: 9.74 },
  EGP: { code: 'EGP', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound', symbolAr: 'ج.م', symbolEn: 'EGP', rateToSAR: 0.076 },
  JOD: { code: 'JOD', nameAr: 'دينار أردني', nameEn: 'Jordanian Dinar', symbolAr: 'د.أ', symbolEn: 'JOD', rateToSAR: 5.29 },
  USD: { code: 'USD', nameAr: 'دولار أمريكي', nameEn: 'US Dollar', symbolAr: '$', symbolEn: 'USD', rateToSAR: 3.75 },
  EUR: { code: 'EUR', nameAr: 'يورو', nameEn: 'Euro', symbolAr: '€', symbolEn: 'EUR', rateToSAR: 4.05 },
  GBP: { code: 'GBP', nameAr: 'جنيه إسترليني', nameEn: 'British Pound', symbolAr: '£', symbolEn: 'GBP', rateToSAR: 4.76 },
};

export const SUPPORTED_CURRENCIES: CurrencyCode[] = Object.keys(CURRENCY_META) as CurrencyCode[];

export type AccountType = 'cash' | 'checking' | 'savings' | 'credit_card' | 'digital_wallet';

export interface Account {
  id: string;
  name: string;
  nameEn: string;
  type: AccountType;
  initialBalance: number;
  currency: CurrencyCode;
  creditLimit?: number;
  billingDay?: number;
  dueDay?: number;
  color: string;
  icon: string;
  order: number;
  includeInNetWorth: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer' | 'refund' | 'adjustment';
export type ImportanceLevel = 'essential' | 'normal' | 'non_essential';

export interface TransactionSplit {
  categoryId: string;
  amount: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  convertedAmountBase: number;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  splits?: TransactionSplit[];
  linkedTransactionId?: string;
  merchant?: string;
  itemTag?: string;
  note?: string;
  importance?: ImportanceLevel;
  dateISO: string; // YYYY-MM-DD
  createdAt: string; // ISO datetime
  receiptBlobId?: string;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  defaultImportance: ImportanceLevel;
  monthlyBudget?: number;
  rolloverEnabled?: boolean;
}

export interface QuickTemplate {
  id: string;
  titleAr: string;
  titleEn: string;
  amount: number;
  categoryId: string;
  accountId: string;
  merchant?: string;
  importance: ImportanceLevel;
  icon: string;
  color: string;
}

// Stage 2 & 3 schemas defined now so IndexedDB needs zero migrations later
export interface BnplPlan {
  id: string;
  provider: 'tabby' | 'tamara' | 'mispay' | 'other';
  planKind?: 'installments' | 'pay_next_month';
  merchant: string;
  totalAmount: number;
  installmentCount: number;
  paidInstallments: number;
  installmentAmount: number;
  nextDueDateISO: string;
  accountId?: string;
  active: boolean;
}

export interface DebtRecord {
  id: string;
  personName: string;
  direction: 'owed_by_me' | 'owed_to_me';
  totalAmount: number;
  remainingAmount: number;
  currency: CurrencyCode;
  dueDateISO?: string;
  note?: string;
  settled: boolean;
}

export interface RecurringBill {
  id: string;
  titleAr: string;
  titleEn: string;
  amount: number;
  currency: CurrencyCode;
  categoryId: string;
  accountId: string;
  dueDayOfMonth: number;
  frequency: 'monthly' | 'quarterly' | 'yearly';
  active: boolean;
  lastPaidCycleKey?: string;
}

export interface SavingsGoal {
  id: string;
  titleAr: string;
  titleEn: string;
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  targetDateISO?: string;
  icon: string;
  color: string;
}

export interface ReceiptRecord {
  id: string;
  transactionId: string;
  mimeType: string;
  blob?: Blob;
  dataUrl?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  createdAt: string;
}

export interface AppSettings {
  id: 'app_settings';
  baseCurrency: CurrencyCode;
  paydayOfMonth: number; // 1–28, default 27
  monthlyIncomeTarget: number;
  goldHoldingsValueSAR?: number;
  lastBackupAt?: string;
  isSampleData: boolean;
  sampleBannerDismissed: boolean;
  schemaVersion: number;
}

export interface UiPreferences {
  theme: ThemeMode;
  language: Language;
  numeralStyle: NumeralStyle;
  currencyDisplayMode: CurrencyDisplayMode;
  privacyMasked: boolean;
}

export type ActiveTab = 'today' | 'ledger' | 'plan' | 'insights';
export type LedgerSegment = 'transactions' | 'calendar' | 'accounts';

export interface UndoToastItem {
  id: string;
  messageAr: string;
  messageEn: string;
  undo: () => Promise<void>;
}
