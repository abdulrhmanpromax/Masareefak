import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Delete,
  MessageSquareText,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  ImportanceLevel,
  Transaction,
  TransactionSplit,
} from '../types/finance';
import { useFinance } from '../context/FinanceContext';
import { t } from '../i18n/translations';
import {
  evaluateCalculatorExpression,
  fromMinorUnits,
  validateSplits,
} from '../utils/accounting';
import {
  compressReceiptImage,
  type CompressedReceiptResult,
} from '../utils/imageCompressor';
import type { QuickAddPrefill } from '../utils/dataOwnership';
import { BANK_SMS_SAMPLES, parseBankSms } from '../utils/smsParser';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyAmount } from './CurrencyAmount';
import { IosSelect } from './IosSelect';

type AddMode = 'expense' | 'income' | 'transfer' | 'split';

interface QuickAddSheetProps {
  open: boolean;
  editingTransaction: Transaction | null;
  initialPrefill?: QuickAddPrefill | null;
  onClose: () => void;
}

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({
  open,
  editingTransaction,
  initialPrefill = null,
  onClose,
}) => {
  const {
    prefs,
    accounts,
    categories,
    todayISO,
    addTransaction,
    updateTransaction,
    saveReceiptRecord,
    getReceiptRecord,
    deleteReceiptRecord,
  } = useFinance();
  const isAr = prefs.language === 'ar';

  const [mode, setMode] = useState<AddMode>('expense');
  const [expr, setExpr] = useState('0');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('cat_groceries');
  const [importance, setImportance] = useState<ImportanceLevel>('normal');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [dateISO, setDateISO] = useState(todayISO);
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const [splits, setSplits] = useState<Array<{ categoryId: string; amountStr: string }>>([
    { categoryId: 'cat_groceries', amountStr: '' },
    { categoryId: 'cat_coffee', amountStr: '' },
  ]);
  const [error, setError] = useState('');
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsText, setSmsText] = useState('');

  // Local Receipt Photo Vault state
  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingReceipt, setPendingReceipt] = useState<CompressedReceiptResult | null>(null);
  const [existingReceiptId, setExistingReceiptId] = useState<string | undefined>(undefined);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [compressingReceipt, setCompressingReceipt] = useState(false);

  // Revoke previous object URL whenever preview changes or component unmounts
  useEffect(() => {
    return () => {
      if (receiptPreviewUrl && receiptPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSmsOpen(false);
    setSmsText('');
    setPendingReceipt(null);
    setCompressingReceipt(false);
    setReceiptPreviewUrl(null);
    setExistingReceiptId(editingTransaction?.receiptBlobId);

    if (editingTransaction?.receiptBlobId) {
      let active = true;
      void getReceiptRecord(editingTransaction.receiptBlobId).then((rec) => {
        if (!active || !rec) return;
        if (rec.blob) {
          setReceiptPreviewUrl(URL.createObjectURL(rec.blob));
        } else if (rec.dataUrl) {
          setReceiptPreviewUrl(rec.dataUrl);
        }
      });
      return () => {
        active = false;
      };
    }
  }, [open, editingTransaction, getReceiptRecord]);

  useEffect(() => {
    if (!open) return;

    if (editingTransaction) {
      const hasSplits = Boolean(editingTransaction.splits && editingTransaction.splits.length >= 2);
      const nextMode: AddMode = hasSplits
        ? 'split'
        : editingTransaction.type === 'income'
          ? 'income'
          : editingTransaction.type === 'transfer'
            ? 'transfer'
            : 'expense';
      setMode(nextMode);
      setExpr(String(editingTransaction.amount));
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId || accounts[1]?.id || accounts[0]?.id || '');
      setCategoryId(editingTransaction.categoryId || 'cat_groceries');
      setImportance(editingTransaction.importance || 'normal');
      setMerchant(editingTransaction.merchant || '');
      setNote(editingTransaction.note || '');
      setDateISO(editingTransaction.dateISO);
      setCurrencyOverride(editingTransaction.currency);
      if (editingTransaction.splits && editingTransaction.splits.length >= 2) {
        setSplits(
          editingTransaction.splits.map((s) => ({
            categoryId: s.categoryId,
            amountStr: String(s.amount),
          }))
        );
      }
    } else if (initialPrefill) {
      setMode(initialPrefill.mode);
      setExpr(initialPrefill.amount ? String(initialPrefill.amount) : '0');
      setAccountId(accounts[0]?.id || '');
      setToAccountId(accounts[1]?.id || accounts[0]?.id || '');
      setCategoryId(
        initialPrefill.categoryId ||
          (initialPrefill.mode === 'income' ? 'cat_salary' : 'cat_groceries')
      );
      setImportance(initialPrefill.importance || 'normal');
      setMerchant(initialPrefill.merchant || '');
      setNote(initialPrefill.note || '');
      setDateISO(todayISO);
      setCurrencyOverride(initialPrefill.currency ?? null);
      setSplits([
        { categoryId: 'cat_groceries', amountStr: '' },
        { categoryId: 'cat_coffee', amountStr: '' },
      ]);
    } else {
      setMode('expense');
      setExpr('0');
      setAccountId(accounts[0]?.id || '');
      setToAccountId(accounts[1]?.id || accounts[0]?.id || '');
      setCategoryId('cat_groceries');
      setImportance('normal');
      setMerchant('');
      setNote('');
      setDateISO(todayISO);
      setCurrencyOverride(null);
      setSplits([
        { categoryId: 'cat_groceries', amountStr: '' },
        { categoryId: 'cat_coffee', amountStr: '' },
      ]);
    }
  }, [open, editingTransaction, initialPrefill, accounts, todayISO]);

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const activeCurrency: CurrencyCode = currencyOverride ?? selectedAccount?.currency ?? 'SAR';

  const evaluatedAmount = useMemo(() => {
    const val = evaluateCalculatorExpression(expr);
    return val ?? 0;
  }, [expr]);

  const filteredCategories = useMemo(() => {
    const targetType = mode === 'income' ? 'income' : 'expense';
    return categories.filter((c) => c.type === targetType);
  }, [categories, mode]);

  useEffect(() => {
    if (mode === 'transfer') return;
    const valid = filteredCategories.some((c) => c.id === categoryId);
    if (!valid && filteredCategories[0]) {
      setCategoryId(filteredCategories[0].id);
      setImportance(filteredCategories[0].defaultImportance);
    }
  }, [mode, filteredCategories, categoryId]);

  const parsedSplits: TransactionSplit[] = useMemo(
    () =>
      splits.map((s) => ({
        categoryId: s.categoryId,
        amount: parseFloat(s.amountStr) || 0,
      })),
    [splits]
  );

  const splitValidation = useMemo(
    () => validateSplits(evaluatedAmount, parsedSplits),
    [evaluatedAmount, parsedSplits]
  );

  const smsPreview = useMemo(() => {
    if (!smsText.trim()) return null;
    return parseBankSms(smsText);
  }, [smsText]);

  if (!open) return null;

  const handleKeypad = (key: string) => {
    setError('');
    if (key === 'C') {
      setExpr('0');
      return;
    }
    if (key === 'BACK') {
      setExpr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '=') {
      const val = evaluateCalculatorExpression(expr);
      if (val !== null) {
        setExpr(String(val));
      }
      return;
    }
    if (['+', '−', '×', '÷'].includes(key)) {
      setExpr((prev) => {
        if (/[+−×÷]$/.test(prev)) {
          return prev.slice(0, -1) + key;
        }
        return prev + key;
      });
      return;
    }
    if (key === '.') {
      const lastSegment = expr.split(/[+−×÷]/).pop() || '';
      if (lastSegment.includes('.')) return;
      setExpr((prev) => (prev === '0' ? '0.' : prev + '.'));
      return;
    }
    setExpr((prev) => (prev === '0' ? key : prev.length < 22 ? prev + key : prev));
  };

  const handleApplySms = () => {
    if (!smsPreview || !smsPreview.success || smsPreview.amount === null) return;
    setMode(smsPreview.type === 'income' ? 'income' : 'expense');
    setExpr(String(smsPreview.amount));
    setCurrencyOverride(smsPreview.currency);
    if (smsPreview.merchant) setMerchant(smsPreview.merchant);
    setCategoryId(smsPreview.matchedCategoryId);
    setImportance(smsPreview.matchedImportance);
    setSmsOpen(false);
  };

  const canSave =
    evaluatedAmount > 0 &&
    Boolean(selectedAccount) &&
    (mode !== 'transfer' || (Boolean(toAccountId) && toAccountId !== accountId)) &&
    (mode !== 'split' || splitValidation.valid);

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingReceipt(true);
    setError('');
    try {
      const compressed = await compressReceiptImage(file);
      setPendingReceipt(compressed);
      setExistingReceiptId(undefined);
      setReceiptPreviewUrl(URL.createObjectURL(compressed.blob));
    } catch {
      setError(isAr ? 'تعذر معالجة صورة الإيصال' : 'Could not process receipt image');
    } finally {
      setCompressingReceipt(false);
    }
  };

  const handleRemoveReceipt = () => {
    setPendingReceipt(null);
    setExistingReceiptId(undefined);
    setReceiptPreviewUrl(null);
  };

  const handleSave = async () => {
    setError('');
    if (evaluatedAmount <= 0) {
      setError(t(prefs.language, 'errInvalidAmount'));
      return;
    }
    if (!selectedAccount) return;
    if (mode === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      setError(t(prefs.language, 'errSameTransferAccount'));
      return;
    }
    if (mode === 'split' && !splitValidation.valid) {
      setError(t(prefs.language, 'splitMismatchError'));
      return;
    }

    const txType =
      mode === 'income'
        ? 'income'
        : mode === 'transfer'
          ? 'transfer'
          : 'expense';

    let finalReceiptBlobId: string | undefined = existingReceiptId;
    if (pendingReceipt) {
      finalReceiptBlobId = `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }

    const payload = {
      type: txType as Transaction['type'],
      amount: evaluatedAmount,
      currency: activeCurrency,
      accountId: selectedAccount.id,
      toAccountId: mode === 'transfer' ? toAccountId : undefined,
      categoryId:
        mode === 'transfer'
          ? undefined
          : mode === 'split'
            ? parsedSplits[0]?.categoryId
            : categoryId,
      splits: mode === 'split' ? parsedSplits : undefined,
      merchant: merchant.trim() || undefined,
      note: note.trim() || undefined,
      importance: mode === 'transfer' ? undefined : importance,
      dateISO,
      receiptBlobId: finalReceiptBlobId,
    };

    if (editingTransaction) {
      if (
        editingTransaction.receiptBlobId &&
        editingTransaction.receiptBlobId !== finalReceiptBlobId
      ) {
        await deleteReceiptRecord(editingTransaction.receiptBlobId);
      }
      if (pendingReceipt && finalReceiptBlobId) {
        await saveReceiptRecord({
          id: finalReceiptBlobId,
          transactionId: editingTransaction.id,
          mimeType: pendingReceipt.mimeType,
          blob: pendingReceipt.blob,
          sizeBytes: pendingReceipt.sizeBytes,
          width: pendingReceipt.width,
          height: pendingReceipt.height,
          createdAt: new Date().toISOString(),
        });
      }
      await updateTransaction({
        ...editingTransaction,
        ...payload,
      });
    } else {
      const created = await addTransaction(payload, {
        showUndoToast: true,
        toastAr: 'تم تسجيل المعاملة',
        toastEn: 'Transaction saved',
      });
      if (pendingReceipt && finalReceiptBlobId) {
        await saveReceiptRecord({
          id: finalReceiptBlobId,
          transactionId: created.id,
          mimeType: pendingReceipt.mimeType,
          blob: pendingReceipt.blob,
          sizeBytes: pendingReceipt.sizeBytes,
          width: pendingReceipt.width,
          height: pendingReceipt.height,
          createdAt: new Date().toISOString(),
        });
      }
    }
    onClose();
  };

  const keypadRows = [
    ['7', '8', '9', '÷'],
    ['4', '5', '6', '×'],
    ['1', '2', '3', '−'],
    ['.', '0', 'BACK', '+'],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(prefs.language, editingTransaction ? 'editTransactionTitle' : 'quickAddTitle')}
      onClick={onClose}
    >
      <div
        className="ios-elevated flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top bar */}
        <div className="ios-hairline-b flex shrink-0 items-center justify-between gap-2 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label={t(prefs.language, 'close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--label-secondary)] hover:bg-[var(--bg-tertiary)]/50"
          >
            <X size={20} />
          </button>

          <h2 className="text-[15px] font-bold text-[var(--label-primary)]">
            {t(prefs.language, editingTransaction ? 'editTransactionTitle' : 'quickAddTitle')}
          </h2>

          <button
            type="button"
            onClick={() => setSmsOpen(true)}
            className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-blue)]/12 px-3 text-xs font-semibold text-[var(--tint-blue)] whitespace-nowrap"
          >
            <MessageSquareText size={15} aria-hidden="true" />
            <span>{t(prefs.language, 'pasteBankSms')}</span>
          </button>
        </div>

        {/* Scrollable middle form */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3">
          {/* Type segmented toggle */}
          <div
            className="grid grid-cols-4 gap-1 rounded-2xl bg-[var(--bg-grouped)] p-1"
            role="tablist"
            aria-label={t(prefs.language, 'filterType')}
          >
            {(
              [
                ['expense', 'typeExpense'],
                ['income', 'typeIncome'],
                ['transfer', 'typeTransfer'],
                ['split', 'typeSplit'],
              ] as const
            ).map(([key, labelKey]) => {
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(key)}
                  className={`min-h-[40px] rounded-xl px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--label-primary)] shadow-xs'
                      : 'text-[var(--label-secondary)]'
                  }`}
                >
                  {t(prefs.language, labelKey)}
                </button>
              );
            })}
          </div>

          {/* Live calculator display */}
          <div className="rounded-2xl bg-[var(--bg-grouped)] px-4 py-3 text-center">
            <div className="min-h-[18px] text-xs text-[var(--label-secondary)] tabular-nums" dir="ltr">
              {/[+−×÷]/.test(expr) ? expr : '\u00A0'}
            </div>
            <div className="mt-0.5 flex items-center justify-center">
              <CurrencyAmount
                amount={evaluatedAmount}
                currency={activeCurrency}
                lang={prefs.language}
                numeralStyle={prefs.numeralStyle}
                currencyDisplayMode={prefs.currencyDisplayMode}
                className="text-3xl font-bold text-[var(--label-primary)]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[var(--tint-red)]/12 px-3 py-2 text-xs font-medium text-[var(--tint-red)]">
              {error}
            </div>
          )}

          {/* Split Bill Editor */}
          {mode === 'split' && (
            <div className="space-y-2.5 rounded-2xl bg-[var(--bg-grouped)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--label-secondary)]">
                  {splitValidation.remainingMinor === 0 && evaluatedAmount > 0
                    ? t(prefs.language, 'splitBalanced')
                    : t(prefs.language, 'splitRemaining')}
                </span>
                <CurrencyAmount
                  amount={fromMinorUnits(splitValidation.remainingMinor)}
                  currency={activeCurrency}
                  lang={prefs.language}
                  numeralStyle={prefs.numeralStyle}
                  currencyDisplayMode={prefs.currencyDisplayMode}
                  className={`font-bold ${
                    splitValidation.remainingMinor === 0 && evaluatedAmount > 0
                      ? 'text-[var(--tint-green)]'
                      : 'text-[var(--tint-red)]'
                  }`}
                />
              </div>

              {splits.map((line, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <IosSelect
                    aria-label={`${t(prefs.language, 'category')} ${idx + 1}`}
                    value={line.categoryId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSplits((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, categoryId: val } : item))
                      );
                    }}
                    containerClassName="flex-1"
                    className="bg-[var(--bg-card)]"
                  >
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isAr ? c.nameAr : c.nameEn}
                      </option>
                    ))}
                  </IosSelect>

                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    aria-label={`${t(prefs.language, 'amount')} ${idx + 1}`}
                    value={line.amountStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSplits((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, amountStr: val } : item))
                      );
                    }}
                    className="min-h-[44px] w-28 rounded-xl bg-[var(--bg-card)] px-3 text-sm font-semibold text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)]"
                  />

                  {splits.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={t(prefs.language, 'delete')}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--tint-red)]"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setSplits((prev) => [
                    ...prev,
                    { categoryId: filteredCategories[0]?.id || 'cat_other', amountStr: '' },
                  ])
                }
                className="flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[var(--tint-blue)]"
              >
                <Plus size={15} />
                <span>{t(prefs.language, 'splitAddLine')}</span>
              </button>
            </div>
          )}

          {/* Category Quick-Pick Chips */}
          {mode !== 'transfer' && mode !== 'split' && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'category')}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {filteredCategories.map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategoryId(cat.id);
                        setImportance(cat.defaultImportance);
                      }}
                      className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[var(--tint-blue)] text-white'
                          : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                      }`}
                    >
                      <CategoryIcon name={cat.icon} size={15} />
                      <span>{isAr ? cat.nameAr : cat.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Account Quick-Pick Chips */}
          <div>
            <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
              {t(prefs.language, mode === 'transfer' ? 'fromAccount' : 'account')}
            </div>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {accounts.map((acc) => {
                const selected = acc.id === accountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setAccountId(acc.id);
                      setCurrencyOverride(null);
                    }}
                    className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--label-primary)] text-[var(--bg-card)]'
                        : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                    }`}
                  >
                    <CategoryIcon name={acc.icon} size={15} />
                    <span>{isAr ? acc.name : acc.nameEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destination Account for Transfers */}
          {mode === 'transfer' && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'toAccount')}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => {
                    const selected = acc.id === toAccountId;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setToAccountId(acc.id)}
                        className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          selected
                            ? 'bg-[var(--tint-green)] text-white'
                            : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                        }`}
                      >
                        <CategoryIcon name={acc.icon} size={15} />
                        <span>{isAr ? acc.name : acc.nameEn}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Importance Selector + Merchant / Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'merchant')}
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={t(prefs.language, 'merchantPlaceholder')}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--label-secondary)]">
              {t(prefs.language, 'date')}
              <input
                type="date"
                value={dateISO}
                onChange={(e) => setDateISO(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] tabular-nums outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
              />
            </label>
          </div>

          {mode !== 'transfer' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'importance')}
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    ['essential', 'impEssential'],
                    ['normal', 'impNormal'],
                    ['non_essential', 'impNonEssential'],
                  ] as const
                ).map(([lvl, labelKey]) => {
                  const active = importance === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setImportance(lvl)}
                      className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--tint-blue)] text-white'
                          : 'bg-[var(--bg-grouped)] text-[var(--label-secondary)]'
                      }`}
                    >
                      {t(prefs.language, labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="block text-xs font-medium text-[var(--label-secondary)]">
            {t(prefs.language, 'note')}
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t(prefs.language, 'notePlaceholder')}
              className="mt-1 min-h-[42px] w-full rounded-xl bg-[var(--bg-grouped)] px-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)]"
            />
          </label>

          {/* Local Receipt Photo Vault Attachment */}
          <div className="space-y-2">
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptFileChange}
              aria-label={t(prefs.language, 'attachReceipt')}
              className="hidden"
            />

            {receiptPreviewUrl ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-grouped)] p-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={receiptPreviewUrl}
                    alt={t(prefs.language, 'receiptAttached')}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[var(--separator)] bg-white object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--label-primary)]">
                      <Receipt size={14} className="text-[var(--tint-green)]" aria-hidden="true" />
                      <span>{t(prefs.language, 'receiptAttached')}</span>
                    </div>
                    {pendingReceipt && (
                      <div className="text-[11px] text-[var(--label-secondary)] tabular-nums">
                        {Math.max(1, Math.round(pendingReceipt.sizeBytes / 1024))} KB ·{' '}
                        {pendingReceipt.width}×{pendingReceipt.height}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveReceipt}
                  aria-label={t(prefs.language, 'receiptRemove')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--tint-red)] hover:bg-[var(--tint-red)]/10"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={compressingReceipt}
                onClick={() => receiptInputRef.current?.click()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--bg-grouped)] px-4 text-xs font-bold text-[var(--tint-blue)] ring-1 ring-[var(--separator)] active:bg-[var(--bg-tertiary)]/50"
              >
                <Camera size={16} aria-hidden="true" />
                <span>
                  {compressingReceipt
                    ? t(prefs.language, 'receiptCompressing')
                    : t(prefs.language, 'attachReceipt')}
                </span>
              </button>
            )}
          </div>

        </div>

        {/* Sticky Always-Accessible Bottom Calculator Keypad & Save CTA */}
        <div className="ios-hairline-t pb-safe shrink-0 bg-[var(--bg-elevated)] px-4 pt-2.5 pb-3">
          <div className="grid grid-cols-4 gap-1.5" dir="ltr">
            {keypadRows.flat().map((key) => {
              const isOp = ['+', '−', '×', '÷'].includes(key);
              const isBack = key === 'BACK';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypad(key)}
                  aria-label={isBack ? 'Backspace' : `Key ${key}`}
                  className={`flex min-h-[44px] items-center justify-center rounded-xl text-base font-semibold tabular-nums transition-transform active:scale-[0.96] ${
                    isOp
                      ? 'bg-[var(--tint-blue)]/14 text-[var(--tint-blue)]'
                      : 'bg-[var(--bg-grouped)] text-[var(--label-primary)]'
                  }`}
                >
                  {isBack ? <Delete size={17} /> : key}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleKeypad('C')}
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--bg-tertiary)] text-sm font-bold text-[var(--label-secondary)] active:scale-[0.96]"
            >
              C
            </button>
            <button
              type="button"
              onClick={() => handleKeypad('=')}
              aria-label="Equals"
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--tint-orange)]/15 text-base font-bold text-[var(--tint-orange)] active:scale-[0.96]"
            >
              =
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className={`col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition-opacity ${
                canSave
                  ? 'bg-[var(--tint-blue)] active:opacity-85'
                  : 'cursor-not-allowed bg-[var(--tint-blue)]/40'
              }`}
            >
              <Check size={17} aria-hidden="true" />
              <span>{t(prefs.language, 'save')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Paste Bank SMS Sub-Modal */}
      {smsOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={t(prefs.language, 'smsModalTitle')}
          onClick={() => setSmsOpen(false)}
        >
          <div
            className="ios-elevated w-full max-w-md space-y-4 rounded-3xl p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--label-primary)]">
                {t(prefs.language, 'smsModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setSmsOpen(false)}
                aria-label={t(prefs.language, 'close')}
                className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--label-secondary)]"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-[var(--label-secondary)]">
              {t(prefs.language, 'smsModalHint')}
            </p>

            {/* 3 built-in live sample buttons */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--label-secondary)]">
                {t(prefs.language, 'smsSamplesTitle')}
              </div>
              <div className="flex flex-wrap gap-2">
                {BANK_SMS_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setSmsText(sample.text)}
                    className="min-h-[38px] rounded-xl bg-[var(--tint-blue)]/12 px-3 text-xs font-semibold text-[var(--tint-blue)] hover:bg-[var(--tint-blue)]/20"
                  >
                    {isAr ? sample.labelAr : sample.labelEn}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder={t(prefs.language, 'smsPlaceholder')}
              className="w-full rounded-2xl bg-[var(--bg-grouped)] p-3 text-sm text-[var(--label-primary)] outline-none ring-1 ring-[var(--separator)] focus:ring-2 focus:ring-[var(--tint-blue)]"
            />

            {smsPreview && (
              <div className="rounded-2xl bg-[var(--bg-grouped)] p-3.5 text-xs">
                {smsPreview.success && smsPreview.amount !== null ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--tint-green)]">
                        {t(prefs.language, 'smsParsedPreview')}
                      </span>
                      <CurrencyAmount
                        amount={smsPreview.amount}
                        currency={smsPreview.currency}
                        lang={prefs.language}
                        numeralStyle={prefs.numeralStyle}
                        currencyDisplayMode={prefs.currencyDisplayMode}
                        className="text-base font-bold text-[var(--label-primary)]"
                      />
                    </div>
                    <div className="text-[var(--label-secondary)]">
                      {t(prefs.language, 'smsBankDetected')}:{' '}
                      <strong className="text-[var(--label-primary)]">
                        {isAr ? smsPreview.bankNameAr : smsPreview.bankNameEn}
                      </strong>{' '}
                      · {t(prefs.language, smsPreview.type === 'income' ? 'typeIncome' : 'typeExpense')}
                    </div>
                    {smsPreview.merchant && (
                      <div className="text-[var(--label-secondary)]">
                        {t(prefs.language, 'merchant')}:{' '}
                        <strong className="text-[var(--label-primary)]">{smsPreview.merchant}</strong>
                      </div>
                    )}
                    <div className="text-[var(--label-secondary)]">
                      {t(prefs.language, 'smsMatchedCategory')}:{' '}
                      <strong className="text-[var(--label-primary)]">
                        {(() => {
                          const matched = categories.find((c) => c.id === smsPreview.matchedCategoryId);
                          return matched ? (isAr ? matched.nameAr : matched.nameEn) : smsPreview.matchedCategoryId;
                        })()}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <div className="font-medium text-[var(--tint-red)]">
                    {t(prefs.language, 'smsParseFailed')}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSmsOpen(false)}
                className="min-h-[46px] flex-1 rounded-2xl bg-[var(--bg-tertiary)] text-sm font-semibold text-[var(--label-primary)]"
              >
                {t(prefs.language, 'cancel')}
              </button>
              <button
                type="button"
                disabled={!smsPreview?.success}
                onClick={handleApplySms}
                className={`min-h-[46px] flex-1 rounded-2xl text-sm font-semibold text-white ${
                  smsPreview?.success
                    ? 'bg-[var(--tint-blue)]'
                    : 'cursor-not-allowed bg-[var(--tint-blue)]/40'
                }`}
              >
                {t(prefs.language, 'smsApply')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
