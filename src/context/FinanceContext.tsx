import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  bulkPutInStore,
  clearAllStores,
  deleteFromStore,
  getAllFromStore,
  getFromStore,
  putInStore,
  restoreFullDatabaseSnapshot,
  type DatabaseSnapshot,
} from '../db/indexedDb';
import { buildSaudiSeedData, DEFAULT_CATEGORIES } from '../db/seedData';
import type {
  Account,
  AppSettings,
  BnplPlan,
  Category,
  CurrencyDisplayMode,
  DebtRecord,
  Language,
  NumeralStyle,
  QuickTemplate,
  ReceiptRecord,
  RecurringBill,
  SavingsGoal,
  ThemeMode,
  Transaction,
  UiPreferences,
  UndoToastItem,
} from '../types/finance';
import {
  calculateSafeToSpendToday,
  computeAccountBalances,
  computeCycleMetrics,
  computeWealthSummary,
  convertToBaseSAR,
  fromMinorUnits,
  getActivePaydayCycle,
  toMinorUnits,
  type CycleMetrics,
  type PaydayCycle,
  type SafeToSpendBreakdown,
} from '../utils/accounting';
import { formatDateISO, parseDateISO } from '../utils/hijri';
import {
  compute503020Allocation,
  computeTrueNetWorth,
  getUpcomingDueWithin72Hours,
  type TrueNetWorthBreakdown,
  type UpcomingDueItem,
} from '../utils/planning';

const UI_PREF_KEYS = {
  theme: 'masareefak_theme',
  language: 'masareefak_language',
  numeralStyle: 'masareefak_numeralStyle',
  currencyDisplayMode: 'masareefak_currencyDisplayMode',
  privacyMasked: 'masareefak_privacyMasked',
} as const;

function readInitialUiPrefs(): UiPreferences {
  try {
    const theme = (localStorage.getItem(UI_PREF_KEYS.theme) as ThemeMode) || 'auto';
    const language = (localStorage.getItem(UI_PREF_KEYS.language) as Language) || 'ar';
    const numeralStyle =
      (localStorage.getItem(UI_PREF_KEYS.numeralStyle) as NumeralStyle) || 'latn';
    const currencyDisplayMode =
      (localStorage.getItem(UI_PREF_KEYS.currencyDisplayMode) as CurrencyDisplayMode) || 'svg';
    const privacyMasked = localStorage.getItem(UI_PREF_KEYS.privacyMasked) === 'true';

    return {
      theme: ['auto', 'light', 'dark'].includes(theme) ? theme : 'auto',
      language: ['ar', 'en'].includes(language) ? language : 'ar',
      numeralStyle: ['latn', 'arab'].includes(numeralStyle) ? numeralStyle : 'latn',
      currencyDisplayMode: ['svg', 'text'].includes(currencyDisplayMode)
        ? currencyDisplayMode
        : 'svg',
      privacyMasked,
    };
  } catch {
    return {
      theme: 'auto',
      language: 'ar',
      numeralStyle: 'latn',
      currencyDisplayMode: 'svg',
      privacyMasked: false,
    };
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  id: 'app_settings',
  baseCurrency: 'SAR',
  paydayOfMonth: 27,
  monthlyIncomeTarget: 14500,
  isSampleData: false,
  sampleBannerDismissed: false,
  schemaVersion: 1,
};

interface FinanceContextValue {
  loading: boolean;
  prefs: UiPreferences;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setNumeralStyle: (style: NumeralStyle) => void;
  setCurrencyDisplayMode: (mode: CurrencyDisplayMode) => void;
  togglePrivacyMasked: () => void;

  // Data collections
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  quickTemplates: QuickTemplate[];
  bnplPlans: BnplPlan[];
  debts: DebtRecord[];
  recurringBills: RecurringBill[];
  savingsGoals: SavingsGoal[];
  settings: AppSettings;

  // Derived deterministic metrics
  todayISO: string;
  accountBalances: Record<string, number>;
  wealth: {
    totalLiquidSAR: number;
    totalAssetsSAR: number;
    totalCreditLiabilitiesSAR: number;
    netWorthSAR: number;
  };
  activeCycle: PaydayCycle;
  cycleMetrics: CycleMetrics;
  safeToSpend: SafeToSpendBreakdown;
  trueNetWorth: TrueNetWorthBreakdown;
  upcoming72hItems: UpcomingDueItem[];

  // Actions
  addTransaction: (
    tx: Omit<Transaction, 'id' | 'createdAt' | 'convertedAmountBase'>,
    options?: { showUndoToast?: boolean; toastAr?: string; toastEn?: string }
  ) => Promise<Transaction>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  bulkUpdateTransactionsCategory: (ids: string[], categoryId: string) => Promise<void>;
  bulkDeleteTransactions: (ids: string[]) => Promise<void>;
  duplicateTransaction: (tx: Transaction) => Promise<void>;
  logRefundForTransaction: (original: Transaction, refundAmount?: number) => Promise<void>;
  logQuickTemplate: (tpl: QuickTemplate) => Promise<void>;
  logPaydaySalary: () => Promise<void>;

  saveQuickTemplate: (tpl: QuickTemplate) => Promise<void>;
  deleteQuickTemplate: (id: string) => Promise<void>;

  saveAccount: (acc: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  reconcileAccountBalance: (accountId: string, actualBankBalance: number) => Promise<void>;
  payCreditCard: (fromAccountId: string, cardAccountId: string, amount: number) => Promise<void>;

  // Stage 2 Plan & Receipt Vault Actions
  updateCategoryBudget: (
    categoryId: string,
    monthlyBudget: number | undefined,
    rolloverEnabled?: boolean
  ) => Promise<void>;
  apply503020Budgets: () => Promise<void>;

  saveBnplPlan: (plan: BnplPlan) => Promise<void>;
  deleteBnplPlan: (id: string) => Promise<void>;
  payNextBnplInstallment: (planId: string) => Promise<void>;

  saveRecurringBill: (bill: RecurringBill) => Promise<void>;
  deleteRecurringBill: (id: string) => Promise<void>;
  confirmBillPayment: (billId: string) => Promise<void>;

  saveDebt: (debt: DebtRecord) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  logDebtSettlement: (debtId: string, amount: number) => Promise<void>;

  saveSavingsGoal: (goal: SavingsGoal) => Promise<void>;
  deleteSavingsGoal: (id: string) => Promise<void>;
  contributeToGoal: (goalId: string, amount: number, fromAccountId?: string) => Promise<void>;

  saveReceiptRecord: (record: ReceiptRecord) => Promise<void>;
  getReceiptRecord: (receiptId: string) => Promise<ReceiptRecord | undefined>;
  deleteReceiptRecord: (receiptId: string) => Promise<void>;

  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  restoreBackupSnapshot: (snapshot: DatabaseSnapshot) => Promise<void>;
  dismissSampleBanner: () => Promise<void>;
  clearSampleAndStartFresh: () => Promise<void>;
  resetToSampleData: () => Promise<void>;

  // Toast
  toast: UndoToastItem | null;
  showNotice: (messageAr: string, messageEn: string) => void;
  dismissToast: () => void;
  triggerUndo: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<UiPreferences>(readInitialUiPrefs);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [quickTemplates, setQuickTemplates] = useState<QuickTemplate[]>([]);
  const [bnplPlans, setBnplPlans] = useState<BnplPlan[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [toast, setToast] = useState<UndoToastItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => formatDateISO(today), [today]);

  // Sync HTML dir, lang, and theme immediately
  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.language;
    root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
  }, [prefs.language]);

  useEffect(() => {
    const root = document.documentElement;
    const applyDark = (isDark: boolean) => {
      if (isDark) root.classList.add('dark');
      else root.classList.remove('dark');
    };

    if (prefs.theme === 'dark') {
      applyDark(true);
      return;
    }
    if (prefs.theme === 'light') {
      applyDark(false);
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    applyDark(mq.matches);
    const handler = (e: MediaQueryListEvent) => applyDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [prefs.theme]);

  // Persist UI preferences in localStorage ONLY
  const updatePref = useCallback(
    <K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => {
      setPrefs((prev) => {
        const next = { ...prev, [key]: value };
        try {
          localStorage.setItem(UI_PREF_KEYS[key], String(value));
        } catch {
          // ignore storage quota issues
        }
        return next;
      });
    },
    []
  );

  const setTheme = useCallback((theme: ThemeMode) => updatePref('theme', theme), [updatePref]);
  const setLanguage = useCallback(
    (language: Language) => updatePref('language', language),
    [updatePref]
  );
  const toggleLanguage = useCallback(() => {
    setPrefs((prev) => {
      const nextLang: Language = prev.language === 'ar' ? 'en' : 'ar';
      try {
        localStorage.setItem(UI_PREF_KEYS.language, nextLang);
      } catch {
        // ignore
      }
      return { ...prev, language: nextLang };
    });
  }, []);
  const setNumeralStyle = useCallback(
    (style: NumeralStyle) => updatePref('numeralStyle', style),
    [updatePref]
  );
  const setCurrencyDisplayMode = useCallback(
    (mode: CurrencyDisplayMode) => updatePref('currencyDisplayMode', mode),
    [updatePref]
  );
  const togglePrivacyMasked = useCallback(() => {
    setPrefs((prev) => {
      const nextVal = !prev.privacyMasked;
      try {
        localStorage.setItem(UI_PREF_KEYS.privacyMasked, String(nextVal));
      } catch {
        // ignore
      }
      return { ...prev, privacyMasked: nextVal };
    });
  }, []);

  const showToast = useCallback((item: UndoToastItem) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(item);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  const showNotice = useCallback(
    (messageAr: string, messageEn: string) => {
      showToast({
        id: `notice_${Date.now()}`,
        messageAr,
        messageEn,
        undo: async () => {},
      });
    },
    [showToast]
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const triggerUndo = useCallback(async () => {
    if (!toast) return;
    const fn = toast.undo;
    dismissToast();
    await fn();
  }, [toast, dismissToast]);

  // Seed or load from IndexedDB on boot
  const seedDatabase = useCallback(async () => {
    const seed = buildSaudiSeedData(new Date());
    await clearAllStores();
    await Promise.all([
      bulkPutInStore('accounts', seed.accounts),
      bulkPutInStore('transactions', seed.transactions),
      bulkPutInStore('categories', seed.categories),
      bulkPutInStore('quickTemplates', seed.quickTemplates),
      bulkPutInStore('bnplPlans', seed.bnplPlans),
      bulkPutInStore('debts', seed.debts),
      bulkPutInStore('recurringBills', seed.recurringBills),
      bulkPutInStore('savingsGoals', seed.savingsGoals),
      putInStore('settings', seed.settings),
    ]);
    setAccounts(seed.accounts);
    setTransactions(seed.transactions);
    setCategories(seed.categories);
    setQuickTemplates(seed.quickTemplates);
    setBnplPlans(seed.bnplPlans);
    setDebts(seed.debts);
    setRecurringBills(seed.recurringBills);
    setSavingsGoals(seed.savingsGoals);
    setSettings(seed.settings);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [
          accs,
          txs,
          cats,
          tpls,
          bnpls,
          dbts,
          bills,
          goals,
          sets,
        ] = await Promise.all([
          getAllFromStore<Account>('accounts'),
          getAllFromStore<Transaction>('transactions'),
          getAllFromStore<Category>('categories'),
          getAllFromStore<QuickTemplate>('quickTemplates'),
          getAllFromStore<BnplPlan>('bnplPlans'),
          getAllFromStore<DebtRecord>('debts'),
          getAllFromStore<RecurringBill>('recurringBills'),
          getAllFromStore<SavingsGoal>('savingsGoals'),
          getAllFromStore<AppSettings>('settings'),
        ]);

        if (cancelled) return;

        if (accs.length === 0 && sets.length === 0) {
          await seedDatabase();
        } else {
          setAccounts([...accs].sort((a, b) => a.order - b.order));
          setTransactions(txs);
          setCategories(cats.length > 0 ? cats : DEFAULT_CATEGORIES);
          setQuickTemplates(tpls);
          setBnplPlans(bnpls);
          setDebts(dbts);
          setRecurringBills(bills);
          setSavingsGoals(goals);
          setSettings(sets[0] ?? DEFAULT_SETTINGS);
        }
      } catch (err) {
        console.error('Failed loading MasareefakDB:', err);
        const fallback = buildSaudiSeedData(new Date());
        if (!cancelled) {
          setAccounts(fallback.accounts);
          setTransactions(fallback.transactions);
          setCategories(fallback.categories);
          setQuickTemplates(fallback.quickTemplates);
          setBnplPlans(fallback.bnplPlans);
          setDebts(fallback.debts);
          setRecurringBills(fallback.recurringBills);
          setSavingsGoals(fallback.savingsGoals);
          setSettings(fallback.settings);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [seedDatabase]);

  // Derived deterministic calculations
  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const wealth = useMemo(
    () => computeWealthSummary(accounts, accountBalances),
    [accounts, accountBalances]
  );

  const activeCycle = useMemo(
    () => getActivePaydayCycle(today, settings.paydayOfMonth),
    [today, settings.paydayOfMonth]
  );

  const cycleMetrics = useMemo(
    () => computeCycleMetrics(transactions, activeCycle),
    [transactions, activeCycle]
  );

  const safeToSpend = useMemo(
    () =>
      calculateSafeToSpendToday({
        today,
        paydayOfMonth: settings.paydayOfMonth,
        monthlyIncomeTarget: settings.monthlyIncomeTarget,
        transactions,
        recurringBills,
        bnplPlans,
      }),
    [
      today,
      settings.paydayOfMonth,
      settings.monthlyIncomeTarget,
      transactions,
      recurringBills,
      bnplPlans,
    ]
  );

  const trueNetWorth = useMemo(
    () =>
      computeTrueNetWorth({
        accounts,
        balances: accountBalances,
        bnplPlans,
        debts,
        goldValueSAR: settings.goldHoldingsValueSAR ?? 0,
      }),
    [accounts, accountBalances, bnplPlans, debts, settings.goldHoldingsValueSAR]
  );

  const upcoming72hItems = useMemo(
    () => getUpcomingDueWithin72Hours(today, bnplPlans, recurringBills, activeCycle.cycleKey),
    [today, bnplPlans, recurringBills, activeCycle.cycleKey]
  );

  // CRUD Actions
  const addTransaction = useCallback(
    async (
      input: Omit<Transaction, 'id' | 'createdAt' | 'convertedAmountBase'>,
      options?: { showUndoToast?: boolean; toastAr?: string; toastEn?: string }
    ): Promise<Transaction> => {
      const tx: Transaction = {
        ...input,
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        convertedAmountBase: convertToBaseSAR(input.amount, input.currency),
        createdAt: new Date().toISOString(),
      };
      await putInStore('transactions', tx);
      setTransactions((prev) => [tx, ...prev]);

      if (options?.showUndoToast) {
        showToast({
          id: `undo_add_${tx.id}`,
          messageAr: options.toastAr || 'تم التسجيل',
          messageEn: options.toastEn || 'Logged',
          undo: async () => {
            await deleteFromStore('transactions', tx.id);
            setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
          },
        });
      }
      return tx;
    },
    [showToast]
  );

  const updateTransaction = useCallback(async (tx: Transaction) => {
    const normalized: Transaction = {
      ...tx,
      convertedAmountBase: convertToBaseSAR(tx.amount, tx.currency),
    };
    await putInStore('transactions', normalized);
    setTransactions((prev) => prev.map((item) => (item.id === normalized.id ? normalized : item)));
  }, []);

  const deleteTransaction = useCallback(
    async (id: string) => {
      const existing = transactions.find((item) => item.id === id);
      if (!existing) return;
      await deleteFromStore('transactions', id);
      setTransactions((prev) => prev.filter((item) => item.id !== id));

      showToast({
        id: `undo_del_${id}`,
        messageAr: 'تم حذف المعاملة',
        messageEn: 'Transaction deleted',
        undo: async () => {
          await putInStore('transactions', existing);
          setTransactions((prev) => [existing, ...prev]);
        },
      });
    },
    [transactions, showToast]
  );

  const bulkUpdateTransactionsCategory = useCallback(
    async (ids: string[], categoryId: string) => {
      if (ids.length === 0 || !categoryId) return;
      const idSet = new Set(ids);
      const originals = transactions.filter((tx) => idSet.has(tx.id));
      if (originals.length === 0) return;

      const updatedList = originals.map((tx) => ({
        ...tx,
        categoryId,
        splits: undefined,
      }));
      await bulkPutInStore('transactions', updatedList);
      const updatedMap = new Map(updatedList.map((tx) => [tx.id, tx]));
      setTransactions((prev) => prev.map((tx) => updatedMap.get(tx.id) ?? tx));

      showToast({
        id: `undo_bulk_cat_${Date.now()}`,
        messageAr: `تم تحديث تصنيف ${originals.length} معاملة`,
        messageEn: `Updated category for ${originals.length} transactions`,
        undo: async () => {
          await bulkPutInStore('transactions', originals);
          const origMap = new Map(originals.map((tx) => [tx.id, tx]));
          setTransactions((prev) => prev.map((tx) => origMap.get(tx.id) ?? tx));
        },
      });
    },
    [transactions, showToast]
  );

  const bulkDeleteTransactions = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const deleted = transactions.filter((tx) => idSet.has(tx.id));
      if (deleted.length === 0) return;

      await Promise.all(deleted.map((tx) => deleteFromStore('transactions', tx.id)));
      setTransactions((prev) => prev.filter((tx) => !idSet.has(tx.id)));

      showToast({
        id: `undo_bulk_del_${Date.now()}`,
        messageAr: `تم حذف ${deleted.length} معاملة`,
        messageEn: `Deleted ${deleted.length} transactions`,
        undo: async () => {
          await bulkPutInStore('transactions', deleted);
          setTransactions((prev) => [...deleted, ...prev]);
        },
      });
    },
    [transactions, showToast]
  );

  const duplicateTransaction = useCallback(
    async (tx: Transaction) => {
      await addTransaction(
        {
          type: tx.type,
          amount: tx.amount,
          currency: tx.currency,
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          categoryId: tx.categoryId,
          splits: tx.splits ? tx.splits.map((s) => ({ ...s })) : undefined,
          merchant: tx.merchant,
          itemTag: tx.itemTag,
          note: tx.note,
          importance: tx.importance,
          dateISO: todayISO,
        },
        {
          showUndoToast: true,
          toastAr: 'تم تكرار المعاملة اليوم',
          toastEn: 'Transaction duplicated for today',
        }
      );
    },
    [addTransaction, todayISO]
  );

  const logRefundForTransaction = useCallback(
    async (original: Transaction, refundAmount?: number) => {
      const amt = refundAmount && refundAmount > 0 ? refundAmount : original.amount;
      await addTransaction(
        {
          type: 'refund',
          amount: amt,
          currency: original.currency,
          accountId: original.accountId,
          categoryId: original.categoryId || original.splits?.[0]?.categoryId,
          linkedTransactionId: original.id,
          merchant: original.merchant,
          note:
            prefs.language === 'ar'
              ? `استرداد لـ ${original.merchant || 'عملية سابقة'}`
              : `Refund for ${original.merchant || 'previous expense'}`,
          importance: original.importance,
          dateISO: todayISO,
        },
        {
          showUndoToast: true,
          toastAr: 'تم تسجيل الاسترداد',
          toastEn: 'Refund logged',
        }
      );
    },
    [addTransaction, todayISO, prefs.language]
  );

  const logQuickTemplate = useCallback(
    async (tpl: QuickTemplate) => {
      const acc = accounts.find((a) => a.id === tpl.accountId) ?? accounts[0];
      if (!acc) return;
      await addTransaction(
        {
          type: 'expense',
          amount: tpl.amount,
          currency: acc.currency,
          accountId: acc.id,
          categoryId: tpl.categoryId,
          merchant: tpl.merchant || (prefs.language === 'ar' ? tpl.titleAr : tpl.titleEn),
          importance: tpl.importance,
          dateISO: todayISO,
        },
        {
          showUndoToast: true,
          toastAr: `تم تسجيل ${tpl.titleAr}`,
          toastEn: `Logged ${tpl.titleEn}`,
        }
      );
    },
    [accounts, addTransaction, todayISO, prefs.language]
  );

  const logPaydaySalary = useCallback(async () => {
    const checkingAcc =
      accounts.find((a) => a.type === 'checking') ?? accounts[0];
    if (!checkingAcc) return;
    await addTransaction(
      {
        type: 'income',
        amount: settings.monthlyIncomeTarget,
        currency: checkingAcc.currency,
        accountId: checkingAcc.id,
        categoryId: 'cat_salary',
        merchant: prefs.language === 'ar' ? 'إيداع الراتب الشهري' : 'Monthly Salary Deposit',
        importance: 'essential',
        dateISO: todayISO,
      },
      {
        showUndoToast: true,
        toastAr: 'تم تسجيل الراتب الشهري',
        toastEn: 'Monthly salary logged',
      }
    );
  }, [accounts, addTransaction, settings.monthlyIncomeTarget, todayISO, prefs.language]);

  const saveQuickTemplate = useCallback(async (tpl: QuickTemplate) => {
    await putInStore('quickTemplates', tpl);
    setQuickTemplates((prev) => {
      const exists = prev.some((item) => item.id === tpl.id);
      return exists ? prev.map((item) => (item.id === tpl.id ? tpl : item)) : [...prev, tpl];
    });
  }, []);

  const deleteQuickTemplate = useCallback(
    async (id: string) => {
      const existing = quickTemplates.find((item) => item.id === id);
      if (!existing) return;
      await deleteFromStore('quickTemplates', id);
      setQuickTemplates((prev) => prev.filter((item) => item.id !== id));
      showToast({
        id: `undo_tpl_${id}`,
        messageAr: 'تم حذف القالب السريع',
        messageEn: 'Quick template deleted',
        undo: async () => {
          await putInStore('quickTemplates', existing);
          setQuickTemplates((prev) => [...prev, existing]);
        },
      });
    },
    [quickTemplates, showToast]
  );

  const saveAccount = useCallback(async (acc: Account) => {
    await putInStore('accounts', acc);
    setAccounts((prev) => {
      const exists = prev.some((item) => item.id === acc.id);
      const next = exists
        ? prev.map((item) => (item.id === acc.id ? acc : item))
        : [...prev, acc];
      return next.sort((a, b) => a.order - b.order);
    });
  }, []);

  const deleteAccount = useCallback(
    async (id: string) => {
      const existing = accounts.find((a) => a.id === id);
      if (!existing) return;
      await deleteFromStore('accounts', id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      showToast({
        id: `undo_acc_${id}`,
        messageAr: 'تم حذف الحساب',
        messageEn: 'Account deleted',
        undo: async () => {
          await putInStore('accounts', existing);
          setAccounts((prev) => [...prev, existing].sort((a, b) => a.order - b.order));
        },
      });
    },
    [accounts, showToast]
  );

  const reconcileAccountBalance = useCallback(
    async (accountId: string, actualBankBalance: number) => {
      const acc = accounts.find((a) => a.id === accountId);
      if (!acc) return;
      const currentBal = accountBalances[accountId] ?? acc.initialBalance;
      const diffMinor = toMinorUnits(actualBankBalance) - toMinorUnits(currentBal);
      if (diffMinor === 0) return;

      const diffAmount = fromMinorUnits(diffMinor);
      await addTransaction(
        {
          type: 'adjustment',
          amount: diffAmount,
          currency: acc.currency,
          accountId: acc.id,
          merchant: prefs.language === 'ar' ? 'مطابقة الرصيد البنكي' : 'Bank Balance Reconciliation',
          note:
            prefs.language === 'ar'
              ? `تحديث الرصيد الفعلي إلى ${actualBankBalance}`
              : `Reconciled actual balance to ${actualBankBalance}`,
          dateISO: todayISO,
        },
        {
          showUndoToast: true,
          toastAr: 'تمت مطابقة الرصيد بنجاح',
          toastEn: 'Balance reconciled',
        }
      );
    },
    [accounts, accountBalances, addTransaction, todayISO, prefs.language]
  );

  const payCreditCard = useCallback(
    async (fromAccountId: string, cardAccountId: string, amount: number) => {
      const fromAcc = accounts.find((a) => a.id === fromAccountId);
      const cardAcc = accounts.find((a) => a.id === cardAccountId);
      if (!fromAcc || !cardAcc || amount <= 0) return;
      await addTransaction(
        {
          type: 'transfer',
          amount,
          currency: fromAcc.currency,
          accountId: fromAcc.id,
          toAccountId: cardAcc.id,
          merchant:
            prefs.language === 'ar'
              ? `سداد ${cardAcc.name}`
              : `Payment to ${cardAcc.nameEn}`,
          note:
            prefs.language === 'ar'
              ? 'سداد بطاقة ائتمانية (تحويل داخلي)'
              : 'Credit card payment (internal transfer)',
          dateISO: todayISO,
        },
        {
          showUndoToast: true,
          toastAr: 'تم تسجيل سداد البطاقة',
          toastEn: 'Card payment logged',
        }
      );
    },
    [accounts, addTransaction, todayISO, prefs.language]
  );

  const updateCategoryBudget = useCallback(
    async (categoryId: string, monthlyBudget: number | undefined, rolloverEnabled?: boolean) => {
      const target = categories.find((c) => c.id === categoryId);
      if (!target) return;
      const updated: Category = {
        ...target,
        monthlyBudget,
        rolloverEnabled: rolloverEnabled ?? target.rolloverEnabled,
      };
      await putInStore('categories', updated);
      setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
    },
    [categories]
  );

  const apply503020Budgets = useCallback(async () => {
    const prevCats = categories;
    const allocated = compute503020Allocation(settings.monthlyIncomeTarget, categories);
    const updatedCats = categories.map((c) =>
      c.type === 'expense' && c.id in allocated
        ? { ...c, monthlyBudget: allocated[c.id] }
        : c
    );
    await bulkPutInStore('categories', updatedCats);
    setCategories(updatedCats);
    showToast({
      id: `undo_503020_${Date.now()}`,
      messageAr: 'تم تطبيق توزيع 50/30/20 على الميزانيات',
      messageEn: 'Applied 50/30/20 salary allocation',
      undo: async () => {
        await bulkPutInStore('categories', prevCats);
        setCategories(prevCats);
      },
    });
  }, [categories, settings.monthlyIncomeTarget, showToast]);

  const saveBnplPlan = useCallback(async (plan: BnplPlan) => {
    await putInStore('bnplPlans', plan);
    setBnplPlans((prev) => {
      const exists = prev.some((p) => p.id === plan.id);
      return exists ? prev.map((p) => (p.id === plan.id ? plan : p)) : [plan, ...prev];
    });
  }, []);

  const deleteBnplPlan = useCallback(
    async (id: string) => {
      const existing = bnplPlans.find((p) => p.id === id);
      if (!existing) return;
      await deleteFromStore('bnplPlans', id);
      setBnplPlans((prev) => prev.filter((p) => p.id !== id));
      showToast({
        id: `undo_bnpl_${id}`,
        messageAr: 'تم حذف خطة التقسيط',
        messageEn: 'BNPL plan deleted',
        undo: async () => {
          await putInStore('bnplPlans', existing);
          setBnplPlans((prev) => [existing, ...prev]);
        },
      });
    },
    [bnplPlans, showToast]
  );

  const payNextBnplInstallment = useCallback(
    async (planId: string) => {
      const plan = bnplPlans.find((p) => p.id === planId);
      if (!plan || !plan.active || plan.paidInstallments >= plan.installmentCount) return;

      const payAccount =
        accounts.find((a) => a.id === plan.accountId) ??
        accounts.find((a) => a.type === 'checking') ??
        accounts[0];
      if (!payAccount) return;

      const nextPaid = plan.paidInstallments + 1;
      const curDue = parseDateISO(plan.nextDueDateISO);
      const nextDueDate = new Date(
        curDue.getFullYear(),
        curDue.getMonth() + 1,
        Math.min(28, curDue.getDate()),
        12,
        0,
        0
      );
      const updatedPlan: BnplPlan = {
        ...plan,
        paidInstallments: nextPaid,
        active: nextPaid < plan.installmentCount,
        nextDueDateISO: formatDateISO(nextDueDate),
      };

      const tx: Transaction = {
        id: `tx_bnpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'expense',
        amount: plan.installmentAmount,
        currency: 'SAR',
        convertedAmountBase: plan.installmentAmount,
        accountId: payAccount.id,
        categoryId: 'cat_shopping',
        merchant: `${plan.merchant} (${plan.provider === 'tabby' ? 'تابي' : plan.provider === 'tamara' ? 'تمارا' : plan.provider})`,
        note:
          prefs.language === 'ar'
            ? `قسط ${nextPaid} من ${plan.installmentCount}`
            : `Installment ${nextPaid} of ${plan.installmentCount}`,
        importance: 'essential',
        dateISO: todayISO,
        createdAt: new Date().toISOString(),
      };

      await Promise.all([putInStore('bnplPlans', updatedPlan), putInStore('transactions', tx)]);
      setBnplPlans((prev) => prev.map((p) => (p.id === plan.id ? updatedPlan : p)));
      setTransactions((prev) => [tx, ...prev]);

      showToast({
        id: `undo_bnpl_pay_${tx.id}`,
        messageAr: `تم دفع قسط ${plan.merchant}`,
        messageEn: `Paid ${plan.merchant} installment`,
        undo: async () => {
          await Promise.all([putInStore('bnplPlans', plan), deleteFromStore('transactions', tx.id)]);
          setBnplPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
          setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
        },
      });
    },
    [bnplPlans, accounts, prefs.language, todayISO, showToast]
  );

  const saveRecurringBill = useCallback(async (bill: RecurringBill) => {
    await putInStore('recurringBills', bill);
    setRecurringBills((prev) => {
      const exists = prev.some((b) => b.id === bill.id);
      return exists ? prev.map((b) => (b.id === bill.id ? bill : b)) : [bill, ...prev];
    });
  }, []);

  const deleteRecurringBill = useCallback(
    async (id: string) => {
      const existing = recurringBills.find((b) => b.id === id);
      if (!existing) return;
      await deleteFromStore('recurringBills', id);
      setRecurringBills((prev) => prev.filter((b) => b.id !== id));
      showToast({
        id: `undo_bill_${id}`,
        messageAr: 'تم حذف الاشتراك',
        messageEn: 'Subscription deleted',
        undo: async () => {
          await putInStore('recurringBills', existing);
          setRecurringBills((prev) => [existing, ...prev]);
        },
      });
    },
    [recurringBills, showToast]
  );

  const confirmBillPayment = useCallback(
    async (billId: string) => {
      const bill = recurringBills.find((b) => b.id === billId);
      if (!bill) return;
      const payAccount = accounts.find((a) => a.id === bill.accountId) ?? accounts[0];
      if (!payAccount) return;

      const updatedBill: RecurringBill = {
        ...bill,
        lastPaidCycleKey: activeCycle.cycleKey,
      };
      const tx: Transaction = {
        id: `tx_bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'expense',
        amount: bill.amount,
        currency: bill.currency,
        convertedAmountBase: convertToBaseSAR(bill.amount, bill.currency),
        accountId: payAccount.id,
        categoryId: bill.categoryId || 'cat_bills',
        merchant: prefs.language === 'ar' ? bill.titleAr : bill.titleEn,
        note: prefs.language === 'ar' ? 'سداد فاتورة / اشتراك دوري' : 'Recurring bill payment',
        importance: 'essential',
        dateISO: todayISO,
        createdAt: new Date().toISOString(),
      };

      await Promise.all([putInStore('recurringBills', updatedBill), putInStore('transactions', tx)]);
      setRecurringBills((prev) => prev.map((b) => (b.id === bill.id ? updatedBill : b)));
      setTransactions((prev) => [tx, ...prev]);

      showToast({
        id: `undo_bill_pay_${tx.id}`,
        messageAr: `تم تأكيد دفع ${bill.titleAr}`,
        messageEn: `Confirmed payment for ${bill.titleEn}`,
        undo: async () => {
          await Promise.all([
            putInStore('recurringBills', bill),
            deleteFromStore('transactions', tx.id),
          ]);
          setRecurringBills((prev) => prev.map((b) => (b.id === bill.id ? bill : b)));
          setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
        },
      });
    },
    [recurringBills, accounts, activeCycle.cycleKey, prefs.language, todayISO, showToast]
  );

  const saveDebt = useCallback(async (debt: DebtRecord) => {
    await putInStore('debts', debt);
    setDebts((prev) => {
      const exists = prev.some((d) => d.id === debt.id);
      return exists ? prev.map((d) => (d.id === debt.id ? debt : d)) : [debt, ...prev];
    });
  }, []);

  const deleteDebt = useCallback(
    async (id: string) => {
      const existing = debts.find((d) => d.id === id);
      if (!existing) return;
      await deleteFromStore('debts', id);
      setDebts((prev) => prev.filter((d) => d.id !== id));
      showToast({
        id: `undo_debt_${id}`,
        messageAr: 'تم حذف سجل الدين',
        messageEn: 'Debt record deleted',
        undo: async () => {
          await putInStore('debts', existing);
          setDebts((prev) => [existing, ...prev]);
        },
      });
    },
    [debts, showToast]
  );

  const logDebtSettlement = useCallback(
    async (debtId: string, amount: number) => {
      const debt = debts.find((d) => d.id === debtId);
      if (!debt || amount <= 0) return;
      const payMinor = Math.min(toMinorUnits(debt.remainingAmount), toMinorUnits(amount));
      const newRemMinor = Math.max(0, toMinorUnits(debt.remainingAmount) - payMinor);
      const updatedDebt: DebtRecord = {
        ...debt,
        remainingAmount: fromMinorUnits(newRemMinor),
        settled: newRemMinor === 0,
      };
      await putInStore('debts', updatedDebt);
      setDebts((prev) => prev.map((d) => (d.id === debt.id ? updatedDebt : d)));

      showToast({
        id: `undo_debt_settle_${debt.id}_${Date.now()}`,
        messageAr: `تم تسجيل سداد ${debt.personName}`,
        messageEn: `Logged settlement for ${debt.personName}`,
        undo: async () => {
          await putInStore('debts', debt);
          setDebts((prev) => prev.map((d) => (d.id === debt.id ? debt : d)));
        },
      });
    },
    [debts, showToast]
  );

  const saveSavingsGoal = useCallback(async (goal: SavingsGoal) => {
    await putInStore('savingsGoals', goal);
    setSavingsGoals((prev) => {
      const exists = prev.some((g) => g.id === goal.id);
      return exists ? prev.map((g) => (g.id === goal.id ? goal : g)) : [goal, ...prev];
    });
  }, []);

  const deleteSavingsGoal = useCallback(
    async (id: string) => {
      const existing = savingsGoals.find((g) => g.id === id);
      if (!existing) return;
      await deleteFromStore('savingsGoals', id);
      setSavingsGoals((prev) => prev.filter((g) => g.id !== id));
      showToast({
        id: `undo_goal_${id}`,
        messageAr: 'تم حذف الهدف الادخاري',
        messageEn: 'Savings goal deleted',
        undo: async () => {
          await putInStore('savingsGoals', existing);
          setSavingsGoals((prev) => [existing, ...prev]);
        },
      });
    },
    [savingsGoals, showToast]
  );

  const contributeToGoal = useCallback(
    async (goalId: string, amount: number, fromAccountId?: string) => {
      const goal = savingsGoals.find((g) => g.id === goalId);
      if (!goal || amount <= 0) return;
      const newCurr = fromMinorUnits(toMinorUnits(goal.currentAmount) + toMinorUnits(amount));
      const updatedGoal: SavingsGoal = { ...goal, currentAmount: newCurr };

      let savingsTransferTx: Transaction | null = null;
      const savingsAcc = accounts.find((a) => a.type === 'savings');
      const sourceAcc =
        accounts.find((a) => a.id === fromAccountId) ??
        accounts.find((a) => a.type === 'checking');

      if (sourceAcc && savingsAcc && sourceAcc.id !== savingsAcc.id) {
        savingsTransferTx = {
          id: `tx_goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'transfer',
          amount,
          currency: sourceAcc.currency,
          convertedAmountBase: convertToBaseSAR(amount, sourceAcc.currency),
          accountId: sourceAcc.id,
          toAccountId: savingsAcc.id,
          merchant: prefs.language === 'ar' ? `إيداع هدف: ${goal.titleAr}` : `Goal: ${goal.titleEn}`,
          dateISO: todayISO,
          createdAt: new Date().toISOString(),
        };
      }

      await putInStore('savingsGoals', updatedGoal);
      if (savingsTransferTx) {
        await putInStore('transactions', savingsTransferTx);
        setTransactions((prev) => [savingsTransferTx!, ...prev]);
      }
      setSavingsGoals((prev) => prev.map((g) => (g.id === goal.id ? updatedGoal : g)));

      showToast({
        id: `undo_goal_add_${goal.id}_${Date.now()}`,
        messageAr: `تم الإيداع في ${goal.titleAr}`,
        messageEn: `Contributed to ${goal.titleEn}`,
        undo: async () => {
          await putInStore('savingsGoals', goal);
          setSavingsGoals((prev) => prev.map((g) => (g.id === goal.id ? goal : g)));
          if (savingsTransferTx) {
            await deleteFromStore('transactions', savingsTransferTx.id);
            setTransactions((prev) => prev.filter((tItem) => tItem.id !== savingsTransferTx!.id));
          }
        },
      });
    },
    [savingsGoals, accounts, prefs.language, todayISO, showToast]
  );

  const saveReceiptRecord = useCallback(async (record: ReceiptRecord) => {
    await putInStore('receipts', record);
  }, []);

  const getReceiptRecord = useCallback(async (receiptId: string) => {
    return getFromStore<ReceiptRecord>('receipts', receiptId);
  }, []);

  const deleteReceiptRecord = useCallback(async (receiptId: string) => {
    await deleteFromStore('receipts', receiptId);
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next: AppSettings = { ...settings, ...partial, id: 'app_settings' };
      await putInStore('settings', next);
      setSettings(next);
    },
    [settings]
  );

  const restoreBackupSnapshot = useCallback(
    async (snapshot: DatabaseSnapshot) => {
      await restoreFullDatabaseSnapshot(snapshot);
      setAccounts([...snapshot.accounts].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      setTransactions(snapshot.transactions);
      setCategories(snapshot.categories.length > 0 ? snapshot.categories : DEFAULT_CATEGORIES);
      setQuickTemplates(snapshot.quickTemplates);
      setBnplPlans(snapshot.bnplPlans);
      setDebts(snapshot.debts);
      setRecurringBills(snapshot.recurringBills);
      setSavingsGoals(snapshot.savingsGoals);
      setSettings(snapshot.settings[0] ?? DEFAULT_SETTINGS);
      showNotice(
        `تمت استعادة البيانات بنجاح (${snapshot.transactions.length} معاملة)`,
        `Backup restored successfully (${snapshot.transactions.length} transactions)`
      );
    },
    [showNotice]
  );

  const dismissSampleBanner = useCallback(async () => {
    await updateSettings({ sampleBannerDismissed: true });
  }, [updateSettings]);

  const clearSampleAndStartFresh = useCallback(async () => {
    await clearAllStores();
    const freshAccount: Account = {
      id: 'acc_main',
      name: 'الحساب البنكي الرئيسي',
      nameEn: 'Primary Checking',
      type: 'checking',
      initialBalance: 0,
      currency: 'SAR',
      color: '#007AFF',
      icon: 'Landmark',
      order: 1,
      includeInNetWorth: true,
    };
    const cashAccount: Account = {
      id: 'acc_cash_fresh',
      name: 'النقدي',
      nameEn: 'Cash',
      type: 'cash',
      initialBalance: 0,
      currency: 'SAR',
      color: '#34C759',
      icon: 'Banknote',
      order: 2,
      includeInNetWorth: true,
    };
    const freshSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      paydayOfMonth: settings.paydayOfMonth,
      monthlyIncomeTarget: settings.monthlyIncomeTarget,
      isSampleData: false,
      sampleBannerDismissed: true,
    };

    await Promise.all([
      bulkPutInStore('accounts', [freshAccount, cashAccount]),
      bulkPutInStore('categories', DEFAULT_CATEGORIES),
      putInStore('settings', freshSettings),
    ]);

    setAccounts([freshAccount, cashAccount]);
    setTransactions([]);
    setCategories(DEFAULT_CATEGORIES);
    setQuickTemplates([]);
    setBnplPlans([]);
    setDebts([]);
    setRecurringBills([]);
    setSavingsGoals([]);
    setSettings(freshSettings);
    showNotice('تم مسح البيانات التجريبية — يمكنك البدء الآن', 'Sample data cleared — ready for your records');
  }, [settings.paydayOfMonth, settings.monthlyIncomeTarget, showNotice]);

  const resetToSampleData = useCallback(async () => {
    await seedDatabase();
    showNotice('تمت استعادة البيانات التجريبية السعودية', 'Saudi sample data restored');
  }, [seedDatabase, showNotice]);

  const value: FinanceContextValue = {
    loading,
    prefs,
    setTheme,
    setLanguage,
    toggleLanguage,
    setNumeralStyle,
    setCurrencyDisplayMode,
    togglePrivacyMasked,
    accounts,
    transactions,
    categories,
    quickTemplates,
    bnplPlans,
    debts,
    recurringBills,
    savingsGoals,
    settings,
    todayISO,
    accountBalances,
    wealth,
    activeCycle,
    cycleMetrics,
    safeToSpend,
    trueNetWorth,
    upcoming72hItems,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    bulkUpdateTransactionsCategory,
    bulkDeleteTransactions,
    duplicateTransaction,
    logRefundForTransaction,
    logQuickTemplate,
    logPaydaySalary,
    saveQuickTemplate,
    deleteQuickTemplate,
    saveAccount,
    deleteAccount,
    reconcileAccountBalance,
    payCreditCard,
    updateCategoryBudget,
    apply503020Budgets,
    saveBnplPlan,
    deleteBnplPlan,
    payNextBnplInstallment,
    saveRecurringBill,
    deleteRecurringBill,
    confirmBillPayment,
    saveDebt,
    deleteDebt,
    logDebtSettlement,
    saveSavingsGoal,
    deleteSavingsGoal,
    contributeToGoal,
    saveReceiptRecord,
    getReceiptRecord,
    deleteReceiptRecord,
    updateSettings,
    restoreBackupSnapshot,
    dismissSampleBanner,
    clearSampleAndStartFresh,
    resetToSampleData,
    toast,
    showNotice,
    dismissToast,
    triggerUndo,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
